/**
 * Model pricing (USD per 1M tokens) and relative quota weights.
 * Prices are API-equivalent reference rates; users can override any model in tokenlens.config.json.
 */

export const MODEL_CATALOG = {
  // Google Antigravity & Gemini models
  'gemini-4-neon-xhigh': {
    label: 'Gemini 4 Neon (Extra)',
    provider: 'antigravity',
    tier: 'flagship',
    inputPer1M: 3.0,
    cacheReadPer1M: 0.3,
    cacheWritePer1M: 3.75,
    outputPer1M: 18.0,
    quotaWeight: 4.0,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-4-hydrogen',
  },
  'gemini-4-neon-high': {
    label: 'Gemini 4 Neon (High)',
    provider: 'antigravity',
    tier: 'flagship',
    inputPer1M: 2.5,
    cacheReadPer1M: 0.25,
    cacheWritePer1M: 3.125,
    outputPer1M: 15.0,
    quotaWeight: 3.2,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-4-hydrogen',
  },
  'gemini-4-neon-medium': {
    label: 'Gemini 4 Neon (Medium)',
    provider: 'antigravity',
    tier: 'balanced',
    inputPer1M: 2.5,
    cacheReadPer1M: 0.25,
    cacheWritePer1M: 3.125,
    outputPer1M: 15.0,
    quotaWeight: 2.2,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-4-hydrogen',
  },
  'gemini-4-neon-low': {
    label: 'Gemini 4 Neon (Low)',
    provider: 'antigravity',
    tier: 'balanced',
    inputPer1M: 2.5,
    cacheReadPer1M: 0.25,
    cacheWritePer1M: 3.125,
    outputPer1M: 15.0,
    quotaWeight: 1.6,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-4-hydrogen',
  },
  'gemini-4-carbon': {
    label: 'Gemini 4 Carbon',
    provider: 'antigravity',
    tier: 'flagship',
    inputPer1M: 2.0,
    cacheReadPer1M: 0.2,
    cacheWritePer1M: 2.5,
    outputPer1M: 12.0,
    quotaWeight: 2.5,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-4-hydrogen',
  },
  'gemini-4-hydrogen': {
    label: 'Gemini 4 Hydrogen',
    provider: 'antigravity',
    tier: 'fast',
    inputPer1M: 0.3,
    cacheReadPer1M: 0.03,
    cacheWritePer1M: 0.375,
    outputPer1M: 2.5,
    quotaWeight: 0.5,
    contextWindow: 1_000_000,
    lighterAlternative: null,
  },
  'gemini-2.5-pro': {
    label: 'Gemini 2.5 Pro',
    provider: 'gemini-cli',
    tier: 'flagship',
    inputPer1M: 1.25,
    cacheReadPer1M: 0.125,
    cacheWritePer1M: 1.56,
    outputPer1M: 10.0,
    quotaWeight: 2.0,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-2.5-flash',
  },
  'gemini-2.5-flash': {
    label: 'Gemini 2.5 Flash',
    provider: 'gemini-cli',
    tier: 'fast',
    inputPer1M: 0.3,
    cacheReadPer1M: 0.03,
    cacheWritePer1M: 0.375,
    outputPer1M: 2.5,
    quotaWeight: 0.4,
    contextWindow: 1_000_000,
    lighterAlternative: null,
  },
  'gemini-2.5-flash-lite': {
    label: 'Gemini 2.5 Flash-Lite',
    provider: 'gemini-cli',
    tier: 'fast',
    inputPer1M: 0.1,
    cacheReadPer1M: 0.01,
    cacheWritePer1M: 0.125,
    outputPer1M: 0.4,
    quotaWeight: 0.2,
    contextWindow: 1_000_000,
    lighterAlternative: null,
  },

  // Anthropic / Claude Code models
  'claude-opus-4': {
    label: 'Claude Opus 4',
    provider: 'claude-code',
    tier: 'flagship',
    inputPer1M: 15.0,
    cacheReadPer1M: 1.5,
    cacheWritePer1M: 18.75,
    outputPer1M: 75.0,
    quotaWeight: 5.0,
    contextWindow: 200_000,
    lighterAlternative: 'claude-sonnet-4',
  },
  'claude-sonnet-4': {
    label: 'Claude Sonnet 4',
    provider: 'claude-code',
    tier: 'balanced',
    inputPer1M: 3.0,
    cacheReadPer1M: 0.3,
    cacheWritePer1M: 3.75,
    outputPer1M: 15.0,
    quotaWeight: 1.8,
    contextWindow: 200_000,
    lighterAlternative: 'claude-haiku-4-5',
  },
  'claude-haiku-4-5': {
    label: 'Claude Haiku 4.5',
    provider: 'claude-code',
    tier: 'fast',
    inputPer1M: 1.0,
    cacheReadPer1M: 0.1,
    cacheWritePer1M: 1.25,
    outputPer1M: 5.0,
    quotaWeight: 0.5,
    contextWindow: 200_000,
    lighterAlternative: null,
  },

  // OpenAI / Codex models
  'gpt-5-codex': {
    label: 'GPT-5 Codex',
    provider: 'codex',
    tier: 'flagship',
    inputPer1M: 2.5,
    cacheReadPer1M: 0.25,
    cacheWritePer1M: 2.5,
    outputPer1M: 10.0,
    quotaWeight: 2.4,
    contextWindow: 400_000,
    lighterAlternative: 'gpt-5-mini',
  },
  'gpt-5-pro': {
    label: 'GPT-5 Pro',
    provider: 'codex',
    tier: 'flagship',
    inputPer1M: 15.0,
    cacheReadPer1M: 1.5,
    cacheWritePer1M: 15.0,
    outputPer1M: 120.0,
    quotaWeight: 6.0,
    contextWindow: 400_000,
    lighterAlternative: 'gpt-5-codex',
  },
  'o3': {
    label: 'OpenAI o3',
    provider: 'codex',
    tier: 'flagship',
    inputPer1M: 2.0,
    cacheReadPer1M: 0.5,
    cacheWritePer1M: 2.0,
    outputPer1M: 8.0,
    quotaWeight: 2.6,
    contextWindow: 200_000,
    lighterAlternative: 'o4-mini',
  },
  'gpt-5-mini': {
    label: 'GPT-5 Mini',
    provider: 'codex',
    tier: 'fast',
    inputPer1M: 0.25,
    cacheReadPer1M: 0.025,
    cacheWritePer1M: 0.25,
    outputPer1M: 2.0,
    quotaWeight: 0.4,
    contextWindow: 400_000,
    lighterAlternative: null,
  },
  'o4-mini': {
    label: 'OpenAI o4-mini',
    provider: 'codex',
    tier: 'fast',
    inputPer1M: 1.1,
    cacheReadPer1M: 0.275,
    cacheWritePer1M: 1.1,
    outputPer1M: 4.4,
    quotaWeight: 0.8,
    contextWindow: 200_000,
    lighterAlternative: null,
  },
};

