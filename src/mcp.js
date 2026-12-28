import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAllSessions } from './parsers/index.js';
import { aggregateByPeriod, analyzeUsage, computeRollingBlocks } from './analyzer.js';
import { createDemoSessions } from './demo.js';
import { generateFixArtifacts } from './fixer.js';
import { sanitizePayload } from './privacy.js';
import { formatTokens, formatUsd } from './report.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let PKG_VERSION = '1.4.0';
try {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
  if (pkg?.version) PKG_VERSION = String(pkg.version);
} catch {
  // fallback
}

const MCP_TOOLS = [
  {
    name: 'tokenlens_summary',
    description:
      'Summarize local AI coding token & quota usage across Antigravity, Gemini CLI, Claude Code, Codex, Cline, OpenCode, Aider, and Cursor.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: { type: 'string', description: 'Optional provider filter (e.g. antigravity, claude-code, codex)' },
        days: { type: 'number', description: 'Optional lookback window in days (e.g. 7)' },
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
  {
    name: 'tokenlens_audit',
    description:
      'Detect active token waste patterns (TL001-TL007: context snowballing, cold cache, model overkill, tool bloat, re-reads, retry loops, heavy thinking) with quantified savings.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: { type: 'string', description: 'Optional provider filter' },
        days: { type: 'number', description: 'Optional lookback window in days' },
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
  {
    name: 'tokenlens_check_session',
    description:
      'Check the most recent and heaviest active AI sessions to advise whether the user should run /compact or switch to a faster model right now.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: { type: 'string', description: 'Optional provider filter' },
        compactThreshold: { type: 'number', description: 'Context token threshold to advise /compact (default 60000)' },
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
  {
    name: 'tokenlens_blocks',
    description:
      'Inspect the active 5-hour rolling quota window, live burn rate (tokens/min & $/hr), reset countdown, and projected spend.',
    inputSchema: {
      type: 'object',
      properties: {
        provider: { type: 'string', description: 'Optional provider filter' },
        windowHours: { type: 'number', description: 'Rolling window size in hours (default 5)' },
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
  {
    name: 'tokenlens_daily',
    description:
      'Aggregate local AI coding usage by daily, weekly, or monthly period with optional date bounds.',
    inputSchema: {
      type: 'object',
      properties: {
        granularity: { type: 'string', enum: ['daily', 'weekly', 'monthly'], description: 'Aggregation period (default daily)' },
        since: { type: 'string', description: 'Start date (YYYY-MM-DD or YYYYMMDD)' },
        until: { type: 'string', description: 'End date (YYYY-MM-DD or YYYYMMDD)' },
        provider: { type: 'string', description: 'Optional provider filter' },
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
  {
    name: 'tokenlens_sessions',
    description:
      'Rank heaviest local AI sessions by tokens, cost, or peak context to spot which chats are burning quota fastest.',
    inputSchema: {
      type: 'object',
      properties: {
        sort: { type: 'string', enum: ['tokens', 'cost', 'context'], description: 'Sort order (default tokens)' },
        limit: { type: 'number', description: 'Maximum sessions to return (default 10)' },
        provider: { type: 'string', description: 'Optional provider filter' },
        days: { type: 'number', description: 'Optional lookback window in days' },
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
  {
    name: 'tokenlens_generate_fixes',
    description:
      'Generate tailored AGENTS.md / CLAUDE.md token-efficiency guardrails and .geminiignore / .claudeignore rules from detected waste.',
    inputSchema: {
      type: 'object',
      properties: {
        demo: { type: 'boolean', description: 'Use built-in demo dataset if true' },
      },
    },
  },
];

export function handleMcpRequest(msg, config) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'tokenlens', version: PKG_VERSION },
      },
    };
  }

  if (method === 'notifications/initialized') return null;

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const providers = args.provider ? [String(args.provider)] : [];
    const days = typeof args.days === 'number' && args.days > 0 ? args.days : null;

    const rawSessions = args.demo
      ? createDemoSessions().filter((s) => providers.length === 0 || providers.includes(s.provider))
      : scanAllSessions(config, { providers, days }).sessions;

    const analysis = sanitizePayload({
      analysis: analyzeUsage(rawSessions, {
        pricingOverrides: config.pricingOverrides,
        thresholds: config.thresholds,
      }),
    }).analysis;

    if (toolName === 'tokenlens_summary') {
      const t = analysis.totals;
      const e = analysis.efficiency;
      return textResult(id, {
        sessions: t.sessions,
        turns: t.turns,
        totalTokens: t.totalTokens,
        totalTokensFormatted: formatTokens(t.totalTokens),
        cacheHitRatePct: Math.round((t.cacheHitRate || 0) * 100),
        estimatedUsd: t.totalUsd,
        estimatedUsdFormatted: formatUsd(t.totalUsd),
        quotaUnits: t.quotaUnits,
        efficiencyScore: e.score,
        grade: e.grade,
        potentialSavingsPct: e.potentialSavingsPct,
        quotaExtensionMultiplier: e.quotaExtensionMultiplier,
        active5hBlock: analysis.rolling5h?.activeBlock || null,
        providers: analysis.providers.map((p) => ({
          id: p.id,
          name: p.name,
          tokens: p.totalTokens,
          sharePct: p.sharePct,
          usd: p.usd,
        })),
      });
    }

    if (toolName === 'tokenlens_audit') {
      return textResult(id, {
        efficiencyScore: analysis.efficiency.score,
        grade: analysis.efficiency.grade,
        findings: analysis.diagnostics.map((d) => ({
          code: d.code,
          title: d.title,
          severity: d.severity,
          estimatedTokensSaved: d.estimatedTokensSaved,
          estimatedUsdSaved: d.estimatedUsdSaved,
          affectedTurns: d.affectedTurns,
          fix: d.fix,
          examples: d.examples,
        })),
      });
    }

    if (toolName === 'tokenlens_check_session') {
      const threshold = Number(args.compactThreshold) || config.thresholds?.compactContextTokens || 60_000;
      const latest = analysis.sessions[0] || null;
      if (!latest) {
        return textResult(id, { status: 'no_sessions', advice: 'No local transcripts found yet.' });
      }
      const heaviest = [...analysis.sessions].sort((a, b) => (b.peakContextTokens || 0) - (a.peakContextTokens || 0))[0];
      const shouldCompact = latest.peakContextTokens >= threshold;
      const heaviestNeedsCompact = Boolean(heaviest && heaviest.peakContextTokens >= threshold);
      const formatSess = (s) => ({
        provider: s.providerName,
        project: s.project,
        primaryModel: s.primaryModel,
        turns: s.turnCount,
        peakContextTokens: s.peakContextTokens,
        cacheHitRatePct: Math.round((s.cacheHitRate || 0) * 100),
        estimatedUsd: s.usd,
        grade: s.grade,
      });

      return textResult(id, {
        ...formatSess(latest),
        shouldCompact,
        heaviestSession: heaviest && heaviest.id !== latest.id ? formatSess(heaviest) : undefined,
        heaviestNeedsCompact,
        advice: shouldCompact
          ? `Context reached ${formatTokens(latest.peakContextTokens)} (>= ${formatTokens(threshold)}). Run /compact or open a fresh session now to cut input burn.`
          : heaviestNeedsCompact && heaviest.id !== latest.id
            ? `Latest session is healthy (${formatTokens(latest.peakContextTokens)} ctx), but ${heaviest.project} (${heaviest.providerName}) hit ${formatTokens(heaviest.peakContextTokens)} ctx — consider running /compact there.`
            : `Context (${formatTokens(latest.peakContextTokens)}) is below the ${formatTokens(threshold)} /compact threshold. Healthy to continue.`,
      });
    }

    if (toolName === 'tokenlens_blocks') {
      const windowHours = Number(args.windowHours) > 0 ? Number(args.windowHours) : 5;
      const blockInfo = computeRollingBlocks(analysis, { windowHours });
      return textResult(id, blockInfo);
    }

    if (toolName === 'tokenlens_daily') {
      const granularity = ['daily', 'weekly', 'monthly'].includes(args.granularity) ? args.granularity : 'daily';
      const rows = aggregateByPeriod(analysis, {
        granularity,
        since: args.since || null,
        until: args.until || null,
      });
      return textResult(id, { granularity, periods: rows });
    }

    if (toolName === 'tokenlens_sessions') {
      const sort = String(args.sort || 'tokens').toLowerCase();
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 10));
      const sorted = [...analysis.sessions];
      if (sort === 'cost' || sort === 'usd') sorted.sort((a, b) => (b.usd || 0) - (a.usd || 0));
      else if (sort === 'context' || sort === 'peak') sorted.sort((a, b) => (b.peakContextTokens || 0) - (a.peakContextTokens || 0));
      else sorted.sort((a, b) => (b.totalTokens || 0) - (a.totalTokens || 0));

      return textResult(id, {
        sort,
        totalSessions: sorted.length,
        sessions: sorted.slice(0, limit).map((s) => ({
          provider: s.providerName,
          project: s.project,
          primaryModel: s.primaryModel,
          turns: s.turnCount,
          peakContextTokens: s.peakContextTokens,
          totalTokens: s.totalTokens,
          cacheHitRatePct: Math.round((s.cacheHitRate || 0) * 100),
          estimatedUsd: s.usd,
          grade: s.grade,
        })),
      });
    }

    if (toolName === 'tokenlens_generate_fixes') {
      return textResult(id, generateFixArtifacts(analysis));
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown tool: ${toolName}` },
    };
  }

  if (id === undefined) return null;
  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

function textResult(id, obj) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
    },
  };
}

/**
 * Run a zero-dependency newline-delimited JSON-RPC 2.0 MCP server on stdio.
 */
export function startMcpStdioServer(config) {
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let nlIdx;
    while ((nlIdx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        process.stdout.write(
          JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n',
        );
        continue;
      }
      const reply = handleMcpRequest(msg, config);
      if (reply) {
        process.stdout.write(JSON.stringify(reply) + '\n');
      }
    }
  });
}
