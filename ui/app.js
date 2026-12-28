const state = {
  payload: null,
  initialSnapshot: null,
  activeTab: 'overview',
  providerFilter: 'all',
  dateRangeDays: 'all',
  selectedDay: null,
  breakdownView: 'provider',
  selectedSessionId: null,
  safeView: false,
  fixTab: 'rules',
  ignoreTarget: '.claudeignore',
  promptSearch: '',
  promptSort: 'recent',
  promptIssuesOnly: false,
  promptLimit: 6,
  dialogContext: { turns: [], idx: 0 },
  lastTurnIds: new Set(),
  whatIf: {
    compactAt: 55_000,
    routeSimpleTurns: true,
    trimToolOutputs: true,
  },
  lab: {
    prompt: 'Refactor our checkout webhook handler to add idempotency keys and retry handling, then run the unit test file.',
    contextTokens: 80_000,
    outputTokens: 1_200,
    cacheWarm: true,
  },
};

const LAB_MODELS = [
  { id: 'claude-opus-4-6', label: 'Claude Opus 4.6', providerId: 'claude-code', provider: 'Claude Code', color: '#fb923c', inRate: 5.0, cacheRate: 0.5, outRate: 25.0, weight: 3.5 },
  { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', providerId: 'claude-code', provider: 'Claude Code', color: '#fb923c', inRate: 3.0, cacheRate: 0.3, outRate: 15.0, weight: 1.8 },
  { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)', providerId: 'antigravity', provider: 'Antigravity', color: '#38bdf8', inRate: 2.5, cacheRate: 0.25, outRate: 15.0, weight: 3.2 },
  { id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex', providerId: 'codex', provider: 'Codex', color: '#34d399', inRate: 1.75, cacheRate: 0.175, outRate: 14.0, weight: 2.4 },
  { id: 'gemini-3.1-pro', label: 'Gemini 3.1 Pro', providerId: 'gemini-cli', provider: 'Gemini CLI', color: '#818cf8', inRate: 2.0, cacheRate: 0.2, outRate: 12.0, weight: 2.4 },
  { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', providerId: 'claude-code', provider: 'Claude Code', color: '#fb923c', inRate: 1.0, cacheRate: 0.1, outRate: 5.0, weight: 0.5 },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', providerId: 'antigravity', provider: 'Antigravity', color: '#38bdf8', inRate: 0.3, cacheRate: 0.03, outRate: 2.5, weight: 0.5 },
  { id: 'gemini-3-flash', label: 'Gemini 3 Flash', providerId: 'gemini-cli', provider: 'Gemini CLI', color: '#818cf8', inRate: 0.5, cacheRate: 0.05, outRate: 3.0, weight: 0.5 },
  { id: 'deepseek-chat', label: 'DeepSeek V3', providerId: 'opencode', provider: 'OpenCode', color: '#2dd4bf', inRate: 0.27, cacheRate: 0.07, outRate: 1.1, weight: 0.35 },
  { id: 'gpt-5-mini', label: 'GPT-5 Mini', providerId: 'codex', provider: 'Codex', color: '#34d399', inRate: 0.25, cacheRate: 0.025, outRate: 2.0, weight: 0.4 },
];

const LAB_PRESETS = {
  git: { prompt: 'Check git status and list uncommitted files', contextTokens: 45_000, outputTokens: 200, cacheWarm: true },
  bug: { prompt: 'Inspect the failing timeout assertion in tests/webhook.test.ts lines 80-135 and fix the mock timer', contextTokens: 95_000, outputTokens: 1_200, cacheWarm: false },
  refactor: { prompt: 'Refactor our checkout webhook handler to add idempotency keys and retry handling, then run the unit test file.', contextTokens: 130_000, outputTokens: 4_000, cacheWarm: true },
};

const COMPACT_HANDOFF_PROMPT =
  'Pause and write a 5-bullet handoff summary (goal, files changed, key decisions, open issue, next step) so I can run /compact and continue in a fresh context.';

const WARNING_INFO = {
  snowball: { text: 'Long chat', cls: '', tip: 'Run /compact or start a new chat once context passes 60k tokens.' },
  'cold-cache': { text: 'Cold cache', cls: '', tip: 'Batch related edits within 5 minutes so prompt cache stays warm.' },
  overkill: { text: 'Heavy model', cls: 'amber', tip: 'Use Hydrogen, Flash, Haiku, or Mini for quick checks and small edits.' },
  'tool-bloat': { text: 'Large log', cls: '', tip: 'Pass line ranges when reading files and trim verbose command output.' },
  reread: { text: 'Re-read', cls: 'amber', tip: 'Avoid reading the exact same file multiple times in one session.' },
  thrash: { text: 'Retry loop', cls: '', tip: 'Stop after 2 failed runs and target a single failing test.' },
  'high-thinking': { text: 'High thinking', cls: 'amber', tip: 'Lower reasoning effort to Medium or Low on straightforward edits.' },
};

const DIAG_WARNING_KEY = {
  TL001: 'snowball',
  TL002: 'cold-cache',
  TL003: 'overkill',
  TL004: 'tool-bloat',
  TL005: 'reread',
  TL006: 'thrash',
  TL007: 'high-thinking',
};

const $ = (id) => document.getElementById(id);

function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

function fmtUsd(n) {
  const v = Number(n) || 0;
  if (v > 0 && v < 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(2)}`;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeColor(color) {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(color || '')) ? color : '#38bdf8';
}

function safeProject(name, idx = 0) {
  if (!state.safeView) return name || 'workspace';
  const suffix = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
  return `project-${suffix}`;
}

function safePrompt(text, idx = 0) {
  if (!state.safeView) return text || '(agent turn)';
  return `Private prompt #${idx + 1} (hidden in Safe View)`;
}

function toLocalDayKey(isoOrMs) {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs || '');
  const dt = new Date(Number.isFinite(ms) ? ms : Date.now());
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
}

function savePref(key, val) {
  try {
    localStorage.setItem(`tokenlens:${key}`, String(val));
  } catch {
    // ignore private browsing / sandboxed storage errors
  }
}

function loadPref(key) {
  try {
    return localStorage.getItem(`tokenlens:${key}`);
  } catch {
    return null;
  }
}

function computeClientRolling5h(sessions, compactThreshold = 60_000, nowMs = Date.now()) {
  const windowHours = 5;
  const windowMs = windowHours * 3_600_000;
  const turns = [];
  for (const s of sessions || []) {
    for (const t of s.turns || []) {
      const tsMs = Date.parse(t.timestamp || '');
      if (Number.isFinite(tsMs)) {
        turns.push({ ...t, tsMs, providerName: s.providerName || s.provider });
      }
    }
  }
  turns.sort((a, b) => a.tsMs - b.tsMs);

  const blocks = [];
  let cur = null;
  for (const t of turns) {
    if (!cur || t.tsMs >= cur.endMs) {
      const start = new Date(t.tsMs);
      start.setMinutes(0, 0, 0);
      const startMs = start.getTime();
      cur = {
        startMs,
        endMs: startMs + windowMs,
        turns: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        usd: 0,
        peakContextTokens: 0,
        firstTurnMs: t.tsMs,
        lastTurnMs: t.tsMs,
      };
      blocks.push(cur);
    }
    cur.turns++;
    cur.inputTokens += t.inputTokens || 0;
    cur.cacheReadTokens += t.cacheReadTokens || 0;
    cur.cacheWriteTokens += t.cacheWriteTokens || 0;
    cur.outputTokens += t.outputTokens || 0;
    cur.totalTokens += t.totalTokens || 0;
    cur.usd += t.usd || 0;
    cur.peakContextTokens = Math.max(cur.peakContextTokens, t.contextTokens || 0);
    cur.lastTurnMs = Math.max(cur.lastTurnMs, t.tsMs);
  }

  const formatted = blocks.map((b) => {
    const isActive = nowMs >= b.startMs && nowMs < b.endMs;
    const elapsedMs = isActive
      ? Math.max(60_000, nowMs - b.firstTurnMs)
      : Math.max(60_000, b.lastTurnMs - b.firstTurnMs + 60_000);
    const elapsedMin = Math.max(1, Math.round(elapsedMs / 60_000));
    const remainingMin = isActive ? Math.max(0, Math.round((b.endMs - nowMs) / 60_000)) : 0;
    const promptAll = b.inputTokens + b.cacheReadTokens + b.cacheWriteTokens;
    const tokensPerMinute = Math.round(b.totalTokens / elapsedMin);
    const usdPerHour = Number(((b.usd / elapsedMin) * 60).toFixed(4));
    const projectedTokens = isActive ? Math.round(b.totalTokens + tokensPerMinute * remainingMin) : b.totalTokens;
    const projectedUsd = isActive ? Number((b.usd + (usdPerHour * remainingMin) / 60).toFixed(4)) : Number(b.usd.toFixed(4));
    const windowElapsedPct = isActive
      ? Number(Math.min(100, Math.max(0, ((nowMs - b.startMs) / windowMs) * 100)).toFixed(2))
      : 100;

    return {
      startedAt: new Date(b.startMs).toISOString(),
      endsAt: new Date(b.endMs).toISOString(),
      isActive,
      turns: b.turns,
      totalTokens: b.totalTokens,
      cacheHitRate: promptAll > 0 ? Number((b.cacheReadTokens / promptAll).toFixed(2)) : 0,
      usd: Number(b.usd.toFixed(4)),
      peakContextTokens: b.peakContextTokens,
      remainingMinutes: remainingMin,
      windowElapsedPct,
      tokensPerMinute,
      usdPerHour,
      projectedTokens,
      projectedUsd,
      needsCompact: b.peakContextTokens >= compactThreshold,
    };
  });

  return {
    windowHours,
    activeBlock: formatted.find((b) => b.isActive) || null,
    blocks: formatted,
  };
}

function getFilteredAnalysis() {
  if (!state.payload) return null;
  const full = state.payload.analysis;
  const hasProvider = state.providerFilter !== 'all';
  const days = state.dateRangeDays !== 'all' ? Number(state.dateRangeDays) : null;
  const dayFilter = state.selectedDay;
  if (!hasProvider && !days && !dayFilter) return full;

  const cutoffMs = days ? Date.now() - days * 86_400_000 : null;
  const compactThreshold = full.thresholds?.compactContextTokens || 60_000;

  // Filter turns *inside* each session so totals match the exact selected time window
  const sessions = [];
  const allFilteredTurns = [];

  for (const s of full.sessions || []) {
    if (hasProvider && s.provider !== state.providerFilter) continue;
    const matchingTurns = (s.turns || []).filter((t) => {
      const tsMs = Date.parse(t.timestamp || '');
      if (cutoffMs && Number.isFinite(tsMs) && tsMs < cutoffMs) return false;
      if (dayFilter && toLocalDayKey(tsMs) !== dayFilter) return false;
      return true;
    });
    if (matchingTurns.length === 0) continue;

    const inputTokens = matchingTurns.reduce((a, t) => a + (t.inputTokens || 0), 0);
    const cacheReadTokens = matchingTurns.reduce((a, t) => a + (t.cacheReadTokens || 0), 0);
    const cacheWriteTokens = matchingTurns.reduce((a, t) => a + (t.cacheWriteTokens || 0), 0);
    const outputTokens = matchingTurns.reduce((a, t) => a + (t.outputTokens || 0), 0);
    const thinkingTokens = matchingTurns.reduce((a, t) => a + (t.thinkingTokens || 0), 0);
    const totalTokens = matchingTurns.reduce((a, t) => a + (t.totalTokens || 0), 0);
    const usd = Number(matchingTurns.reduce((a, t) => a + (t.usd || 0), 0).toFixed(4));
    const quotaUnits = Number(matchingTurns.reduce((a, t) => a + (t.quotaUnits || 0), 0).toFixed(2));
    const peakContextTokens = Math.max(0, ...matchingTurns.map((t) => t.contextTokens || 0));
    const promptAll = inputTokens + cacheReadTokens + cacheWriteTokens;
    const cacheHitRate = promptAll > 0 ? Number((cacheReadTokens / promptAll).toFixed(2)) : 0;

    const snowTurns = matchingTurns.filter((t) => t.warnings?.includes('snowball')).length;
    const penalty =
      Math.min(35, (snowTurns / Math.max(1, matchingTurns.length)) * 50) +
      Math.min(30, Math.max(0, 0.72 - cacheHitRate) * 48) +
      Math.min(20, matchingTurns.filter((t) => t.warnings?.includes('overkill')).length * 5) +
      Math.min(15, matchingTurns.filter((t) => t.warnings?.includes('tool-bloat')).length * 6);
    const efficiencyScore = Math.max(15, Math.min(100, Math.round(100 - penalty)));
    const grade = efficiencyScore >= 90 ? 'A' : efficiencyScore >= 80 ? 'B' : efficiencyScore >= 68 ? 'C' : efficiencyScore >= 54 ? 'D' : 'F';

    sessions.push({
      ...s,
      turnCount: matchingTurns.length,
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      outputTokens,
      thinkingTokens,
      totalTokens,
      usd,
      quotaUnits,
      peakContextTokens,
      cacheHitRate,
      efficiencyScore,
      grade,
      turns: matchingTurns,
    });
    allFilteredTurns.push(...matchingTurns);
  }

  allFilteredTurns.sort((a, b) => Date.parse(b.timestamp || '') - Date.parse(a.timestamp || ''));

  const totals = {
    sessions: sessions.length,
    turns: allFilteredTurns.length,
    inputTokens: sessions.reduce((a, s) => a + s.inputTokens, 0),
    cacheReadTokens: sessions.reduce((a, s) => a + s.cacheReadTokens, 0),
    cacheWriteTokens: sessions.reduce((a, s) => a + (s.cacheWriteTokens || 0), 0),
    outputTokens: sessions.reduce((a, s) => a + s.outputTokens, 0),
    thinkingTokens: sessions.reduce((a, s) => a + (s.thinkingTokens || 0), 0),
    totalTokens: sessions.reduce((a, s) => a + s.totalTokens, 0),
    totalUsd: Number(sessions.reduce((a, s) => a + s.usd, 0).toFixed(4)),
    quotaUnits: Number(sessions.reduce((a, s) => a + s.quotaUnits, 0).toFixed(2)),
    peakContextTokens: Math.max(0, ...sessions.map((s) => s.peakContextTokens || 0)),
    cacheHitRate: 0,
  };
  const promptAll = totals.inputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
  totals.cacheHitRate = promptAll > 0 ? totals.cacheReadTokens / promptAll : 0;

  // Rebuild providers, models, tools, and timeline strictly from filtered turns
  const pMap = new Map();
  const mMap = new Map();
  const hMap = new Map();
  const toolMap = new Map();

  for (const s of sessions) {
    const pCur = pMap.get(s.provider) || {
      id: s.provider,
      name: s.providerName || s.provider,
      color: s.providerColor || '#38bdf8',
      totalTokens: 0,
      usd: 0,
      sharePct: 0,
    };
    pCur.totalTokens += s.totalTokens;
    pCur.usd = Number((pCur.usd + s.usd).toFixed(4));
    pMap.set(s.provider, pCur);

    for (const t of s.turns || []) {
      const mKey = t.modelLabel || t.model || 'Unknown';
      const mCur = mMap.get(mKey) || { id: t.model, label: mKey, provider: s.provider, totalTokens: 0, usd: 0 };
      mCur.totalTokens += t.totalTokens;
      mCur.usd = Number((mCur.usd + t.usd).toFixed(4));
      mMap.set(mKey, mCur);

      const d = new Date(Date.parse(t.timestamp) || Date.now());
      d.setMinutes(0, 0, 0);
      const hk = d.toISOString();
      const hCur = hMap.get(hk) || { hour: hk, totalTokens: 0, usd: 0, turns: 0 };
      hCur.totalTokens += t.totalTokens;
      hCur.usd = Number((hCur.usd + t.usd).toFixed(4));
      hCur.turns += 1;
      hMap.set(hk, hCur);

      const tcs = t.toolCalls || [];
      const perBytes = tcs.length > 0 ? Math.round((t.toolOutputBytes || 0) / tcs.length) : 0;
      for (const tc of tcs) {
        const cur = toolMap.get(tc.name) || { name: tc.name, calls: 0, outputBytes: 0, estContextTokens: 0, providers: new Set() };
        cur.calls++;
        cur.outputBytes += perBytes;
        cur.estContextTokens += Math.round(perBytes / 4);
        cur.providers.add(s.provider);
        toolMap.set(tc.name, cur);
      }
    }
  }

  const providers = [...pMap.values()]
    .map((p) => ({ ...p, sharePct: totals.totalTokens > 0 ? Number(((p.totalTokens / totals.totalTokens) * 100).toFixed(2)) : 0 }))
    .sort((a, b) => b.totalTokens - a.totalTokens);
  const models = [...mMap.values()].sort((a, b) => b.usd - a.usd || b.totalTokens - a.totalTokens);
  const timeline = [...hMap.values()].sort((a, b) => a.hour.localeCompare(b.hour));
  const tools = [...toolMap.values()]
    .map((t) => ({ ...t, providers: [...t.providers] }))
    .sort((a, b) => b.outputBytes - a.outputBytes || b.calls - a.calls)
    .slice(0, 12);

  // Filter diagnostics accurately by provider AND time window (never over-report past filtered totals)
  const filteredDiagnostics = [];
  const hasTimeFilter = Boolean(cutoffMs || dayFilter);
  for (const d of full.diagnostics || []) {
    const warnKey = DIAG_WARNING_KEY[d.code];
    if (hasTimeFilter && warnKey) {
      const matching = allFilteredTurns.filter((t) => t.warnings?.includes(warnKey));
      if (matching.length === 0) continue;
      const baseTurns = hasProvider ? (d.byProvider?.[state.providerFilter]?.turns || d.affectedTurns) : d.affectedTurns;
      const baseTok = hasProvider ? (d.byProvider?.[state.providerFilter]?.estimatedTokensSaved || 0) : d.estimatedTokensSaved;
      const baseUsd = hasProvider ? (d.byProvider?.[state.providerFilter]?.estimatedUsdSaved || 0) : d.estimatedUsdSaved;
      const baseQuota = hasProvider ? (d.byProvider?.[state.providerFilter]?.estimatedQuotaSaved || 0) : d.estimatedQuotaSaved;
      const ratio = baseTurns > 0 ? Math.min(1, matching.length / baseTurns) : 1;
      filteredDiagnostics.push({
        ...d,
        affectedTurns: matching.length,
        estimatedTokensSaved: Math.min(totals.totalTokens, Math.round(baseTok * ratio)),
        estimatedUsdSaved: Number(Math.min(totals.totalUsd, baseUsd * ratio).toFixed(4)),
        estimatedQuotaSaved: Number(Math.min(totals.quotaUnits, baseQuota * ratio).toFixed(2)),
      });
    } else if (hasProvider) {
      const pStats = d.byProvider?.[state.providerFilter];
      if (!pStats || pStats.turns === 0) continue;
      filteredDiagnostics.push({
        ...d,
        affectedTurns: pStats.turns,
        estimatedTokensSaved: pStats.estimatedTokensSaved,
        estimatedUsdSaved: pStats.estimatedUsdSaved,
        estimatedQuotaSaved: pStats.estimatedQuotaSaved,
      });
    } else if (sessions.length > 0) {
      filteredDiagnostics.push(d);
    }
  }

  const potentialTokensSaved = Math.min(
    Math.round(totals.totalTokens * 0.72),
    filteredDiagnostics.reduce((sum, d) => sum + (d.estimatedTokensSaved || 0), 0),
  );
  const potentialUsdSaved = Number(
    Math.min(totals.totalUsd * 0.72, filteredDiagnostics.reduce((sum, d) => sum + (d.estimatedUsdSaved || 0), 0)).toFixed(4),
  );
  const potentialQuotaSaved = Number(
    Math.min(totals.quotaUnits * 0.72, filteredDiagnostics.reduce((sum, d) => sum + (d.estimatedQuotaSaved || 0), 0)).toFixed(2),
  );
  const wasteRatio = totals.totalTokens > 0 ? potentialTokensSaved / totals.totalTokens : 0;
  const score =
    totals.turns === 0
      ? 100
      : Math.max(18, Math.min(99, Math.round(100 - wasteRatio * 72 - Math.max(0, 0.7 - totals.cacheHitRate) * 28)));

  const efficiency = {
    score,
    grade: score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 68 ? 'C' : score >= 54 ? 'D' : 'F',
    potentialTokensSaved,
    potentialUsdSaved,
    potentialQuotaSaved,
    potentialSavingsPct: totals.totalTokens > 0 ? Number(((potentialTokensSaved / totals.totalTokens) * 100).toFixed(2)) : 0,
    quotaExtensionMultiplier:
      totals.quotaUnits > 0 && totals.quotaUnits > potentialQuotaSaved
        ? Number((totals.quotaUnits / (totals.quotaUnits - potentialQuotaSaved)).toFixed(2))
        : 1,
  };

  return {
    ...full,
    totals,
    efficiency,
    sessions,
    recentTurns: allFilteredTurns.slice(0, 60),
    providers,
    models,
    tools,
    timeline,
    diagnostics: filteredDiagnostics,
    rolling5h: computeClientRolling5h(sessions, compactThreshold),
  };
}

function renderAll() {
  const payload = state.payload;
  if (!payload) return;
  const analysis = getFilteredAnalysis();

  const isLive = payload.mode === 'live';
  const badge = $('btnModeBadge');
  badge.classList.toggle('live', isLive);
  $('liveStatusText').textContent =
    payload.mode === 'imported' ? 'Local File' : isLive ? 'Live' : 'Demo';

  // Hide simulator in Live mode so users never accidentally overwrite live local logs
  const simBtn = $('btnSimulateOne');
  if (simBtn) simBtn.classList.toggle('hidden', isLive);

  // Sync topbar selects & sources pill
  $('providerSelect').value = state.providerFilter;
  $('dateRangeSelect').value = state.dateRangeDays;
  const detectedSources = (payload.sources || []).filter((s) => s.detected || s.sessionsParsed > 0).length;
  const totalSources = (payload.sources || []).length || 8;
  $('sourcesCountText').textContent = `${detectedSources}/${totalSources} Tools`;

  $('badgeFindings').textContent = String(analysis.diagnostics.length);
  $('btnSafeView').classList.toggle('active-safe', state.safeView);
  $('btnSafeView').setAttribute('aria-pressed', String(state.safeView));
  $('btnSafeView').textContent = state.safeView ? 'Safe View: ON' : 'Safe View';

  // Sync default ignore filename from detected tools
  const recIgnore = payload.fixArtifacts?.recommendedIgnoreFiles?.[0];
  if (recIgnore && !state._userPickedIgnore) {
    state.ignoreTarget = recIgnore;
    const sel = $('ignoreTargetSelect');
    if (sel) sel.value = recIgnore;
  }

  renderFilterBar(payload);
  renderHero(analysis);
  renderKpis(analysis);
  renderSnowballChart(analysis);
  renderBreakdown(analysis);
  renderPromptList(analysis.recentTurns);
  renderWhatIf(analysis);
  renderDiagnostics(analysis);
  renderAutoFix(payload);
  renderPromptLab();
  renderSessionsTable(analysis);

  state.lastTurnIds = new Set(analysis.recentTurns.map((t) => t.id));
}

function renderFilterBar(payload) {
  const bar = $('activeFilterBar');
  const chips = [];

  if (payload.mode === 'imported') {
    chips.push('<span class="filter-chip">Source: Private Local File</span>');
  }
  if (state.providerFilter !== 'all') {
    const meta = payload.providerMeta?.[state.providerFilter];
    chips.push(`<span class="filter-chip">Tool: ${esc(meta?.name || state.providerFilter)}</span>`);
  }
  if (state.dateRangeDays !== 'all') {
    const labels = { '1': 'Last 24h', '7': 'Last 7 days', '30': 'Last 30 days' };
    chips.push(`<span class="filter-chip">Range: ${labels[state.dateRangeDays] || `${state.dateRangeDays}d`}</span>`);
  }
  if (state.selectedDay) {
    chips.push(`<span class="filter-chip">Day: ${esc(state.selectedDay)}</span>`);
  }

  if (chips.length === 0) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  const returnBtn =
    payload.mode === 'imported'
      ? '<button type="button" class="filter-clear-btn" id="btnExitImport">Return to Live/Demo</button>'
      : '';
  const clearFiltersBtn =
    state.providerFilter !== 'all' || state.dateRangeDays !== 'all' || state.selectedDay
      ? '<button type="button" class="filter-clear-btn" id="btnClearFilters">Clear filters</button>'
      : '';

  bar.classList.remove('hidden');
  bar.innerHTML = `
    <div class="filter-chips">
      <strong style="font-size:0.78rem;color:var(--sky)">Active View:</strong>
      ${chips.join('')}
    </div>
    <div class="head-actions">
      ${clearFiltersBtn}
      ${returnBtn}
    </div>
  `;

  $('btnClearFilters')?.addEventListener('click', () => {
    state.providerFilter = 'all';
    state.dateRangeDays = 'all';
    state.selectedDay = null;
    state.selectedSessionId = null;
    renderAll();
  });

  $('btnExitImport')?.addEventListener('click', async () => {
    if (window.__TOKENLENS_SNAPSHOT__) {
      state.payload = structuredClone(state.initialSnapshot);
      state.selectedSessionId = null;
      renderAll();
      showToast('Returned to demo view');
      return;
    }
    try {
      const res = await fetch('/api/snapshot');
      if (res.ok) {
        state.payload = await res.json();
        state.selectedSessionId = null;
        renderAll();
        showToast('Returned to local live view');
      }
    } catch {
      showToast('Could not reload local snapshot');
    }
  });
}

function renderHero(analysis) {
  const t = analysis.totals;
  const e = analysis.efficiency;

  if (t.turns === 0) {
    const hasFilters = state.providerFilter !== 'all' || state.dateRangeDays !== 'all' || Boolean(state.selectedDay);
    $('heroVerdict').innerHTML = `
      <div>
        <div class="hero-eyebrow">${hasFilters ? 'NO MATCHING ACTIVITY' : 'WAITING FOR LOGS'}</div>
        <h1 class="hero-title">${hasFilters ? 'No turns match your current filters.' : 'No local AI transcripts found yet.'}</h1>
        <p class="hero-sub">${
          hasFilters
            ? 'Clear the tool or date filter above to see all tracked usage.'
            : 'Drop any Claude Code, Codex, Antigravity, Gemini CLI, Cursor, Cline, OpenCode, or Aider log file here, or switch to Demo Mode to explore.'
        }</p>
      </div>
      <div class="hero-right">
        <div class="hero-buttons">
          ${hasFilters ? '<button type="button" class="btn-primary" id="btnHeroClear">Clear Filters</button>' : '<button type="button" class="btn-primary" id="btnHeroDrop">Drop Own Log</button><button type="button" class="btn-subtle" id="btnHeroDemo">Try Demo Mode</button>'}
        </div>
      </div>
    `;
    $('btnHeroClear')?.addEventListener('click', () => {
      state.providerFilter = 'all';
      state.dateRangeDays = 'all';
      state.selectedDay = null;
      renderAll();
    });
    $('btnHeroDrop')?.addEventListener('click', () => $('fileDropInput').click());
    $('btnHeroDemo')?.addEventListener('click', () => $('btnModeBadge').click());
    return;
  }

  const heaviest = [...(analysis.sessions || [])].sort((a, b) => b.peakContextTokens - a.peakContextTokens)[0];
  const usedPct = Math.min(100, Math.round((t.quotaUnits / 200) * 100));
  const optPct = Math.max(5, Math.round(usedPct / Math.max(1, e.quotaExtensionMultiplier)));

  const headline =
    e.potentialSavingsPct >= 15
      ? `Your AI quota can last ${e.quotaExtensionMultiplier}× longer.`
      : 'Your AI usage is lean and well-cached.';

  const sub =
    e.potentialSavingsPct >= 15 && heaviest
      ? `${Math.round(e.potentialSavingsPct)}% of tokens were avoidable — led by ${safeProject(heaviest.project, 0)} reaching ${fmtTokens(heaviest.peakContextTokens)} uncompacted tokens and flagship models on quick tasks.`
      : `${Math.round(t.cacheHitRate * 100)}% of input tokens hit prompt cache across ${t.turns} turns.`;

  const active5h = analysis.rolling5h?.activeBlock;
  let quotaHtml;
  if (active5h) {
    const remH = Math.floor(active5h.remainingMinutes / 60);
    const remM = String(active5h.remainingMinutes % 60).padStart(2, '0');
    const barPct = Math.max(6, Math.min(100, Math.round(active5h.windowElapsedPct || 0)));
    const compactPill = active5h.needsCompact
      ? '<span class="tag">/compact now</span>'
      : '<span class="tag good">Healthy ctx</span>';
    quotaHtml = `
      <div class="quota-meter">
        <div class="quota-meter-top">
          <span>5h window: <strong>${fmtTokens(active5h.totalTokens)}</strong> (${fmtTokens(active5h.tokensPerMinute)}/min)</span>
          ${compactPill}
        </div>
        <div class="track" style="height:6px">
          <div class="fill" style="width:${barPct}%;background:${active5h.needsCompact ? 'var(--amber)' : 'var(--sky)'}"></div>
        </div>
        <div class="quota-meter-sub">
          <span>${fmtUsd(active5h.usd)} used · est. ${fmtUsd(active5h.projectedUsd)}/5h</span>
          <span>resets in <strong>${remH}h ${remM}m</strong></span>
        </div>
      </div>
    `;
  } else {
    quotaHtml = `<div class="quota-inline">5h window est.: <strong>${usedPct}%</strong> used → <span style="color:var(--emerald)">${optPct}% optimized</span></div>`;
  }

  $('heroVerdict').innerHTML = `
    <div>
      <div class="hero-eyebrow">${e.potentialSavingsPct >= 15 ? 'BIGGEST OPPORTUNITY' : 'HEALTHY USAGE'}</div>
      <h1 class="hero-title">${esc(headline)}</h1>
      <p class="hero-sub">${esc(sub)}</p>
    </div>
    <div class="hero-right">
      <div class="hero-buttons">
        <button type="button" class="btn-primary" id="btnHeroFix">Show Me How →</button>
        <button type="button" class="btn-subtle" id="btnHeroShare">Share Card</button>
        <button type="button" class="btn-subtle" id="btnHeroDrop">Drop Log</button>
      </div>
      ${quotaHtml}
    </div>
  `;

  $('btnHeroFix').addEventListener('click', () => switchTab('savings'));
  $('btnHeroShare').addEventListener('click', renderShareCard);
  $('btnHeroDrop').addEventListener('click', () => $('fileDropInput').click());
}

function renderKpis(analysis) {
  const t = analysis.totals;
  const e = analysis.efficiency;
  const cachePct = Math.round((t.cacheHitRate || 0) * 100);
  const gradeColor = e.score >= 80 ? 'var(--emerald)' : e.score >= 65 ? 'var(--amber)' : 'var(--rose)';

  $('kpiGrid').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Tokens Used</div>
      <div class="kpi-val-row">
        <span class="kpi-val">${fmtTokens(t.totalTokens)}</span>
        <span class="bar-num">${fmtUsd(t.totalUsd)} est.</span>
      </div>
      <div class="kpi-note">${t.turns} turns · ${cachePct}% prompt cache hit</div>
    </div>

    <div class="kpi-card">
      <div class="kpi-label">Efficiency Score</div>
      <div class="kpi-val-row">
        <span class="kpi-val" style="color:${gradeColor}">${e.score}<small style="font-size:1rem;opacity:0.65">/100</small></span>
        <span class="grade grade-${e.grade}">${e.grade}</span>
      </div>
      <div class="kpi-note">${analysis.diagnostics.length} avoidable waste pattern${analysis.diagnostics.length === 1 ? '' : 's'} found</div>
    </div>

    <div class="kpi-card">
      <div class="kpi-label">Potential Savings</div>
      <div class="kpi-val-row">
        <span class="kpi-val" style="color:var(--emerald)">-${Math.round(e.potentialSavingsPct)}%</span>
        <span class="tag good">${e.quotaExtensionMultiplier}× quota</span>
      </div>
      <div class="kpi-note">Save ~${fmtTokens(e.potentialTokensSaved)} tokens (${fmtUsd(e.potentialUsdSaved)})</div>
    </div>
  `;
}

function renderSnowballChart(analysis) {
  const select = $('snowballSessionSelect');
  const stage = $('snowballChart');
  const sessions = analysis.sessions || [];

  if (sessions.length === 0) {
    select.innerHTML = '<option>No sessions</option>';
    stage.innerHTML = '<p class="muted">No turns recorded for this filter yet.</p>';
    return;
  }

  if (!state.selectedSessionId || !sessions.some((s) => s.id === state.selectedSessionId)) {
    const heaviest = [...sessions].sort((a, b) => b.peakContextTokens - a.peakContextTokens)[0];
    state.selectedSessionId = heaviest.id;
  }

  select.innerHTML = sessions
    .map(
      (s, i) =>
        `<option value="${esc(s.id)}" ${s.id === state.selectedSessionId ? 'selected' : ''}>${esc(s.providerName)} · ${esc(safeProject(s.project, i))}</option>`,
    )
    .join('');

  const session = sessions.find((s) => s.id === state.selectedSessionId) || sessions[0];
  const turns = session.turns || [];
  const threshold = analysis.thresholds?.compactContextTokens || 60_000;

  const W = 620;
  const H = 235;
  const pad = { top: 18, right: 16, bottom: 28, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxY = Math.max(threshold * 1.25, ...turns.map((t) => t.contextTokens), 20_000);
  const xOf = (idx) => (turns.length <= 1 ? pad.left + plotW / 2 : pad.left + (idx / (turns.length - 1)) * plotW);
  const yOf = (val) => pad.top + plotH - (val / maxY) * plotH;

  const pts = turns.map((t, idx) => ({ x: xOf(idx), y: yOf(t.contextTokens), turn: t, idx }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  const threshY = yOf(threshold);
  const gridLines = [0, 0.5, 1].map((f) => {
    const val = maxY * f;
    const y = yOf(val);
    return `
      <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.07" />
      <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--muted)" font-family="var(--mono)">${fmtTokens(val)}</text>
    `;
  });

  // Thin out X-axis labels cleanly on long sessions so labels never collide
  const labelStep = Math.max(1, Math.ceil(turns.length / 10));
  const dots = pts
    .map((p) => {
      const hot = p.turn.contextTokens > threshold;
      const showLabel = p.idx === 0 || p.idx === turns.length - 1 || p.idx % labelStep === 0;
      const avoidLastOverlap =
        p.idx !== turns.length - 1 && turns.length > 10 && turns.length - 1 - p.idx < Math.ceil(labelStep * 0.6);
      const labelEl =
        showLabel && !avoidLastOverlap
          ? `<text x="${p.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="var(--muted)" font-family="var(--mono)">T${p.idx + 1}</text>`
          : '';
      return `
        <g class="chart-pt" data-turn-idx="${p.idx}" style="cursor:pointer">
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12" fill="transparent" />
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${hot ? 5 : 4}" fill="${hot ? '#fb7185' : '#38bdf8'}" stroke="var(--surface)" stroke-width="2" />
          ${labelEl}
        </g>
      `;
    })
    .join('');

  stage.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Context growth over turns">
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      ${gridLines.join('')}
      <line x1="${pad.left}" y1="${threshY.toFixed(1)}" x2="${W - pad.right}" y2="${threshY.toFixed(1)}" stroke="#fb7185" stroke-width="1.4" stroke-dasharray="5 4" />
      <text x="${W - pad.right - 2}" y="${(threshY - 6).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="600" fill="#fb7185">/compact at ${fmtTokens(threshold)}</text>
      <path d="${areaPath}" fill="url(#areaGrad)" />
      <path d="${linePath}" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}
    </svg>
    <div class="chart-tooltip hidden" id="snowballTooltip"></div>
  `;

  const tooltip = $('snowballTooltip');
  stage.querySelectorAll('.chart-pt').forEach((node) => {
    node.addEventListener('mouseenter', () => {
      const idx = Number(node.dataset.turnIdx);
      const t = turns[idx];
      tooltip.innerHTML = `
        <div style="font-weight:700;margin-bottom:4px">Turn ${idx + 1} · ${esc(t.modelLabel)}</div>
        <div style="color:#94a3b8;margin-bottom:6px">${esc(safePrompt(t.prompt, idx).slice(0, 80))}</div>
        <div style="font-family:var(--mono)">Context: <strong>${fmtTokens(t.contextTokens)}</strong> · Cost: <strong>${fmtUsd(t.usd)}</strong></div>
      `;
      tooltip.classList.remove('hidden');
      tooltip.style.left = `${Math.min(58, Math.max(4, (idx / Math.max(1, turns.length - 1)) * 70))}%`;
      tooltip.style.top = '8px';
    });
    node.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));
    node.addEventListener('click', () => openTurnDialog(turns, Number(node.dataset.turnIdx)));
  });
}

function renderBreakdown(analysis) {
  const container = $('breakdownList');
  const hint = $('breakdownHint');
  document.querySelectorAll('[data-breakdown]').forEach((b) => {
    b.classList.toggle('active', b.dataset.breakdown === state.breakdownView);
  });

  if (state.breakdownView === 'provider') {
    if (hint) hint.textContent = 'Click any tool bar to filter the dashboard';
    const list = analysis.providers || [];
    if (!list.length) {
      container.innerHTML = '<p class="muted">No provider activity for this filter.</p>';
      return;
    }
    const maxV = Math.max(1, ...list.map((p) => p.totalTokens));
    container.innerHTML = list
      .map((p) => {
        const selected = state.providerFilter === p.id;
        return `
          <button type="button" class="bar-row is-clickable ${selected ? 'is-selected' : ''}" data-filter-provider="${esc(p.id)}" title="Click to filter dashboard to ${esc(p.name)}">
            <div class="bar-row-top">
              <span class="bar-label"><i class="dot" style="background:${safeColor(p.color)}"></i>${esc(p.name)}</span>
              <span class="bar-num"><strong>${Math.round(p.sharePct)}%</strong> · ${fmtTokens(p.totalTokens)} · ${fmtUsd(p.usd)}</span>
            </div>
            <div class="track"><div class="fill" style="width:${Math.max(5, Math.round((p.totalTokens / maxV) * 100))}%;background:${safeColor(p.color)}"></div></div>
          </button>
        `;
      })
      .join('');
    container.querySelectorAll('[data-filter-provider]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.filterProvider;
        state.providerFilter = state.providerFilter === pid ? 'all' : pid;
        state.selectedSessionId = null;
        renderAll();
      });
    });
    return;
  }

  if (state.breakdownView === 'model') {
    if (hint) hint.textContent = 'Top models by estimated cost & token volume';
    const list = (analysis.models || []).slice(0, 6);
    if (!list.length) {
      container.innerHTML = '<p class="muted">No model activity for this filter.</p>';
      return;
    }
    const maxV = Math.max(1, ...list.map((m) => m.totalTokens));
    container.innerHTML = list
      .map((m) => {
        const meta = state.payload.providerMeta?.[m.provider] || { color: '#38bdf8' };
        return `
          <div class="bar-row">
            <div class="bar-row-top">
              <span class="bar-label"><i class="dot" style="background:${safeColor(meta.color)}"></i>${esc(m.label)}</span>
              <span class="bar-num"><strong>${fmtTokens(m.totalTokens)}</strong> · ${fmtUsd(m.usd)}</span>
            </div>
            <div class="track"><div class="fill" style="width:${Math.max(5, Math.round((m.totalTokens / maxV) * 100))}%;background:${safeColor(meta.color)}"></div></div>
          </div>
        `;
      })
      .join('');
    return;
  }

  if (state.breakdownView === 'trend') {
    if (hint) hint.textContent = 'Hourly token burn across recent activity';
    const pts = (analysis.timeline || []).slice(-12);
    if (!pts.length) {
      container.innerHTML = '<p class="muted">No timeline buckets available for this filter.</p>';
      return;
    }
    const maxTok = Math.max(1, ...pts.map((p) => p.totalTokens));
    container.innerHTML = pts
      .map((p) => {
        const dt = new Date(p.hour);
        const label = Number.isNaN(dt.getTime())
          ? String(p.hour).slice(0, 16)
          : dt.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const pct = Math.max(6, Math.round((p.totalTokens / maxTok) * 100));
        return `
          <div class="bar-row">
            <div class="bar-row-top">
              <span class="bar-label" style="font-family:var(--mono);font-size:0.78rem">${esc(label)}</span>
              <span class="bar-num"><strong>${fmtTokens(p.totalTokens)}</strong> · ${fmtUsd(p.usd)} (${p.turns}t)</span>
            </div>
            <div class="track"><div class="fill" style="width:${pct}%;background:var(--sky)"></div></div>
          </div>
        `;
      })
      .join('');
    return;
  }

  if (state.breakdownView === 'heatmap') {
    if (hint) hint.textContent = 'Click any active day to filter the dashboard to that date';
    // Build heatmap from unfiltered-by-day sessions (so clicking a day doesn't hide the other 69 days!)
    const sourceSessions = (state.payload.analysis?.sessions || []).filter(
      (s) => state.providerFilter === 'all' || s.provider === state.providerFilter,
    );
    const byDay = new Map();
    for (const s of sourceSessions) {
      for (const t of s.turns || []) {
        const key = toLocalDayKey(t.timestamp);
        const cur = byDay.get(key) || { tokens: 0, usd: 0, turns: 0 };
        cur.tokens += t.totalTokens || 0;
        cur.usd += t.usd || 0;
        cur.turns += 1;
        byDay.set(key, cur);
      }
    }

    const totalDays = 70; // 10 weeks x 7 days
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cells = [];
    let maxDayTok = 1;
    let activeDays = 0;

    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86_400_000);
      const key = toLocalDayKey(d.getTime());
      const stats = byDay.get(key) || { tokens: 0, usd: 0, turns: 0 };
      if (stats.tokens > maxDayTok) maxDayTok = stats.tokens;
      if (stats.turns > 0) activeDays++;
      cells.push({ key, ...stats });
    }

    const gridHtml = cells
      .map((c) => {
        const ratio = c.tokens / maxDayTok;
        const lvl = c.tokens === 0 ? 0 : ratio >= 0.75 ? 4 : ratio >= 0.45 ? 3 : ratio >= 0.2 ? 2 : 1;
        const tip = c.turns > 0
          ? `${c.key}: ${fmtTokens(c.tokens)} tok · ${fmtUsd(c.usd)} (${c.turns} turns)`
          : `${c.key}: no activity`;
        const isSelected = state.selectedDay === c.key;
        return `<button type="button" class="hm-cell hm-${lvl} ${isSelected ? 'is-selected' : ''}" data-hm-day="${esc(c.key)}" title="${esc(tip)}" aria-label="${esc(tip)}"></button>`;
      })
      .join('');

    container.innerHTML = `
      <div class="heatmap-wrap">
        <div class="heatmap-grid" role="group" aria-label="Daily token usage heatmap over the last 10 weeks">${gridHtml}</div>
        <div class="heatmap-foot">
          <span><strong>${activeDays}</strong> active day${activeDays === 1 ? '' : 's'} in last 10 weeks</span>
          <span class="heatmap-legend">
            Less
            <span class="hm-cell hm-0" aria-hidden="true"></span>
            <span class="hm-cell hm-1" aria-hidden="true"></span>
            <span class="hm-cell hm-2" aria-hidden="true"></span>
            <span class="hm-cell hm-3" aria-hidden="true"></span>
            <span class="hm-cell hm-4" aria-hidden="true"></span>
            More
          </span>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-hm-day]').forEach((cell) => {
      cell.addEventListener('click', () => {
        const day = cell.dataset.hmDay;
        state.selectedDay = state.selectedDay === day ? null : day;
        state.selectedSessionId = null;
        renderAll();
      });
    });
    return;
  }

  // Tool output bloat
  if (hint) hint.textContent = 'Largest tool outputs trapped in context history';
  const list = (analysis.tools || []).slice(0, 6);
  const maxV = Math.max(1, ...list.map((t) => t.outputBytes || 1));
  container.innerHTML = list.length
    ? list
        .map((t) => `
          <div class="bar-row">
            <div class="bar-row-top">
              <span class="bar-label" style="font-family:var(--mono)">${esc(t.name)} <small style="color:var(--muted);font-weight:400">(${t.calls}×)</small></span>
              <span class="bar-num"><strong>${(t.outputBytes / 1024).toFixed(1)} KB</strong> · ~${fmtTokens(t.estContextTokens)} tok</span>
            </div>
            <div class="track"><div class="fill" style="width:${Math.max(6, Math.round((t.outputBytes / maxV) * 100))}%;background:${t.outputBytes > 16_384 ? 'var(--rose)' : 'var(--sky)'}"></div></div>
          </div>
        `)
        .join('')
    : '<p class="muted">No large tool outputs recorded.</p>';
}

