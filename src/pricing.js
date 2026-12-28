/**
 * Model pricing (USD per 1M tokens) and relative quota weights.
 * Prices are API-equivalent reference rates (2025-2026); override any model in tokenlens.config.json.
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
  'gemini-4-helium': {
    label: 'Gemini 4 Helium',
    provider: 'antigravity',
    tier: 'balanced',
    inputPer1M: 1.0,
    cacheReadPer1M: 0.1,
    cacheWritePer1M: 1.25,
    outputPer1M: 6.0,
    quotaWeight: 1.2,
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
  'gemini-3.1-pro': {
    label: 'Gemini 3.1 Pro',
    provider: 'gemini-cli',
    tier: 'flagship',
    inputPer1M: 2.0,
    cacheReadPer1M: 0.2,
    cacheWritePer1M: 2.5,
    outputPer1M: 12.0,
    quotaWeight: 2.4,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-3-flash',
  },
  'gemini-3-pro': {
    label: 'Gemini 3 Pro',
    provider: 'gemini-cli',
    tier: 'flagship',
    inputPer1M: 2.0,
    cacheReadPer1M: 0.2,
    cacheWritePer1M: 2.5,
    outputPer1M: 12.0,
    quotaWeight: 2.4,
    contextWindow: 1_000_000,
    lighterAlternative: 'gemini-3-flash',
  },
  'gemini-3-flash': {
    label: 'Gemini 3 Flash',
    provider: 'gemini-cli',
    tier: 'fast',
    inputPer1M: 0.5,
    cacheReadPer1M: 0.05,
    cacheWritePer1M: 0.625,
    outputPer1M: 3.0,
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
  'claude-opus-4-6': {
    label: 'Claude Opus 4.6',
    provider: 'claude-code',
    tier: 'flagship',
    inputPer1M: 5.0,
    cacheReadPer1M: 0.5,
    cacheWritePer1M: 6.25,
    outputPer1M: 25.0,
    quotaWeight: 3.5,
    contextWindow: 200_000,
    lighterAlternative: 'claude-sonnet-4-6',
  },
  'claude-opus-4-5': {
    label: 'Claude Opus 4.5',
    provider: 'claude-code',
    tier: 'flagship',
    inputPer1M: 5.0,
    cacheReadPer1M: 0.5,
    cacheWritePer1M: 6.25,
    outputPer1M: 25.0,
    quotaWeight: 3.5,
    contextWindow: 200_000,
    lighterAlternative: 'claude-sonnet-4-5',
  },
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
  'claude-sonnet-4-6': {
    label: 'Claude Sonnet 4.6',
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
  'claude-sonnet-4-5': {
    label: 'Claude Sonnet 4.5',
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
  'claude-3-5-haiku': {
    label: 'Claude 3.5 Haiku',
    provider: 'claude-code',
    tier: 'fast',
    inputPer1M: 0.8,
    cacheReadPer1M: 0.08,
    cacheWritePer1M: 1.0,
    outputPer1M: 4.0,
    quotaWeight: 0.4,
    contextWindow: 200_000,
    lighterAlternative: null,
  },

  // OpenAI / Codex models
  'gpt-5.4': {
    label: 'GPT-5.4',
    provider: 'codex',
    tier: 'flagship',
    inputPer1M: 2.0,
    cacheReadPer1M: 0.2,
    cacheWritePer1M: 2.0,
    outputPer1M: 15.0,
    quotaWeight: 2.6,
    contextWindow: 400_000,
    lighterAlternative: 'gpt-5-mini',
  },
  'gpt-5.3-codex': {
    label: 'GPT-5.3 Codex',
    provider: 'codex',
    tier: 'flagship',
    inputPer1M: 1.75,
    cacheReadPer1M: 0.175,
    cacheWritePer1M: 1.75,
    outputPer1M: 14.0,
    quotaWeight: 2.4,
    contextWindow: 400_000,
    lighterAlternative: 'gpt-5-mini',
  },
  'gpt-5.2-codex': {
    label: 'GPT-5.2 Codex',
    provider: 'codex',
    tier: 'flagship',
    inputPer1M: 1.75,
    cacheReadPer1M: 0.175,
    cacheWritePer1M: 1.75,
    outputPer1M: 14.0,
    quotaWeight: 2.4,
    contextWindow: 400_000,
    lighterAlternative: 'gpt-5-mini',
  },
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
  'gpt-5-nano': {
    label: 'GPT-5 Nano',
    provider: 'codex',
    tier: 'fast',
    inputPer1M: 0.05,
    cacheReadPer1M: 0.005,
    cacheWritePer1M: 0.05,
    outputPer1M: 0.4,
    quotaWeight: 0.15,
    contextWindow: 400_000,
    lighterAlternative: null,
  },
  'gpt-4.1': {
    label: 'GPT-4.1',
    provider: 'codex',
    tier: 'balanced',
    inputPer1M: 2.0,
    cacheReadPer1M: 0.5,
    cacheWritePer1M: 2.0,
    outputPer1M: 8.0,
    quotaWeight: 1.8,
    contextWindow: 1_000_000,
    lighterAlternative: 'gpt-4.1-mini',
  },
  'gpt-4.1-mini': {
    label: 'GPT-4.1 Mini',
    provider: 'codex',
    tier: 'fast',
    inputPer1M: 0.4,
    cacheReadPer1M: 0.1,
    cacheWritePer1M: 0.4,
    outputPer1M: 1.6,
    quotaWeight: 0.4,
    contextWindow: 1_000_000,
    lighterAlternative: null,
  },
  'gpt-4o': {
    label: 'GPT-4o',
    provider: 'codex',
    tier: 'balanced',
    inputPer1M: 2.5,
    cacheReadPer1M: 1.25,
    cacheWritePer1M: 2.5,
    outputPer1M: 10.0,
    quotaWeight: 2.0,
    contextWindow: 128_000,
    lighterAlternative: 'gpt-4.1-mini',
  },
  o3: {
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
  'o3-mini': {
    label: 'OpenAI o3-mini',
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

  // Popular OpenCode / Cline / Aider / Cursor models
  'deepseek-reasoner': {
    label: 'DeepSeek R1',
    provider: 'opencode',
    tier: 'balanced',
    inputPer1M: 0.55,
    cacheReadPer1M: 0.14,
    cacheWritePer1M: 0.55,
    outputPer1M: 2.19,
    quotaWeight: 0.7,
    contextWindow: 128_000,
    lighterAlternative: 'deepseek-chat',
  },
  'deepseek-chat': {
    label: 'DeepSeek V3',
    provider: 'opencode',
    tier: 'fast',
    inputPer1M: 0.27,
    cacheReadPer1M: 0.07,
    cacheWritePer1M: 0.27,
    outputPer1M: 1.1,
    quotaWeight: 0.35,
    contextWindow: 128_000,
    lighterAlternative: null,
  },
  'qwen3-coder': {
    label: 'Qwen3 Coder',
    provider: 'opencode',
    tier: 'fast',
    inputPer1M: 0.3,
    cacheReadPer1M: 0.03,
    cacheWritePer1M: 0.3,
    outputPer1M: 1.2,
    quotaWeight: 0.35,
    contextWindow: 256_000,
    lighterAlternative: null,
  },
  'kimi-k2': {
    label: 'Kimi K2',
    provider: 'opencode',
    tier: 'fast',
    inputPer1M: 0.6,
    cacheReadPer1M: 0.15,
    cacheWritePer1M: 0.6,
    outputPer1M: 2.5,
    quotaWeight: 0.5,
    contextWindow: 256_000,
    lighterAlternative: null,
  },
  'grok-4': {
    label: 'Grok 4',
    provider: 'opencode',
    tier: 'flagship',
    inputPer1M: 3.0,
    cacheReadPer1M: 0.75,
    cacheWritePer1M: 3.0,
    outputPer1M: 15.0,
    quotaWeight: 2.4,
    contextWindow: 256_000,
    lighterAlternative: 'grok-code-fast',
  },
  'grok-code-fast': {
    label: 'Grok Code Fast',
    provider: 'opencode',
    tier: 'fast',
    inputPer1M: 0.2,
    cacheReadPer1M: 0.02,
    cacheWritePer1M: 0.2,
    outputPer1M: 1.5,
    quotaWeight: 0.35,
    contextWindow: 256_000,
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
 * Resolve a raw model string (e.g. "claude-opus-4-6-20260217", "gemini-4-neon-high", "gpt-5.3-codex")
 * to its catalog pricing and tier metadata.
 */
