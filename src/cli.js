import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createSampleConfigText, loadConfig, PROVIDER_META } from './config.js';
import { scanAllSessions } from './parsers/index.js';
import { aggregateByPeriod, analyzeUsage, computeRollingBlocks } from './analyzer.js';
import { createDemoSessions, injectSimulatedTurn } from './demo.js';
import { createTokenLensServer } from './server.js';
import {
  buildStaticHtmlReport,
  formatTokens,
  formatUsd,
  renderAuditReport,
  renderBlocksReport,
  renderCsvReport,
  renderMarkdownSummary,
  renderPeriodCsv,
  renderPeriodTable,
  renderSessionsTable,
  renderShareCard,
  renderStatusLine,
  renderTerminalSummary,
} from './report.js';
import { generateFixArtifacts } from './fixer.js';
import { renderLiveTuiFrame } from './tui.js';
import { sanitizePayload } from './privacy.js';
import { startMcpStdioServer } from './mcp.js';

function parseCompactTokens(raw, fallback) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return fallback;
  if (s.endsWith('m')) return Math.round(parseFloat(s) * 1_000_000) || fallback;
  if (s.endsWith('k')) return Math.round(parseFloat(s) * 1_000) || fallback;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function parseArgs(argv) {
  const args = argv.slice(2);
  let command = 'ui';
  const flags = {
    port: 4318,
    host: '127.0.0.1',
    demo: false,
    open: true,
    write: false,
    target: 'auto',
    redact: false,
    providers: [],
    days: null,
    since: null,
    until: null,
    breakdown: false,
    live: false,
    limit: 15,
    sort: 'tokens',
    format: 'text',
    out: null,
    config: null,
    alertContext: 60_000,
    budgetUsd: null,
    help: false,
  };

  let i = 0;
  if (args[0] && !args[0].startsWith('-')) {
    command = args[0];
    i = 1;
  }

  for (; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help') flags.help = true;
    else if (a === '--demo') flags.demo = true;
    else if (a === '--no-open') flags.open = false;
    else if (a === '--open') flags.open = true;
    else if (a === '--write' || a === '--apply') flags.write = true;
    else if (a === '--redact') flags.redact = true;
    else if (a === '--json') flags.format = 'json';
    else if (a === '--csv') flags.format = 'csv';
    else if (a === '--markdown' || a === '--md') flags.format = 'markdown';
    else if (a === '--breakdown' || a === '-b') flags.breakdown = true;
    else if (a === '--live') flags.live = true;
    else if (a === '--since' && args[i + 1]) flags.since = args[++i];
    else if (a === '--until' && args[i + 1]) flags.until = args[++i];
    else if (a === '--limit' && args[i + 1]) {
      const lim = Number(args[++i]);
      if (Number.isFinite(lim) && lim > 0) flags.limit = Math.round(lim);
    } else if (a === '--sort' && args[i + 1]) flags.sort = args[++i].toLowerCase();
    else if (a === '--port' && args[i + 1]) {
      const p = Number(args[++i]);
      if (Number.isFinite(p) && p >= 0 && p <= 65535) flags.port = p;
    } else if (a === '--host' && args[i + 1]) flags.host = args[++i];
    else if (a === '--days' && args[i + 1]) {
      const d = Number(args[++i]);
      flags.days = Number.isFinite(d) && d > 0 ? d : null;
    } else if (a === '--provider' && args[i + 1]) flags.providers.push(...args[++i].split(',').filter(Boolean));
    else if (a === '--out' && args[i + 1]) flags.out = args[++i];
    else if (a === '--config' && args[i + 1]) flags.config = args[++i];
    else if (a === '--target' && args[i + 1]) flags.target = args[++i].toLowerCase();
    else if (a === '--format' && args[i + 1]) flags.format = args[++i];
    else if (a === '--alert-context' && args[i + 1]) flags.alertContext = parseCompactTokens(args[++i], 60_000);
    else if (a === '--budget-usd' && args[i + 1]) {
      const b = Number(args[++i]);
      flags.budgetUsd = Number.isFinite(b) && b > 0 ? b : null;
    }
  }

  return { command, flags };
}

function openBrowserUrl(url) {
  if (!/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(url)) return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // Ignore in headless environments
  }
}

