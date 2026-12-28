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
    const s = String(val ?? '');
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

/**
 * Generate a self-contained static HTML dashboard snapshot with embedded data.
 */
export function buildStaticHtmlReport(payload) {
  const html = fs.readFileSync(path.join(UI_DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(UI_DIR, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(UI_DIR, 'app.js'), 'utf8');

  const safeJson = JSON.stringify(payload).replace(/<\/script/gi, '<\\/script');

  return html
    .replace('<link rel="stylesheet" href="/styles.css" />', () => `<style>\n${css}\n</style>`)
    .replace(
      '<script type="module" src="/app.js"></script>',
      () => `<script>window.__TOKENLENS_SNAPSHOT__ = ${safeJson};</script>\n<script type="module">\n${js}\n</script>`,
    );
}
