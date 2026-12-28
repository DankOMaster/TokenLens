import { formatTokens, formatUsd } from './report.js';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  blue: '\x1b[34m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
};

function c(color, text) {
  return process.stdout.isTTY ? `${ANSI[color] || ''}${text}${ANSI.reset}` : text;
}

function gaugeBar(frac, width = 24, color = 'cyan') {
  const clamped = Math.max(0, Math.min(1, frac));
  const filled = Math.round(clamped * width);
  return c(color, '█'.repeat(filled)) + c('dim', '░'.repeat(width - filled));
}

export function renderLiveTuiFrame(analysis, mode = 'live') {
  const t = analysis.totals;
  const e = analysis.efficiency;
  const gradeColor = e.score >= 80 ? 'green' : e.score >= 65 ? 'yellow' : 'red';
  const cachePct = Math.round((t.cacheHitRate || 0) * 100);

  const lines = [];
  lines.push(
    `${c('bold', c('cyan', 'TokenLens Live Monitor'))}  ${c('dim', `[${mode.toUpperCase()}]`)}  ${c('dim', new Date().toLocaleTimeString())}`,
  );
  lines.push(c('dim', '─'.repeat(76)));

  lines.push(
    `Tokens: ${c('bold', formatTokens(t.totalTokens))}  ` +
      `Cost: ${c('bold', formatUsd(t.totalUsd))}  ` +
      `Cache Hit: ${c(cachePct >= 70 ? 'green' : 'yellow', `${cachePct}%`)}  ` +
      `Score: ${c(gradeColor, `${e.score}/100 (${e.grade})`)}  ` +
      `Save: ${c('green', `-${Math.round(e.potentialSavingsPct || 0)}% (${e.quotaExtensionMultiplier}x quota)`)}`,
  );

  const active5h = analysis.rolling5h?.activeBlock;
  if (active5h) {
    const remH = Math.floor(active5h.remainingMinutes / 60);
    const remM = String(active5h.remainingMinutes % 60).padStart(2, '0');
    lines.push(
      `${c('cyan', '5h Window:')} ${formatTokens(active5h.totalTokens)} tok (${formatUsd(active5h.usd)})  ` +
        `Burn: ${c('yellow', `${formatTokens(active5h.tokensPerMinute)}/min`)} (${formatUsd(active5h.usdPerHour)}/hr)  ` +
        `Resets: ${c('bold', `${remH}h ${remM}m`)}`,
    );
  }
  lines.push('');

  lines.push(c('bold', 'Providers'));
  const maxP = Math.max(1, ...analysis.providers.map((p) => p.totalTokens));
  for (const p of analysis.providers) {
    const color =
      p.id === 'antigravity' ? 'cyan' : p.id === 'claude-code' ? 'yellow' : p.id === 'codex' ? 'green' : 'magenta';
    lines.push(
      `  ${p.name.padEnd(13)} ${gaugeBar(p.totalTokens / maxP, 26, color)} ${`${p.sharePct.toFixed(0)}%`.padStart(4)}  ${formatTokens(p.totalTokens).padStart(7)}  ${formatUsd(p.usd).padStart(7)}`,
    );
  }
  lines.push('');

  lines.push(c('bold', 'Recent Prompts Eating Usage'));
  for (const turn of (analysis.recentTurns || []).slice(0, 6)) {
    const warns = (turn.warnings || []).length > 0 ? c('red', ` [${turn.warnings.join(', ')}]`) : c('green', ' [clean]');
    const prompt = String(turn.prompt || '').slice(0, 42).padEnd(42);
    lines.push(
      `  ${c('dim', turn.provider.slice(0, 6).padEnd(6))} ${prompt} ${c('bold', formatTokens(turn.totalTokens).padStart(7))} ${formatUsd(turn.usd).padStart(7)}${warns}`,
    );
  }
  lines.push('');

  if (analysis.diagnostics.length > 0) {
    const top = analysis.diagnostics[0];
    lines.push(
      `${c('green', 'Top Fix')} [${top.code}]: ${top.title} ${c('dim', `(save ~${formatTokens(top.estimatedTokensSaved)} tok)`)}`,
    );
    lines.push(`  → ${top.fix}`);
  }
  lines.push('');
  lines.push(c('dim', 'Refreshing every 2.5s · Press Ctrl+C to exit · Run `tokenlens ui` for full web charts'));

  return lines.join('\n');
}