export async function listenWithFallback(server, preferredPort, host, maxRetries = 10) {
  let port = preferredPort;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await new Promise((resolve, reject) => {
        const onErr = (err) => {
          server.removeListener('listening', onListen);
          reject(err);
        };
        const onListen = () => {
          server.removeListener('error', onErr);
          resolve();
        };
        server.once('error', onErr);
        server.once('listening', onListen);
        server.listen(port, host);
      });
      const addr = server.address();
      return typeof addr === 'object' && addr ? addr.port : port;
    } catch (err) {
      if (err?.code === 'EADDRINUSE' && preferredPort !== 0 && attempt < maxRetries) {
        port = preferredPort + attempt + 1;
        continue;
      }
      throw err;
    }
  }
  return port;
}

function printHelp() {
  console.log(`
TokenLens — Local AI Token & Quota Usage Visualizer + Reduction Advisor
Supports Antigravity, Gemini CLI, Claude Code, Codex, Cline/Roo, OpenCode, Aider & Cursor.

Usage:
  tokenlens [command] [options]

Commands:
  ui         Launch the live local web dashboard and auto-open in browser (default)
  daily      Daily token & cost breakdown table (--since, --until, --breakdown)
  weekly     Weekly token & cost breakdown table
  monthly    Monthly token & cost breakdown table
  sessions   Rank heaviest sessions & peak context bloat (--sort tokens|cost|context)
  blocks     5-hour rolling quota windows, burn rate & reset countdown (--live)
  statusline Single-line status bar for Claude Code statusLine, tmux, or shell prompts
  top        Live refreshing terminal monitor (btop-style) with 5h burn rate
  watch      Live quota alert daemon — alerts when a session crosses --alert-context or --budget-usd
  summary    Print terminal usage breakdown, provider bars, and top reduction tips
  share      Print a privacy-safe scorecard ready to paste into X, Reddit, or Discord
  audit      Print detailed waste diagnostics (TL001-TL007) with savings estimates
  fix        Generate tailored token-saving rules for AGENTS.md & .geminiignore
  export     Export standalone HTML, CSV (--format csv), or JSON report
  mcp        Start a zero-dependency stdio MCP server for AI coding agents
  init       Create a customizable tokenlens.config.json in the current directory

Options:
  --demo                    Use realistic multi-provider sample sessions + live simulator
  --no-open                 Do not auto-open the browser when launching ui
  --redact                  Redact prompt text & project names in exported reports
  --write                   With 'fix': write TOKENLENS_RULES.md & matching ignore files to cwd
  --target <tool>           With 'fix --write': auto | claude | cursor | gemini | all (default: auto)
  --port <number>           Dashboard server port (default: 4318; auto-increments if busy)
  --host <address>          Bind host (default: 127.0.0.1)
  --provider <list>         Filter: antigravity,gemini-cli,claude-code,codex,cline,opencode,aider,cursor
  --days <number>           Only include sessions updated within the last N days
  --since <YYYY-MM-DD>      Start date filter for daily/weekly/monthly (also YYYYMMDD)
  --until <YYYY-MM-DD>      End date filter for daily/weekly/monthly (also YYYYMMDD)
  --breakdown               Include per-tool sub-rows in daily/weekly/monthly tables
  --limit <number>          Max rows for 'sessions' (default: 15)
  --sort <field>            Sort 'sessions' by: tokens | cost | context (default: tokens)
  --live                    Auto-refresh 'blocks' every 3 seconds in TTY
  --format <fmt>            Output format: text | json | markdown | html | csv
  --out <path>              Output path for export (default: tokenlens-report.html or .csv)
  --alert-context <tokens>  Context threshold for 'watch' alerts (e.g. 60k, default: 60k)
  --budget-usd <amount>     Estimated USD spend threshold for 'watch' alerts
  --config <path>           Path to custom tokenlens.config.json
  -h, --help                Show this help message
`);
}

