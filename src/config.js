import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PROVIDER_META = {
  antigravity: {
    id: 'antigravity',
    name: 'Antigravity',
    shortName: 'AGY',
    color: '#38bdf8',
    accent: '#0ea5e9',
    description: 'Google Antigravity App, IDE & CLI transcripts',
  },
  'gemini-cli': {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    shortName: 'Gemini',
    color: '#818cf8',
    accent: '#6366f1',
    description: 'Gemini CLI local chat session logs',
  },
  'claude-code': {
    id: 'claude-code',
    name: 'Claude Code',
    shortName: 'Claude',
    color: '#fb923c',
    accent: '#f97316',
    description: 'Anthropic Claude Code JSONL transcripts',
  },
  codex: {
    id: 'codex',
    name: 'OpenAI Codex',
    shortName: 'Codex',
    color: '#34d399',
    accent: '#10b981',
    description: 'OpenAI Codex CLI session rollouts',
  },
  cline: {
    id: 'cline',
    name: 'Cline / Roo',
    shortName: 'Cline',
    color: '#f472b6',
    accent: '#ec4899',
    description: 'VS Code Cline & Roo Code task transcripts',
  },
  opencode: {
    id: 'opencode',
    name: 'OpenCode',
    shortName: 'OpenCode',
    color: '#2dd4bf',
    accent: '#14b8a6',
    description: 'OpenCode local message storage',
  },
  aider: {
    id: 'aider',
    name: 'Aider',
    shortName: 'Aider',
    color: '#fbbf24',
    accent: '#f59e0b',
    description: 'Aider chat history token logs',
  },
  cursor: {
    id: 'cursor',
    name: 'Cursor',
    shortName: 'Cursor',
    color: '#60a5fa',
    accent: '#3b82f6',
    description: 'Cursor agent & composer session exports',
  },
  custom: {
    id: 'custom',
    name: 'Custom Log',
    shortName: 'Custom',
    color: '#c084fc',
    accent: '#a855f7',
    description: 'User-configured custom JSONL log source',
  },
};

export function expandHome(filePath) {
  if (!filePath) return filePath;
  if (filePath === '~') return os.homedir();
  if (filePath.startsWith('~/') || filePath.startsWith('~\\')) {
    return path.join(os.homedir(), filePath.slice(2));
  }
  return filePath;
}

export function getAppConfigBase(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === 'win32') return env.APPDATA || path.join(home, 'AppData', 'Roaming');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support');
  return env.XDG_CONFIG_HOME || path.join(home, '.config');
}

export function getDefaultConfig() {
  const home = os.homedir();
  const configBase = getAppConfigBase(process.platform, process.env, home);
  const xdgData = process.env.XDG_DATA_HOME || path.join(home, '.local', 'share');

  const editors = ['Code', 'Code - Insiders', 'Cursor', 'Windsurf', 'VSCodium'];
  const extensionIds = [
    'saoudrizwan.claude-dev', // Cline
    'rooveterinaryinc.roo-cline', // Roo Code
    'kilocode.kilo-code', // Kilo Code
  ];
  const clineTasksDirs = [];
  for (const editor of editors) {
    for (const extId of extensionIds) {
      clineTasksDirs.push(path.join(configBase, editor, 'User', 'globalStorage', extId, 'tasks'));
    }
  }

  const claudePaths = [];
  if (process.env.CLAUDE_CONFIG_DIR) {
    claudePaths.push(path.join(expandHome(process.env.CLAUDE_CONFIG_DIR), 'projects'));
  }
  claudePaths.push(
    path.join(home, '.claude', 'projects'),
    path.join(home, '.config', 'claude', 'projects'),
  );

  const openCodePaths = [path.join(xdgData, 'opencode', 'storage', 'message')];
  if (process.env.LOCALAPPDATA) {
    openCodePaths.push(path.join(process.env.LOCALAPPDATA, 'opencode', 'storage', 'message'));
  }

  return {
    providers: {
      antigravity: {
        enabled: true,
        paths: [path.join(home, '.gemini', 'antigravity', 'brain')],
      },
      'gemini-cli': {
        enabled: true,
        paths: [path.join(home, '.gemini', 'tmp')],
      },
      'claude-code': {
        enabled: true,
        paths: claudePaths,
      },
      codex: {
        enabled: true,
        paths: [
          path.join(home, '.codex', 'sessions'),
          path.join(home, '.codex', 'archived_sessions'),
        ],
      },
      cline: {
        enabled: true,
        paths: clineTasksDirs,
      },
      opencode: {
        enabled: true,
        paths: openCodePaths,
      },
      aider: {
        enabled: true,
        paths: [process.cwd()],
      },
      cursor: {
        enabled: true,
        paths: [path.join(home, '.cursor', 'sessions')],
      },
    },
    customSources: [],
    pricingOverrides: {},
    thresholds: {
      compactContextTokens: 60_000,
      lowCacheHitRate: 0.45,
      toolOutputBloatBytes: 8_192,
      idleCacheBreakSeconds: 300,
      highThinkingRatio: 0.6,
    },
  };
}

