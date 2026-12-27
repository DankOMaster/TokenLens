import fs from 'node:fs';
import path from 'node:path';

function getPath(obj, dotPath) {
  if (!obj || !dotPath) return undefined;
  return String(dotPath)
    .split('.')
    .reduce((acc, key) => (acc != null ? acc[key] : undefined), obj);
}

/**
 * Parse a user-configured custom JSONL source defined in tokenlens.config.json.
 */
export function parseCustomJsonlFile(filePath, sourceSpec, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const fields = sourceSpec.fields || {};
  const sessionId = path.basename(filePath).replace(/\.jsonl?$/i, '');
  const turns = [];

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    const inputTokens = Math.max(0, Number(getPath(obj, fields.inputTokens || 'input_tokens')) || 0);
    const cacheReadTokens = Math.max(0, Number(getPath(obj, fields.cacheReadTokens || 'cache_read_tokens')) || 0);
    const outputTokens = Math.max(0, Number(getPath(obj, fields.outputTokens || 'output_tokens')) || 0);
    const thinkingTokens = Math.max(0, Number(getPath(obj, fields.thinkingTokens || 'thinking_tokens')) || 0);

    if (inputTokens === 0 && cacheReadTokens === 0 && outputTokens === 0) continue;

    turns.push({
      id: `${sourceSpec.id || 'custom'}:${sessionId}:${turns.length}`,
      sessionId,
      provider: sourceSpec.id || 'custom',
      timestamp: String(getPath(obj, fields.timestamp || 'timestamp') || new Date().toISOString()),
      model: String(getPath(obj, fields.model || 'model') || 'custom-model'),
      prompt: String(getPath(obj, fields.prompt || 'prompt') || '(custom turn)').slice(0, 220),
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens: 0,
      outputTokens,
      thinkingTokens,
      contextTokens: inputTokens + cacheReadTokens,
      toolCalls: [],
      toolOutputBytes: 0,
      isUserTurn: true,
    });
  }

  if (turns.length === 0) return null;

  return {
    id: `${sourceSpec.id || 'custom'}:${sessionId}`,
    rawId: sessionId,
    provider: sourceSpec.id || 'custom',
    project: sourceSpec.name || 'custom-source',
    title: turns[0].prompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

export function discoverCustomFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths || []) {
    if (!root || !fs.existsSync(root)) continue;
    try {
      const stat = fs.statSync(root);
      if (stat.isFile()) {
        results.push(root);
      } else if (stat.isDirectory()) {
        for (const entry of fs.readdirSync(root)) {
          if (entry.endsWith('.jsonl') || entry.endsWith('.json')) {
            results.push(path.join(root, entry));
          }
        }
      }
    } catch {
      continue;
    }
  }
  return results;
}
