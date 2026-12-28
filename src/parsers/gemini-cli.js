import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse Gemini CLI session files under ~/.gemini/tmp/<hash>/chats.
 */
export function parseGeminiCliSession(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let messages = [];
  let sessionId = path.basename(filePath).replace(/\.(json|jsonl)$/i, '');
  let projectHash = inferProjectHash(filePath);

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed.messages)) {
        messages = parsed.messages;
        sessionId = parsed.sessionId || parsed.id || sessionId;
        if (parsed.projectHash) projectHash = parsed.projectHash;
      } else if (parsed.tokens || parsed.type) {
        messages = [parsed];
      }
    } catch {
      messages = parseJsonlLines(trimmed);
    }
  } else {
    messages = parseJsonlLines(trimmed);
  }

  const turns = [];
  let currentPrompt = '';
  let lastTurnPrompt = null;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object') continue;

    const role = String(msg.type || msg.role || '').toLowerCase();
    if (role === 'user') {
      const text = extractTextContent(msg.content ?? msg.text);
      if (text) currentPrompt = text.slice(0, 220);
      continue;
    }

    const tok = msg.tokens || msg.usage || msg.usageMetadata;
    if (!tok) continue;

    const rawInput = Number(tok.input ?? tok.inputTokens ?? tok.promptTokenCount ?? 0) || 0;
    const cached = Number(tok.cached ?? tok.cachedContentTokenCount ?? tok.cacheReadTokens ?? 0) || 0;
    const output = Number(tok.output ?? tok.outputTokens ?? tok.candidatesTokenCount ?? 0) || 0;
    const thoughts = Number(tok.thoughts ?? tok.thoughtsTokenCount ?? tok.thinkingTokens ?? 0) || 0;

    // Gemini API & Gemini CLI report total prompt input including cached tokens; avoid double-counting cached tokens
    const freshInput =
      tok.uncachedInput !== undefined
        ? Number(tok.uncachedInput) || 0
        : rawInput >= cached && cached > 0
          ? rawInput - cached
          : rawInput;

    if (freshInput === 0 && cached === 0 && output === 0 && thoughts === 0) continue;

    const toolCalls = Array.isArray(msg.toolCalls)
      ? msg.toolCalls.map((tc) => ({
          name: String(tc.name || tc.function?.name || 'tool'),
          target: String(tc.args?.file_path || tc.args?.path || tc.args?.command || '').slice(0, 140),
        }))
      : [];

    const toolOutputBytes = Array.isArray(msg.toolCalls)
      ? msg.toolCalls.reduce((sum, tc) => {
          const out = tc.result ?? tc.output ?? '';
          return sum + Buffer.byteLength(typeof out === 'string' ? out : JSON.stringify(out), 'utf8');
        }, 0)
      : 0;

    const isUserTurn = turns.length === 0 || (Boolean(currentPrompt) && currentPrompt !== lastTurnPrompt);
    lastTurnPrompt = currentPrompt;

    turns.push({
      id: `${sessionId}:${i}`,
      sessionId,
      provider: 'gemini-cli',
      timestamp: msg.timestamp || msg.createdAt || new Date().toISOString(),
      model: String(msg.model || 'gemini-2.5-pro'),
      prompt: currentPrompt || '(gemini-cli turn)',
      inputTokens: Math.max(0, freshInput),
      cacheReadTokens: Math.max(0, cached),
      cacheWriteTokens: 0,
      outputTokens: Math.max(0, output + (tok.thoughts && output === 0 ? thoughts : 0)),
      thinkingTokens: Math.max(0, thoughts),
      contextTokens: Math.max(0, freshInput + cached),
      toolCalls,
      toolOutputBytes,
      isUserTurn,
    });
  }

  if (turns.length === 0) return null;

  const firstPrompt = turns.find((t) => t.prompt && t.prompt !== '(gemini-cli turn)')?.prompt || sessionId;
  return {
    id: `gemini-cli:${sessionId}`,
    rawId: sessionId,
    provider: 'gemini-cli',
    project: projectHash || 'gemini-cli',
    title: firstPrompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

function parseJsonlLines(text) {
  const items = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      items.push(JSON.parse(line));
    } catch {
      // ignore malformed line
    }
  }
  return items;
}

function extractTextContent(content) {
  if (!content) return '';
  if (typeof content === 'string') return content.replace(/\s+/g, ' ').trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

function inferProjectHash(filePath) {
  const parts = filePath.split(/[\\/]/);
  const chatsIdx = parts.lastIndexOf('chats');
  if (chatsIdx > 0 && parts[chatsIdx - 1]) {
    return `project-${parts[chatsIdx - 1].slice(0, 10)}`;
  }
  return 'gemini-cli';
}

export function discoverGeminiCliFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths) {
    if (!root || !fs.existsSync(root)) continue;
    let projectDirs;
    try {
      projectDirs = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dir of projectDirs) {
      if (!dir.isDirectory()) continue;
      const chatsDir = path.join(root, dir.name, 'chats');
      if (!fs.existsSync(chatsDir)) continue;
      try {
        for (const file of fs.readdirSync(chatsDir)) {
          if (file.endsWith('.json') || file.endsWith('.jsonl')) {
            results.push(path.join(chatsDir, file));
          }
        }
      } catch {
        continue;
      }
    }
  }
  return results;
}
