import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAntigravityTranscript,
  parseGeminiCliSession,
  parseClaudeCodeTranscript,
  parseCodexSession,
  parseClineTask,
  parseOpenCodeSession,
  parseAiderHistory,
  parseCursorSession,
  parseCustomJsonlFile,
  scanAllSessions,
  clearParseCache,
  analyzeUsage,
  simulateOptimization,
  aggregateByPeriod,
  computeRollingBlocks,
  createDemoSessions,
  injectSimulatedTurn,
  resolveModelPricing,
  getDefaultConfig,
  getAppConfigBase,
  generateFixArtifacts,
  renderLiveTuiFrame,
  sanitizePath,
  redactSensitiveText,
  sanitizePayload,
  renderCsvReport,
  renderAuditReport,
  renderShareCard,
  renderPeriodTable,
  renderPeriodCsv,
  renderSessionsTable,
  renderBlocksReport,
  renderStatusLine,
  handleMcpRequest,
  parseDateFilter,
  loadConfig,
} from '../src/index.js';
import { createTokenLensServer } from '../src/server.js';
import { listenWithFallback, parseArgs } from '../src/cli.js';
import { renderTerminalSummary, renderMarkdownSummary, buildStaticHtmlReport } from '../src/report.js';

test('parseAntigravityTranscript extracts real token fields, thinking, tool calls, and truncated bytes', () => {
  const sample = [
    JSON.stringify({
      step_index: 0,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      created_at: '2026-12-27T18:00:00Z',
      content: '<USER_REQUEST>\nRefactor checkout webhooks\n</USER_REQUEST>',
    }),
    JSON.stringify({
      step_index: 1,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-27T18:00:02Z',
      model: 'gemini-4-neon-high',
      input_tokens: 21334,
      cache_read_tokens: 0,
      output_tokens: 897,
      thinking: 'A'.repeat(1600),
      tool_calls: [{ name: 'read_file', args: { Path: 'src/payments/webhook.ts' } }],
    }),
    JSON.stringify({
      step_index: 2,
      source: 'MODEL',
      type: 'GENERIC',
      created_at: '2026-12-27T18:00:03Z',
      content: 'file contents <truncated 12000 bytes>',
    }),
    JSON.stringify({
      step_index: 3,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-27T18:00:12Z',
      model: 'gemini-4-neon-high',
      input_tokens: 5687,
      cache_read_tokens: 21335,
      output_tokens: 555,
      tool_calls: [{ name: 'edit_file', args: { Path: 'src/payments/webhook.ts' } }],
    }),
  ].join('\n');

  const session = parseAntigravityTranscript('/home/u/.gemini/antigravity/brain/conv-123/.system_generated/logs/transcript.jsonl', sample);
  assert.ok(session);
  assert.equal(session.provider, 'antigravity');
  assert.equal(session.rawId, 'conv-123');
  assert.equal(session.turns.length, 2);
  assert.equal(session.turns[0].prompt, 'Refactor checkout webhooks');
  assert.equal(session.turns[0].inputTokens, 21334);
  assert.ok(session.turns[0].toolOutputBytes > 12000);
  assert.equal(session.turns[1].cacheReadTokens, 21335);
});

test('parseClaudeCodeTranscript deduplicates multi-block assistant lines by message.id', () => {
  const sample = [
    JSON.stringify({
      type: 'user',
      sessionId: 'cc-session-1',
      timestamp: '2026-12-27T18:10:00Z',
      message: { content: 'Fix JWT role check' },
    }),
    JSON.stringify({
      type: 'assistant',
      sessionId: 'cc-session-1',
      timestamp: '2026-12-27T18:10:02Z',
      message: {
        id: 'msg_01ABC',
        model: 'claude-sonnet-4-6-20260217',
        content: [{ type: 'thinking', thinking: 'Let me inspect jwt.ts...' }],
        usage: { input_tokens: 1200, cache_read_input_tokens: 45000, cache_creation_input_tokens: 800, output_tokens: 410 },
      },
    }),
    JSON.stringify({
      type: 'assistant',
      sessionId: 'cc-session-1',
      timestamp: '2026-12-27T18:10:02Z',
      message: {
        id: 'msg_01ABC',
        model: 'claude-sonnet-4-6-20260217',
        content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'src/jwt.ts' } }],
        usage: { input_tokens: 1200, cache_read_input_tokens: 45000, cache_creation_input_tokens: 800, output_tokens: 410 },
      },
    }),
  ].join('\n');

  const session = parseClaudeCodeTranscript('/home/u/.claude/projects/my-app/cc-session-1.jsonl', sample);
  assert.ok(session);
  assert.equal(session.turns.length, 1, 'split rows for same message.id must be deduplicated');
  assert.equal(session.turns[0].inputTokens, 1200);
  assert.equal(session.turns[0].cacheReadTokens, 45000);
  assert.equal(session.turns[0].toolCalls.length, 1);
  assert.equal(session.turns[0].toolCalls[0].name, 'Read');
});