function renderPromptList(allTurns) {
  const container = $('overviewWaterfall');
  const footer = $('promptListFooter');

  document.querySelectorAll('[data-prompt-sort]').forEach((b) => {
    b.classList.toggle('active', b.dataset.promptSort === state.promptSort);
  });
  const issuesBtn = $('btnPromptIssuesOnly');
  if (issuesBtn) {
    issuesBtn.classList.toggle('active-safe', state.promptIssuesOnly);
    issuesBtn.setAttribute('aria-pressed', String(state.promptIssuesOnly));
  }

  const q = state.promptSearch.trim().toLowerCase();
  let filtered = (allTurns || []).filter((t) => {
    if (state.promptIssuesOnly && (!t.warnings || t.warnings.length === 0)) return false;
    if (q) {
      const hay = `${state.safeView ? '' : t.prompt || ''} ${t.modelLabel || ''} ${t.provider || ''} ${state.safeView ? '' : t.project || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.promptSort === 'tokens') {
    filtered = [...filtered].sort((a, b) => (b.totalTokens || 0) - (a.totalTokens || 0));
  } else if (state.promptSort === 'cost') {
    filtered = [...filtered].sort((a, b) => (b.usd || 0) - (a.usd || 0));
  }

  if (filtered.length === 0) {
    container.innerHTML = '<p class="muted">No prompts match this filter.</p>';
    footer.classList.add('hidden');
    footer.innerHTML = '';
    return;
  }

  const shown = filtered.slice(0, state.promptLimit);
  const maxTok = Math.max(1, ...shown.map((t) => t.totalTokens));
  container.innerHTML = shown
    .map((t, idx) => {
      const meta = state.payload.providerMeta?.[t.provider] || { shortName: t.provider, color: '#38bdf8' };
      const scale = Math.max(12, Math.round((t.totalTokens / maxTok) * 100));
      const freshW = (t.inputTokens / Math.max(1, t.totalTokens)) * scale;
      const cacheW = (t.cacheReadTokens / Math.max(1, t.totalTokens)) * scale;
      const outW = Math.max(1.5, (t.outputTokens / Math.max(1, t.totalTokens)) * scale);
      const isNew = state.lastTurnIds.size > 0 && !state.lastTurnIds.has(t.id);
      const primaryWarn = (t.warnings || [])[0];
      const warnInfo = primaryWarn ? WARNING_INFO[primaryWarn] : null;
      const extraWarns = (t.warnings || []).length > 1 ? ` <span class="tag amber">+${t.warnings.length - 1}</span>` : '';

      return `
        <button type="button" class="prompt-row ${isNew ? 'is-new' : ''}" data-turn-idx="${idx}">
          <div style="min-width:0">
            <div class="prompt-title">${esc(safePrompt(t.prompt, idx))}</div>
            <div class="prompt-sub">
              <span style="display:inline-flex;align-items:center;gap:5px"><i class="dot" style="background:${safeColor(meta.color)}"></i>${esc(meta.shortName || meta.name)}</span>
              <span>${esc(t.modelLabel)}</span>
              <span>${Math.round((t.cacheHitRate || 0) * 100)}% cached</span>
              ${warnInfo ? `<span class="tag ${warnInfo.cls}">${esc(warnInfo.text)}</span>${extraWarns}` : '<span class="tag good">Efficient</span>'}
            </div>
            <div class="stacked-mini" aria-hidden="true">
              <span style="width:${freshW.toFixed(1)}%;background:var(--orange)"></span>
              <span style="width:${cacheW.toFixed(1)}%;background:var(--sky)"></span>
              <span style="width:${outW.toFixed(1)}%;background:var(--rose)"></span>
            </div>
          </div>
          <div class="prompt-right">
            <strong>${fmtTokens(t.totalTokens)}</strong>
            <small>${fmtUsd(t.usd)}</small>
          </div>
        </button>
      `;
    })
    .join('');

  container.querySelectorAll('.prompt-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.turnIdx);
      if (shown[idx]) openTurnDialog(shown, idx);
    });
  });

  if (filtered.length > 6) {
    footer.classList.remove('hidden');
    const hasMore = shown.length < filtered.length;
    footer.innerHTML = `
      <span>Showing <strong>${shown.length}</strong> of <strong>${filtered.length}</strong> prompts</span>
      <div class="head-actions">
        ${
          hasMore
            ? `<button type="button" class="btn-subtle" id="btnShowMorePrompts">Show ${Math.min(filtered.length, state.promptLimit + 14)}</button>`
            : `<button type="button" class="btn-subtle" id="btnCollapsePrompts">Show top 6</button>`
        }
      </div>
    `;
    $('btnShowMorePrompts')?.addEventListener('click', () => {
      state.promptLimit = Math.min(filtered.length, state.promptLimit + 14);
      renderPromptList(allTurns);
    });
    $('btnCollapsePrompts')?.addEventListener('click', () => {
      state.promptLimit = 6;
      renderPromptList(allTurns);
    });
  } else {
    footer.classList.add('hidden');
    footer.innerHTML = '';
  }
}

function computeLocalWhatIf(analysis) {
  const { compactAt, routeSimpleTurns, trimToolOutputs } = state.whatIf;
  const baseTokens = analysis.totals.totalTokens || 0;
  const baseUsd = analysis.totals.totalUsd || 0;
  const baseQuota = analysis.totals.quotaUnits || 0;
  if (baseTokens === 0) return { baseTokens: 0, optimizedTokens: 0, savedPct: 0, baseUsd: 0, optimizedUsd: 0, savedUsd: 0, quotaMultiplier: 1 };

  let savedTokens = 0;
  let savedUsd = 0;
  let savedQuota = 0;
  for (const s of analysis.sessions || []) {
    for (const t of s.turns || []) {
      if (t.contextTokens > compactAt) {
        const cut = Math.max(0, (t.contextTokens - compactAt * 0.6) * 0.7);
        savedTokens += cut;
        savedUsd += (cut / Math.max(1, t.totalTokens)) * t.usd * 0.75;
        savedQuota += (cut / Math.max(1, t.totalTokens)) * t.quotaUnits * 0.65;
      }
      if (routeSimpleTurns && t.warnings?.includes('overkill')) {
        savedTokens += Math.round(t.totalTokens * 0.14);
        savedUsd += t.usd * 0.72;
        savedQuota += t.quotaUnits * 0.72;
      }
      if (trimToolOutputs && t.warnings?.includes('tool-bloat')) {
        const cut = Math.round((t.toolOutputBytes / 4) * 2.4);
        savedTokens += cut;
        savedUsd += t.usd * 0.18;
        savedQuota += t.quotaUnits * 0.18;
      }
    }
  }

  savedTokens = Math.min(Math.round(baseTokens * 0.78), Math.round(savedTokens));
  savedUsd = Math.min(baseUsd * 0.78, savedUsd);
  savedQuota = Math.min(baseQuota * 0.78, savedQuota);
  return {
    baseTokens,
    optimizedTokens: Math.max(0, baseTokens - savedTokens),
    savedPct: Math.round((savedTokens / baseTokens) * 100),
    baseUsd,
    optimizedUsd: Math.max(0, baseUsd - savedUsd),
    savedUsd,
    quotaMultiplier: Number((baseQuota / Math.max(0.01, baseQuota - savedQuota)).toFixed(2)),
  };
}

function renderWhatIf(analysis) {
  $('valCompact').textContent = `${Math.round(state.whatIf.compactAt / 1000)}k tokens`;
  const sim = computeLocalWhatIf(analysis);
  const optWidth = sim.baseTokens > 0 ? Math.max(10, Math.round((sim.optimizedTokens / sim.baseTokens) * 100)) : 100;

  $('whatIfResults').innerHTML = `
    <div class="savings-headline">
      <div>
        <div class="kpi-label">Projected Reduction</div>
        <div class="savings-big">-${sim.savedPct}% tokens</div>
      </div>
      <div style="text-align:right">
        <div class="tag good">${sim.quotaMultiplier}× longer quota</div>
        <div class="bar-num" style="margin-top:4px">Save ${fmtUsd(sim.savedUsd)}</div>
      </div>
    </div>
    <div class="breakdown-list">
      <div class="bar-row">
        <div class="bar-row-top"><span>Current</span><span class="bar-num"><strong>${fmtTokens(sim.baseTokens)}</strong> · ${fmtUsd(sim.baseUsd)}</span></div>
        <div class="track" style="height:10px"><div class="fill" style="width:100%;background:var(--rose)"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-row-top"><span>Optimized</span><span class="bar-num"><strong style="color:var(--emerald)">${fmtTokens(sim.optimizedTokens)}</strong> · ${fmtUsd(sim.optimizedUsd)}</span></div>
        <div class="track" style="height:10px"><div class="fill" style="width:${optWidth}%;background:var(--emerald)"></div></div>
      </div>
    </div>
  `;
}

function renderDiagnostics(analysis) {
  const container = $('diagnosticsGrid');
  const items = analysis.diagnostics || [];
  if (items.length === 0) {
    container.innerHTML = '<div class="fix-item"><p>No major waste patterns detected — your sessions are well-optimized.</p></div>';
    return;
  }

  const cardHtml = (d) => {
    const examples =
      !state.safeView && Array.isArray(d.examples) && d.examples.length > 0
        ? `<div class="fix-examples">${d.examples.slice(0, 2).map((ex) => `<span>• ${esc(ex)}</span>`).join('')}</div>`
        : '';
    const quickAction =
      d.code === 'TL001'
        ? '<div class="fix-actions"><button type="button" class="btn-subtle btn-copy-handoff">Copy /compact Handoff Prompt</button></div>'
        : '';
    return `
      <div class="fix-item">
        <div style="flex:1;min-width:260px">
          <span class="tag ${d.severity === 'high' ? '' : 'amber'}">${esc(d.code)} · ${esc(d.category)}</span>
          <h3>${esc(d.title)}</h3>
          <p>${esc(d.fix)}</p>
          ${examples}
          ${quickAction}
        </div>
        <div class="fix-save">
          <strong>-${fmtTokens(d.estimatedTokensSaved)} tok</strong>
          <small>Save ${fmtUsd(d.estimatedUsdSaved)} · ${d.affectedTurns} turns</small>
        </div>
      </div>
    `;
  };

  const top3 = items.slice(0, 3).map(cardHtml).join('');
  const rest = items.slice(3);
  container.innerHTML =
    top3 +
    (rest.length > 0
      ? `<details class="details-card card" style="margin:4px 0 0"><summary class="details-summary"><span>Show ${rest.length} more finding${rest.length === 1 ? '' : 's'}</span><span class="details-summary-right"><span class="muted">Expand</span><span class="chevron" aria-hidden="true">▾</span></span></summary><div class="details-body" style="padding-top:12px;display:flex;flex-direction:column;gap:10px">${rest.map(cardHtml).join('')}</div></details>`
      : '');

  container.querySelectorAll('.btn-copy-handoff').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(COMPACT_HANDOFF_PROMPT);
        showToast('Copied /compact handoff prompt');
      } catch {
        showToast('Handoff prompt ready');
      }
    });
  });
}

function renderAutoFix(payload) {
  const fix = payload.fixArtifacts || {
    agentRulesMarkdown: '# TokenLens Guardrails\n- Run /compact at ~60k tokens.\n- Pass line ranges when reading large files.\n',
    ignoreFileText: 'node_modules/\ndist/\ncoverage/\npackage-lock.json\n',
  };
  const isIgnore = state.fixTab === 'ignore';
  $('btnFixRulesTab').classList.toggle('active', !isIgnore);
  $('btnFixIgnoreTab').classList.toggle('active', isIgnore);
  $('ignoreTargetSelect')?.classList.toggle('hidden', !isIgnore);
  $('autoFixCode').textContent = isIgnore ? fix.ignoreFileText : fix.agentRulesMarkdown;
}

function renderPromptLab() {
  const promptEl = $('labPromptInput');
  if (promptEl.value !== state.lab.prompt) promptEl.value = state.lab.prompt;

  const promptTokens = Math.max(12, Math.ceil(state.lab.prompt.trim().length / 4));
  $('labPromptTokens').textContent = `~${fmtTokens(promptTokens)} tok`;

  const ctx = state.lab.contextTokens;
  const out = state.lab.outputTokens || 1_200;
  const cached = state.lab.cacheWarm ? Math.round(ctx * 0.85) : 0;
  const freshIn = promptTokens + (ctx - cached);
  $('labContextVal').textContent = `${fmtTokens(ctx)} ${ctx > 60_000 ? '(Long chat)' : '(Compact)'}`;

  const outLabel = out <= 250 ? `Short (~${out} tok)` : out >= 3000 ? `Long (~${fmtTokens(out)} tok)` : `Medium (~${fmtTokens(out)} tok)`;
  const outValEl = $('labOutputVal');
  if (outValEl) outValEl.textContent = outLabel;
  document.querySelectorAll('[data-lab-output]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.labOutput) === out);
  });

  const rows = LAB_MODELS.map((m) => {
    const usd = (freshIn / 1e6) * m.inRate + (cached / 1e6) * m.cacheRate + (out / 1e6) * m.outRate;
    const qu = ((freshIn + cached * 0.1 + out * 4) / 10_000) * m.weight;
    return { ...m, usd, qu };
  }).sort((a, b) => b.usd - a.usd);

  const maxUsd = Math.max(0.0001, ...rows.map((r) => r.usd));

  // Match the tip dynamically to the user's selected provider (or compare flagship vs fast overall)
  const providerRows =
    state.providerFilter !== 'all' ? rows.filter((r) => r.providerId === state.providerFilter) : [];
  const pairPool = providerRows.length >= 2 ? providerRows : rows;
  const heavy = pairPool[0];
  const fast = pairPool[pairPool.length - 1];
  const cutPct = heavy && fast ? Math.round((1 - fast.usd / Math.max(0.0001, heavy.usd)) * 100) : 87;

  const compactNote = ctx > 60_000 ? ` Compacting your ${fmtTokens(ctx)} chat first shrinks context ~${(ctx / 20_000).toFixed(1)}×.` : '';
  $('labVerdict').innerHTML = `
    <strong>Quick Tip:</strong> Running this turn on <strong>${esc(fast.label)}</strong> instead of <strong>${esc(heavy.label)}</strong> cuts cost by <strong style="color:var(--emerald)">${cutPct}%</strong> (${fmtUsd(heavy.usd)} → ${fmtUsd(fast.usd)}).${compactNote}
  `;

  $('labComparisonList').innerHTML = rows
    .map((r) => `
      <div class="bar-row">
        <div class="bar-row-top">
          <span class="bar-label"><i class="dot" style="background:${r.color}"></i>${esc(r.label)}</span>
          <span class="bar-num"><strong>${fmtUsd(r.usd)}</strong> · ${r.qu.toFixed(1)} QU</span>
        </div>
        <div class="track"><div class="fill" style="width:${Math.max(4, Math.round((r.usd / maxUsd) * 100))}%;background:${r.color}"></div></div>
      </div>
    `)
    .join('');
}

function renderSessionsTable(analysis) {
  const rows = analysis.sessions || [];
  $('sessionCountSummary').textContent = `${rows.length} session${rows.length === 1 ? '' : 's'}`;
  $('sessionsTableBody').innerHTML = rows
    .map((s, i) => `
      <tr data-session-id="${esc(s.id)}">
        <td><span class="bar-label"><i class="dot" style="background:${safeColor(s.providerColor)}"></i>${esc(s.providerName)}</span></td>
        <td><strong>${esc(safeProject(s.project, i))}</strong></td>
        <td>${esc(s.primaryModel)}</td>
        <td class="num">${s.turnCount}</td>
        <td class="num">${fmtTokens(s.peakContextTokens)}</td>
        <td class="num"><strong>${fmtTokens(s.totalTokens)}</strong></td>
        <td class="num">${fmtUsd(s.usd)}</td>
        <td class="num"><span class="grade grade-${s.grade}">${s.grade}</span></td>
      </tr>
    `)
    .join('');

  $('sessionsTableBody').querySelectorAll('tr').forEach((tr) => {
    tr.addEventListener('click', () => {
      state.selectedSessionId = tr.dataset.sessionId;
      switchTab('overview');
      renderSnowballChart(getFilteredAnalysis());
    });
  });
}

function openTurnDialog(turnsOrTurn, idx = 0) {
  const turns = Array.isArray(turnsOrTurn) ? turnsOrTurn : [turnsOrTurn];
  const safeIdx = Math.max(0, Math.min(turns.length - 1, idx));
  state.dialogContext = { turns, idx: safeIdx };
  renderTurnDialogBody();
  const dlg = $('turnDialog');
  if (!dlg.open) dlg.showModal();
}

function renderTurnDialogBody() {
  const { turns, idx } = state.dialogContext;
  const turn = turns[idx];
  if (!turn) return;

  const meta = state.payload.providerMeta?.[turn.provider] || { name: turn.provider };
  $('dialogKicker').textContent = `${meta.name} · ${turn.modelLabel}`;
  $('dialogTitle').textContent = safePrompt(turn.prompt, idx);

  const tips = (turn.warnings || []).map((w) => WARNING_INFO[w]).filter(Boolean);
  const thinkingChip =
    turn.thinkingTokens > 0
      ? ` · Thinking: <strong>${fmtTokens(turn.thinkingTokens)}</strong>`
      : '';
  const toolBloatChip =
    turn.toolOutputBytes > 0
      ? ` · Tool Output: <strong>${(turn.toolOutputBytes / 1024).toFixed(1)} KB</strong>`
      : '';

  const toolCalls = turn.toolCalls || [];
  const toolsHtml =
    toolCalls.length > 0
      ? `
        <div>
          <div class="kpi-label" style="margin-bottom:6px">Tools Called (${toolCalls.length})</div>
          <div class="tool-chips">
            ${toolCalls
              .slice(0, 6)
              .map(
                (tc) => `
                  <div class="tool-chip">
                    <strong>${esc(tc.name)}</strong>
                    <span class="tool-chip-target">${esc(state.safeView ? '(hidden in Safe View)' : tc.target || '—')}</span>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  $('dialogBody').innerHTML = `
    <div class="mini-stats">
      <div class="mini-stat"><small>Fresh Input</small><strong style="color:var(--orange)">${fmtTokens(turn.inputTokens)}</strong></div>
      <div class="mini-stat"><small>Cache Read</small><strong style="color:var(--sky)">${fmtTokens(turn.cacheReadTokens)}</strong></div>
      <div class="mini-stat"><small>Output</small><strong style="color:var(--rose)">${fmtTokens(turn.outputTokens)}</strong></div>
    </div>
    <div class="muted" style="font-family:var(--mono)">Context: ${fmtTokens(turn.contextTokens)} · Cache Hit: ${Math.round((turn.cacheHitRate || 0) * 100)}% · Est. Cost: ${fmtUsd(turn.usd)}${thinkingChip}${toolBloatChip}</div>
    ${toolsHtml}
    <div class="verdict-pill">
      <strong>How to shrink turns like this:</strong>
      ${
        tips.length
          ? `<ul style="margin:6px 0 0;padding-left:18px">${tips.map((t) => `<li>${esc(t.tip)}</li>`).join('')}</ul>`
          : ' Already well-optimized (warm cache & compact context).'
      }
    </div>
  `;

  const nav = $('dialogNav');
  if (turns.length > 1) {
    nav.classList.remove('hidden');
    $('dialogTurnPos').textContent = `Turn ${idx + 1} of ${turns.length}`;
    $('btnPrevTurn').disabled = idx <= 0;
    $('btnNextTurn').disabled = idx >= turns.length - 1;
  } else {
    nav.classList.add('hidden');
  }
}

function openSourcesDialog() {
  const sources = state.payload?.sources || [];
  const metaMap = state.payload?.providerMeta || {};

  $('sourcesDialogBody').innerHTML = sources.length
    ? `
        <p class="muted" style="margin-top:0">TokenLens scans these local directories automatically (100% offline). Run <code>npx @dankomaster/tokenlens init</code> to add custom paths.</p>
        ${sources
          .map((s) => {
            const meta = metaMap[s.id] || { name: s.name || s.id, color: '#c084fc' };
            const statusTag = s.sessionsParsed > 0
              ? `<span class="tag good">${s.sessionsParsed} session${s.sessionsParsed === 1 ? '' : 's'}</span>`
              : s.detected
                ? '<span class="tag amber">Folder found · 0 logs</span>'
                : '<span class="tag" style="background:var(--surface);color:var(--muted)">Not detected</span>';
            const pathHint = (s.paths || [])[0] || 'Custom path';
            return `
              <div class="source-row">
                <div style="min-width:0">
                  <div class="bar-label"><i class="dot" style="background:${safeColor(meta.color)}"></i>${esc(meta.name)}</div>
                  <div class="source-path">${esc(pathHint)}</div>
                </div>
                ${statusTag}
              </div>
            `;
          })
          .join('')}
      `
    : '<p class="muted">Drop any local AI transcript file to inspect it privately in your browser.</p>';

  $('sourcesDialog').showModal();
}

function exportFilteredCsv() {
  const a = getFilteredAnalysis();
  const headers = ['Provider', 'Project', 'Model', 'Turns', 'InputTokens', 'CacheReadTokens', 'OutputTokens', 'PeakContext', 'TotalTokens', 'CacheHitPct', 'EstUsd', 'Grade'];
  const escCsv = (val) => {
    let s = String(val ?? '');
    if (typeof val !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  (a.sessions || []).forEach((s, i) => {
    lines.push(
      [
        s.providerName || s.provider,
        safeProject(s.project, i),
        s.primaryModel,
        s.turnCount,
        s.inputTokens,
        s.cacheReadTokens,
        s.outputTokens,
        s.peakContextTokens,
        s.totalTokens,
        Math.round((s.cacheHitRate || 0) * 100),
        s.usd,
        s.grade,
      ]
        .map(escCsv)
        .join(','),
    );
  });
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tokenlens-usage.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Downloaded tokenlens-usage.csv');
}

function renderShareCard() {
  const analysis = getFilteredAnalysis();
  const canvas = $('shareCardCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const t = analysis.totals;
  const e = analysis.efficiency;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090b10');
  bg.addColorStop(1, '#121827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 20px ui-monospace, monospace';
  ctx.fillText('TOKENLENS · PRIVACY-SAFE REPORT CARD', 68, 92);

  ctx.fillStyle = '#f3f5f9';
  ctx.font = '800 54px system-ui, sans-serif';
  ctx.fillText('My AI Quota Efficiency', 68, 158);

  const gradeColor = e.score >= 80 ? '#34d399' : e.score >= 65 ? '#fbbf24' : '#fb7185';
  ctx.fillStyle = '#171b26';
  ctx.fillRect(W - 256, 68, 188, 168);
  ctx.strokeStyle = gradeColor;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(W - 256, 68, 188, 168);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b95a7';
  ctx.font = '700 16px ui-monospace, monospace';
  ctx.fillText('GRADE', W - 162, 102);
  ctx.fillStyle = gradeColor;
  ctx.font = '800 76px ui-monospace, monospace';
  ctx.fillText(e.grade, W - 162, 180);
  ctx.fillStyle = '#f3f5f9';
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(`${e.score} / 100`, W - 162, 216);
  ctx.textAlign = 'left';

  const boxes = [
    { label: 'TOKENS USED', value: fmtTokens(t.totalTokens), sub: `${t.turns} turns`, color: '#38bdf8' },
    { label: 'CACHE HIT', value: `${Math.round(t.cacheHitRate * 100)}%`, sub: `Peak ${fmtTokens(t.peakContextTokens)}`, color: '#818cf8' },
    { label: 'EST. COST', value: fmtUsd(t.totalUsd), sub: `${t.quotaUnits.toFixed(0)} quota units`, color: '#fb923c' },
    { label: 'QUOTA BOOST', value: `${e.quotaExtensionMultiplier}×`, sub: `-${Math.round(e.potentialSavingsPct)}% avoidable`, color: '#34d399' },
  ];

  boxes.forEach((b, idx) => {
    const x = 68 + idx * 272;
    const y = 282;
    ctx.fillStyle = '#141925';
    ctx.fillRect(x, y, 248, 150);
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, 248, 150);
    ctx.fillStyle = '#8b95a7';
    ctx.font = '700 15px ui-monospace, monospace';
    ctx.fillText(b.label, x + 20, y + 38);
    ctx.fillStyle = b.color;
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(b.value, x + 20, y + 96);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillText(b.sub, x + 20, y + 128);
  });

  ctx.fillStyle = '#8b95a7';
  ctx.font = '600 18px ui-monospace, monospace';
  ctx.fillText('100% Local · Zero Uploads · github.com/DankOMaster/TokenLens', 68, 558);

  $('shareDialog').showModal();
}

// Client-side simulator for instant interactivity in Demo & GitHub Pages
const SIM_PRESETS = ['snowball', 'bloat', 'overkill', 'optimized'];
let simIdx = 0;

function simulateTurnClientSide(preset) {
  if (preset === 'reset' && state.initialSnapshot) {
    state.payload = structuredClone(state.initialSnapshot);
    renderAll();
    showToast('Demo data reset');
    return;
  }
  const analysis = state.payload.analysis;
  const defs = {
    snowball: { provider: 'antigravity', model: 'gemini-4-neon-high', modelLabel: 'Gemini 4 Neon (High)', project: 'checkout-api', prompt: 'Re-check every payment webhook edge case across full uncompacted history', inputTokens: 14_200, cacheReadTokens: 138_000, outputTokens: 2_180, usd: 0.11, quotaUnits: 14.2, warnings: ['snowball'] },
    bloat: { provider: 'claude-code', model: 'claude-sonnet-4', modelLabel: 'Claude Sonnet 4', project: 'auth-gateway', prompt: 'Dump full webpack build stats and inspect bundle warnings', inputTokens: 19_600, cacheReadTokens: 82_000, outputTokens: 1_120, usd: 0.12, quotaUnits: 9.8, warnings: ['tool-bloat'] },
    overkill: { provider: 'codex', model: 'gpt-5-pro', modelLabel: 'GPT-5 Pro', project: 'analytics-db', prompt: 'List git branches', inputTokens: 5_400, cacheReadTokens: 66_000, outputTokens: 190, usd: 0.21, quotaUnits: 12.6, warnings: ['overkill'] },
    optimized: { provider: 'antigravity', model: 'gemini-4-hydrogen', modelLabel: 'Gemini 4 Hydrogen', project: 'storefront-web', prompt: '[After /compact] Update button focus ring in Header.tsx lines 42-55', inputTokens: 1_180, cacheReadTokens: 14_900, outputTokens: 310, usd: 0.0016, quotaUnits: 0.2, warnings: [] },
  };
  const p = defs[preset] || defs.snowball;
  const totalTokens = p.inputTokens + p.cacheReadTokens + p.outputTokens;
  const contextTokens = p.inputTokens + p.cacheReadTokens;
  const turn = {
    ...p,
    id: `live:${Date.now()}`,
    timestamp: new Date().toISOString(),
    totalTokens,
    contextTokens,
    cacheHitRate: contextTokens > 0 ? p.cacheReadTokens / contextTokens : 0,
    thinkingTokens: 0,
    toolCalls: [],
    toolOutputBytes: 0,
  };
  analysis.recentTurns.unshift(turn);
  analysis.totals.turns += 1;
  analysis.totals.inputTokens += p.inputTokens;
  analysis.totals.cacheReadTokens += p.cacheReadTokens;
  analysis.totals.outputTokens += p.outputTokens;
  analysis.totals.totalTokens += totalTokens;
  analysis.totals.totalUsd = Number((analysis.totals.totalUsd + p.usd).toFixed(4));
  analysis.totals.quotaUnits = Number((analysis.totals.quotaUnits + p.quotaUnits).toFixed(2));
  analysis.totals.peakContextTokens = Math.max(analysis.totals.peakContextTokens, contextTokens);
  const allIn = analysis.totals.inputTokens + analysis.totals.cacheReadTokens + (analysis.totals.cacheWriteTokens || 0);
  analysis.totals.cacheHitRate = allIn > 0 ? analysis.totals.cacheReadTokens / allIn : 0;

  const prov = (analysis.providers || []).find((x) => x.id === p.provider);
  if (prov) {
    prov.totalTokens += totalTokens;
    prov.usd = Number((prov.usd + p.usd).toFixed(4));
  }
  const grandTotal = Math.max(1, (analysis.providers || []).reduce((a, x) => a + x.totalTokens, 0));
  for (const x of analysis.providers || []) {
    x.sharePct = Number(((x.totalTokens / grandTotal) * 100).toFixed(2));
  }
  const mod = (analysis.models || []).find((x) => x.id === p.model || x.label === p.modelLabel);
  if (mod) {
    mod.totalTokens += totalTokens;
    mod.usd = Number((mod.usd + p.usd).toFixed(4));
  } else {
    (analysis.models || []).push({ id: p.model, label: p.modelLabel, provider: p.provider, totalTokens, usd: p.usd });
  }

  const target = analysis.sessions.find((s) => s.project === p.project) || analysis.sessions[0];
  if (target) {
    target.turns.push(turn);
    target.turnCount += 1;
    target.inputTokens += p.inputTokens;
    target.cacheReadTokens += p.cacheReadTokens;
    target.outputTokens += p.outputTokens;
    target.totalTokens += totalTokens;
    target.usd = Number((target.usd + p.usd).toFixed(4));
    target.quotaUnits = Number(((target.quotaUnits || 0) + p.quotaUnits).toFixed(2));
    target.peakContextTokens = Math.max(target.peakContextTokens, contextTokens);
    target.updatedAt = turn.timestamp;
    const tIn = target.inputTokens + target.cacheReadTokens + (target.cacheWriteTokens || 0);
    target.cacheHitRate = tIn > 0 ? target.cacheReadTokens / tIn : 0;
  }

  const nowHour = new Date();
  nowHour.setMinutes(0, 0, 0);
  const hk = nowHour.toISOString();
  const hBucket = (analysis.timeline || []).find((h) => h.hour === hk);
  if (hBucket) {
    hBucket.totalTokens += totalTokens;
    hBucket.usd = Number((hBucket.usd + p.usd).toFixed(4));
    hBucket.turns += 1;
  } else if (Array.isArray(analysis.timeline)) {
    analysis.timeline.push({ hour: hk, totalTokens, usd: p.usd, turns: 1 });
  }

  analysis.rolling5h = computeClientRolling5h(analysis.sessions, analysis.thresholds?.compactContextTokens || 60_000);
  renderAll();
  showToast(`Simulated ${preset} prompt turn`);
}

// 100% Private In-Browser Log File Parser
function scrubClientText(str) {
  return String(str || '')
    .replace(/[A-Za-z]:\\Users\\[^\\/:*?"<>|\r\n]+(?=\\)/gi, '~')
    .replace(/[A-Za-z]:\\Users\\[^\\\s"']+/gi, '~')
    .replace(/\/(?:Users|home)\/[^/\s"']+/gi, '~')
    .replace(
      /\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|npm_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g,
      '[REDACTED]',
    )
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi, 'Bearer [REDACTED]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]');
}

function safeClientTs(rawTs) {
  if (rawTs === null || rawTs === undefined || rawTs === '') return new Date().toISOString();
  const num = Number(rawTs);
  if (Number.isFinite(num) && num > 0) {
    const dt = new Date(num);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  const parsed = Date.parse(String(rawTs));
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  return new Date().toISOString();
}

function parseCompactClientNum(str) {
  const s = String(str || '').replace(/,/g, '').trim().toLowerCase();
  if (s.endsWith('m')) return Math.round(parseFloat(s) * 1_000_000) || 0;
  if (s.endsWith('k')) return Math.round(parseFloat(s) * 1_000) || 0;
  return Math.round(parseFloat(s)) || 0;
}

function parseDroppedLog(filename, text) {
  const trimmed = text.trim();
  const turns = [];
  let provider = 'custom';
  let currentPrompt = '';
  const claudeById = new Map();
  let lastCodex = '';
  let codexModel = 'gpt-5-codex';

  // Try single JSON object/array first (Gemini CLI, Cline ui_messages.json, OpenCode, Cursor JSON)
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      const obj = JSON.parse(trimmed);
      if (Array.isArray(obj.messages)) {
        provider = 'gemini-cli';
        for (const msg of obj.messages) {
          if ((msg.type || msg.role) === 'user') {
            currentPrompt = scrubClientText(msg.content || msg.text || '').slice(0, 160);
            continue;
          }
          const tok = msg.tokens || msg.usage || msg.usageMetadata;
          if (!tok) continue;
          const rawIn = Number(tok.input ?? tok.inputTokens ?? tok.promptTokenCount ?? 0);
          const cached = Number(tok.cached ?? tok.cacheReadTokens ?? tok.cachedContentTokenCount ?? 0);
          const inp = rawIn >= cached && cached > 0 ? rawIn - cached : rawIn;
          const out = Number(tok.output ?? tok.outputTokens ?? tok.candidatesTokenCount ?? 0);
          if (inp + cached + out > 0) {
            turns.push(makeClientTurn(provider, msg.model || 'gemini-2.5-pro', currentPrompt, inp, cached, out, safeClientTs(msg.timestamp || msg.createdAt)));
          }
        }
      } else if (Array.isArray(obj) && obj.some((x) => x?.say === 'api_req_started')) {
        provider = 'cline';
        for (const item of obj) {
          if (item?.say === 'task' || item?.say === 'user_feedback') currentPrompt = scrubClientText(item.text).slice(0, 160);
          if (item?.say === 'api_req_started' && typeof item.text === 'string') {
            try {
              const m = JSON.parse(item.text);
              const inp = Number(m.tokensIn || m.inputTokens || 0);
              const cached = Number(m.cacheReads || 0);
              const out = Number(m.tokensOut || m.outputTokens || 0);
              if (inp + cached + out > 0) {
                turns.push(makeClientTurn(provider, m.model || 'claude-sonnet-4', currentPrompt, inp, cached, out, safeClientTs(item.ts)));
              }
            } catch { /* ignore */ }
          }
        }
      } else if (Array.isArray(obj)) {
        // Cursor or generic JSON array export
        provider = 'cursor';
        for (const r of obj) {
          if (!r || typeof r !== 'object') continue;
          if (r.role === 'user' && (r.text || r.content)) {
            currentPrompt = scrubClientText(r.text || r.content).slice(0, 160);
            continue;
          }
          const u = r.usage || r.tokenUsage || r;
          const inp = Number(u.inputTokens ?? u.input_tokens ?? u.promptTokens ?? 0);
          const cached = Number(u.cacheReadTokens ?? u.cache_read_tokens ?? u.cachedTokens ?? 0);
          const out = Number(u.outputTokens ?? u.output_tokens ?? u.completionTokens ?? 0);
          if (inp + cached + out > 0) {
            turns.push(makeClientTurn(provider, r.model || u.model || 'claude-sonnet-4', scrubClientText(r.prompt || currentPrompt).slice(0, 160), inp, cached, out, safeClientTs(r.timestamp || r.createdAt)));
          }
        }
      } else if (obj.tokens && (obj.modelID || obj.role === 'assistant')) {
        provider = 'opencode';
        const tok = obj.tokens;
        const inp = Number(tok.input || 0);
        const cached = Number(tok.cache?.read || 0);
        const out = Number(tok.output || 0);
        if (inp + cached + out > 0) {
          turns.push(makeClientTurn(provider, obj.modelID || 'claude-sonnet-4', scrubClientText(obj.summary?.title || ''), inp, cached, out, safeClientTs(obj.time?.created || obj.timestamp)));
        }
      }
    } catch { /* fall through */ }
  }

  // Try Aider markdown history (.aider.chat.history.md)
  if (turns.length === 0 && /Tokens:\s*[\d,.]+[km]?\s*sent/i.test(trimmed)) {
    provider = 'aider';
    let aiderTs = new Date().toISOString();
    let aiderModel = 'claude-sonnet-4';
    for (const line of trimmed.split(/\r?\n/)) {
      const startMatch = line.match(/^#\s+aider chat started at\s+(.+)$/i);
      if (startMatch) { aiderTs = safeClientTs(startMatch[1].trim()); continue; }
      const modelMatch = line.match(/Main model:\s*([^\s,]+)/i);
      if (modelMatch) { aiderModel = modelMatch[1].replace(/^[^/]+\//, ''); continue; }
      if (line.startsWith('#### ')) { currentPrompt = scrubClientText(line.slice(5)).slice(0, 160); continue; }
      if (/Tokens:/i.test(line) && /sent/i.test(line) && /received/i.test(line)) {
        const sentM = line.match(/([\d,.]+[km]?)\s*sent/i);
        const recvM = line.match(/([\d,.]+[km]?)\s*received/i);
        const cacheM = line.match(/([\d,.]+[km]?)\s*cache\s*(?:hit|read)/i);
        if (sentM && recvM) {
          const sent = parseCompactClientNum(sentM[1]);
          const cached = cacheM ? parseCompactClientNum(cacheM[1]) : 0;
          const out = parseCompactClientNum(recvM[1]);
          turns.push(makeClientTurn(provider, aiderModel, currentPrompt, sent >= cached && cached > 0 ? sent - cached : sent, cached, out, aiderTs));
        }
      }
    }
  }

  if (turns.length === 0) {
    for (const line of trimmed.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let row;
      try { row = JSON.parse(line); } catch { continue; }

      if (row.type === 'USER_INPUT' || row.source === 'USER_EXPLICIT') {
        const m = String(row.content || '').match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i);
        currentPrompt = scrubClientText((m ? m[1] : row.content || '').replace(/\s+/g, ' ').trim()).slice(0, 160);
      } else if (row.type === 'PLANNER_RESPONSE' || typeof row.input_tokens === 'number') {
        provider = 'antigravity';
        const inp = Number(row.input_tokens || 0);
        const cached = Number(row.cache_read_tokens || 0);
        const out = Number(row.output_tokens || 0);
        if (inp + cached + out > 0) {
          turns.push(makeClientTurn(provider, row.model || 'gemini-4-neon-high', currentPrompt, inp, cached, out, safeClientTs(row.created_at || row.timestamp)));
        }
      } else if (row.type === 'user' && typeof row.message?.content === 'string') {
        currentPrompt = scrubClientText(row.message.content).slice(0, 160);
      } else if (row.type === 'assistant' && row.message?.usage) {
        provider = 'claude-code';
        const id = row.message.id || String(turns.length);
        const u = row.message.usage;
        const inp = Number(u.input_tokens || 0);
        const cached = Number(u.cache_read_input_tokens || 0);
        const out = Number(u.output_tokens || 0);
        if (claudeById.has(id)) {
          const existing = claudeById.get(id);
          existing.inputTokens = Math.max(existing.inputTokens, inp);
          existing.cacheReadTokens = Math.max(existing.cacheReadTokens, cached);
          existing.outputTokens = Math.max(existing.outputTokens, out);
          existing.contextTokens = existing.inputTokens + existing.cacheReadTokens;
          existing.totalTokens = existing.contextTokens + existing.outputTokens;
          continue;
        }
        const turn = makeClientTurn(provider, row.message.model || 'claude-sonnet-4', currentPrompt, inp, cached, out, safeClientTs(row.timestamp));
        claudeById.set(id, turn);
        turns.push(turn);
      } else if (row.type === 'turn_context' && row.payload?.model) {
        codexModel = row.payload.model;
      } else if (row.type === 'event_msg' && row.payload?.type === 'user_message') {
        currentPrompt = scrubClientText(row.payload.message || '').slice(0, 160);
      } else if (row.type === 'event_msg' && row.payload?.type === 'token_count' && row.payload.info?.last_token_usage) {
        provider = 'codex';
        const tot = row.payload.info.total_token_usage;
        if (tot) {
          const sig = `${tot.input_tokens}:${tot.output_tokens}`;
          if (sig === lastCodex) continue;
          lastCodex = sig;
        }
        const d = row.payload.info.last_token_usage;
        const cached = Number(d.cached_input_tokens || 0);
        turns.push(makeClientTurn(provider, codexModel, currentPrompt, Math.max(0, Number(d.input_tokens || 0) - cached), cached, Number(d.output_tokens || 0), safeClientTs(row.timestamp)));
      }
    }
  }
  return { filename, provider, turns };
}

function makeClientTurn(provider, model, prompt, inputTokens, cacheReadTokens, outputTokens, timestamp = new Date().toISOString()) {
  const contextTokens = inputTokens + cacheReadTokens;
  const totalTokens = contextTokens + outputTokens;
  const cacheHitRate = contextTokens > 0 ? cacheReadTokens / contextTokens : 0;
  const m = String(model || '').toLowerCase();
  const fast = /hydrogen|flash|mini|nano|haiku|deepseek-chat|qwen|grok-code/i.test(m);
  const opusNew = /opus.*4[.-][56]/.test(m);
  const opusLegacy = /opus/.test(m) && !opusNew;
  const inRate = opusLegacy ? 15 : opusNew ? 5 : fast ? 0.3 : 2.5;
  const outRate = opusLegacy ? 75 : opusNew ? 25 : fast ? 2.5 : 15;
  const usd = Number(((inputTokens / 1e6) * inRate + (cacheReadTokens / 1e6) * (inRate * 0.1) + (outputTokens / 1e6) * outRate).toFixed(4));
  const quotaUnits = Number((((inputTokens + cacheReadTokens * 0.1 + outputTokens * 4) / 10_000) * (fast ? 0.5 : 2.6)).toFixed(2));
  const warnings = [];
  if (contextTokens > 60_000) warnings.push('snowball');
  if (contextTokens > 15_000 && cacheHitRate < 0.45) warnings.push('cold-cache');
  if (!fast && outputTokens > 0 && outputTokens <= 450 && (prompt || '').length <= 140) warnings.push('overkill');
  return {
    id: `imp:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
    provider,
    model,
    modelLabel: model,
    project: 'local-session',
    prompt: prompt || '(agent turn)',
    inputTokens,
    cacheReadTokens,
    cacheWriteTokens: 0,
    outputTokens,
    thinkingTokens: 0,
    contextTokens,
    totalTokens,
    cacheHitRate,
    usd,
    quotaUnits,
    toolCalls: [],
    toolOutputBytes: 0,
    warnings,
    timestamp,
  };
}

async function handleImportedFiles(fileList) {
  const files = [...fileList];
  const sessions = [];
  for (const file of files) {
    const parsed = parseDroppedLog(file.name, await file.text());
    if (parsed.turns.length === 0) continue;
    const meta = state.payload.providerMeta?.[parsed.provider] || { name: parsed.provider, color: '#c084fc' };
    const totalTokens = parsed.turns.reduce((a, t) => a + t.totalTokens, 0);
    const inputTokens = parsed.turns.reduce((a, t) => a + t.inputTokens, 0);
    const cacheReadTokens = parsed.turns.reduce((a, t) => a + t.cacheReadTokens, 0);
    const outputTokens = parsed.turns.reduce((a, t) => a + t.outputTokens, 0);
    const usd = Number(parsed.turns.reduce((a, t) => a + t.usd, 0).toFixed(4));
    const quotaUnits = Number(parsed.turns.reduce((a, t) => a + t.quotaUnits, 0).toFixed(2));
    const peak = Math.max(...parsed.turns.map((t) => t.contextTokens));
    const cacheHitRate = inputTokens + cacheReadTokens > 0 ? cacheReadTokens / (inputTokens + cacheReadTokens) : 0;
    const score = Math.max(25, Math.min(98, Math.round(92 - (peak > 60_000 ? 25 : 0) - Math.max(0, 0.7 - cacheHitRate) * 40)));
    const projName = file.name.replace(/\.(jsonl|json|md)$/i, '');
    sessions.push({
      id: `imp:${file.name}:${Date.now()}`,
      provider: parsed.provider,
      providerName: meta.name,
      providerColor: meta.color,
      project: projName,
      primaryModel: parsed.turns[0].modelLabel,
      startedAt: parsed.turns[0].timestamp,
      updatedAt: parsed.turns[parsed.turns.length - 1].timestamp,
      turnCount: parsed.turns.length,
      inputTokens,
      cacheReadTokens,
      cacheWriteTokens: 0,
      outputTokens,
      thinkingTokens: 0,
      totalTokens,
      peakContextTokens: peak,
      cacheHitRate,
      usd,
      quotaUnits,
      efficiencyScore: score,
      grade: score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 68 ? 'C' : score >= 54 ? 'D' : 'F',
      turns: parsed.turns.map((t) => ({ ...t, project: projName })),
    });
  }
  if (!sessions.length) {
    showToast('No token metrics found in dropped file');
    return;
  }
  const allTurns = sessions.flatMap((s) => s.turns);
  const totalTokens = sessions.reduce((a, s) => a + s.totalTokens, 0);
  const inputTokens = sessions.reduce((a, s) => a + s.inputTokens, 0);
  const cacheReadTokens = sessions.reduce((a, s) => a + s.cacheReadTokens, 0);
  const totalUsd = Number(sessions.reduce((a, s) => a + s.usd, 0).toFixed(4));
  const avgScore = Math.round(sessions.reduce((a, s) => a + s.efficiencyScore, 0) / sessions.length);
  const pct = Math.max(8, Math.min(68, 100 - avgScore));

  const modelMap = new Map();
  const hourMap = new Map();
  const snowballTurns = [];
  const coldTurns = [];
  const overkillTurns = [];
  for (const t of allTurns) {
    const mKey = t.modelLabel || t.model || 'Unknown';
    const mc = modelMap.get(mKey) || { id: t.model, label: mKey, provider: t.provider, totalTokens: 0, usd: 0 };
    mc.totalTokens += t.totalTokens;
    mc.usd = Number((mc.usd + t.usd).toFixed(4));
    modelMap.set(mKey, mc);

    const d = new Date(Date.parse(t.timestamp) || Date.now());
    d.setMinutes(0, 0, 0);
    const hk = d.toISOString();
    const hc = hourMap.get(hk) || { hour: hk, totalTokens: 0, usd: 0, turns: 0 };
    hc.totalTokens += t.totalTokens;
    hc.usd = Number((hc.usd + t.usd).toFixed(4));
    hc.turns += 1;
    hourMap.set(hk, hc);

    if (t.warnings?.includes('snowball')) snowballTurns.push(t);
    if (t.warnings?.includes('cold-cache')) coldTurns.push(t);
    if (t.warnings?.includes('overkill')) overkillTurns.push(t);
  }

  const makeDiagByProv = (arr, tokSave, usdSave) =>
    Object.fromEntries(
      [...new Set(arr.map((t) => t.provider))].map((pid) => {
        const sub = arr.filter((t) => t.provider === pid);
        return [
          pid,
          {
            turns: sub.length,
            estimatedTokensSaved: Math.round(tokSave * (sub.length / arr.length)),
            estimatedUsdSaved: Number((usdSave * (sub.length / arr.length)).toFixed(4)),
            estimatedQuotaSaved: 0,
          },
        ];
      }),
    );

  const importedDiagnostics = [];
  if (snowballTurns.length > 0) {
    const tokSave = Math.round(snowballTurns.reduce((a, t) => a + Math.max(0, t.contextTokens - 27_000) * 0.65, 0));
    const usdSave = Number(snowballTurns.reduce((a, t) => a + t.usd * 0.45, 0).toFixed(4));
    importedDiagnostics.push({
      code: 'TL001',
      title: 'Context Snowballing in Long Uncompacted Sessions',
      severity: 'high',
      category: 'Context Hygiene',
      fix: 'Run /compact or start a fresh thread when context crosses 60k tokens.',
      affectedTurns: snowballTurns.length,
      estimatedTokensSaved: tokSave,
      estimatedUsdSaved: usdSave,
      examples: snowballTurns.slice(0, 2).map((t) => `${t.project}: hit ${fmtTokens(t.contextTokens)} ctx`),
      byProvider: makeDiagByProv(snowballTurns, tokSave, usdSave),
    });
  }
  if (coldTurns.length > 0) {
    const tokSave = Math.round(coldTurns.reduce((a, t) => a + t.inputTokens * 0.6, 0));
    const usdSave = Number(coldTurns.reduce((a, t) => a + t.usd * 0.35, 0).toFixed(4));
    importedDiagnostics.push({
      code: 'TL002',
      title: 'Cold Prompt Cache & Idle TTL Breaks',
      severity: 'high',
      category: 'Prompt Caching',
      fix: 'Batch related edits in active <5-minute bursts to keep prompt cache warm.',
      affectedTurns: coldTurns.length,
      estimatedTokensSaved: tokSave,
      estimatedUsdSaved: usdSave,
      examples: coldTurns.slice(0, 2).map((t) => `${t.project}: ${fmtTokens(t.inputTokens)} uncached`),
      byProvider: makeDiagByProv(coldTurns, tokSave, usdSave),
    });
  }
  if (overkillTurns.length > 0) {
    const tokSave = Math.round(overkillTurns.reduce((a, t) => a + t.totalTokens * 0.3, 0));
    const usdSave = Number(overkillTurns.reduce((a, t) => a + t.usd * 0.65, 0).toFixed(4));
    importedDiagnostics.push({
      code: 'TL003',
      title: 'Flagship Reasoning Models Used on Simple Turns',
      severity: 'medium',
      category: 'Model Routing',
      fix: 'Switch to Hydrogen, Flash, Haiku, or Mini for quick status checks and small edits.',
      affectedTurns: overkillTurns.length,
      estimatedTokensSaved: tokSave,
      estimatedUsdSaved: usdSave,
      examples: overkillTurns.slice(0, 2).map((t) => `"${t.prompt.slice(0, 44)}" on ${t.modelLabel}`),
      byProvider: makeDiagByProv(overkillTurns, tokSave, usdSave),
    });
  }

  state.payload = {
    ...state.payload,
    mode: 'imported',
    fixArtifacts: {
      agentRulesMarkdown: [
        '# TokenLens Guardrails (Generated from Your Local Log)',
        snowballTurns.length ? '- **TL001:** Run `/compact` or open a new chat once context reaches ~60k tokens.' : '- Keep sessions scoped to one sub-task (<15 turns).',
        coldTurns.length ? '- **TL002:** Batch related edits inside 5-minute bursts to keep prompt cache hits high.' : '- Avoid editing root instruction files mid-session.',
        overkillTurns.length ? '- **TL003:** Use fast models (Hydrogen, Flash, Haiku, Mini) for quick checks and small edits.' : '- Match model tier to task complexity.',
        '- Slice large file reads with explicit line ranges and cap noisy command output.',
      ].join('\n') + '\n',
      ignoreFileText: 'node_modules/\ndist/\nbuild/\ncoverage/\npackage-lock.json\n*.log\n',
      recommendedIgnoreFiles: sessions.some((s) => s.provider === 'claude-code')
        ? ['.claudeignore']
        : sessions.some((s) => s.provider === 'cursor')
          ? ['.cursorignore']
          : ['.geminiignore'],
    },
    analysis: {
      ...state.payload.analysis,
      totals: {
        sessions: sessions.length,
        turns: allTurns.length,
        inputTokens,
        cacheReadTokens,
        cacheWriteTokens: 0,
        outputTokens: sessions.reduce((a, s) => a + s.outputTokens, 0),
        thinkingTokens: 0,
        totalTokens,
        totalUsd,
        quotaUnits: Number(sessions.reduce((a, s) => a + s.quotaUnits, 0).toFixed(2)),
        peakContextTokens: Math.max(...sessions.map((s) => s.peakContextTokens)),
        cacheHitRate: inputTokens + cacheReadTokens > 0 ? cacheReadTokens / (inputTokens + cacheReadTokens) : 0,
      },
      efficiency: {
        score: avgScore,
        grade: avgScore >= 90 ? 'A' : avgScore >= 80 ? 'B' : avgScore >= 68 ? 'C' : avgScore >= 54 ? 'D' : 'F',
        potentialTokensSaved: Math.round(totalTokens * (pct / 100)),
        potentialUsdSaved: Number((totalUsd * (pct / 100)).toFixed(4)),
        potentialSavingsPct: pct,
        quotaExtensionMultiplier: Number((100 / Math.max(25, 100 - pct)).toFixed(2)),
      },
      sessions,
      recentTurns: [...allTurns].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)),
      models: [...modelMap.values()].sort((a, b) => b.usd - a.usd || b.totalTokens - a.totalTokens),
      tools: [],
      timeline: [...hourMap.values()].sort((a, b) => a.hour.localeCompare(b.hour)),
      diagnostics: importedDiagnostics,
      rolling5h: computeClientRolling5h(sessions, 60_000),
      providers: [...new Set(sessions.map((s) => s.provider))].map((pid) => {
        const sub = sessions.filter((s) => s.provider === pid);
        const pt = sub.reduce((a, s) => a + s.totalTokens, 0);
        return { id: pid, name: sub[0].providerName, color: sub[0].providerColor, totalTokens: pt, usd: Number(sub.reduce((a, s) => a + s.usd, 0).toFixed(4)), sharePct: (pt / Math.max(1, totalTokens)) * 100 };
      }),
    },
  };
  state.providerFilter = 'all';
  state.dateRangeDays = 'all';
  state.selectedDay = null;
  state.selectedSessionId = sessions[0].id;
  switchTab('overview');
  renderAll();
  showToast(`Analyzed ${allTurns.length} turns privately in your browser`);
}

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.tab').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    const active = panel.id === `panel-${tabId}`;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  });
}

async function triggerSim(preset) {
  if (window.__TOKENLENS_SNAPSHOT__ || state.payload?.mode === 'imported') {
    simulateTurnClientSide(preset);
    return;
  }
  const res = await fetch('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(preset === 'reset' ? { reset: true } : { preset }),
  });
  if (res.ok) {
    state.payload = await res.json();
    renderAll();
    showToast(preset === 'reset' ? 'Demo data reset' : `Simulated ${preset} prompt turn`);
  }
}

function applyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  $('themeIcon').textContent = t === 'light' ? '☾' : '☀';
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  $('providerSelect').addEventListener('change', (e) => {
    state.providerFilter = e.target.value;
    state.selectedSessionId = null;
    renderAll();
  });

  $('dateRangeSelect').addEventListener('change', (e) => {
    state.dateRangeDays = e.target.value;
    state.selectedDay = null;
    state.selectedSessionId = null;
    renderAll();
  });

  $('btnExportCsv').addEventListener('click', exportFilteredCsv);
  $('btnShareExportCsv')?.addEventListener('click', exportFilteredCsv);

  $('snowballSessionSelect').addEventListener('change', (e) => {
    state.selectedSessionId = e.target.value;
    renderSnowballChart(getFilteredAnalysis());
  });

  document.querySelectorAll('[data-breakdown]').forEach((b) => {
    b.addEventListener('click', () => {
      state.breakdownView = b.dataset.breakdown;
      renderBreakdown(getFilteredAnalysis());
    });
  });

  // Prompts explorer controls
  $('promptSearchInput')?.addEventListener('input', (e) => {
    state.promptSearch = e.target.value;
    state.promptLimit = 6;
    renderPromptList(getFilteredAnalysis().recentTurns);
  });

  document.querySelectorAll('[data-prompt-sort]').forEach((b) => {
    b.addEventListener('click', () => {
      state.promptSort = b.dataset.promptSort;
      renderPromptList(getFilteredAnalysis().recentTurns);
    });
  });

  $('btnPromptIssuesOnly')?.addEventListener('click', () => {
    state.promptIssuesOnly = !state.promptIssuesOnly;
    state.promptLimit = 6;
    renderPromptList(getFilteredAnalysis().recentTurns);
  });

  $('btnSafeView').addEventListener('click', () => {
    state.safeView = !state.safeView;
    savePref('safeView', state.safeView ? '1' : '0');
    renderAll();
    showToast(state.safeView ? 'Safe View ON — prompts & project names hidden' : 'Safe View OFF');
  });

  $('btnSources')?.addEventListener('click', openSourcesDialog);
  $('btnCloseSources')?.addEventListener('click', () => $('sourcesDialog').close());
  $('sourcesDialog')?.addEventListener('click', (e) => { if (e.target === $('sourcesDialog')) $('sourcesDialog').close(); });

  $('btnModeBadge').addEventListener('click', async () => {
    if (window.__TOKENLENS_SNAPSHOT__) {
      showToast('Hosted browser demo — drop any local log file to analyze privately!');
      return;
    }
    const next = state.payload.mode === 'live' ? 'demo' : 'live';
    const res = await fetch('/api/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: next }),
    });
    if (res.ok) {
      state.payload = await res.json();
      state.selectedSessionId = null;
      renderAll();
      showToast(`Switched to ${next === 'live' ? 'Live local logs' : 'Demo mode'}`);
    }
  });

  $('btnSimulateOne').addEventListener('click', () => triggerSim(SIM_PRESETS[simIdx++ % SIM_PRESETS.length]));
  $('btnResetDemo').addEventListener('click', () => triggerSim('reset'));
  $('btnImportFile').addEventListener('click', () => $('fileDropInput').click());
  $('fileDropInput').addEventListener('change', async (e) => {
    if (e.target.files?.length) {
      await handleImportedFiles(e.target.files);
      e.target.value = '';
    }
  });

  let dragCount = 0;
  window.addEventListener('dragenter', (e) => { e.preventDefault(); dragCount++; $('dropOverlay').classList.remove('hidden'); });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => { dragCount = Math.max(0, dragCount - 1); if (!dragCount) $('dropOverlay').classList.add('hidden'); });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCount = 0;
    $('dropOverlay').classList.add('hidden');
    if (e.dataTransfer?.files?.length) handleImportedFiles(e.dataTransfer.files);
  });

  $('sliderCompact').addEventListener('input', (e) => { state.whatIf.compactAt = Number(e.target.value); renderWhatIf(getFilteredAnalysis()); });
  $('chkRouteSimple').addEventListener('change', (e) => { state.whatIf.routeSimpleTurns = e.target.checked; renderWhatIf(getFilteredAnalysis()); });
  $('chkTrimTools').addEventListener('change', (e) => { state.whatIf.trimToolOutputs = e.target.checked; renderWhatIf(getFilteredAnalysis()); });

  $('btnFixRulesTab').addEventListener('click', () => { state.fixTab = 'rules'; renderAutoFix(state.payload); });
  $('btnFixIgnoreTab').addEventListener('click', () => { state.fixTab = 'ignore'; renderAutoFix(state.payload); });
  $('ignoreTargetSelect')?.addEventListener('change', (e) => {
    state.ignoreTarget = e.target.value;
    state._userPickedIgnore = true;
  });
  $('btnCopyFix').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('autoFixCode').textContent || ''); showToast('Copied rules to clipboard'); } catch { showToast('Copy ready'); }
  });
  $('btnDownloadFix').addEventListener('click', () => {
    const blob = new Blob([$('autoFixCode').textContent || ''], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = state.fixTab === 'rules' ? 'TOKENLENS_RULES.md' : state.ignoreTarget || '.claudeignore';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  document.querySelectorAll('[data-lab-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      const p = LAB_PRESETS[b.dataset.labPreset];
      if (!p) return;
      state.lab = { ...p };
      $('labContextSlider').value = String(p.contextTokens);
      $('labCacheWarm').checked = p.cacheWarm;
      renderPromptLab();
    });
  });
  document.querySelectorAll('[data-lab-output]').forEach((b) => {
    b.addEventListener('click', () => {
      state.lab.outputTokens = Number(b.dataset.labOutput) || 1_200;
      renderPromptLab();
    });
  });
  $('labPromptInput').addEventListener('input', (e) => { state.lab.prompt = e.target.value; renderPromptLab(); });
  $('labContextSlider').addEventListener('input', (e) => { state.lab.contextTokens = Number(e.target.value); renderPromptLab(); });
  $('labCacheWarm').addEventListener('change', (e) => { state.lab.cacheWarm = e.target.checked; renderPromptLab(); });

  $('btnShareCard').addEventListener('click', renderShareCard);
  $('btnCloseShare').addEventListener('click', () => $('shareDialog').close());
  $('shareDialog').addEventListener('click', (e) => { if (e.target === $('shareDialog')) $('shareDialog').close(); });
  $('btnDownloadPng').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = 'tokenlens-efficiency-card.png';
    a.href = $('shareCardCanvas').toDataURL('image/png');
    a.click();
    showToast('Downloaded privacy-safe PNG card');
  });
  $('btnCopyMdBadge').addEventListener('click', async () => {
    const a = getFilteredAnalysis();
    const topLeak = [...(a.diagnostics || [])].sort((x, y) => (y.estimatedTokensSaved || 0) - (x.estimatedTokensSaved || 0))[0];
    const md = [
      `### TokenLens Scorecard — Grade **${a.efficiency.grade}** (${a.efficiency.score}/100)`,
      `- **Tokens:** ${fmtTokens(a.totals.totalTokens)} (${Math.round(a.totals.cacheHitRate * 100)}% cache hit) · **Est. Cost:** ${fmtUsd(a.totals.totalUsd)}`,
      `- **Avoidable Waste:** -${Math.round(a.efficiency.potentialSavingsPct)}% → **${a.efficiency.quotaExtensionMultiplier}× longer quota**`,
      ...(topLeak ? [`- **Biggest Leak:** ${topLeak.title} (-${fmtTokens(topLeak.estimatedTokensSaved)} tok)`] : []),
      '',
      '> Check yours locally (zero uploads): `npx @dankomaster/tokenlens share`',
    ].join('\n');
    try { await navigator.clipboard.writeText(md); showToast('Copied privacy-safe scorecard'); } catch { showToast('Ready'); }
  });

  $('btnCloseDialog').addEventListener('click', () => $('turnDialog').close());
  $('turnDialog').addEventListener('click', (e) => { if (e.target === $('turnDialog')) $('turnDialog').close(); });
  $('btnPrevTurn')?.addEventListener('click', () => {
    if (state.dialogContext.idx > 0) {
      state.dialogContext.idx--;
      renderTurnDialogBody();
    }
  });
  $('btnNextTurn')?.addEventListener('click', () => {
    if (state.dialogContext.idx < state.dialogContext.turns.length - 1) {
      state.dialogContext.idx++;
      renderTurnDialogBody();
    }
  });

  $('btnThemeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
    savePref('theme', next);
  });

  // Keyboard shortcuts (ignored while typing inside form inputs)
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (document.querySelector('dialog[open]')) {
      if (e.key === 'ArrowLeft' && $('turnDialog').open) $('btnPrevTurn')?.click();
      if (e.key === 'ArrowRight' && $('turnDialog').open) $('btnNextTurn')?.click();
      return;
    }
    if (e.key === '1') switchTab('overview');
    else if (e.key === '2') switchTab('savings');
    else if (e.key === '3') switchTab('lab');
    else if (e.key.toLowerCase() === 's') $('btnSafeView').click();
    else if (e.key === '/') {
      e.preventDefault();
      switchTab('overview');
      $('promptSearchInput')?.focus();
    }
  });
}

async function boot() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);

  // Restore saved theme or respect OS preference
  const savedTheme = loadPref('theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    applyTheme(savedTheme);
  } else if (window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    applyTheme('light');
  }

  const initialTab = params.get('tab');
  if (initialTab && ['overview', 'savings', 'lab'].includes(initialTab)) switchTab(initialTab);
  if (params.has('safe')) {
    state.safeView = true;
  } else if (loadPref('safeView') === '1') {
    state.safeView = true;
  }

  if (window.__TOKENLENS_SNAPSHOT__) {
    state.initialSnapshot = structuredClone(window.__TOKENLENS_SNAPSHOT__);
    state.payload = structuredClone(window.__TOKENLENS_SNAPSHOT__);
    renderAll();
    return;
  }

  const res = await fetch('/api/snapshot');
  state.payload = await res.json();
  state.initialSnapshot = structuredClone(state.payload);
  renderAll();

  if (params.has('nosse')) return;
  const es = new EventSource('/api/events');
  es.addEventListener('snapshot', (ev) => {
    // Never clobber a user's private dropped local file with background live polling
    if (state.payload?.mode === 'imported') return;
    try {
      state.payload = JSON.parse(ev.data);
      renderAll();
    } catch { /* ignore */ }
  });
}

boot();
