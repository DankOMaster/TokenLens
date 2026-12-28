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
    collectOpenCodeRows(parseOpenCodeText(contentOverride), sessionId, turns);
  } else if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    sessionId = path.basename(filePath);
    const files = fs.readdirSync(filePath).filter((f) => f.endsWith('.json') || f.endsWith('.jsonl')).sort();
    const rows = [];
    for (const f of files) {
      rows.push(...parseOpenCodeText(fs.readFileSync(path.join(filePath, f), 'utf8')));
    }
    collectOpenCodeRows(rows, sessionId, turns);
  } else if (fs.existsSync(filePath)) {
    const text = fs.readFileSync(filePath, 'utf8');
    collectOpenCodeRows(parseOpenCodeText(text), sessionId, turns);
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

function parseOpenCodeText(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    const arr = safeJson(trimmed, null);
    if (Array.isArray(arr)) return arr;
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const single = safeJson(trimmed, null);
    if (single && typeof single === 'object') return [single];
  }
  return trimmed
    .split(/\r?\n/)
    .map((l) => safeJson(l.trim(), null))
    .filter((x) => x && typeof x === 'object');
}

function safeIsoTimestamp(rawTs, fallback) {
  for (const candidate of [rawTs, fallback]) {
    if (candidate === null || candidate === undefined || candidate === '') continue;
    const num = Number(candidate);
    if (Number.isFinite(num) && num > 0) {
      const dt = new Date(num);
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
    const parsed = Date.parse(String(candidate));
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

function collectOpenCodeRows(rows, sessionId, turns) {
  let currentPrompt = '';
  let lastTurnPrompt = null;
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

    const ts = safeIsoTimestamp(r.time?.created, r.timestamp);
    const promptVal = currentPrompt || r.summary?.title || '';
    const isUserTurn = turns.length === 0 || (Boolean(promptVal) && promptVal !== lastTurnPrompt);
    lastTurnPrompt = promptVal;
    turns.push({
      id: `opencode:${sessionId}:${r.id || i}`,
      sessionId,
      provider: 'opencode',
      project: r.path?.cwd ? path.basename(r.path.cwd) : 'opencode',
      timestamp: ts,
      model: String(r.modelID || r.model || 'claude-sonnet-4'),
      prompt: promptVal || '(opencode turn)',
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      outputTokens,
      thinkingTokens,
      contextTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
      toolCalls: [],
      toolOutputBytes: 0,
      isUserTurn,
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
