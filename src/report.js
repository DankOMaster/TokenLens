import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_DIR = path.resolve(__dirname, '..', 'ui');

export function formatTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

export function formatUsd(n) {
  const v = Number(n) || 0;
  if (v < 0.01 && v > 0) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(2)}`;
}

function bar(fraction, width = 20) {
  const clamped = Math.max(0, Math.min(1, fraction));
  const filled = Math.round(clamped * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

/**
 * Render a readable terminal summary with Unicode bar charts & top savings tips.
 */
export function renderTerminalSummary(analysis, modeLabel = 'live') {
  const t = analysis.totals;
  const e = analysis.efficiency;
  const lines = [];

  lines.push('');
  lines.push(`TokenLens — AI Token & Quota Telemetry (${modeLabel.toUpperCase()})`);
  lines.push('═'.repeat(68));
  lines.push(
    `Sessions: ${t.sessions}   Turns: ${t.turns}   Efficiency: ${e.score}/100 (Grade ${e.grade})   Cache Hit: ${Math.round(t.cacheHitRate * 100)}%`,
  );
  lines.push(
    `Total Tokens: ${formatTokens(t.totalTokens)}   Uncached In: ${formatTokens(t.inputTokens)}   Cache Read: ${formatTokens(t.cacheReadTokens)}   Out: ${formatTokens(t.outputTokens)}`,
  );
  lines.push(
    `Est. API Cost: ${formatUsd(t.totalUsd)}   Quota Units: ${t.quotaUnits.toFixed(1)}   Potential Savings: ${formatTokens(e.potentialTokensSaved)} (${e.potentialSavingsPct}% / ${formatUsd(e.potentialUsdSaved)})`,
  );
  lines.push('');

  if (analysis.providers.length > 0) {
    lines.push('Usage by Provider');
    lines.push('─'.repeat(68));
    const maxTok = Math.max(...analysis.providers.map((p) => p.totalTokens), 1);
    for (const p of analysis.providers) {
      const name = p.name.padEnd(14);
      const pct = `${p.sharePct.toFixed(1)}%`.padStart(6);
      const tok = formatTokens(p.totalTokens).padStart(8);
      const cost = formatUsd(p.usd).padStart(8);
      lines.push(`  ${name} ${bar(p.totalTokens / maxTok, 22)} ${pct}  ${tok} tok  ${cost}`);
    }
    lines.push('');
  }

  if (analysis.diagnostics.length > 0) {
    lines.push('Top Ways to Reduce Your Usage');
    lines.push('─'.repeat(68));
    for (const d of analysis.diagnostics.slice(0, 5)) {
      lines.push(
        `  [${d.code}] ${d.title}  (-${formatTokens(d.estimatedTokensSaved)} tok / -${formatUsd(d.estimatedUsdSaved)})`,
      );
      lines.push(`         Fix: ${d.fix}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Render a full diagnostic audit listing all detected waste rules (TL001-TL007),
 * concrete session examples, and exact commands to fix each leak.
 */