export function resolveModelPricing(rawModel, overrides = {}) {
  const raw = String(rawModel || 'unknown').trim();
  // Strip provider prefixes like "anthropic/", "openai/", "openrouter/deepseek/"
  const normalized = raw.includes('/') ? raw.split('/').pop() : raw;
  const key = normalized.toLowerCase();

  if (overrides[raw.toLowerCase()]) {
    return { id: key, ...FALLBACK_MODEL, ...overrides[raw.toLowerCase()] };
  }
  if (overrides[key]) {
    return { id: key, ...FALLBACK_MODEL, ...overrides[key] };
  }
  if (MODEL_CATALOG[key]) {
    return { id: key, ...MODEL_CATALOG[key] };
  }

  // Google Antigravity & Gemini families
  if (key.includes('neon') && (key.includes('xhigh') || key.includes('extra'))) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-xhigh'], label: formatModelLabel(normalized) };
  }
  if (key.includes('neon') && key.includes('high')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-high'], label: formatModelLabel(normalized) };
  }
  if (key.includes('neon') && key.includes('low')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-low'], label: formatModelLabel(normalized) };
  }
  if (key.includes('neon')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-neon-medium'], label: formatModelLabel(normalized) };
  }
  if (key.includes('carbon')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-carbon'], label: formatModelLabel(normalized) };
  }
  if (key.includes('helium')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-helium'], label: formatModelLabel(normalized) };
  }
  if (key.includes('hydrogen')) {
    return { id: key, ...MODEL_CATALOG['gemini-4-hydrogen'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gemini-3') && key.includes('flash')) {
    return { id: key, ...MODEL_CATALOG['gemini-3-flash'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gemini-3')) {
    return { id: key, ...MODEL_CATALOG['gemini-3.1-pro'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gemini') && key.includes('flash-lite')) {
    return { id: key, ...MODEL_CATALOG['gemini-2.5-flash-lite'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gemini') && key.includes('flash')) {
    return { id: key, ...MODEL_CATALOG['gemini-2.5-flash'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gemini') && (key.includes('pro') || key.includes('ultra'))) {
    return { id: key, ...MODEL_CATALOG['gemini-2.5-pro'], label: formatModelLabel(normalized) };
  }

  // Anthropic Claude families (check Opus 4.5 / 4.6 before legacy Opus 4!)
  if (key.includes('opus') && (key.includes('4-6') || key.includes('4.6'))) {
    return { id: key, ...MODEL_CATALOG['claude-opus-4-6'], label: formatModelLabel(normalized) };
  }
  if (key.includes('opus') && (key.includes('4-5') || key.includes('4.5'))) {
    return { id: key, ...MODEL_CATALOG['claude-opus-4-5'], label: formatModelLabel(normalized) };
  }
  if (key.includes('opus')) {
    return { id: key, ...MODEL_CATALOG['claude-opus-4'], label: formatModelLabel(normalized) };
  }
  if (key.includes('sonnet')) {
    return { id: key, ...MODEL_CATALOG['claude-sonnet-4-6'], label: formatModelLabel(normalized) };
  }
  if (key.includes('haiku') && (key.includes('3-5') || key.includes('3.5'))) {
    return { id: key, ...MODEL_CATALOG['claude-3-5-haiku'], label: formatModelLabel(normalized) };
  }
  if (key.includes('haiku')) {
    return { id: key, ...MODEL_CATALOG['claude-haiku-4-5'], label: formatModelLabel(normalized) };
  }

  // OpenAI & Codex families
  if (key.includes('gpt-5') && key.includes('pro')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-pro'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-5') && key.includes('nano')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-nano'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-5') && key.includes('mini')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-mini'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-5.4')) {
    return { id: key, ...MODEL_CATALOG['gpt-5.4'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-5.3') || key.includes('gpt-5.2')) {
    return { id: key, ...MODEL_CATALOG['gpt-5.3-codex'], label: formatModelLabel(normalized) };
  }
  if (key.includes('codex') || key.includes('gpt-5')) {
    return { id: key, ...MODEL_CATALOG['gpt-5-codex'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-4.1') && key.includes('mini')) {
    return { id: key, ...MODEL_CATALOG['gpt-4.1-mini'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-4.1')) {
    return { id: key, ...MODEL_CATALOG['gpt-4.1'], label: formatModelLabel(normalized) };
  }
  if (key.includes('gpt-4o')) {
    return { id: key, ...MODEL_CATALOG['gpt-4o'], label: formatModelLabel(normalized) };
  }
  if (key.startsWith('o3-mini')) {
    return { id: key, ...MODEL_CATALOG['o3-mini'], label: formatModelLabel(normalized) };
  }
  if (key.startsWith('o3')) {
    return { id: key, ...MODEL_CATALOG.o3, label: formatModelLabel(normalized) };
  }
  if (key.startsWith('o4-mini')) {
    return { id: key, ...MODEL_CATALOG['o4-mini'], label: formatModelLabel(normalized) };
  }

  // Open-weights / OpenCode / Cline / Aider families
  if (key.includes('deepseek') && (key.includes('r1') || key.includes('reasoner'))) {
    return { id: key, ...MODEL_CATALOG['deepseek-reasoner'], label: formatModelLabel(normalized) };
  }
  if (key.includes('deepseek')) {
    return { id: key, ...MODEL_CATALOG['deepseek-chat'], label: formatModelLabel(normalized) };
  }
  if (key.includes('qwen')) {
    return { id: key, ...MODEL_CATALOG['qwen3-coder'], label: formatModelLabel(normalized) };
  }
  if (key.includes('kimi')) {
    return { id: key, ...MODEL_CATALOG['kimi-k2'], label: formatModelLabel(normalized) };
  }
  if (key.includes('grok') && (key.includes('fast') || key.includes('mini') || key.includes('code'))) {
    return { id: key, ...MODEL_CATALOG['grok-code-fast'], label: formatModelLabel(normalized) };
  }
  if (key.includes('grok')) {
    return { id: key, ...MODEL_CATALOG['grok-4'], label: formatModelLabel(normalized) };
  }

  return { id: key, ...FALLBACK_MODEL, label: formatModelLabel(normalized) };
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