const FALLBACK_MODEL = {
  label: 'Unknown Model',
  provider: 'custom',
  tier: 'balanced',
  inputPer1M: 2.0,
  cacheReadPer1M: 0.2,
  cacheWritePer1M: 2.5,
  outputPer1M: 10.0,
  quotaWeight: 1.5,
  contextWindow: 200_000,
  lighterAlternative: null,
};

/**
 * Resolve a raw model string (e.g. "claude-sonnet-4-6-20260217", "gemini-4-neon-high", "gpt-5.3-codex")
 * to its catalog pricing and tier metadata.
 */
export function resolveModelPricing(rawModel, overrides = {}) {
  const key = String(rawModel || 'unknown').trim().toLowerCase();

  if (overrides[key]) {
    return { id: key, ...FALLBACK_MODEL, ...overrides[key] };
  }
  if (MODEL_CATALOG[key]) {
    return { id: key, ...MODEL_CATALOG[key] };
  }

  // Fuzzy prefix/family matching so dated snapshots or minor versions map cleanly
  if (key.includes('neon') && (key.includes('xhigh') || key.includes('extra'))) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-xhigh'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('neon') && key.includes('high')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-high'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('neon') && key.includes('low')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-low'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('neon')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-medium'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('carbon')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-carbon'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('hydrogen')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-hydrogen'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('gemini') && key.includes('flash-lite')) {
    return { id: key, ...MODEL_CATALOG['gemini-2.5-flash-lite'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('gemini') && key.includes('flash')) {
    return { id: key, ...MODEL_CATALOG['gemini-2.5-flash'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('gemini') && (key.includes('pro') || key.includes('ultra'))) {
    return { id: key, ...MODEL_CATALOG['gemini-2.5-pro'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('opus')) {
    return { id: key, ...MODEL_CATALOG['claude-opus-4'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('sonnet')) {
    return { id: key, ...MODEL_CATALOG['claude-sonnet-4'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('haiku')) {
    return { id: key, ...MODEL_CATALOG['claude-haiku-4-5'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('gpt-5') && key.includes('pro')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-pro'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('gpt-5') && key.includes('mini')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-mini'], label: formatModelLabel(rawModel) };
  }
  if (key.includes('codex') || key.includes('gpt-5')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-codex'], label: formatModelLabel(rawModel) };
  }
  if (key.startsWith('o3')) {
    return { id: key, ...MODEL_CATALOG['o3'], label: formatModelLabel(rawModel) };
  }
  if (key.startsWith('o4-mini')) {
    return { id: key, ...MODEL_CATALOG['o4-mini'], label: formatModelLabel(rawModel) };
  }

  return { id: key, ...FALLBACK_MODEL, label: formatModelLabel(rawModel) };
}

export function formatModelLabel(rawModel) {
  if (!rawModel) return 'Unknown Model';
  const clean = String(rawModel).replace(/-\d{8}$/, '');
  return clean
    .split(/[-_]/)
    .map((part) => {
      if (!part) return part;
      if (/^gpt$/i.test(part)) return 'GPT';
      if (/^xhigh$/i.test(part)) return '(Extra)';
      if (/^(high|medium|low)$/i.test(part)) {
        return `(${part[0].toUpperCase()}${part.slice(1).toLowerCase()})`;
      }
      return part[0].toUpperCase() + part.slice(1);
    })
    .join(' ');
}

/**
 * Compute USD cost and relative quota units for a single normalized turn.
 */
export function calculateTurnCost(turn, overrides = {}) {
  const pricing = resolveModelPricing(turn.model, overrides);
  const inputUsd = (turn.inputTokens / 1_000_000) * pricing.inputPer1M;
  const cacheReadUsd = (turn.cacheReadTokens / 1_000_000) * pricing.cacheReadPer1M;
  const cacheWriteUsd = ((turn.cacheWriteTokens || 0) / 1_000_000) * pricing.cacheWritePer1M;
  const outputUsd = (turn.outputTokens / 1_000_000) * pricing.outputPer1M;
  const totalUsd = inputUsd + cacheReadUsd + cacheWriteUsd + outputUsd;

  // Quota units approximate weighted consumption on subscription tiers (uncached input + 0.1x cache read + 4x output) * model weight
  const effectiveTokens =
    turn.inputTokens +
    turn.cacheReadTokens * 0.1 +
    (turn.cacheWriteTokens || 0) * 1.25 +
    turn.outputTokens * 4.0;
  const quotaUnits = (effectiveTokens / 10_000) * pricing.quotaWeight;

  return {
    pricing,
    inputUsd,
    cacheReadUsd,
    cacheWriteUsd,
    outputUsd,
    totalUsd,
    quotaUnits,
  };
}