test('parseCodexSession uses last_token_usage deltas and deduplicates repeated total_token_usage watermarks', () => {
  const sample = [
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-5-codex', cwd: '/repo/analytics' } }),
    JSON.stringify({ type: 'event_msg', payload: { type: 'user_message', message: 'Tune SQL indexes' } }),
    JSON.stringify({
      timestamp: '2026-12-27T18:15:00Z',
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 15000, cached_input_tokens: 12000, output_tokens: 500, total_tokens: 15500 },
          last_token_usage: { input_tokens: 15000, cached_input_tokens: 12000, output_tokens: 500, reasoning_output_tokens: 120, total_tokens: 15500 },
        },
      },
    }),
    // Duplicate watermark should be skipped
    JSON.stringify({
      timestamp: '2026-12-27T18:15:01Z',
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 15000, cached_input_tokens: 12000, output_tokens: 500, total_tokens: 15500 },
          last_token_usage: { input_tokens: 15000, cached_input_tokens: 12000, output_tokens: 500, reasoning_output_tokens: 120, total_tokens: 15500 },
        },
      },
    }),
  ].join('\n');

  const session = parseCodexSession('/home/u/.codex/sessions/2026/codex-1.jsonl', sample);
  assert.ok(session);
  assert.equal(session.turns.length, 1);
  assert.equal(session.turns[0].inputTokens, 3000, 'cached_input_tokens subtracted from input_tokens');
  assert.equal(session.turns[0].cacheReadTokens, 12000);
  assert.equal(session.turns[0].thinkingTokens, 120);
  assert.equal(session.project, 'analytics');
});

test('parseGeminiCliSession parses JSON chat files and avoids double-counting cached tokens', () => {
  const sample = JSON.stringify({
    sessionId: 'gcli-99',
    messages: [
      { type: 'user', content: 'Migrate Express routes' },
      {
        type: 'gemini',
        model: 'gemini-2.5-pro',
        timestamp: '2026-12-27T18:20:00Z',
        tokens: { input: 23500, cached: 14000, output: 720, thoughts: 450 },
        toolCalls: [{ name: 'write_file', args: { path: 'src/routes.ts' }, result: 'ok' }],
      },
    ],
  });

  const session = parseGeminiCliSession('/home/u/.gemini/tmp/hash1234/chats/session-1.json', sample);
  assert.ok(session);
  assert.equal(session.provider, 'gemini-cli');
  assert.equal(session.turns.length, 1);
  assert.equal(session.turns[0].inputTokens, 9500, 'cached tokens subtracted when input includes cached');
  assert.equal(session.turns[0].cacheReadTokens, 14000);
  assert.equal(session.turns[0].contextTokens, 23500);
  assert.equal(session.turns[0].thinkingTokens, 450);
});

test('parseClaudeCodeTranscript preserves hyphenated repo names from cwd', () => {
  const sample = JSON.stringify({
    type: 'assistant',
    sessionId: 'cc-hyphen',
    cwd: '/Users/alice/code/my-cool-saas',
    timestamp: '2026-12-27T18:10:02Z',
    message: {
      id: 'msg_02XYZ',
      model: 'claude-sonnet-4',
      content: [{ type: 'text', text: 'Done' }],
      usage: { input_tokens: 800, cache_read_input_tokens: 9000, output_tokens: 120 },
    },
  });
  const session = parseClaudeCodeTranscript('/home/u/.claude/projects/-Users-alice-code-my-cool-saas/cc-hyphen.jsonl', sample);
  assert.ok(session);
  assert.equal(session.project, 'my-cool-saas');
});

