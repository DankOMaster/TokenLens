import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse Aider chat history files (.aider.chat.history.md).
 * Extracts user prompts (`#### ...`) and token summary lines (`Tokens: 12k sent, 1.4k received`).
 */
export function parseAiderHistory(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const project = path.basename(path.dirname(filePath)) || 'aider-project';
  const sessionId = `aider-${project}`;
  const turns = [];
  let currentPrompt = '';
  let currentModel = 'claude-sonnet-4';
  let currentTs = new Date().toISOString();

  for (const line of lines) {
    const startMatch = line.match(/^#\s+aider chat started at\s+(.+)$/i);
    if (startMatch) {
      const parsed = Date.parse(startMatch[1].trim());
      if (!Number.isNaN(parsed)) currentTs = new Date(parsed).toISOString();
      continue;
    }
    const modelMatch = line.match(/Main model:\s*([^\s,]+)/i);
    if (modelMatch) {
      currentModel = modelMatch[1].replace(/^[^/]+\//, '');
      continue;
    }
    if (line.startsWith('#### ')) {
      currentPrompt = line.slice(5).trim().slice(0, 220);
      continue;
    }

    // Example: "> Tokens: 12k sent, 8.4k cache hit, 1.1k received. Cost: $0.04 message"
    // Also supports "1.2m sent", "1,200 sent", and "cache write"
    if (/Tokens:/i.test(line) && /sent/i.test(line) && /received/i.test(line)) {
      const sentMatch = line.match(/([\d,.]+[km]?)\s*sent/i);
      const recvMatch = line.match(/([\d,.]+[km]?)\s*received/i);
      if (!sentMatch || !recvMatch) continue;
      const cacheHitMatch = line.match(/([\d,.]+[km]?)\s*cache\s*(?:hit|read)/i);
      const cacheWriteMatch = line.match(/([\d,.]+[km]?)\s*cache\s*write/i);

      const sent = parseCompactNum(sentMatch[1]);
      const cached = cacheHitMatch ? parseCompactNum(cacheHitMatch[1]) : 0;
      const cacheWrite = cacheWriteMatch ? parseCompactNum(cacheWriteMatch[1]) : 0;
      const received = parseCompactNum(recvMatch[1]);
      if (sent + cached + cacheWrite + received === 0) continue;

      const freshInput = sent >= cached && cached > 0 ? sent - cached : sent;
      turns.push({
        id: `${sessionId}:${turns.length}`,
        sessionId,
        provider: 'aider',
        timestamp: currentTs,
        model: currentModel,
        prompt: currentPrompt || '(aider edit)',
        inputTokens: freshInput,
        cacheReadTokens: cached,
        cacheWriteTokens: cacheWrite,
        outputTokens: received,
        thinkingTokens: 0,
        contextTokens: freshInput + cached + cacheWrite,
        toolCalls: [],
        toolOutputBytes: 0,
        isUserTurn: true,
      });
    }
  }

  if (turns.length === 0) return null;
  return {
    id: `aider:${sessionId}`,
    rawId: sessionId,
    provider: 'aider',
    project,
    title: turns[0].prompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

function parseCompactNum(str) {
  const s = String(str || '').replace(/,/g, '').trim().toLowerCase();
  if (s.endsWith('m')) return Math.round(parseFloat(s) * 1_000_000) || 0;
  if (s.endsWith('k')) return Math.round(parseFloat(s) * 1_000) || 0;
  return Math.round(parseFloat(s)) || 0;
}

export function discoverAiderFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths || []) {
    if (!root || !fs.existsSync(root)) continue;
    try {
      const stat = fs.statSync(root);
      if (stat.isFile()) {
        results.push(root);
      } else if (stat.isDirectory()) {
        const direct = path.join(root, '.aider.chat.history.md');
        if (fs.existsSync(direct)) results.push(direct);
      }
    } catch {
      continue;
    }
  }
  return results;
}