export function loadConfig(cwd = process.cwd(), explicitPath = null) {
  const defaults = getDefaultConfig();
  const configPath = explicitPath
    ? path.resolve(explicitPath)
    : path.join(cwd, 'tokenlens.config.json');

  if (!fs.existsSync(configPath)) {
    return { config: defaults, configPath: null };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const mergedProviders = { ...defaults.providers };
    if (raw.providers && typeof raw.providers === 'object') {
      for (const [id, spec] of Object.entries(raw.providers)) {
        const base = mergedProviders[id] || { enabled: true, paths: [] };
        mergedProviders[id] = {
          enabled: spec.enabled ?? base.enabled,
          paths: Array.isArray(spec.paths) ? spec.paths.map(expandHome) : base.paths,
        };
      }
    }
    return {
      configPath,
      config: {
        providers: mergedProviders,
        customSources: Array.isArray(raw.customSources)
          ? raw.customSources.map((src) => ({
              ...src,
              paths: Array.isArray(src.paths) ? src.paths.map(expandHome) : [],
            }))
          : [],
        pricingOverrides: raw.pricingOverrides || {},
        thresholds: { ...defaults.thresholds, ...(raw.thresholds || {}) },
      },
    };
  } catch (err) {
    console.warn(`[TokenLens] Warning: could not parse ${configPath} (${err?.message || 'invalid JSON'}); using default config.`);
    return { config: defaults, configPath: null, configError: err?.message || 'Invalid JSON' };
  }
}

export function createSampleConfigText() {
  return JSON.stringify(
    {
      providers: {
        antigravity: {
          enabled: true,
          paths: ['~/.gemini/antigravity/brain'],
        },
        'gemini-cli': {
          enabled: true,
          paths: ['~/.gemini/tmp'],
        },
        'claude-code': {
          enabled: true,
          paths: ['~/.claude/projects'],
        },
        codex: {
          enabled: true,
          paths: ['~/.codex/sessions', '~/.codex/archived_sessions'],
        },
      },
      customSources: [
        {
          id: 'my-agent',
          name: 'My Custom Agent',
          paths: ['./logs/agent-sessions'],
          format: 'jsonl',
          fields: {
            timestamp: 'timestamp',
            model: 'model',
            inputTokens: 'usage.input_tokens',
            cacheReadTokens: 'usage.cache_read_tokens',
            outputTokens: 'usage.output_tokens',
            prompt: 'prompt',
          },
        },
      ],
      thresholds: {
        compactContextTokens: 60000,
        lowCacheHitRate: 0.45,
        toolOutputBloatBytes: 8192,
        idleCacheBreakSeconds: 300,
        highThinkingRatio: 0.6,
      },
      pricingOverrides: {},
    },
    null,
    2,
  );
}
