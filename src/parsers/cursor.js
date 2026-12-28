import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse Cursor agent / composer JSONL or JSON usage exports (~/.cursor/sessions or exported CSV/JSONL).
 */
export function parseCursorSession(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const sessionId = path.basename(filePath).replace(/\.(jsonl|json)$/i, '');
  const turns = [];
  let currentPrompt = '';

  const rows = [];
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) rows.push(...arr);
    } catch {
      // ignore
    }
  } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    let parsedSingle = false;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object') {
        parsedSingle = true;
        if (Array.isArray(obj.messages)) rows.push(...obj.messages);
        else if (Array.isArray(obj.turns)) rows.push(...obj.turns);
        else rows.push(obj);
      }
    } catch {
      parsedSingle = false;
    }
    if (!parsedSingle) {
      for (const line of trimmed.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          rows.push(JSON.parse(line));
        } catch {
          continue;
        }
      }
    }
  } else {
    for (const line of trimmed.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        rows.push(JSON.parse(line));
      } catch {
        continue;
      }
    }
  }

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || typeof r !== 'object') continue;
    if (r.role === 'user' && (r.text || r.content)) {
      currentPrompt = String(r.text || r.content).replace(/\s+/g, ' ').trim().slice(0, 220);
      continue;
    }
    const u = r.usage || r.tokenUsage || r;
    const inputTokens = Math.max(0, Number(u.inputTokens ?? u.input_tokens ?? u.promptTokens ?? 0) || 0);
    const cacheReadTokens = Math.max(0, Number(u.cacheReadTokens ?? u.cache_read_tokens ?? u.cachedTokens ?? 0) || 0);
    const cacheWriteTokens = Math.max(0, Number(u.cacheWriteTokens ?? u.cache_write_tokens ?? 0) || 0);
    const outputTokens = Math.max(0, Number(u.outputTokens ?? u.output_tokens ?? u.completionTokens ?? 0) || 0);
    if (inputTokens + cacheReadTokens + cacheWriteTokens + outputTokens === 0) continue;

    turns.push({
      id: `cursor:${sessionId}:${i}`,
      sessionId,
      provider: 'cursor',
      timestamp: r.timestamp || r.createdAt || new Date().toISOString(),
      model: String(r.model || u.model || 'claude-sonnet-4'),
      prompt: String(r.prompt || currentPrompt || '(cursor agent turn)').slice(0, 220),
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      outputTokens,
      thinkingTokens: Math.max(0, Number(u.thinkingTokens ?? u.reasoningTokens ?? 0) || 0),
      contextTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
      toolCalls: [],
      toolOutputBytes: 0,
      isUserTurn: true,
    });
  }

  if (turns.length === 0) return null;
  return {
    id: `cursor:${sessionId}`,
    rawId: sessionId,
    provider: 'cursor',
    project: path.basename(path.dirname(filePath)) || 'cursor-workspace',
    title: turns[0].prompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

export function discoverCursorFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths || []) {
    if (!root || !fs.existsSync(root)) continue;
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        const full = path.join(root, entry.name);
        if (entry.isFile() && (entry.name.endsWith('.jsonl') || entry.name.endsWith('.json'))) {
          results.push(full);
        }
      }
    } catch {
      continue;
    }
  }
  return results;
}