export async function runCli(argv = process.argv) {
  const { command, flags } = parseArgs(argv);

  if (flags.help || command === 'help') {
    printHelp();
    return 0;
  }

  if (command === 'init') {
    const target = path.resolve(process.cwd(), 'tokenlens.config.json');
    if (fs.existsSync(target)) {
      console.log(`tokenlens.config.json already exists at ${target}`);
      return 0;
    }
    fs.writeFileSync(target, createSampleConfigText() + '\n', 'utf8');
    console.log(`Created ${target}`);
    console.log('Edit provider paths, custom JSONL sources, or model pricing overrides to customize TokenLens.');
    return 0;
  }

  const { config } = loadConfig(process.cwd(), flags.config);

  if (command === 'mcp') {
    startMcpStdioServer(config);
    return 0;
  }

  if (command === 'ui' || command === 'serve') {
    const server = createTokenLensServer({
      config,
      demo: flags.demo,
      providers: flags.providers,
      days: flags.days,
      allowDemoFallback: true,
    });

    const boundPort = await listenWithFallback(server, flags.port, flags.host);
    if (flags.port !== 0 && boundPort !== flags.port) {
      console.log(`Port ${flags.port} was in use — switched automatically to port ${boundPort}.`);
    }
    const displayHost = flags.host.includes(':') && !flags.host.startsWith('[') ? `[${flags.host}]` : flags.host;
    const url = `http://${displayHost}:${boundPort}`;
    console.log(`TokenLens live dashboard running at ${url}`);
    console.log(
      flags.demo
        ? 'Mode: DEMO (interactive sample data + Live Prompt Burn Simulator enabled)'
        : 'Mode: LIVE (watching local transcripts across 8 AI coding tools; auto-falls back to Demo if none found)',
    );
    if (flags.open && process.stdout.isTTY) {
      openBrowserUrl(url);
    }
    console.log('Press Ctrl+C to stop.');
    return 0;
  }

  if (command === 'watch') {
    const alertedSessions = new Set();
    let budgetAlerted = false;
    const check = () => {
      const sessions = flags.demo
        ? createDemoSessions().filter((s) => flags.providers.length === 0 || flags.providers.includes(s.provider))
        : scanAllSessions(config, { providers: flags.providers, days: flags.days || 1 }).sessions;
      const analysis = analyzeUsage(sessions, {
        pricingOverrides: config.pricingOverrides,
        thresholds: config.thresholds,
      });

      for (const s of analysis.sessions) {
        if (s.peakContextTokens >= flags.alertContext && !alertedSessions.has(s.id)) {
          alertedSessions.add(s.id);
          const bell = process.stdout.isTTY ? '\x07' : '';
          console.log(
            `${bell}[ALERT] ${s.providerName} · ${s.project} reached ${formatTokens(s.peakContextTokens)} context (>= ${formatTokens(flags.alertContext)}). Run /compact now!`,
          );
        }
      }
      if (flags.budgetUsd && analysis.totals.totalUsd >= flags.budgetUsd && !budgetAlerted) {
        budgetAlerted = true;
        const bell = process.stdout.isTTY ? '\x07' : '';
        console.log(
          `${bell}[BUDGET ALERT] Estimated spend ${formatUsd(analysis.totals.totalUsd)} reached threshold ${formatUsd(flags.budgetUsd)}.`,
        );
      }
    };

    console.log(
      `TokenLens Quota Watcher active (context alert >= ${formatTokens(flags.alertContext)}${flags.budgetUsd ? `, budget >= ${formatUsd(flags.budgetUsd)}` : ''})...`,
    );
    check();
    if (!process.stdout.isTTY || flags.demo) return 0;

    const timer = setInterval(check, 3000);
    process.on('SIGINT', () => {
      clearInterval(timer);
      process.exit(0);
    });
    return 0;
  }

  if (command === 'top') {
    const demoSessions = flags.demo
      ? createDemoSessions().filter((s) => flags.providers.length === 0 || flags.providers.includes(s.provider))
      : null;
    const presets = ['snowball', 'bloat', 'overkill', 'optimized'];
    let tick = 0;

    const draw = () => {
      const sessions = flags.demo
        ? demoSessions
        : scanAllSessions(config, { providers: flags.providers, days: flags.days }).sessions;
      const effectiveSessions = sessions.length > 0 ? sessions : createDemoSessions();
      const analysis = analyzeUsage(effectiveSessions, {
        pricingOverrides: config.pricingOverrides,
        thresholds: config.thresholds,
      });
      if (process.stdout.isTTY) process.stdout.write('\x1b[2J\x1b[H');
      console.log(renderLiveTuiFrame(analysis, flags.demo || sessions.length === 0 ? 'demo' : 'live'));
    };

    draw();
    if (!process.stdout.isTTY) return 0;

    const interval = setInterval(() => {
      if (flags.demo && demoSessions) {
        injectSimulatedTurn(demoSessions, presets[tick++ % presets.length]);
      }
      draw();
    }, 2500);

    process.on('SIGINT', () => {
      clearInterval(interval);
      process.exit(0);
    });
    return 0;
  }

  if (command === 'blocks') {
    const drawBlocks = () => {
      const curSessions = flags.demo
        ? createDemoSessions().filter((s) => flags.providers.length === 0 || flags.providers.includes(s.provider))
        : scanAllSessions(config, { providers: flags.providers, days: flags.days }).sessions;
      const curAnalysis = analyzeUsage(curSessions, {
        pricingOverrides: config.pricingOverrides,
        thresholds: config.thresholds,
      });
      const blockInfo = curAnalysis.rolling5h || computeRollingBlocks(curAnalysis);
      if (flags.format === 'json') {
        console.log(JSON.stringify(blockInfo, null, 2));
        return;
      }
      if (flags.live && process.stdout.isTTY) process.stdout.write('\x1b[2J\x1b[H');
      console.log(renderBlocksReport(blockInfo, curAnalysis, { modeLabel: flags.demo ? 'demo' : 'live' }));
    };

    drawBlocks();
    if (!flags.live || !process.stdout.isTTY || flags.format === 'json') return 0;

    const timer = setInterval(drawBlocks, 3000);
    process.on('SIGINT', () => {
      clearInterval(timer);
      process.exit(0);
    });
    return 0;
  }

  // Batch analysis commands: daily, weekly, monthly, sessions, statusline, summary, share, audit, fix, export
  const scannedLive = flags.demo
    ? null
    : scanAllSessions(config, { providers: flags.providers, days: flags.days });
  const sessions = flags.demo
    ? createDemoSessions().filter((s) => flags.providers.length === 0 || flags.providers.includes(s.provider))
    : scannedLive.sessions;

  const analysis = analyzeUsage(sessions, {
    pricingOverrides: config.pricingOverrides,
    thresholds: config.thresholds,
  });

  if (command === 'daily' || command === 'weekly' || command === 'monthly') {
    const rows = aggregateByPeriod(analysis, {
      granularity: command,
      since: flags.since,
      until: flags.until,
    });
    if (flags.format === 'json') {
      console.log(JSON.stringify(rows, null, 2));
      return 0;
    }
    if (flags.format === 'csv') {
      process.stdout.write(renderPeriodCsv(rows));
      return 0;
    }
    console.log(
      renderPeriodTable(rows, {
        granularity: command,
        modeLabel: flags.demo ? 'demo' : 'live',
        breakdown: flags.breakdown,
      }),
    );
    return 0;
  }

  if (command === 'sessions' || command === 'session') {
    const sortedSessions = [...(analysis.sessions || [])];
    if (flags.sort === 'cost' || flags.sort === 'usd') {
      sortedSessions.sort((a, b) => (b.usd || 0) - (a.usd || 0));
    } else if (flags.sort === 'context' || flags.sort === 'peak') {
      sortedSessions.sort((a, b) => (b.peakContextTokens || 0) - (a.peakContextTokens || 0));
    } else {
      sortedSessions.sort((a, b) => (b.totalTokens || 0) - (a.totalTokens || 0));
    }
    const limited = sortedSessions.slice(0, Math.max(1, flags.limit));
    if (flags.format === 'json') {
      console.log(JSON.stringify(limited, null, 2));
      return 0;
    }
    if (flags.format === 'csv') {
      process.stdout.write(renderCsvReport({ ...analysis, sessions: limited }));
      return 0;
    }
    console.log(
      renderSessionsTable(analysis, {
        limit: flags.limit,
        sort: flags.sort,
        modeLabel: flags.demo ? 'demo' : 'live',
      }),
    );
    return 0;
  }

  if (command === 'statusline') {
    const blockInfo = analysis.rolling5h || computeRollingBlocks(analysis);
    if (flags.format === 'json') {
      console.log(
        JSON.stringify({
          text: renderStatusLine(analysis, blockInfo),
          activeBlock: blockInfo.activeBlock,
          efficiency: analysis.efficiency,
          totals: analysis.totals,
        }),
      );
      return 0;
    }
    console.log(renderStatusLine(analysis, blockInfo));
    return 0;
  }

  if (command === 'fix') {
    const artifacts = generateFixArtifacts(analysis);
    if (flags.write) {
      const rulesPath = path.resolve(process.cwd(), 'TOKENLENS_RULES.md');
      fs.writeFileSync(rulesPath, artifacts.agentRulesMarkdown, 'utf8');
      console.log(`Wrote ${rulesPath} — append or include it in AGENTS.md / CLAUDE.md.`);

      const targetMap = {
        claude: ['.claudeignore'],
        cursor: ['.cursorignore'],
        gemini: ['.geminiignore'],
        all: ['.claudeignore', '.cursorignore', '.geminiignore'],
      };
      const ignoreFiles = targetMap[flags.target] || artifacts.recommendedIgnoreFiles || ['.geminiignore'];
      for (const file of ignoreFiles) {
        const ignorePath = path.resolve(process.cwd(), file);
        if (!fs.existsSync(ignorePath)) {
          fs.writeFileSync(ignorePath, artifacts.ignoreFileText, 'utf8');
          console.log(`Wrote ${ignorePath}`);
        } else {
          console.log(`Skipped ${ignorePath} (already exists)`);
        }
      }
      return 0;
    }
    console.log(artifacts.agentRulesMarkdown);
    console.log('---');
    console.log(artifacts.ignoreFileText);
    console.log(
      `Tip: Run \`npx @dankomaster/tokenlens fix --write\` to save TOKENLENS_RULES.md and ${(artifacts.recommendedIgnoreFiles || ['.geminiignore']).join(', ')} into this folder.`,
    );
    return 0;
  }

  if (command === 'export') {
    const demoSourcePaths = {
      antigravity: ['~/.gemini/antigravity/brain'],
      'gemini-cli': ['~/.gemini/tmp'],
      'claude-code': ['~/.claude/projects'],
      codex: ['~/.codex/sessions'],
      cline: ['~/.config/Code/User/globalStorage/*/tasks'],
      opencode: ['~/.local/share/opencode/storage/message'],
      aider: ['./.aider.chat.history.md'],
      cursor: ['~/.cursor/sessions'],
    };
    const cleanPayload = sanitizePayload(
      {
        mode: flags.demo ? 'demo' : 'live',
        autoFallback: false,
        providerMeta: PROVIDER_META,
        sampleConfig: createSampleConfigText(),
        fixArtifacts: generateFixArtifacts(analysis),
        sources: flags.demo
          ? Object.entries(config.providers || {}).map(([id, spec]) => ({
              id,
              enabled: spec.enabled !== false,
              paths: demoSourcePaths[id] || [],
              detected: sessions.some((s) => s.provider === id),
              filesFound: sessions.filter((s) => s.provider === id).length,
              sessionsParsed: sessions.filter((s) => s.provider === id).length,
            }))
          : scannedLive?.sources || [],
        analysis,
      },
      { redactPrompts: flags.redact },
    );

    const fmt = flags.format === 'text' ? 'html' : flags.format;
    const defaultOut = fmt === 'csv' ? 'tokenlens-usage.csv' : fmt === 'json' ? 'tokenlens-usage.json' : 'tokenlens-report.html';
    const outPath = path.resolve(process.cwd(), flags.out || defaultOut);

    if (fmt === 'csv') {
      fs.writeFileSync(outPath, renderCsvReport(cleanPayload.analysis), 'utf8');
    } else if (fmt === 'json') {
      fs.writeFileSync(outPath, JSON.stringify(cleanPayload.analysis, null, 2) + '\n', 'utf8');
    } else {
      fs.writeFileSync(outPath, buildStaticHtmlReport(cleanPayload), 'utf8');
    }
    console.log(`Exported ${fmt.toUpperCase()} TokenLens report to ${outPath}`);
    return 0;
  }

  if (command === 'share') {
    if (sessions.length === 0) {
      console.log('No local AI coding logs found yet. Run `npx @dankomaster/tokenlens share --demo` to preview a scorecard.');
      return 0;
    }
    console.log(renderShareCard(analysis, { markdown: flags.format === 'markdown' }));
    return 0;
  }

  if (command === 'summary' || command === 'audit') {
    if (flags.format === 'json') {
      console.log(JSON.stringify(command === 'audit' ? analysis.diagnostics : analysis, null, 2));
      return 0;
    }
    if (flags.format === 'markdown') {
      console.log(renderMarkdownSummary(analysis));
      return 0;
    }
    if (flags.format === 'csv') {
      process.stdout.write(renderCsvReport(analysis));
      return 0;
    }
    if (command === 'audit') {
      console.log(renderAuditReport(analysis, flags.demo ? 'demo' : 'live'));
      return 0;
    }
    console.log(renderTerminalSummary(analysis, flags.demo ? 'demo' : 'live'));
    return 0;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  return 1;
}
