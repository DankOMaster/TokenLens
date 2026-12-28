import fs from 'node:fs';
import path from 'node:path';

export function cleanPromptText(raw) {
  if (!raw) return '';
  let text = String(raw);
  const match = text.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i);
  if (match) text = match[1];
  return text.replace(/\s+/g, ' ').trim().slice(0, 220);
}

export function extractTruncatedBytes(content) {
  if (!content) return 0;
  const text = String(content);
  let bytes = Buffer.byteLength(text, 'utf8');
  const m = text.match(/<truncated\s+(\d+)\s+bytes>/i);
  if (m) bytes += Number(m[1]) || 0;
  return bytes;
}

function summarizeToolTarget(args) {
  if (!args || typeof args !== 'object') return '';
  const candidate =
    args.Path ||
    args.path ||
    args.file_path ||
    args.CommandLine ||
    args.command ||
    args.query ||
    args.url ||
    args.SearchPath ||
    '';
  return String(candidate).replace(/^"|"$/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
}

/**
 * Parse a Google Antigravity transcript.jsonl file.
 */
export function parseAntigravityTranscript(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const convId = inferConversationId(filePath);
  const turns = [];
  let currentPrompt = '';
  let lastTurnPrompt = null;

  for (const line of lines) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }

    if (row.type === 'USER_INPUT' || row.source === 'USER_EXPLICIT') {
      const cleaned = cleanPromptText(row.content);
      if (cleaned) currentPrompt = cleaned;
      continue;
    }

    if (row.type === 'GENERIC' && row.source === 'MODEL') {
      const bytes = extractTruncatedBytes(row.content);
      if (turns.length > 0) {
        turns[turns.length - 1].toolOutputBytes += bytes;
      }
      continue;
    }

    if (row.type === 'PLANNER_RESPONSE' || typeof row.input_tokens === 'number') {
      const inputTokens = Math.max(0, Number(row.input_tokens) || 0);
      const cacheReadTokens = Math.max(0, Number(row.cache_read_tokens) || 0);
      const cacheWriteTokens = Math.max(0, Number(row.cache_write_tokens) || 0);
      const outputTokens = Math.max(0, Number(row.output_tokens) || 0);

      if (inputTokens === 0 && cacheReadTokens === 0 && cacheWriteTokens === 0 && outputTokens === 0) continue;

      const thinkingText = typeof row.thinking === 'string' ? row.thinking : '';
      const explicitThinking = Number(row.thinking_tokens ?? row.reasoning_tokens) || 0;
      const thinkingTokens =
        explicitThinking > 0
          ? explicitThinking
          : thinkingText.length > 0
            ? Math.min(Math.round(outputTokens * 0.8), Math.ceil(thinkingText.length / 4))
            : 0;

      const toolCalls = Array.isArray(row.tool_calls)
        ? row.tool_calls.map((tc) => ({
            name: String(tc.name || 'tool'),
            target: summarizeToolTarget(tc.args),
          }))
        : [];

      const contextTokens = inputTokens + cacheReadTokens + cacheWriteTokens;

      const isUserTurn = turns.length === 0 || (Boolean(currentPrompt) && currentPrompt !== lastTurnPrompt);
      lastTurnPrompt = currentPrompt;

      turns.push({
        id: `${convId}:${row.step_index ?? turns.length}`,
        sessionId: convId,
        provider: 'antigravity',
        timestamp: row.created_at || new Date().toISOString(),
        model: String(row.model || 'gemini-4-neon-high'),
        prompt: currentPrompt || '(continued agent turn)',
        inputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        outputTokens,
        thinkingTokens,
        contextTokens,
        toolCalls,
        toolOutputBytes: 0,
        isUserTurn,
      });
    }
  }

  if (turns.length === 0) return null;

  const firstPrompt = turns.find((t) => t.prompt && t.prompt !== '(continued agent turn)')?.prompt || convId;
  const project = inferProjectFromTurns(turns) || `brain/${convId.slice(0, 8)}`;

  return {
    id: `antigravity:${convId}`,
    rawId: convId,
    provider: 'antigravity',
    project,
    title: firstPrompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

function inferConversationId(filePath) {
  const parts = filePath.split(/[\\/]/);
  const brainIdx = parts.lastIndexOf('brain');
  if (brainIdx >= 0 && parts[brainIdx + 1]) {
    return parts[brainIdx + 1];
  }
  return path.basename(path.dirname(filePath)) || path.basename(filePath, '.jsonl');
}

function inferProjectFromTurns(turns) {
  const genericContainers = /^(?:src|dist|build|node_modules|\.git|github|github projects|gitlab|personal|work|oss|clients)$/i;
  for (const turn of turns) {
    for (const tc of turn.toolCalls || []) {
      const target = tc.target || '';
      const srcParent = target.match(/[\\/]([^\\/]+)[\\/](?:src|app|packages|lib|ui|bin|test|tests)[\\/]/i);
      if (srcParent && srcParent[1] && !genericContainers.test(srcParent[1])) {
        return srcParent[1];
      }
      const folderMatch = target.match(
        /[\\/](?:projects|workspace|workspaces|repos|code|dev|work|git|Desktop|Documents|myProjects)[\\/]([^\\/]+)(?:[\\/]([^\\/]+))?/i,
      );
      if (folderMatch && folderMatch[1]) {
        if (genericContainers.test(folderMatch[1]) && folderMatch[2] && !genericContainers.test(folderMatch[2])) {
          return folderMatch[2];
        }
        if (!genericContainers.test(folderMatch[1])) {
          return folderMatch[1];
        }
      }
    }
  }
  return '';
}

export function discoverAntigravityFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths) {
    if (!root || !fs.existsSync(root)) continue;
    let entries;
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(root, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
      if (fs.existsSync(candidate)) {
        results.push(candidate);
      }
    }
  }
  return results;
}
