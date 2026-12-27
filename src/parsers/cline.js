import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse Cline / Roo Code task logs (ui_messages.json inside VS Code globalStorage).
 * Captures api_req_started JSON payloads containing tokensIn, tokensOut, cacheReads, cacheWrites.
 */
export function parseClineTask(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  let items;
  try {
    items = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(items)) return null;

  const taskId = path.basename(path.dirname(filePath)) || path.basename(filePath, '.json');
  const turns = [];
  let currentPrompt = '';

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') continue;

    if (item.say === 'task' || item.say === 'user_feedback') {
      const txt = String(item.text || '').replace(/\s+/g, ' ').trim();
      if (txt) currentPrompt = txt.slice(0, 220);
      continue;
    }

    if (item.say === 'api_req_started' && typeof item.text === 'string') {
      let meta;
      try {
        meta = JSON.parse(item.text);
      } catch {
        continue;
      }
      const inputTokens = Math.max(0, Number(meta.tokensIn ?? meta.inputTokens ?? 0) || 0);
      const outputTokens = Math.max(0, Number(meta.tokensOut ?? meta.outputTokens ?? 0) || 0);
      const cacheReadTokens = Math.max(0, Number(meta.cacheReads ?? meta.cacheReadTokens ?? 0) || 0);
      const cacheWriteTokens = Math.max(0, Number(meta.cacheWrites ?? meta.cacheWriteTokens ?? 0) || 0);
      if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens === 0) continue;

      const ts = item.ts ? new Date(Number(item.ts)).toISOString() : new Date().toISOString();
      turns.push({
        id: `cline:${taskId}:${i}`,
        sessionId: taskId,
        provider: 'cline',
        timestamp: ts,
        model: String(meta.model || meta.apiModelId || 'claude-sonnet-4'),
        prompt: currentPrompt || '(cline task turn)',
        inputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        outputTokens,
        thinkingTokens: 0,
        contextTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
        toolCalls: [],
        toolOutputBytes: 0,
        isUserTurn: turns.length === 0 || turns[turns.length - 1].prompt !== currentPrompt,
      });
    }
  }

  if (turns.length === 0) return null;
  const firstPrompt = turns.find((t) => t.prompt !== '(cline task turn)')?.prompt || taskId;
  return {
    id: `cline:${taskId}`,
    rawId: taskId,
    provider: 'cline',
    project: `cline-${taskId.slice(0, 8)}`,
    title: firstPrompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

export function discoverClineFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths || []) {
    if (!root || !fs.existsSync(root)) continue;
    let dirs;
    try {
      dirs = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const candidate = path.join(root, d.name, 'ui_messages.json');
      if (fs.existsSync(candidate)) results.push(candidate);
    }
  }
  return results;
}
