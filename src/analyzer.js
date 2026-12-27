import { calculateTurnCost, resolveModelPricing } from './pricing.js';
import { PROVIDER_META } from './config.js';

const DEFAULT_THRESHOLDS = {
  compactContextTokens: 60_000,
  lowCacheHitRate: 0.45,
  toolOutputBloatBytes: 8_192,
  idleCacheBreakSeconds: 300,
  highThinkingRatio: 0.6,
};

/**
 * Analyze normalized sessions into dashboard metrics, waste diagnostics (TL001-TL007),
 * efficiency score, tool bloat rankings, and live prompt stream entries.
 */
export function analyzeUsage(sessions, options = {}) {
  const pricingOverrides = options.pricingOverrides || {};
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(options.thresholds || {}) };

  const totals = {
    sessions: sessions.length,
    turns: 0,
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
    billableInputTokens: 0,
    totalUsd: 0,
    quotaUnits: 0,
    peakContextTokens: 0,
    cacheHitRate: 0,
  };

  const byProvider = new Map();
  const byModel = new Map();
  const byTool = new Map();
  const byHour = new Map();

  const enrichedSessions = [];
  const allTurns = [];

  // Diagnostic accumulators
  const diagData = {
    snowball: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
    coldCache: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
    overkill: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
    toolBloat: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
    rereads: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
    thrashing: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
    thinking: { tokensSaved: 0, usdSaved: 0, quotaSaved: 0, turns: 0, sessions: new Set(), examples: [] },
  };

  for (const session of sessions) {
    const fileReadCounts = new Map();
    let prevTs = null;
    let prevToolKey = '';
    let repeatToolStreak = 0;

    let sInput = 0;
    let sCacheRead = 0;
    let sCacheWrite = 0;
    let sOutput = 0;
    let sThinking = 0;
    let sUsd = 0;
    let sQuota = 0;
    let sPeakContext = 0;
    let sSnowballTurns = 0;
    const sModels = new Map();

    const enrichedTurns = [];

    for (let i = 0; i < session.turns.length; i++) {
      const turn = session.turns[i];
      const cost = calculateTurnCost(turn, pricingOverrides);
      const totalTurnTokens =
        turn.inputTokens + turn.cacheReadTokens + (turn.cacheWriteTokens || 0) + turn.outputTokens;
      const promptInputAll = turn.inputTokens + turn.cacheReadTokens + (turn.cacheWriteTokens || 0);
      const cacheHitRate = promptInputAll > 0 ? turn.cacheReadTokens / promptInputAll : 0;
      const contextTokens = turn.contextTokens || promptInputAll;

      const tsMs = Date.parse(turn.timestamp) || Date.now();
      const gapSeconds = prevTs != null ? Math.max(0, Math.round((tsMs - prevTs) / 1000)) : 0;
      prevTs = tsMs;

      const warnings = [];

      // TL001: Context Snowballing (uncompacted turns past threshold)
      if (contextTokens > thresholds.compactContextTokens && i >= 3) {
        const excessContext = contextTokens - thresholds.compactContextTokens * 0.45;
        const savedCached = Math.round(excessContext * Math.max(cacheHitRate, 0.5));
        const savedFresh = Math.round(excessContext * (1 - Math.max(cacheHitRate, 0.5)) * 0.4);
        const savedTokens = savedCached + savedFresh;
        const savedUsd =
          (savedCached / 1_000_000) * cost.pricing.cacheReadPer1M +
          (savedFresh / 1_000_000) * cost.pricing.inputPer1M;
        const savedQuota = ((savedFresh + savedCached * 0.1) / 10_000) * cost.pricing.quotaWeight;

        warnings.push('snowball');
        sSnowballTurns++;
        diagData.snowball.tokensSaved += savedTokens;
        diagData.snowball.usdSaved += savedUsd;
        diagData.snowball.quotaSaved += savedQuota;
        diagData.snowball.turns++;
        diagData.snowball.sessions.add(session.id);
        if (diagData.snowball.examples.length < 3) {
          diagData.snowball.examples.push(
            `${session.project} (${session.provider}): turn #${i + 1} hit ${formatK(contextTokens)} ctx`,
          );
        }
      }

      // TL002: Cold Cache / Cache Miss Spikes (after turn 0)
      if (i > 0 && promptInputAll >= 15_000 && cacheHitRate < thresholds.lowCacheHitRate) {
        const targetCache = promptInputAll * 0.8;
        const missedTokens = Math.max(0, Math.round(targetCache - turn.cacheReadTokens));
        const rateDiff = Math.max(0, cost.pricing.inputPer1M - cost.pricing.cacheReadPer1M);
        const savedUsd = (missedTokens / 1_000_000) * rateDiff;
        const savedQuota = ((missedTokens * 0.9) / 10_000) * cost.pricing.quotaWeight;

        warnings.push('cold-cache');
        diagData.coldCache.tokensSaved += Math.round(missedTokens * 0.85);
        diagData.coldCache.usdSaved += savedUsd;
        diagData.coldCache.quotaSaved += savedQuota;
        diagData.coldCache.turns++;
        diagData.coldCache.sessions.add(session.id);
        if (diagData.coldCache.examples.length < 3) {
          const reason = gapSeconds >= thresholds.idleCacheBreakSeconds
            ? `after ${Math.round(gapSeconds / 60)}m idle gap`
            : `only ${Math.round(cacheHitRate * 100)}% cached`;
          diagData.coldCache.examples.push(`${session.project}: ${formatK(turn.inputTokens)} uncached (${reason})`);
        }
      }

      // TL003: Flagship Model Overkill on Simple Turns
      const isSimpleTurn =
        cost.pricing.tier === 'flagship' &&
        Boolean(cost.pricing.lighterAlternative) &&
        turn.outputTokens > 0 &&
        turn.outputTokens <= 450 &&
        (turn.toolCalls?.length || 0) <= 1 &&
        (turn.prompt?.length || 0) <= 140;

      if (isSimpleTurn) {
        const alt = resolveModelPricing(cost.pricing.lighterAlternative, pricingOverrides);
        const altCost = calculateTurnCost({ ...turn, model: alt.id }, pricingOverrides);
        const savedUsd = Math.max(0, cost.totalUsd - altCost.totalUsd);
        const savedQuota = Math.max(0, cost.quotaUnits - altCost.quotaUnits);

        if (savedUsd > 0.001 || savedQuota > 0.2) {
          warnings.push('overkill');
          diagData.overkill.tokensSaved += Math.round(totalTurnTokens * 0.35);
          diagData.overkill.usdSaved += savedUsd;
          diagData.overkill.quotaSaved += savedQuota;
          diagData.overkill.turns++;
          diagData.overkill.sessions.add(session.id);
          if (diagData.overkill.examples.length < 3) {
            diagData.overkill.examples.push(
              `"${(turn.prompt || '').slice(0, 48)}" on ${cost.pricing.label} → ${alt.label}`,
            );
          }
        }
      }

      // TL004: Tool-Output Context Bloat
      const remainingTurns = Math.max(1, session.turns.length - 1 - i);
      if ((turn.toolOutputBytes || 0) >= thresholds.toolOutputBloatBytes) {
        const estToolTokens = Math.round(turn.toolOutputBytes / 4);
        const downstreamTokens = estToolTokens * Math.min(remainingTurns, 8);
        const savedTokens = Math.round(downstreamTokens * 0.65);
        const savedUsd = (savedTokens / 1_000_000) * cost.pricing.cacheReadPer1M +
          ((estToolTokens * 0.65) / 1_000_000) * cost.pricing.inputPer1M;
        const savedQuota = ((estToolTokens * 0.65 + savedTokens * 0.1) / 10_000) * cost.pricing.quotaWeight;

        warnings.push('tool-bloat');
        diagData.toolBloat.tokensSaved += savedTokens;
        diagData.toolBloat.usdSaved += savedUsd;
        diagData.toolBloat.quotaSaved += savedQuota;
        diagData.toolBloat.turns++;
        diagData.toolBloat.sessions.add(session.id);
        if (diagData.toolBloat.examples.length < 3) {
          const toolName = turn.toolCalls?.[0]?.name || 'tool';
          diagData.toolBloat.examples.push(
            `${toolName} dumped ${(turn.toolOutputBytes / 1024).toFixed(1)} KB (${formatK(estToolTokens)} tok × ${remainingTurns} turns)`,
          );
        }
      }

      // TL005: Redundant File Re-Reads
      for (const tc of turn.toolCalls || []) {
        const lowerName = tc.name.toLowerCase();
        if (
          (lowerName.includes('read') || lowerName === 'view_file' || lowerName === 'cat') &&
          tc.target
        ) {
          const prevCount = fileReadCounts.get(tc.target) || 0;
          fileReadCounts.set(tc.target, prevCount + 1);
          if (prevCount >= 1) {
            const estReReadTokens = Math.max(1200, Math.round((turn.toolOutputBytes || 4800) / 4));
            const savedUsd = (estReReadTokens / 1_000_000) * cost.pricing.inputPer1M;
            const savedQuota = (estReReadTokens / 10_000) * cost.pricing.quotaWeight;

            if (!warnings.includes('reread')) warnings.push('reread');
            diagData.rereads.tokensSaved += estReReadTokens;
            diagData.rereads.usdSaved += savedUsd;
            diagData.rereads.quotaSaved += savedQuota;
            diagData.rereads.turns++;
            diagData.rereads.sessions.add(session.id);
            if (diagData.rereads.examples.length < 3) {
              diagData.rereads.examples.push(`Re-read ${shortPath(tc.target)} (${prevCount + 1}× in one session)`);
            }
          }
        }
      }

      // TL006: Retry / Error Thrashing Loop
      const currentToolKey = (turn.toolCalls || [])
        .map((t) => `${t.name}:${t.target.slice(0, 40)}`)
        .sort()
        .join('|');
      if (currentToolKey && currentToolKey === prevToolKey) {
        repeatToolStreak++;
        if (repeatToolStreak >= 2) {
          const wastedTokens = Math.round(turn.inputTokens + turn.outputTokens);
          const savedUsd = cost.totalUsd * 0.7;
          const savedQuota = cost.quotaUnits * 0.7;
          warnings.push('thrash');
          diagData.thrashing.tokensSaved += wastedTokens;
          diagData.thrashing.usdSaved += savedUsd;
          diagData.thrashing.quotaSaved += savedQuota;
          diagData.thrashing.turns++;
          diagData.thrashing.sessions.add(session.id);
          if (diagData.thrashing.examples.length < 3) {
            diagData.thrashing.examples.push(
              `Repeated ${turn.toolCalls[0]?.name || 'tool'} ${repeatToolStreak + 1}× consecutively`,
            );
          }
        }
      } else {
        repeatToolStreak = 0;
        prevToolKey = currentToolKey;
      }

      // TL007: Heavy Thinking / Reasoning Overhead
      const thinkingRatio = turn.outputTokens > 0 ? (turn.thinkingTokens || 0) / turn.outputTokens : 0;
      if ((turn.thinkingTokens || 0) >= 800 && thinkingRatio >= thresholds.highThinkingRatio) {
        const trimTokens = Math.round(turn.thinkingTokens * 0.5);
        const savedUsd = (trimTokens / 1_000_000) * cost.pricing.outputPer1M;
        const savedQuota = ((trimTokens * 4) / 10_000) * cost.pricing.quotaWeight;

        warnings.push('high-thinking');
        diagData.thinking.tokensSaved += trimTokens;
        diagData.thinking.usdSaved += savedUsd;
        diagData.thinking.quotaSaved += savedQuota;
        diagData.thinking.turns++;
        diagData.thinking.sessions.add(session.id);
        if (diagData.thinking.examples.length < 3) {
          diagData.thinking.examples.push(
            `${Math.round(thinkingRatio * 100)}% of output was hidden thinking (${formatK(turn.thinkingTokens)} tok)`,
          );
        }
      }

      // Update tool stats
      const toolsInTurn = turn.toolCalls && turn.toolCalls.length > 0 ? turn.toolCalls : [];
      const perToolBytes = toolsInTurn.length > 0 ? Math.round((turn.toolOutputBytes || 0) / toolsInTurn.length) : 0;
      const perToolInput = toolsInTurn.length > 0 ? Math.round(turn.inputTokens / toolsInTurn.length) : 0;

      for (const tc of toolsInTurn) {
        const key = tc.name;
        const cur = byTool.get(key) || {
          name: key,
          calls: 0,
          outputBytes: 0,
          estContextTokens: 0,
          freshInputAttributed: 0,
          providers: new Set(),
        };
        cur.calls++;
        cur.outputBytes += perToolBytes;
        cur.estContextTokens += Math.round(perToolBytes / 4);
        cur.freshInputAttributed += perToolInput;
        cur.providers.add(session.provider);
        byTool.set(key, cur);
      }

      // Update hourly timeline bucket
      const hourDate = new Date(tsMs);
      hourDate.setMinutes(0, 0, 0);
      const hourKey = hourDate.toISOString();
      const hourBucket = byHour.get(hourKey) || {
        hour: hourKey,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        usd: 0,
        turns: 0,
      };
      hourBucket.inputTokens += turn.inputTokens;
      hourBucket.cacheReadTokens += turn.cacheReadTokens;
      hourBucket.outputTokens += turn.outputTokens;
      hourBucket.totalTokens += totalTurnTokens;
      hourBucket.usd += cost.totalUsd;
      hourBucket.turns++;
      byHour.set(hourKey, hourBucket);

      // Update model aggregation
      const modelKey = cost.pricing.id;
      const mBucket = byModel.get(modelKey) || {
        id: modelKey,
        label: cost.pricing.label,
        provider: session.provider,
        tier: cost.pricing.tier,
        turns: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        totalTokens: 0,
        usd: 0,
        quotaUnits: 0,
      };
      mBucket.turns++;
      mBucket.inputTokens += turn.inputTokens;
      mBucket.cacheReadTokens += turn.cacheReadTokens;
      mBucket.outputTokens += turn.outputTokens;
      mBucket.thinkingTokens += turn.thinkingTokens || 0;
      mBucket.totalTokens += totalTurnTokens;
      mBucket.usd += cost.totalUsd;
      mBucket.quotaUnits += cost.quotaUnits;
      byModel.set(modelKey, mBucket);

      sModels.set(cost.pricing.label, (sModels.get(cost.pricing.label) || 0) + 1);
      sInput += turn.inputTokens;
      sCacheRead += turn.cacheReadTokens;
      sCacheWrite += turn.cacheWriteTokens || 0;
      sOutput += turn.outputTokens;
      sThinking += turn.thinkingTokens || 0;
      sUsd += cost.totalUsd;
      sQuota += cost.quotaUnits;
      sPeakContext = Math.max(sPeakContext, contextTokens);

      const enrichedTurn = {
        ...turn,
        turnIndex: i + 1,
        project: session.project,
        modelLabel: cost.pricing.label,
        modelTier: cost.pricing.tier,
        totalTokens: totalTurnTokens,
        contextTokens,
        cacheHitRate: round2(cacheHitRate),
        usd: round4(cost.totalUsd),
        quotaUnits: round2(cost.quotaUnits),
        gapSeconds,
        warnings,
      };

      enrichedTurns.push(enrichedTurn);
      allTurns.push(enrichedTurn);
    }

    const sPromptAll = sInput + sCacheRead + sCacheWrite;
    const sCacheRate = sPromptAll > 0 ? sCacheRead / sPromptAll : 0;
    const sTotalTokens = sPromptAll + sOutput;

    // Session efficiency grade (0-100)
    const sPenalty =
      Math.min(35, (sSnowballTurns / Math.max(1, enrichedTurns.length)) * 50) +
      Math.min(30, Math.max(0, 0.72 - sCacheRate) * 48) +
      Math.min(20, enrichedTurns.filter((t) => t.warnings.includes('overkill')).length * 5) +
      Math.min(15, enrichedTurns.filter((t) => t.warnings.includes('tool-bloat')).length * 6);
    const sScore = Math.max(15, Math.min(100, Math.round(100 - sPenalty)));

    // Primary model used in session
    let primaryModel = 'Unknown';
    let topModelCount = -1;
    for (const [mLabel, count] of sModels.entries()) {
      if (count > topModelCount) {
        topModelCount = count;
        primaryModel = mLabel;
      }
    }

    // Update provider totals
    const pMeta = PROVIDER_META[session.provider] || {
      id: session.provider,
      name: session.provider,
      shortName: session.provider,
      color: '#c084fc',
    };
    const pBucket = byProvider.get(session.provider) || {
      id: session.provider,
      name: pMeta.name,
      shortName: pMeta.shortName,
      color: pMeta.color,
      sessions: 0,
      turns: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      totalTokens: 0,
      usd: 0,
      quotaUnits: 0,
    };
    pBucket.sessions++;
    pBucket.turns += enrichedTurns.length;
    pBucket.inputTokens += sInput;
    pBucket.cacheReadTokens += sCacheRead;
    pBucket.cacheWriteTokens += sCacheWrite;
    pBucket.outputTokens += sOutput;
    pBucket.thinkingTokens += sThinking;
    pBucket.totalTokens += sTotalTokens;
    pBucket.usd += sUsd;
    pBucket.quotaUnits += sQuota;
    byProvider.set(session.provider, pBucket);

    totals.turns += enrichedTurns.length;
    totals.inputTokens += sInput;
    totals.cacheReadTokens += sCacheRead;
    totals.cacheWriteTokens += sCacheWrite;
    totals.outputTokens += sOutput;
    totals.thinkingTokens += sThinking;
    totals.totalTokens += sTotalTokens;
    totals.billableInputTokens += sInput + sCacheWrite;
    totals.totalUsd += sUsd;
    totals.quotaUnits += sQuota;
    totals.peakContextTokens = Math.max(totals.peakContextTokens, sPeakContext);

    enrichedSessions.push({
      id: session.id,
      rawId: session.rawId,
      provider: session.provider,
      providerName: pMeta.name,
      providerColor: pMeta.color,
      project: session.project,
      title: session.title,
      primaryModel,
      startedAt: session.startedAt,
      updatedAt: session.updatedAt,
      turnCount: enrichedTurns.length,
      inputTokens: sInput,
      cacheReadTokens: sCacheRead,
      cacheWriteTokens: sCacheWrite,
      outputTokens: sOutput,
      thinkingTokens: sThinking,
      totalTokens: sTotalTokens,
      peakContextTokens: sPeakContext,
      cacheHitRate: round2(sCacheRate),
      usd: round4(sUsd),
      quotaUnits: round2(sQuota),
      efficiencyScore: sScore,
      grade: scoreToGrade(sScore),
      turns: enrichedTurns,
    });
  }

  const allPromptTokens = totals.inputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
  totals.cacheHitRate = allPromptTokens > 0 ? round2(totals.cacheReadTokens / allPromptTokens) : 0;
  totals.totalUsd = round4(totals.totalUsd);
  totals.quotaUnits = round2(totals.quotaUnits);

  // Build ranked diagnostics list
  const diagnostics = buildDiagnostics(diagData, totals, thresholds);

  const potentialTokensSaved = Math.min(
    Math.round(totals.totalTokens * 0.72),
    diagnostics.reduce((sum, d) => sum + d.estimatedTokensSaved, 0),
  );
  const potentialUsdSaved = round4(
    Math.min(totals.totalUsd * 0.72, diagnostics.reduce((sum, d) => sum + d.estimatedUsdSaved, 0)),
  );
  const potentialQuotaSaved = round2(
    Math.min(totals.quotaUnits * 0.72, diagnostics.reduce((sum, d) => sum + d.estimatedQuotaSaved, 0)),
  );

  // Global efficiency score (weighted average of session scores + savings ratio)
  const wasteRatio = totals.totalTokens > 0 ? potentialTokensSaved / totals.totalTokens : 0;
  const globalScore =
    totals.turns === 0
      ? 100
      : Math.max(18, Math.min(99, Math.round(100 - wasteRatio * 72 - Math.max(0, 0.7 - totals.cacheHitRate) * 28)));

  allTurns.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

  const providers = [...byProvider.values()]
    .map((p) => ({
      ...p,
      usd: round4(p.usd),
      quotaUnits: round2(p.quotaUnits),
      cacheHitRate: round2(
        p.inputTokens + p.cacheReadTokens + p.cacheWriteTokens > 0
          ? p.cacheReadTokens / (p.inputTokens + p.cacheReadTokens + p.cacheWriteTokens)
          : 0,
      ),
      sharePct: totals.totalTokens > 0 ? round2((p.totalTokens / totals.totalTokens) * 100) : 0,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const models = [...byModel.values()]
    .map((m) => ({
      ...m,
      usd: round4(m.usd),
      quotaUnits: round2(m.quotaUnits),
      sharePct: totals.totalTokens > 0 ? round2((m.totalTokens / totals.totalTokens) * 100) : 0,
    }))
    .sort((a, b) => b.usd - a.usd);

  const tools = [...byTool.values()]
    .map((t) => ({
      name: t.name,
      calls: t.calls,
      outputBytes: t.outputBytes,
      estContextTokens: t.estContextTokens,
      freshInputAttributed: t.freshInputAttributed,
      providers: [...t.providers],
    }))
    .sort((a, b) => b.outputBytes - a.outputBytes || b.calls - a.calls)
    .slice(0, 12);

  const timeline = [...byHour.values()]
    .sort((a, b) => a.hour.localeCompare(b.hour))
    .map((h) => ({ ...h, usd: round4(h.usd) }));

  return {
    generatedAt: new Date().toISOString(),
    totals,
    efficiency: {
      score: globalScore,
      grade: scoreToGrade(globalScore),
      potentialTokensSaved,
      potentialUsdSaved,
      potentialQuotaSaved,
      potentialSavingsPct: totals.totalTokens > 0 ? round2((potentialTokensSaved / totals.totalTokens) * 100) : 0,
      quotaExtensionMultiplier:
        totals.quotaUnits > 0 && totals.quotaUnits > potentialQuotaSaved
          ? round2(totals.quotaUnits / (totals.quotaUnits - potentialQuotaSaved))
          : 1,
    },
    providers,
    models,
    tools,
    timeline,
    diagnostics,
    sessions: enrichedSessions,
    recentTurns: allTurns.slice(0, 60),
    thresholds,
  };
}

function buildDiagnostics(diagData, totals, thresholds) {
  const defs = [
    {
      code: 'TL001',
      key: 'snowball',
      title: 'Context Snowballing in Long Uncompacted Sessions',
      severity: 'high',
      category: 'Context Hygiene',
      summary: `Every turn past ${formatK(thresholds.compactContextTokens)} tokens re-sends the full conversation history, compounding input burn quadratically.`,
      fix: 'Run /compact (Antigravity / Claude Code) or start a fresh thread when switching sub-tasks. Keep focused tasks under 12–15 turns.',
      command: '/compact',
    },
    {
      code: 'TL002',
      key: 'coldCache',
      title: 'Cold Prompt Cache & Idle TTL Breaks',
      severity: 'high',
      category: 'Prompt Caching',
      summary: 'Large uncached input spikes occur when prompt cache misses after idle gaps (>5 min) or when system/file prefixes change mid-session.',
      fix: 'Batch related edits in active bursts to stay inside the 5-minute prompt cache window, and avoid editing root rule files (AGENTS.md / CLAUDE.md) mid-chat.',
      command: 'Keep bursts < 5m apart',
    },
    {
      code: 'TL003',
      key: 'overkill',
      title: 'Flagship Reasoning Models Used on Simple Turns',
      severity: 'medium',
      category: 'Model Routing',
      summary: 'Short status checks, git commands, and tiny edits ran on flagship models (Neon High, Opus, GPT-5 Pro) costing 5×–15× more quota than fast models.',
      fix: 'Switch to Gemini 4 Hydrogen / Gemini 2.5 Flash, Claude Haiku 4.5, or GPT-5 Mini for routine checks, renames, and formatting.',
      command: 'Use Hydrogen / Flash / Haiku / Mini for trivial turns',
    },
    {
      code: 'TL004',
      key: 'toolBloat',
      title: 'Large Tool Outputs Bloating Context Window',
      severity: 'high',
      category: 'Tool Hygiene',
      summary: `Tool calls returning >${Math.round(thresholds.toolOutputBloatBytes / 1024)} KB (full files, verbose build logs, lockfiles) stay trapped in context and get re-billed on every later turn.`,
      fix: 'Pass StartLine/EndLine ranges when reading files, pipe verbose commands through tail/Select-Object -Last 40, and add lockfiles/build dirs to ignore files.',
      command: 'Add dist/, lockfiles to .geminiignore / .claudeignore',
    },
    {
      code: 'TL005',
      key: 'rereads',
      title: 'Redundant File Re-Reads Within the Same Session',
      severity: 'low',
      category: 'Tool Hygiene',
      summary: 'The same files were read multiple times in a single session, duplicating thousands of tokens into context history.',
      fix: 'Reference already-inspected line ranges or ask the agent to summarize key interfaces into a short scratch note before editing.',
      command: 'Batch multi-file reads once per task',
    },
    {
      code: 'TL006',
      key: 'thrashing',
      title: 'Consecutive Retry & Failing-Command Loops',
      severity: 'medium',
      category: 'Agent Loop Control',
      summary: 'Identical tool calls or test commands fired 3+ times in a row while dragging the entire conversation history each iteration.',
      fix: 'Pause and inspect the full error output after 2 failed attempts instead of letting the agent retry blindly; target a single failing test file.',
      command: 'Run targeted single-file test instead of full suite',
    },
    {
      code: 'TL007',
      key: 'thinking',
      title: 'High Reasoning / Thinking Effort on Routine Edits',
      severity: 'medium',
      category: 'Effort Tuning',
      summary: 'Internal thinking tokens made up >60% of generated output tokens on turns that did not require deep architectural planning.',
      fix: 'Lower thinking level from Extra/High to Medium or Low (Antigravity) or switch off extended thinking for straightforward implementation steps.',
      command: 'Lower thinking effort: High → Medium / Low',
    },
  ];

  const list = [];
  for (const def of defs) {
    const bucket = diagData[def.key];
    if (!bucket || bucket.turns === 0) continue;

    list.push({
      code: def.code,
      title: def.title,
      severity: def.severity,
      category: def.category,
      summary: def.summary,
      fix: def.fix,
      command: def.command,
      affectedTurns: bucket.turns,
      affectedSessions: bucket.sessions.size,
      estimatedTokensSaved: Math.round(bucket.tokensSaved),
      estimatedUsdSaved: round4(bucket.usdSaved),
      estimatedQuotaSaved: round2(bucket.quotaSaved),
      impactPct:
        totals.totalTokens > 0 ? round2(Math.min(60, (bucket.tokensSaved / totals.totalTokens) * 100)) : 0,
      examples: bucket.examples,
    });
  }

  return list.sort((a, b) => b.estimatedUsdSaved - a.estimatedUsdSaved || b.estimatedTokensSaved - a.estimatedTokensSaved);
}

/**
 * Interactive What-If Optimizer used by the Savings Advisor tab.
 */
export function simulateOptimization(analysis, controls = {}) {
  const compactAt = Number(controls.compactAt ?? 55_000);
  const routeSimpleTurns = controls.routeSimpleTurns !== false;
  const trimToolOutputs = controls.trimToolOutputs !== false;
  const cacheBoostPct = Math.max(0, Math.min(40, Number(controls.cacheBoostPct ?? 15)));

  const baseTokens = analysis.totals.totalTokens || 0;
  const baseUsd = analysis.totals.totalUsd || 0;
  const baseQuota = analysis.totals.quotaUnits || 0;

  if (baseTokens === 0) {
    return {
      baseTokens: 0,
      optimizedTokens: 0,
      savedTokens: 0,
      savedPct: 0,
      baseUsd: 0,
      optimizedUsd: 0,
      savedUsd: 0,
      quotaMultiplier: 1,
    };
  }

  let savedTokens = 0;
  let savedUsd = 0;
  let savedQuota = 0;

  for (const session of analysis.sessions || []) {
    for (const turn of session.turns || []) {
      const pricing = resolveModelPricing(turn.model);

      // Compaction simulation
      if (turn.contextTokens > compactAt) {
        const excess = turn.contextTokens - compactAt * 0.6;
        const cut = Math.max(0, excess * 0.7);
        savedTokens += cut;
        savedUsd += (cut / 1_000_000) * (pricing.cacheReadPer1M * 0.75 + pricing.inputPer1M * 0.25);
        savedQuota += ((cut * 0.25) / 10_000) * pricing.quotaWeight;
      }

      // Simple turn routing
      if (routeSimpleTurns && turn.warnings?.includes('overkill') && pricing.lighterAlternative) {
        const alt = calculateTurnCost({ ...turn, model: pricing.lighterAlternative });
        savedUsd += Math.max(0, turn.usd - alt.totalUsd);
        savedQuota += Math.max(0, turn.quotaUnits - alt.quotaUnits);
        savedTokens += Math.round(turn.totalTokens * 0.12);
      }

      // Tool output trimming
      if (trimToolOutputs && turn.warnings?.includes('tool-bloat')) {
        const cut = Math.round((turn.toolOutputBytes / 4) * 2.4);
        savedTokens += cut;
        savedUsd += (cut / 1_000_000) * pricing.cacheReadPer1M;
        savedQuota += ((cut * 0.2) / 10_000) * pricing.quotaWeight;
      }

      // Cache hit improvement
      if (cacheBoostPct > 0 && turn.inputTokens > 2000) {
        const shifted = Math.round(turn.inputTokens * (cacheBoostPct / 100));
        const rateDelta = Math.max(0, pricing.inputPer1M - pricing.cacheReadPer1M);
        savedUsd += (shifted / 1_000_000) * rateDelta;
        savedQuota += ((shifted * 0.85) / 10_000) * pricing.quotaWeight;
      }
    }
  }

  savedTokens = Math.min(Math.round(baseTokens * 0.78), Math.round(savedTokens));
  savedUsd = round4(Math.min(baseUsd * 0.78, savedUsd));
  savedQuota = round2(Math.min(baseQuota * 0.78, savedQuota));

  const optimizedTokens = Math.max(0, baseTokens - savedTokens);
  const optimizedUsd = round4(Math.max(0, baseUsd - savedUsd));
  const optimizedQuota = Math.max(0.01, baseQuota - savedQuota);

  return {
    baseTokens,
    optimizedTokens,
    savedTokens,
    savedPct: round2((savedTokens / baseTokens) * 100),
    baseUsd,
    optimizedUsd,
    savedUsd,
    quotaMultiplier: round2(baseQuota / optimizedQuota),
  };
}

export function scoreToGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 68) return 'C';
  if (score >= 54) return 'D';
  return 'F';
}

function formatK(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function shortPath(p) {
  const parts = String(p).split(/[\\/]/);
  return parts.slice(-2).join('/');
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n) {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}