test('new native parsers handle Cline, OpenCode, Aider, and Cursor transcripts', () => {
  const clineJson = JSON.stringify([
    { say: 'task', text: 'Add rate limiting', ts: 1766850000000 },
    { say: 'api_req_started', ts: 1766850005000, text: JSON.stringify({ tokensIn: 4500, tokensOut: 620, cacheReads: 12000, model: 'claude-sonnet-4' }) },
  ]);
  const cline = parseClineTask('/storage/tasks/task-42/ui_messages.json', clineJson);
  assert.ok(cline);
  assert.equal(cline.provider, 'cline');
  assert.equal(cline.turns[0].cacheReadTokens, 12000);

  const ocJson = JSON.stringify({
    id: 'm1',
    role: 'assistant',
    modelID: 'claude-sonnet-4',
    summary: { title: 'Fix API retry' },
    tokens: { input: 3200, output: 410, reasoning: 150, cache: { read: 18000, write: 500 } },
  });
  const oc = parseOpenCodeSession('/storage/message/sess-1.json', ocJson);
  assert.ok(oc);
  assert.equal(oc.provider, 'opencode');
  assert.equal(oc.turns[0].cacheReadTokens, 18000);

  const aiderMd = [
    '# aider chat started at 2026-12-27 12:00:00',
    'Main model: anthropic/claude-sonnet-4',
    '#### Add CSV export',
    '> Tokens: 12k sent, 8k cache hit, 1.2k received. Cost: $0.04 message',
  ].join('\n');
  const aider = parseAiderHistory('/repos/billing/.aider.chat.history.md', aiderMd);
  assert.ok(aider);
  assert.equal(aider.provider, 'aider');
  assert.equal(aider.turns[0].inputTokens, 4000);
  assert.equal(aider.turns[0].cacheReadTokens, 8000);

  const cursorJsonl = JSON.stringify({
    timestamp: '2026-12-27T18:00:00Z',
    model: 'claude-sonnet-4',
    prompt: 'Refactor hooks',
    usage: { inputTokens: 5100, cacheReadTokens: 21000, outputTokens: 640 },
  });
  const cursor = parseCursorSession('/home/u/.cursor/sessions/cur-1.jsonl', cursorJsonl);
  assert.ok(cursor);
  assert.equal(cursor.provider, 'cursor');
  assert.equal(cursor.turns[0].inputTokens, 5100);
});

test('renderCsvReport, handleMcpRequest, parseArgs --port 0, listenWithFallback, and mtime cache work cleanly', async () => {
  const sessions = createDemoSessions();
  const analysis = analyzeUsage(sessions);

  // Per-provider diagnostics populated
  assert.ok(analysis.diagnostics[0].byProvider && Object.keys(analysis.diagnostics[0].byProvider).length > 0);

  // CSV export
  const csv = renderCsvReport(analysis);
  assert.ok(csv.startsWith('Provider,Project,PrimaryModel,'));
  assert.equal(csv.trim().split('\n').length, sessions.length + 1);

  // MCP JSON-RPC protocol (v2 with 7 tools + ping)
  const initReply = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, getDefaultConfig());
  assert.equal(initReply.result.serverInfo.name, 'tokenlens');
  const pingReply = handleMcpRequest({ jsonrpc: '2.0', id: 'p1', method: 'ping' }, getDefaultConfig());
  assert.deepEqual(pingReply.result, {});
  const toolsReply = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, getDefaultConfig());
  assert.equal(toolsReply.result.tools.length, 7);
  const sumReply = handleMcpRequest({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'tokenlens_summary', arguments: { demo: true } } }, getDefaultConfig());
  const sumJson = JSON.parse(sumReply.result.content[0].text);
  assert.equal(sumJson.sessions, 5);
  assert.ok(sumJson.active5hBlock);
  const checkReply = handleMcpRequest({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'tokenlens_check_session', arguments: { demo: true } } }, getDefaultConfig());
  assert.ok(JSON.parse(checkReply.result.content[0].text).advice);
  const blocksReply = handleMcpRequest({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'tokenlens_blocks', arguments: { demo: true } } }, getDefaultConfig());
  assert.ok(JSON.parse(blocksReply.result.content[0].text).activeBlock);
  const dailyReply = handleMcpRequest({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'tokenlens_daily', arguments: { demo: true, granularity: 'daily' } } }, getDefaultConfig());
  assert.ok(JSON.parse(dailyReply.result.content[0].text).periods.length >= 1);
  const sessReply = handleMcpRequest({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'tokenlens_sessions', arguments: { demo: true, sort: 'context', limit: 3 } } }, getDefaultConfig());
  assert.equal(JSON.parse(sessReply.result.content[0].text).sessions.length, 3);

  // CLI --port 0 honored
  assert.equal(parseArgs(['node', 'tokenlens', 'ui', '--port', '0']).flags.port, 0);

  // EADDRINUSE auto-port fallback
  const s1 = createTokenLensServer({ config: getDefaultConfig(), demo: true });
  const s2 = createTokenLensServer({ config: getDefaultConfig(), demo: true });
  try {
    const p1 = await listenWithFallback(s1, 0, '127.0.0.1');
    const p2 = await listenWithFallback(s2, p1, '127.0.0.1');
    assert.notEqual(p1, p2, 'second server should auto-increment past busy port');
  } finally {
    await new Promise((r) => s1.close(r));
    await new Promise((r) => s2.close(r));
  }

  // mtime parse cache skips unchanged files cleanly
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenlens-cache-'));
  try {
    const cursorFile = path.join(tmpDir, 's1.jsonl');
    fs.writeFileSync(cursorFile, JSON.stringify({ model: 'gpt-5-mini', prompt: 'Hi', usage: { inputTokens: 1000, outputTokens: 100 } }));
    const cfg = { providers: { cursor: { enabled: true, paths: [tmpDir] } }, customSources: [] };
    clearParseCache();
    const first = scanAllSessions(cfg, { providers: ['cursor'] });
    const second = scanAllSessions(cfg, { providers: ['cursor'] });
    assert.equal(first.sessions.length, 1);
    assert.equal(second.sessions.length, 1);
    assert.strictEqual(first.sessions[0], second.sessions[0], 'second scan returns cached session instance');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseCustomJsonlFile maps dot-path fields cleanly', () => {
  const sample = JSON.stringify({
    ts: '2026-12-27T18:30:00Z',
    engine: 'gemini-2.5-flash',
    meta: { prompt: 'Summarize diff' },
    usage: { in: 4200, cached: 12000, out: 310 },
  });

  const session = parseCustomJsonlFile(
    '/tmp/custom.jsonl',
    {
      id: 'my-agent',
      name: 'My Agent',
      fields: {
        timestamp: 'ts',
        model: 'engine',
        prompt: 'meta.prompt',
        inputTokens: 'usage.in',
        cacheReadTokens: 'usage.cached',
        outputTokens: 'usage.out',
      },
    },
    sample,
  );
  assert.ok(session);
  assert.equal(session.provider, 'my-agent');
  assert.equal(session.turns[0].inputTokens, 4200);
  assert.equal(session.turns[0].cacheReadTokens, 12000);
});

