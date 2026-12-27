import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAntigravityTranscript,
  parseGeminiCliSession,
  parseClaudeCodeTranscript,
  parseCodexSession,
  parseCustomJsonlFile,
  analyzeUsage,
  simulateOptimization,
  createDemoSessions,
  injectSimulatedTurn,
  resolveModelPricing,
  getDefaultConfig,
  generateFixArtifacts,
  renderLiveTuiFrame,
  sanitizePath,
  redactSensitiveText,
  sanitizePayload,
} from '../src/index.js';
import { createTokenLensServer } from '../src/server.js';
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

test('parseGeminiCliSession parses JSON chat files with cached and thought tokens', () => {
  const sample = JSON.stringify({
    sessionId: 'gcli-99',
    messages: [
      { type: 'user', content: 'Migrate Express routes' },
      {
        type: 'gemini',
        model: 'gemini-2.5-pro',
        timestamp: '2026-12-27T18:20:00Z',
        tokens: { input: 9500, cached: 14000, output: 720, thoughts: 450 },
        toolCalls: [{ name: 'write_file', args: { path: 'src/routes.ts' }, result: 'ok' }],
      },
    ],
  });

  const session = parseGeminiCliSession('/home/u/.gemini/tmp/hash1234/chats/session-1.json', sample);
  assert.ok(session);
  assert.equal(session.provider, 'gemini-cli');
  assert.equal(session.turns.length, 1);
  assert.equal(session.turns[0].cacheReadTokens, 14000);
  assert.equal(session.turns[0].thinkingTokens, 450);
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
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
