import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse OpenCode local message JSON files (~/.local/share/opencode/storage/message/<sessionId>/*.json).
 */
export function parseOpenCodeSession(filePath, contentOverride = null) {
  // Supports either a single session directory or a single JSON/JSONL file
  const turns = [];
  let sessionId = path.basename(filePath).replace(/\.(json|jsonl)$/i, '');
  let project = 'opencode';

  if (contentOverride != null) {
    const trimmed = contentOverride.trim();
    const rows = trimmed.startsWith('[')
      ? safeJson(trimmed, [])
      : trimmed.startsWith('{') && trimmed.endsWith('}')
        ? [safeJson(trimmed, null)].filter(Boolean)
        : trimmed.split(/\r?\n/).map((l) => safeJson(l, null)).filter(Boolean);
    collectOpenCodeRows(rows, sessionId, turns);
  } else if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    sessionId = path.basename(filePath);
    const files = fs.readdirSync(filePath).filter((f) => f.endsWith('.json')).sort();
    const rows = [];
    for (const f of files) {
      const parsed = safeJson(fs.readFileSync(path.join(filePath, f), 'utf8'), null);
      if (parsed) rows.push(parsed);
    }
    collectOpenCodeRows(rows, sessionId, turns);
  } else if (fs.existsSync(filePath)) {
    const text = fs.readFileSync(filePath, 'utf8').trim();
    const parsed = safeJson(text, null);
    if (parsed) {
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      collectOpenCodeRows(rows, sessionId, turns);
    }
  }

  if (turns.length === 0) return null;
  if (turns[0].project) project = turns[0].project;

  return {
    id: `opencode:${sessionId}`,
    rawId: sessionId,
    provider: 'opencode',
    project,
    title: turns[0].prompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

function collectOpenCodeRows(rows, sessionId, turns) {
  let currentPrompt = '';
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || typeof r !== 'object') continue;
    if (r.role === 'user') {
      const txt = String(r.text || r.content || r.summary?.title || '').replace(/\s+/g, ' ').trim();
      if (txt) currentPrompt = txt.slice(0, 220);
      continue;
    }
    const tok = r.tokens;
    if (!tok) continue;
    const inputTokens = Math.max(0, Number(tok.input) || 0);
    const outputTokens = Math.max(0, Number(tok.output) || 0);
    const cacheReadTokens = Math.max(0, Number(tok.cache?.read ?? tok.cacheRead ?? 0) || 0);
    const cacheWriteTokens = Math.max(0, Number(tok.cache?.write ?? tok.cacheWrite ?? 0) || 0);
    const thinkingTokens = Math.max(0, Number(tok.reasoning ?? 0) || 0);
    if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens === 0) continue;

    const ts = r.time?.created ? new Date(Number(r.time.created)).toISOString() : r.timestamp || new Date().toISOString();
    turns.push({
      id: `opencode:${sessionId}:${r.id || i}`,
      sessionId,
      provider: 'opencode',
      project: r.path?.cwd ? path.basename(r.path.cwd) : 'opencode',
      timestamp: ts,
      model: String(r.modelID || r.model || 'claude-sonnet-4'),
      prompt: currentPrompt || r.summary?.title || '(opencode turn)',
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      outputTokens,
      thinkingTokens,
      contextTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
      toolCalls: [],
      toolOutputBytes: 0,
      isUserTurn: true,
    });
  }
}

function safeJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function discoverOpenCodeFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths || []) {
    if (!root || !fs.existsSync(root)) continue;
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        const full = path.join(root, entry.name);
        if (entry.isDirectory() || entry.name.endsWith('.json') || entry.name.endsWith('.jsonl')) {
          results.push(full);
        }
      }
    } catch {
      continue;
    }
  }
  return results;
}
