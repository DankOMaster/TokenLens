import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse Claude Code JSONL transcripts under ~/.claude/projects.
 * Deduplicates multi-block assistant lines sharing the same message.id to avoid 2x-3x double counting.
 */
export function parseClaudeCodeTranscript(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const fallbackId = path.basename(filePath, '.jsonl');
  let project = decodeClaudeProject(filePath);
  let sessionId = fallbackId;
  let currentPrompt = '';

  const turns = [];
  const messageIndex = new Map();
  let lastTurnPrompt = null;

  for (const line of lines) {
    if (!line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (obj.sessionId && sessionId === fallbackId) {
      sessionId = String(obj.sessionId);
    }
    if (obj.cwd && typeof obj.cwd === 'string') {
      const base = path.basename(obj.cwd.replace(/[\\/]+$/, ''));
      if (base) project = base;
    }

    if (obj.type === 'user' && obj.message) {
      const content = obj.message.content;
      if (typeof content === 'string') {
        const cleaned = content.replace(/\s+/g, ' ').trim();
        if (cleaned) currentPrompt = cleaned.slice(0, 220);
      } else if (Array.isArray(content)) {
        let toolBytes = 0;
        const textParts = [];
        for (const block of content) {
          if (block?.type === 'tool_result') {
            const payload = typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? '');
            toolBytes += Buffer.byteLength(payload, 'utf8');
          } else if (block?.type === 'text' && block.text) {
            textParts.push(block.text);
          }
        }
        if (toolBytes > 0 && turns.length > 0) {
          turns[turns.length - 1].toolOutputBytes += toolBytes;
        }
        const joined = textParts.join(' ').replace(/\s+/g, ' ').trim();
        if (joined) currentPrompt = joined.slice(0, 220);
      }
      continue;
    }

    if (obj.type === 'assistant' && obj.message?.usage) {
      const msg = obj.message;
      const msgId = msg.id || `${obj.uuid || turns.length}`;
      const usage = msg.usage;
      const blocks = Array.isArray(msg.content) ? msg.content : [];

      const toolCalls = [];
      let thinkingChars = 0;
      for (const block of blocks) {
        if (block?.type === 'tool_use') {
          const inp = block.input || {};
          const target = String(inp.file_path || inp.path || inp.command || inp.pattern || '').slice(0, 140);
          toolCalls.push({ name: String(block.name || 'tool'), target });
        } else if (block?.type === 'thinking' && typeof block.thinking === 'string') {
          thinkingChars += block.thinking.length;
        }
      }

      const inputTokens = Math.max(0, Number(usage.input_tokens) || 0);
      const cacheReadTokens = Math.max(0, Number(usage.cache_read_input_tokens) || 0);
      const cacheWriteTokens = Math.max(0, Number(usage.cache_creation_input_tokens) || 0);
      const outputTokens = Math.max(0, Number(usage.output_tokens) || 0);

      if (messageIndex.has(msgId)) {
        // Same API response split across multiple JSONL rows: merge tools/thinking and take max usage (final streaming snapshot), NEVER double-count.
        const existing = turns[messageIndex.get(msgId)];
        if (toolCalls.length > 0) existing.toolCalls.push(...toolCalls);
        existing.inputTokens = Math.max(existing.inputTokens, inputTokens);
        existing.cacheReadTokens = Math.max(existing.cacheReadTokens, cacheReadTokens);
        existing.cacheWriteTokens = Math.max(existing.cacheWriteTokens, cacheWriteTokens);
        existing.outputTokens = Math.max(existing.outputTokens, outputTokens);
        existing.contextTokens = existing.inputTokens + existing.cacheReadTokens + existing.cacheWriteTokens;
        if (thinkingChars > 0) {
          const est = Math.min(Math.round(existing.outputTokens * 0.85), Math.ceil(thinkingChars / 4));
          existing.thinkingTokens = Math.max(existing.thinkingTokens, est);
        }
        continue;
      }

      if (inputTokens === 0 && cacheReadTokens === 0 && cacheWriteTokens === 0 && outputTokens === 0) {
        continue;
      }

      const thinkingTokens =
        thinkingChars > 0 ? Math.min(Math.round(outputTokens * 0.85), Math.ceil(thinkingChars / 4)) : 0;

      const isUserTurn = turns.length === 0 || (Boolean(currentPrompt) && currentPrompt !== lastTurnPrompt);
      lastTurnPrompt = currentPrompt;

      const turn = {
        id: `${sessionId}:${msgId}`,
        sessionId,
        provider: 'claude-code',
        timestamp: obj.timestamp || new Date().toISOString(),
        model: String(msg.model || 'claude-sonnet-4'),
        prompt: currentPrompt || '(claude-code turn)',
        inputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        outputTokens,
        thinkingTokens,
        contextTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
        toolCalls,
        toolOutputBytes: 0,
        isUserTurn,
      };

      messageIndex.set(msgId, turns.length);
      turns.push(turn);
    }
  }

  if (turns.length === 0) return null;

  const firstPrompt = turns.find((t) => t.prompt && t.prompt !== '(claude-code turn)')?.prompt || sessionId;
  return {
    id: `claude-code:${sessionId}`,
    rawId: sessionId,
    provider: 'claude-code',
    project,
    title: firstPrompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

function decodeClaudeProject(filePath) {
  const parent = path.basename(path.dirname(filePath));
  if (!parent || parent === 'projects') return 'claude-project';
  // Preserve hyphenated repo names after common root markers like -projects-, -repos-, -code-, -dev-
  const marker = parent.match(/(?:^|-)(?:projects|repos|workspace|workspaces|code|dev|work|git)-(.+)$/i);
  if (marker && marker[1]) return marker[1];
  const segments = parent.split('-').filter(Boolean);
  return segments.slice(-2).join('-') || parent;
}

export function discoverClaudeCodeFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths) {
    walkJsonl(root, results, 3);
  }
  return results;
}

function walkJsonl(dir, out, depth) {
  if (!dir || depth < 0 || !fs.existsSync(dir)) return;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJsonl(full, out, depth - 1);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      out.push(full);
    }
  }
}