test('analyzeUsage detects TL001-TL007 diagnostics and simulateOptimization estimates concrete savings', () => {
  const sessions = createDemoSessions();
  const analysis = analyzeUsage(sessions);

  assert.equal(analysis.totals.sessions, 5);
  assert.ok(analysis.totals.turns >= 20);
  assert.ok(analysis.efficiency.score >= 15 && analysis.efficiency.score <= 100);
  assert.ok(analysis.diagnostics.length >= 5, 'demo dataset should trigger multiple waste rules');

  const codes = new Set(analysis.diagnostics.map((d) => d.code));
  assert.ok(codes.has('TL001'), 'should detect context snowballing');
  assert.ok(codes.has('TL002'), 'should detect cold cache spikes');
  assert.ok(codes.has('TL003'), 'should detect flagship model overkill');
  assert.ok(codes.has('TL004'), 'should detect tool-output bloat');

  const sim = simulateOptimization(analysis, {
    compactAt: 50_000,
    routeSimpleTurns: true,
    trimToolOutputs: true,
    cacheBoostPct: 20,
  });
  assert.ok(sim.savedTokens > 0);
  assert.ok(sim.savedUsd > 0);
  assert.ok(sim.quotaMultiplier > 1);

  // Live simulation appends turn
  const added = injectSimulatedTurn(sessions, 'snowball');
  assert.ok(added);
  const updated = analyzeUsage(sessions);
  assert.equal(updated.totals.turns, analysis.totals.turns + 1);

  // Terminal and markdown formatters run cleanly
  assert.ok(renderTerminalSummary(analysis, 'demo').includes('TokenLens'));
  assert.ok(renderMarkdownSummary(analysis).includes('# TokenLens Usage Report'));

  // Fix generator & live TUI frame
  const fixes = generateFixArtifacts(analysis);
  assert.ok(fixes.agentRulesMarkdown.includes('TL001'));
  assert.ok(fixes.ignoreFileText.includes('node_modules/'));
  const tuiFrame = renderLiveTuiFrame(analysis, 'demo');
  assert.ok(tuiFrame.includes('TokenLens Live Monitor'));
});

test('resolveModelPricing maps Antigravity, Gemini, Claude, and Codex model families', () => {
  assert.equal(resolveModelPricing('gemini-4-neon-high').tier, 'flagship');
  assert.equal(resolveModelPricing('gemini-4-hydrogen').tier, 'fast');
  assert.equal(resolveModelPricing('claude-opus-4-6-20260301').tier, 'flagship');
  assert.equal(resolveModelPricing('gpt-5.3-codex').provider, 'codex');
});

