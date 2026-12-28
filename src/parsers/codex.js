import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse OpenAI Codex CLI session rollouts under ~/.codex/sessions.
 * Uses `last_token_usage` deltas and deduplicates repeated `total_token_usage` watermarks.
 */
export function parseCodexSession(filePath, contentOverride = null) {
  const raw = contentOverride ?? fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const sessionId = path.basename(filePath, '.jsonl');
  let currentModel = 'gpt-5-codex';
  let currentPrompt = '';
  let project = 'codex-session';
  let pendingTools = [];
  let pendingToolBytes = 0;
  let lastTotalSignature = '';

  const turns = [];
  let lastTurnPrompt = null;

  for (const line of lines) {
    if (!line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (obj.type === 'session_meta' && obj.payload) {
      if (obj.payload.cwd) {
        project = path.basename(String(obj.payload.cwd)) || project;
      }
      if (obj.payload.model) currentModel = String(obj.payload.model);
      continue;
    }

    if (obj.type === 'turn_context' && obj.payload) {
      if (obj.payload.model) currentModel = String(obj.payload.model);
      if (obj.payload.cwd) project = path.basename(String(obj.payload.cwd)) || project;
      continue;
    }

    if (obj.type === 'response_item' && obj.payload) {
      const p = obj.payload;
      if (p.type === 'message' && p.role === 'user') {
        const text = extractCodexText(p.content);
        if (text) currentPrompt = text.slice(0, 220);
      } else if (p.type === 'function_call' || p.type === 'custom_tool_call') {
        let target = '';
        try {
          const parsedArgs = typeof p.arguments === 'string' ? JSON.parse(p.arguments) : p.arguments;
          target = String(parsedArgs?.cmd || parsedArgs?.command || parsedArgs?.path || parsedArgs?.file || '').slice(0, 140);
        } catch {
          target = String(p.arguments || '').slice(0, 100);
        }
        pendingTools.push({ name: String(p.name || 'tool'), target });
      } else if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        const outStr = typeof p.output === 'string' ? p.output : JSON.stringify(p.output ?? '');
        pendingToolBytes += Buffer.byteLength(outStr, 'utf8');
      }
      continue;
    }

    if (obj.type === 'event_msg' && obj.payload) {
      const p = obj.payload;
      if (p.type === 'user_message' && p.message) {
        currentPrompt = String(p.message).replace(/\s+/g, ' ').trim().slice(0, 220);
        continue;
      }

      if (p.type === 'token_count' && p.info) {
        const total = p.info.total_token_usage;
        const delta = p.info.last_token_usage;
        if (!delta) continue;

        // Deduplicate identical re-emitted watermarks
        if (total) {
          const sig = `${total.input_tokens}:${total.cached_input_tokens}:${total.output_tokens}:${total.total_tokens}`;
          if (sig === lastTotalSignature) continue;
          lastTotalSignature = sig;
        }

        const rawInput = Math.max(0, Number(delta.input_tokens) || 0);
        const cached = Math.max(0, Number(delta.cached_input_tokens) || 0);
        const freshInput = Math.max(0, rawInput - cached);
        const output = Math.max(0, Number(delta.output_tokens) || 0);
        const reasoning = Math.max(0, Number(delta.reasoning_output_tokens) || 0);

        if (freshInput === 0 && cached === 0 && output === 0) continue;

        const isUserTurn = turns.length === 0 || (Boolean(currentPrompt) && currentPrompt !== lastTurnPrompt);
        lastTurnPrompt = currentPrompt;

        turns.push({
          id: `${sessionId}:${turns.length}`,
          sessionId,
          provider: 'codex',
          timestamp: obj.timestamp || new Date().toISOString(),
          model: currentModel,
          prompt: currentPrompt || '(codex turn)',
          inputTokens: freshInput,
          cacheReadTokens: cached,
          cacheWriteTokens: 0,
          outputTokens: output,
          thinkingTokens: reasoning,
          contextTokens: freshInput + cached,
          toolCalls: pendingTools,
          toolOutputBytes: pendingToolBytes,
          isUserTurn,
        });

        pendingTools = [];
        pendingToolBytes = 0;
      }
    }
  }

  if (turns.length === 0) return null;

  const firstPrompt = turns.find((t) => t.prompt && t.prompt !== '(codex turn)')?.prompt || sessionId;
  return {
    id: `codex:${sessionId}`,
    rawId: sessionId,
    provider: 'codex',
    project,
    title: firstPrompt.slice(0, 96),
    filePath,
    startedAt: turns[0].timestamp,
    updatedAt: turns[turns.length - 1].timestamp,
    turns,
  };
}

function extractCodexText(content) {
  if (!content) return '';
  if (typeof content === 'string') return content.replace(/\s+/g, ' ').trim();
  if (Array.isArray(content)) {
    return content
      .map((item) => item?.text || item?.input_text || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

export function discoverCodexFiles(rootPaths) {
  const results = [];
  for (const root of rootPaths) {
    walkCodex(root, results, 5);
  }
  return results;
}

function walkCodex(dir, out, depth) {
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
      walkCodex(full, out, depth - 1);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      out.push(full);
    }
  }
}
