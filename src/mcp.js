import { scanAllSessions } from './parsers/index.js';
import { analyzeUsage } from './analyzer.js';
import { createDemoSessions } from './demo.js';
import { generateFixArtifacts } from './fixer.js';
import { sanitizePayload } from './privacy.js';
import { formatTokens, formatUsd } from './report.js';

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
      'Check the most recent or heaviest active AI session to advise whether the user should run /compact or switch to a faster model right now.',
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
        serverInfo: { name: 'tokenlens', version: '1.1.0' },
      },
    };
  }

  if (method === 'notifications/initialized') return null;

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
        })),
      });
    }

    if (toolName === 'tokenlens_check_session') {
      const threshold = Number(args.compactThreshold) || config.thresholds?.compactContextTokens || 60_000;
      const latest = analysis.sessions[0] || null;
      if (!latest) {
        return textResult(id, { status: 'no_sessions', advice: 'No local transcripts found yet.' });
      }
      const shouldCompact = latest.peakContextTokens >= threshold;
      return textResult(id, {
        provider: latest.providerName,
        project: latest.project,
        primaryModel: latest.primaryModel,
        turns: latest.turnCount,
        peakContextTokens: latest.peakContextTokens,
        cacheHitRatePct: Math.round((latest.cacheHitRate || 0) * 100),
        estimatedUsd: latest.usd,
        grade: latest.grade,
        shouldCompact,
        advice: shouldCompact
          ? `Context reached ${formatTokens(latest.peakContextTokens)} (>= ${formatTokens(threshold)}). Run /compact or open a fresh session now to cut input burn.`
          : `Context (${formatTokens(latest.peakContextTokens)}) is below the ${formatTokens(threshold)} /compact threshold. Healthy to continue.`,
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
        continue;
      }
      const reply = handleMcpRequest(msg, config);
      if (reply) {
        process.stdout.write(JSON.stringify(reply) + '\n');
      }
    }
  });
}