test('privacy helpers scrub OS home directories, emails, API keys, and prompt text when redacting', () => {
  assert.equal(sanitizePath('C:\\Users\\Alice\\.gemini\\antigravity\\brain'), '~/.gemini/antigravity/brain');
  assert.equal(sanitizePath('/Users/alice/.claude/projects'), '~/.claude/projects');
  assert.equal(sanitizePath('/home/bob/.codex/sessions'), '~/.codex/sessions');

  const scrubbed = redactSensitiveText('Contact alice@example.com with key sk-1234567890abcdef and C:\\Users\\Alice\\secret');
  assert.ok(!scrubbed.includes('alice@example.com'));
  assert.ok(!scrubbed.includes('sk-1234567890abcdef'));
  assert.ok(!scrubbed.includes('Alice'));

  const sessions = createDemoSessions();
  const analysis = analyzeUsage(sessions);
  const redacted = sanitizePayload({ sources: [{ id: 'antigravity', paths: ['C:\\Users\\Alice\\.gemini'] }], analysis }, { redactPrompts: true });
  assert.equal(redacted.sources[0].paths[0], '~/.gemini');
  assert.ok(redacted.analysis.recentTurns[0].prompt.startsWith('Redacted prompt #'));
  assert.ok(redacted.analysis.sessions[0].project.startsWith('project-'));
});

test('resolveModelPricing maps 2025-2026 Antigravity, Gemini, Claude, Codex, and OpenCode models accurately', () => {
  assert.equal(resolveModelPricing('claude-opus-4-6-20260217').inputPer1M, 5.0);
  assert.equal(resolveModelPricing('claude-opus-4-6-20260217').outputPer1M, 25.0);
  assert.equal(resolveModelPricing('claude-opus-4-5').inputPer1M, 5.0);
  assert.equal(resolveModelPricing('claude-opus-4').inputPer1M, 15.0);
  assert.equal(resolveModelPricing('anthropic/claude-sonnet-4-6').inputPer1M, 3.0);
  assert.equal(resolveModelPricing('gemini-3.1-pro').inputPer1M, 2.0);
  assert.equal(resolveModelPricing('gemini-3-flash').inputPer1M, 0.5);
  assert.equal(resolveModelPricing('gpt-5.3-codex').inputPer1M, 1.75);
  assert.equal(resolveModelPricing('gpt-4.1').inputPer1M, 2.0);
  assert.equal(resolveModelPricing('openrouter/deepseek/deepseek-r1').inputPer1M, 0.55);
  assert.equal(resolveModelPricing('qwen3-coder').inputPer1M, 0.3);
  assert.equal(resolveModelPricing('grok-code-fast').inputPer1M, 0.2);

  // Cross-platform OS app config paths (Linux uses XDG ~/.config, not macOS Library)
  assert.equal(getAppConfigBase('linux', {}, '/home/dev'), path.join('/home/dev', '.config'));
  assert.equal(getAppConfigBase('linux', { XDG_CONFIG_HOME: '/custom/cfg' }, '/home/dev'), '/custom/cfg');
  assert.equal(getAppConfigBase('darwin', {}, '/Users/dev'), path.join('/Users/dev', 'Library', 'Application Support'));
  assert.equal(getAppConfigBase('win32', { APPDATA: 'C:\\Users\\dev\\AppData\\Roaming' }, 'C:\\Users\\dev'), 'C:\\Users\\dev\\AppData\\Roaming');

  // Smart cross-tool ignore targets
  const claudeOnly = generateFixArtifacts({ providers: [{ id: 'claude-code' }], diagnostics: [] });
  assert.deepEqual(claudeOnly.recommendedIgnoreFiles, ['.claudeignore']);
  const cursorOnly = generateFixArtifacts({ providers: [{ id: 'cursor' }], diagnostics: [] });
  assert.deepEqual(cursorOnly.recommendedIgnoreFiles, ['.cursorignore']);
});