export function renderAuditReport(analysis, modeLabel = 'live') {
  const t = analysis.totals;
  const e = analysis.efficiency;
  const diags = analysis.diagnostics || [];
  const lines = [];

  lines.push('');
  lines.push(`TokenLens — Full Waste Audit (${modeLabel.toUpperCase()})`);
  lines.push('═'.repeat(72));
  lines.push(
    `Score: ${e.score}/100 (Grade ${e.grade})   Findings: ${diags.length}   Avoidable: -${e.potentialSavingsPct}% (${formatTokens(e.potentialTokensSaved)} tok / ${formatUsd(e.potentialUsdSaved)})`,
  );
  lines.push(`Scope: ${t.sessions} sessions · ${t.turns} turns · ${formatTokens(t.totalTokens)} total tokens`);
  lines.push('');

  if (diags.length === 0) {
    lines.push('No waste patterns detected — your sessions are lean and well-cached.');
    lines.push('');
    return lines.join('\n');
  }

  for (const d of diags) {
    lines.push(
      `[${d.code}] (${String(d.severity || 'medium').toUpperCase()}) ${d.title}`,
    );
    lines.push(
      `  Impact:  Save ~${formatTokens(d.estimatedTokensSaved)} tok (${formatUsd(d.estimatedUsdSaved)}) across ${d.affectedTurns} turns in ${d.affectedSessions} session(s)`,
    );
    lines.push(`  Fix:     ${d.fix}`);
    if (d.command) lines.push(`  Action:  ${d.command}`);
    if (Array.isArray(d.examples) && d.examples.length > 0) {
      lines.push(`  Seen in: ${d.examples.join(' | ')}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function renderMarkdownSummary(analysis) {
  const t = analysis.totals;
  const e = analysis.efficiency;
  const out = [];
  out.push('# TokenLens Usage Report');
  out.push('');
  out.push(`- **Efficiency Score:** ${e.score}/100 (Grade ${e.grade})`);
  out.push(`- **Total Tokens:** ${formatTokens(t.totalTokens)} (${Math.round(t.cacheHitRate * 100)}% prompt cache hit)`);
  out.push(`- **Estimated API Cost:** ${formatUsd(t.totalUsd)} (${t.quotaUnits.toFixed(1)} quota units)`);
  out.push(
    `- **Estimated Savings Available:** ${formatTokens(e.potentialTokensSaved)} tokens (${e.potentialSavingsPct}% / ${formatUsd(e.potentialUsdSaved)}, ~${e.quotaExtensionMultiplier}x quota lifespan)`,
  );
  out.push('');
  out.push('## Provider Breakdown');
  out.push('');
  out.push('| Provider | Sessions | Turns | Total Tokens | Cache Hit | Est. Cost |');
  out.push('| :--- | ---: | ---: | ---: | ---: | ---: |');
  for (const p of analysis.providers) {
    out.push(
      `| ${p.name} | ${p.sessions} | ${p.turns} | ${formatTokens(p.totalTokens)} | ${Math.round(p.cacheHitRate * 100)}% | ${formatUsd(p.usd)} |`,
    );
  }
  out.push('');
  out.push('## Usage Reduction Recommendations');
  out.push('');
  for (const d of analysis.diagnostics) {
    out.push(`### ${d.code} — ${d.title}`);
    out.push(`- **Impact:** Save ~${formatTokens(d.estimatedTokensSaved)} tokens (${formatUsd(d.estimatedUsdSaved)}) across ${d.affectedTurns} turns`);
    out.push(`- **Fix:** ${d.fix}`);
    out.push('');
  }
  return out.join('\n');
}

/**
 * Render an RFC-4180 CSV export of all tracked sessions (safe for Excel / Google Sheets).
 */
export function renderCsvReport(analysis) {
  const headers = [
    'Provider',
    'Project',
    'PrimaryModel',
    'Turns',
    'InputTokens',
    'CacheReadTokens',
    'OutputTokens',
    'TotalTokens',
    'PeakContextTokens',
    'CacheHitPct',
    'EstimatedUsd',
    'QuotaUnits',
    'EfficiencyScore',
    'Grade',
    'UpdatedAt',
  ];
  const csvEsc = (val) => {
    let s = String(val ?? '');
    if (typeof val !== 'number' && /^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [headers.join(',')];
  for (const s of analysis.sessions || []) {
    rows.push(
      [
        s.providerName || s.provider,
        s.project,
        s.primaryModel,
        s.turnCount,
        s.inputTokens,
        s.cacheReadTokens,
        s.outputTokens,
        s.totalTokens,
        s.peakContextTokens,
        Math.round((s.cacheHitRate || 0) * 100),
        s.usd,
        s.quotaUnits,
        s.efficiencyScore,
        s.grade,
        s.updatedAt,
      ]
        .map(csvEsc)
        .join(','),
    );
  }
  return rows.join('\n') + '\n';
}

/**
 * Render a compact, privacy-safe share card for X/Twitter, Reddit, or Discord.
 * Contains ONLY aggregate stats — zero prompts, repo names, or file paths.
 */
export function renderShareCard(analysis, { markdown = false } = {}) {
  const t = analysis.totals;
  const e = analysis.efficiency;
  const cachePct = Math.round((t.cacheHitRate || 0) * 100);
  const topLeak = [...(analysis.diagnostics || [])].sort(
    (a, b) => (b.estimatedTokensSaved || 0) - (a.estimatedTokensSaved || 0),
  )[0];
  const shortLeakTitle = topLeak
    ? `${topLeak.title.replace(/ in Long Uncompacted Sessions| Used on Simple Turns| Bloating Context Window| & Idle TTL Breaks/g, '')} (-${formatTokens(topLeak.estimatedTokensSaved)} tok)`
    : 'None detected — clean usage!';

  const savingsPct = Math.round(e.potentialSavingsPct || 0);
  if (markdown) {
    const providerList = (analysis.providers || [])
      .slice(0, 4)
      .map((p) => `${p.name} (${Math.round(p.sharePct)}%)`)
      .join(' · ');
    return [
      `### TokenLens Scorecard — Grade **${e.grade}** (${e.score}/100)`,
      `- **Tokens:** ${formatTokens(t.totalTokens)} (${cachePct}% cache hit) · **Est. Cost:** ${formatUsd(t.totalUsd)}`,
      `- **Avoidable Waste:** -${savingsPct}% (${formatTokens(e.potentialTokensSaved)} tok / ${formatUsd(e.potentialUsdSaved)}) → **${e.quotaExtensionMultiplier}x longer quota**`,
      `- **Biggest Leak:** ${shortLeakTitle}`,
      ...(providerList ? [`- **Tools:** ${providerList}`] : []),
      '',
      `> Check yours locally (zero uploads): \`npx @dankomaster/tokenlens share\``,
    ].join('\n');
  }

  const W = 57;
  const pad = (str) => {
    const clipped = str.length > W - 4 ? str.slice(0, W - 5) + '…' : str;
    return `│  ${clipped.padEnd(W - 4)}  │`;
  };
  const top = `╭${'─'.repeat(W)}╮`;
  const mid = `├${'─'.repeat(W)}┤`;
  const bot = `╰${'─'.repeat(W)}╯`;

  const lines = [
    '',
    top,
    pad(`TokenLens Scorecard · Grade ${e.grade} (${e.score}/100)`),
    mid,
    pad(`Tokens       ${formatTokens(t.totalTokens)}  (${cachePct}% cache hit)`),
    pad(`Est. Cost    ${formatUsd(t.totalUsd)}  across ${t.sessions} sessions (${t.turns} turns)`),
    pad(`Avoidable    -${savingsPct}% waste (-${formatTokens(e.potentialTokensSaved)} tok / ${formatUsd(e.potentialUsdSaved)})`),
    pad(`Quota Gain   ${e.quotaExtensionMultiplier}x longer quota`),
    pad(`Biggest Leak ${shortLeakTitle}`),
  ];

  const topProviders = (analysis.providers || []).slice(0, 4);
  if (topProviders.length > 0) {
    lines.push(mid);
    for (const p of topProviders) {
      const label = p.name.slice(0, 12).padEnd(12);
      const pct = `${Math.round(p.sharePct)}%`.padStart(4);
      lines.push(pad(`${label} ${bar((p.sharePct || 0) / 100, 18)} ${pct}`));
    }
  }

  lines.push(mid);
  lines.push(pad('100% local · Zero prompts or paths included'));
  lines.push(pad('Run yours: npx @dankomaster/tokenlens share'));
  lines.push(bot);
  lines.push('');

  return lines.join('\n');
}

function formatDurationMin(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h <= 0) return `${rem}m`;
  return `${h}h ${String(rem).padStart(2, '0')}m`;
}

function formatClockRange(startIso, endIso) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const pad2 = (n) => String(n).padStart(2, '0');
  const day = `${s.getFullYear()}-${pad2(s.getMonth() + 1)}-${pad2(s.getDate())}`;
  const t1 = `${pad2(s.getHours())}:${pad2(s.getMinutes())}`;
  const t2 = `${pad2(e.getHours())}:${pad2(e.getMinutes())}`;
  return `${day} ${t1}–${t2}`;
}

/**
 * Render a daily / weekly / monthly usage table (drop-in style for CLI workflows).
 */
export function renderPeriodTable(rows, { granularity = 'daily', modeLabel = 'live', breakdown = false } = {}) {
  const titleLabel = granularity[0].toUpperCase() + granularity.slice(1);
  const periodCol = granularity === 'monthly' ? 'Month' : granularity === 'weekly' ? 'Week Of' : 'Date';
  const lines = [];

  lines.push('');
  lines.push(`TokenLens — ${titleLabel} Usage (${modeLabel.toUpperCase()})`);
  lines.push('═'.repeat(88));

  if (!rows || rows.length === 0) {
    lines.push('No usage recorded for this date range.');
    lines.push('');
    return lines.join('\n');
  }

  const header =
    `  ${periodCol.padEnd(16)} ${'Turns'.padStart(6)} ${'Input'.padStart(9)} ${'Cache Rd'.padStart(10)} ${'Output'.padStart(9)} ${'Total'.padStart(10)} ${'Cache%'.padStart(7)} ${'Est. Cost'.padStart(10)}`;
  lines.push(header);
  lines.push('─'.repeat(88));

  let totTurns = 0;
  let totIn = 0;
  let totCache = 0;
  let totWrite = 0;
  let totOut = 0;
  let totAll = 0;
  let totUsd = 0;

  for (const r of rows) {
    totTurns += r.turns;
    totIn += r.inputTokens;
    totCache += r.cacheReadTokens;
    totWrite += r.cacheWriteTokens || 0;
    totOut += r.outputTokens;
    totAll += r.totalTokens;
    totUsd += r.usd;

    lines.push(
      `  ${r.period.padEnd(16)} ${String(r.turns).padStart(6)} ${formatTokens(r.inputTokens).padStart(9)} ${formatTokens(r.cacheReadTokens).padStart(10)} ${formatTokens(r.outputTokens).padStart(9)} ${formatTokens(r.totalTokens).padStart(10)} ${`${Math.round((r.cacheHitRate || 0) * 100)}%`.padStart(7)} ${formatUsd(r.usd).padStart(10)}`,
    );

    if (breakdown && Array.isArray(r.breakdown)) {
      for (const p of r.breakdown) {
        const rawLabel = `  └ ${p.name}`;
        const pName = (rawLabel.length > 16 ? rawLabel.slice(0, 15) + '…' : rawLabel).padEnd(16);
        lines.push(
          `  ${pName} ${String(p.turns).padStart(6)} ${formatTokens(p.inputTokens).padStart(9)} ${formatTokens(p.cacheReadTokens).padStart(10)} ${formatTokens(p.outputTokens).padStart(9)} ${formatTokens(p.totalTokens).padStart(10)} ${`${Math.round((p.cacheHitRate || 0) * 100)}%`.padStart(7)} ${formatUsd(p.usd).padStart(10)}`,
        );
      }
    }
  }

  const totPrompt = totIn + totCache + totWrite;
  const totCachePct = totPrompt > 0 ? Math.round((totCache / totPrompt) * 100) : 0;

  lines.push('─'.repeat(88));
  lines.push(
    `  ${'TOTAL'.padEnd(16)} ${String(totTurns).padStart(6)} ${formatTokens(totIn).padStart(9)} ${formatTokens(totCache).padStart(10)} ${formatTokens(totOut).padStart(9)} ${formatTokens(totAll).padStart(10)} ${`${totCachePct}%`.padStart(7)} ${formatUsd(totUsd).padStart(10)}`,
  );
  lines.push('');
  return lines.join('\n');
}

export function renderPeriodCsv(rows) {
  const headers = ['Period', 'Sessions', 'Turns', 'InputTokens', 'CacheReadTokens', 'OutputTokens', 'TotalTokens', 'CacheHitPct', 'EstimatedUsd', 'QuotaUnits'];
  const out = [headers.join(',')];
  for (const r of rows || []) {
    out.push(
      [
        r.period,
        r.sessions,
        r.turns,
        r.inputTokens,
        r.cacheReadTokens,
        r.outputTokens,
        r.totalTokens,
        Math.round((r.cacheHitRate || 0) * 100),
        r.usd,
        r.quotaUnits,
      ].join(','),
    );
  }
  return out.join('\n') + '\n';
}

/**
 * Render a ranked sessions table showing which chats/projects burned the most tokens.
 */
export function renderSessionsTable(analysis, { limit = 15, sort = 'tokens', modeLabel = 'live' } = {}) {
  const compactThreshold = analysis.thresholds?.compactContextTokens || 60_000;
  const sessions = [...(analysis.sessions || [])];
  if (sort === 'cost' || sort === 'usd') {
    sessions.sort((a, b) => (b.usd || 0) - (a.usd || 0));
  } else if (sort === 'context' || sort === 'peak') {
    sessions.sort((a, b) => (b.peakContextTokens || 0) - (a.peakContextTokens || 0));
  } else {
    sessions.sort((a, b) => (b.totalTokens || 0) - (a.totalTokens || 0));
  }

  const shown = sessions.slice(0, Math.max(1, limit));
  const lines = [];
  lines.push('');
  lines.push(`TokenLens — Top Sessions by ${sort} (${modeLabel.toUpperCase()})`);
  lines.push('═'.repeat(96));

  if (shown.length === 0) {
    lines.push('No sessions found.');
    lines.push('');
    return lines.join('\n');
  }

  const clip = (str, w) => (str.length > w ? str.slice(0, w - 1) + '…' : str).padEnd(w);
  lines.push(
    `  ${'Tool'.padEnd(12)} ${'Project'.padEnd(18)} ${'Model'.padEnd(22)} ${'Turns'.padStart(5)} ${'Peak Ctx'.padStart(10)} ${'Total'.padStart(9)} ${'Cost'.padStart(8)} ${'Grade'.padStart(5)}`,
  );
  lines.push('─'.repeat(96));

  for (const s of shown) {
    const tool = clip(String(s.providerName || s.provider), 12);
    const proj = clip(String(s.project || 'unknown'), 18);
    const model = clip(String(s.primaryModel || 'Unknown'), 22);
    const peakStr = `${formatTokens(s.peakContextTokens)}${s.peakContextTokens >= compactThreshold ? '!' : ''}`;
    lines.push(
      `  ${tool} ${proj} ${model} ${String(s.turnCount).padStart(5)} ${peakStr.padStart(10)} ${formatTokens(s.totalTokens).padStart(9)} ${formatUsd(s.usd).padStart(8)} ${String(s.grade).padStart(5)}`,
    );
  }

  lines.push('─'.repeat(96));
  lines.push(
    `  Showing ${shown.length} of ${sessions.length} sessions · "!" marks sessions past ${formatTokens(compactThreshold)} context (run /compact)`,
  );
  lines.push('');
  return lines.join('\n');
}

/**
 * Render the 5-hour rolling quota block monitor & burn rate projection.
 */
export function renderBlocksReport(blockInfo, analysis, { modeLabel = 'live' } = {}) {
  const active = blockInfo?.activeBlock;
  const blocks = blockInfo?.blocks || [];
  const compactThreshold = analysis?.thresholds?.compactContextTokens || 60_000;
  const lines = [];

  lines.push('');
  lines.push(`TokenLens — ${blockInfo?.windowHours || 5}h Rolling Quota Windows (${modeLabel.toUpperCase()})`);
  lines.push('═'.repeat(84));

  if (active) {
    const progressBar = bar((active.windowElapsedPct || 0) / 100, 26);
    lines.push(`  ACTIVE WINDOW  ${formatClockRange(active.startedAt, active.endsAt)}  (${formatDurationMin(active.remainingMinutes)} until reset)`);
    lines.push(`  Window Time    ${progressBar}  ${Math.round(active.windowElapsedPct)}% elapsed`);
    lines.push(
      `  Used So Far    ${formatTokens(active.totalTokens)} tok  (${Math.round(active.cacheHitRate * 100)}% cache) · ${formatUsd(active.usd)} · ${active.turns} turns`,
    );
    lines.push(
      `  Burn Rate      ${formatTokens(active.tokensPerMinute)} tok/min · ${formatUsd(active.usdPerHour)}/hr  →  Projected 5h: ${formatTokens(active.projectedTokens)} (${formatUsd(active.projectedUsd)})`,
    );
    if (active.needsCompact) {
      lines.push(
        `  Warning        Peak context reached ${formatTokens(active.peakContextTokens)} (>= ${formatTokens(compactThreshold)}). Run /compact to slow burn.`,
      );
    }
    lines.push('');
  } else {
    lines.push('  No active 5-hour window right now (most recent activity is older than 5 hours).');
    lines.push('');
  }

  if (blocks.length > 0) {
    lines.push('Recent 5-Hour Blocks');
    lines.push('─'.repeat(84));
    lines.push(
      `  ${'Window'.padEnd(24)} ${'Status'.padEnd(8)} ${'Turns'.padStart(5)} ${'Total'.padStart(9)} ${'Peak Ctx'.padStart(9)} ${'Cache%'.padStart(7)} ${'Est. Cost'.padStart(10)}`,
    );
    for (const b of blocks.slice(-8).reverse()) {
      const status = b.isActive ? 'ACTIVE' : 'closed';
      lines.push(
        `  ${formatClockRange(b.startedAt, b.endsAt).padEnd(24)} ${status.padEnd(8)} ${String(b.turns).padStart(5)} ${formatTokens(b.totalTokens).padStart(9)} ${formatTokens(b.peakContextTokens).padStart(9)} ${`${Math.round(b.cacheHitRate * 100)}%`.padStart(7)} ${formatUsd(b.usd).padStart(10)}`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Render an ultra-compact single-line status bar for Claude Code statusLine, tmux, or shell prompts.
 */
export function renderStatusLine(analysis, blockInfo) {
  const active = blockInfo?.activeBlock;
  const e = analysis.efficiency;
  const t = analysis.totals;
  const compactThreshold = analysis.thresholds?.compactContextTokens || 60_000;

  if (!active && t.turns === 0) {
    return 'TokenLens: idle (no local sessions yet)';
  }

  const label = active ? '5h' : 'total';
  const tokens = active ? active.totalTokens : t.totalTokens;
  const usd = active ? active.usd : t.totalUsd;
  const cachePct = Math.round(((active ? active.cacheHitRate : t.cacheHitRate) || 0) * 100);
  const peak = active ? active.peakContextTokens : t.peakContextTokens;

  const parts = [
    `TokenLens ${label}: ${formatTokens(tokens)} tok`,
    formatUsd(usd),
    `${cachePct}% cache`,
    `Grade ${e.grade}`,
  ];
  if (active && active.remainingMinutes > 0) {
    parts.push(`resets ${formatDurationMin(active.remainingMinutes)}`);
  }
  if (peak >= compactThreshold) {
    parts.push(`/compact (${formatTokens(peak)} ctx)`);
  }
  return parts.join(' · ');
}

/**
 * Generate a self-contained static HTML dashboard snapshot with embedded data.
 */
export function buildStaticHtmlReport(payload) {
  const html = fs.readFileSync(path.join(UI_DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(UI_DIR, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(UI_DIR, 'app.js'), 'utf8');

  // Escape '<' and line separators so untrusted prompts can never break out of <script>
  const safeJson = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return html
    .replace('<link rel="stylesheet" href="/styles.css" />', () => `<style>\n${css}\n</style>`)
    .replace(
      '<script type="module" src="/app.js"></script>',
      () => `<script>window.__TOKENLENS_SNAPSHOT__ = ${safeJson};</script>\n<script type="module">\n${js}\n</script>`,
    );
}