test('daily/weekly/monthly aggregation, sessions table, 5h rolling blocks, and statusline work cleanly', () => {
  const fixedNow = Date.parse('2026-12-27T21:00:00Z');
  const sessions = createDemoSessions(fixedNow);
  const analysis = analyzeUsage(sessions, { nowMs: fixedNow });

  // Daily / weekly / monthly
  const daily = aggregateByPeriod(analysis, { granularity: 'daily' });
  assert.ok(daily.length >= 1);
  assert.equal(
    daily.reduce((sum, r) => sum + r.turns, 0),
    analysis.totals.turns,
  );
  const dailyText = renderPeriodTable(daily, { granularity: 'daily', breakdown: true, modeLabel: 'demo' });
  assert.ok(dailyText.includes('TOTAL'));
  assert.ok(dailyText.includes('Antigravity'));
  const dailyCsv = renderPeriodCsv(daily);
  assert.ok(dailyCsv.startsWith('Period,Sessions,Turns,'));

  const weekly = aggregateByPeriod(analysis, { granularity: 'weekly' });
  const monthly = aggregateByPeriod(analysis, { granularity: 'monthly' });
  assert.ok(weekly.length >= 1);
  assert.ok(monthly.length >= 1);

  // Date range filter excludes out-of-range dates
  const emptyFiltered = aggregateByPeriod(analysis, { granularity: 'daily', since: '2099-01-01' });
  assert.equal(emptyFiltered.length, 0);

  // Sessions table
  const sessText = renderSessionsTable(analysis, { sort: 'context', limit: 3, modeLabel: 'demo' });
  assert.ok(sessText.includes('Showing 3 of'));
  assert.ok(sessText.includes('!'));

  // 5h rolling blocks & live burn rate
  const blockInfo = computeRollingBlocks(analysis, { windowHours: 5, nowMs: fixedNow });
  assert.ok(blockInfo.activeBlock, 'recent demo turns should fall inside an active 5h block');
  assert.ok(blockInfo.activeBlock.tokensPerMinute > 0);
  assert.ok(blockInfo.activeBlock.remainingMinutes > 0);
  const blocksText = renderBlocksReport(blockInfo, analysis, { modeLabel: 'demo' });
  assert.ok(blocksText.includes('ACTIVE WINDOW'));
  assert.ok(blocksText.includes('Burn Rate'));

  // Single-line statusline
  const sl = renderStatusLine(analysis, blockInfo);
  assert.ok(!sl.includes('\n'), 'statusline must be a single line');
  assert.ok(sl.includes('TokenLens 5h:'));
  assert.ok(sl.includes('/compact'));

  // CLI argument parsing for new flags
  const parsed = parseArgs([
    'node',
    'tokenlens',
    'daily',
    '--since',
    '2026-12-01',
    '--until',
    '2026-12-31',
    '--breakdown',
    '--limit',
    '10',
    '--sort',
    'cost',
    '--live',
  ]);
  assert.equal(parsed.command, 'daily');
  assert.equal(parsed.flags.since, '2026-12-01');
  assert.equal(parsed.flags.until, '2026-12-31');
  assert.equal(parsed.flags.breakdown, true);
  assert.equal(parsed.flags.limit, 10);
  assert.equal(parsed.flags.sort, 'cost');
  assert.equal(parsed.flags.live, true);
});

test('renderShareCard produces privacy-safe box and markdown scorecards', () => {
  const sessions = createDemoSessions();
  sessions[0].project = 'super-secret-client-repo';
  sessions[0].turns[0].prompt = 'TOP_SECRET_PROMPT_DO_NOT_LEAK';
  const analysis = analyzeUsage(sessions);

  const box = renderShareCard(analysis);
  assert.ok(box.includes('TokenLens Scorecard'));
  assert.ok(box.includes('npx @dankomaster/tokenlens share'));
  assert.ok(!box.includes('super-secret-client-repo'));
  assert.ok(!box.includes('TOP_SECRET_PROMPT_DO_NOT_LEAK'));

  const md = renderShareCard(analysis, { markdown: true });
  assert.ok(md.includes('### TokenLens Scorecard'));
  assert.ok(md.includes('npx @dankomaster/tokenlens share'));
  assert.ok(!md.includes('super-secret-client-repo'));
  assert.ok(!md.includes('TOP_SECRET_PROMPT_DO_NOT_LEAK'));
});

test('buildStaticHtmlReport preserves $$ template literals and escapes script tags safely', () => {
  const sessions = createDemoSessions();
  sessions[0].turns[0].prompt = 'Check $& and </script> and $$100 formatting';
  const analysis = analyzeUsage(sessions);
  const html = buildStaticHtmlReport(
    sanitizePayload({
      mode: 'demo',
      sources: [{ id: 'antigravity', paths: ['C:\\Users\\Alice\\.gemini'] }],
      analysis,
    }),
  );

  assert.ok(html.includes('return `$${v.toFixed(2)}`;'), 'must preserve $$ in fmtUsd without String.replace corruption');
  assert.ok(!html.includes('C:\\Users\\Alice'), 'must not leak OS home paths into exported HTML');
  assert.ok(!html.includes('</script> and $$100'), 'must escape closing script tags inside embedded JSON');
});

test('HTTP server serves snapshot, health, and live simulation endpoints', async () => {
  const server = createTokenLensServer({ config: getDefaultConfig(), demo: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, 'demo');

    // Cross-origin POST must be rejected (localhost CSRF protection)
    const csrfRes = await fetch(`http://127.0.0.1:${port}/api/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ mode: 'live' }),
    });
    assert.equal(csrfRes.status, 403);

    // DNS rebinding Host header must be rejected
    const httpMod = await import('node:http');
    const rebindStatus = await new Promise((resolve, reject) => {
      const req = httpMod.request(
        { host: '127.0.0.1', port, path: '/api/snapshot', headers: { Host: 'evil.example:4318' } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(rebindStatus, 403);

    // Path traversal outside ui/ must be rejected
    const travRes = await fetch(`http://127.0.0.1:${port}/..%2Fpackage.json`);
    assert.equal(travRes.status, 404);

    const snapRes = await fetch(`http://127.0.0.1:${port}/api/snapshot`);
    assert.equal(snapRes.status, 200);
    const snap = await snapRes.json();
    const initialTurns = snap.analysis.totals.turns;

    const simRes = await fetch(`http://127.0.0.1:${port}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset: 'bloat' }),
    });
    assert.equal(simRes.status, 200);
    const after = await simRes.json();
    assert.equal(after.analysis.totals.turns, initialTurns + 1);

    // Sec-Fetch-Site cross-site POST rejected with 403
    const secFetchRes = await fetch(`http://127.0.0.1:${port}/api/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
      body: JSON.stringify({ mode: 'live' }),
    });
    assert.equal(secFetchRes.status, 403);

    // Malformed JSON POST rejected with 400
    const badJsonRes = await fetch(`http://127.0.0.1:${port}/api/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(badJsonRes.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('regression tests for parser edge cases, directory cache invalidation, pricing, privacy, and CSV hardening', () => {
  // 1. Claude Code streaming rows keep max final output_tokens rather than partial first row
  const ccStream = [
    JSON.stringify({ type: 'user', sessionId: 's1', message: { content: 'Refactor auth' } }),
    JSON.stringify({
      type: 'assistant',
      sessionId: 's1',
      timestamp: '2026-12-27T18:00:01Z',
      message: { id: 'm_stream', model: 'claude-sonnet-4-6', content: [{ type: 'thinking', thinking: 'hmm' }], usage: { input_tokens: 1000, cache_read_input_tokens: 20000, output_tokens: 4 } },
    }),
    JSON.stringify({
      type: 'assistant',
      sessionId: 's1',
      timestamp: '2026-12-27T18:00:05Z',
      message: { id: 'm_stream', model: 'claude-sonnet-4-6', content: [{ type: 'text', text: 'Done!' }], usage: { input_tokens: 1000, cache_read_input_tokens: 20000, output_tokens: 1840 } },
    }),
  ].join('\n');
  const ccParsed = parseClaudeCodeTranscript('/home/u/.claude/projects/app/s1.jsonl', ccStream);
  assert.equal(ccParsed.turns.length, 1);
  assert.equal(ccParsed.turns[0].outputTokens, 1840);

  // 2. Antigravity resolves real repo name past generic container folders ("github") & empty-prompt continuation isUserTurn=false
  const agyNested = [
    JSON.stringify({ type: 'PLANNER_RESPONSE', model: 'gemini-4-helium', input_tokens: 5000, output_tokens: 200, tool_calls: [{ name: 'read_file', args: { Path: 'C:\\Users\\Dev\\workspace\\github\\my-demo-app\\src\\cli.js' } }] }),
    JSON.stringify({ type: 'PLANNER_RESPONSE', model: 'gemini-4-helium', input_tokens: 1000, cache_read_tokens: 5000, output_tokens: 150 }),
  ].join('\n');
  const agyParsed = parseAntigravityTranscript('/home/u/.gemini/antigravity/brain/conv-nested/.system_generated/logs/transcript.jsonl', agyNested);
  assert.equal(agyParsed.project, 'my-demo-app');
  assert.equal(agyParsed.turns[0].isUserTurn, true);
  assert.equal(agyParsed.turns[1].isUserTurn, false);

  // 3. Cline & OpenCode handle ISO timestamps without RangeError; OpenCode parses .jsonl files from disk; directory cache busts on inner file edits
  const clineIso = JSON.stringify([
    { say: 'task', text: 'Fix bug', ts: '2026-12-27T18:00:00Z' },
    { say: 'api_req_started', ts: '2026-12-27T18:00:05Z', text: JSON.stringify({ tokensIn: 2000, tokensOut: 300, model: 'claude-sonnet-4' }) },
  ]);
  const clineParsed = parseClineTask('/tasks/t1/ui_messages.json', clineIso);
  assert.ok(clineParsed && clineParsed.turns[0].timestamp.startsWith('2026-12-27'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenlens-reg-'));
  try {
    const ocJsonlPath = path.join(tmpDir, 'sess.jsonl');
    fs.writeFileSync(
      ocJsonlPath,
      [
        JSON.stringify({ role: 'user', content: 'Add tests' }),
        JSON.stringify({ id: 'm1', role: 'assistant', modelID: 'deepseek-chat', time: { created: '2026-12-27T19:00:00Z' }, tokens: { input: 1500, output: 250 } }),
      ].join('\n'),
    );
    const ocFile = parseOpenCodeSession(ocJsonlPath);
    assert.ok(ocFile && ocFile.turns.length === 1);

    // OpenCode directory cache invalidation on existing file edit
    const sessDir = path.join(tmpDir, 'oc-dir');
    fs.mkdirSync(sessDir);
    const msgFile = path.join(sessDir, 'msg1.json');
    fs.writeFileSync(msgFile, JSON.stringify({ id: 'm1', role: 'assistant', tokens: { input: 1000, output: 100 } }));
    const ocCfg = { providers: { opencode: { enabled: true, paths: [tmpDir] } }, customSources: [] };
    clearParseCache();
    const scan1 = scanAllSessions(ocCfg, { providers: ['opencode'] });
    const dirSess1 = scan1.sessions.find((s) => s.rawId === 'oc-dir');
    assert.equal(dirSess1.turns[0].inputTokens, 1000);
    // Modify existing file inside sessDir (changes size + mtime)
    fs.writeFileSync(msgFile, JSON.stringify({ id: 'm1', role: 'assistant', tokens: { input: 9999, output: 500 }, summary: { title: 'Updated' } }));
    const scan2 = scanAllSessions(ocCfg, { providers: ['opencode'] });
    const dirSess2 = scan2.sessions.find((s) => s.rawId === 'oc-dir');
    assert.equal(dirSess2.turns[0].inputTokens, 9999);

    // Invalid JSON config returns configError cleanly
    const badCfgPath = path.join(tmpDir, 'bad.config.json');
    fs.writeFileSync(badCfgPath, '{ bad json');
    const badRes = loadConfig(tmpDir, badCfgPath);
    assert.ok(badRes.configError);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 4. Aider handles millions (m), commas, and cache write
  const aiderBig = [
    '# aider chat started at 2026-12-27 12:00:00',
    '#### Huge refactor',
    '> Tokens: 1.2m sent, 800k cache hit, 12k cache write, 1,500 received. Cost: $0.90 message',
  ].join('\n');
  const aiderParsed = parseAiderHistory('/repos/monorepo/.aider.chat.history.md', aiderBig);
  assert.ok(aiderParsed);
  assert.equal(aiderParsed.turns[0].inputTokens, 400_000);
  assert.equal(aiderParsed.turns[0].cacheReadTokens, 800_000);
  assert.equal(aiderParsed.turns[0].cacheWriteTokens, 12_000);
  assert.equal(aiderParsed.turns[0].outputTokens, 1500);

  // 5. Cursor parses pretty-printed JSON object with messages array
  const cursorPretty = JSON.stringify({
    messages: [
      { role: 'user', content: 'Fix layout' },
      { role: 'assistant', model: 'claude-sonnet-4', usage: { inputTokens: 2500, outputTokens: 400 } },
    ],
  }, null, 2);
  const cursorParsed = parseCursorSession('/home/u/.cursor/sessions/pretty.json', cursorPretty);
  assert.ok(cursorParsed && cursorParsed.turns.length === 1);

  // 6. Pricing for o3-mini, gemini-4-helium, gpt-5.4 & strict parseDateFilter
  assert.equal(resolveModelPricing('o3-mini').inputPer1M, 1.1);
  assert.equal(resolveModelPricing('gemini-4-helium').tier, 'balanced');
  assert.equal(resolveModelPricing('gpt-5.4').tier, 'flagship');
  assert.equal(parseDateFilter('2026-02-30'), null);
  assert.ok(parseDateFilter('2026-02-28') !== null);

  // 7. Privacy with spaces in Windows username + CSV formula escaping + full audit report
  const scrubbedSpace = redactSensitiveText('Error in C:\\Users\\John Doe\\repos\\secret.js');
  assert.ok(!scrubbedSpace.includes('John Doe'));
  const demoAnalysis = analyzeUsage(createDemoSessions());
  demoAnalysis.sessions[0].project = '=HYPERLINK("http://evil")';
  const safeCsv = renderCsvReport(demoAnalysis);
  assert.ok(safeCsv.includes("'=HYPERLINK("));
  const auditTxt = renderAuditReport(demoAnalysis, 'demo');
  assert.ok(auditTxt.includes('Full Waste Audit'));
  assert.ok(auditTxt.includes('Seen in:'));
});
