export type ProviderId =
  | 'antigravity'
  | 'gemini-cli'
  | 'claude-code'
  | 'codex'
  | 'cline'
  | 'opencode'
  | 'aider'
  | 'cursor'
  | 'custom'
  | string;

export interface ToolCallSummary {
  name: string;
  target: string;
}

export interface NormalizedTurn {
  id: string;
  sessionId: string;
  provider: ProviderId;
  timestamp: string;
  model: string;
  prompt: string;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  contextTokens: number;
  toolCalls: ToolCallSummary[];
  toolOutputBytes: number;
  isUserTurn: boolean;
}

export interface NormalizedSession {
  id: string;
  rawId: string;
  provider: ProviderId;
  project: string;
  title: string;
  filePath: string;
  startedAt: string;
  updatedAt: string;
  turns: NormalizedTurn[];
}

export interface DiagnosticFinding {
  code: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  category: string;
  summary: string;
  fix: string;
  command: string;
  affectedTurns: number;
  affectedSessions: number;
  estimatedTokensSaved: number;
  estimatedUsdSaved: number;
  estimatedQuotaSaved: number;
  impactPct: number;
  examples: string[];
  byProvider?: Record<string, { turns: number; estimatedTokensSaved: number; estimatedUsdSaved: number; estimatedQuotaSaved: number }>;
}

export interface RollingBlock {
  startedAt: string;
  endsAt: string;
  isActive: boolean;
  turns: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  totalTokens: number;
  cacheHitRate: number;
  usd: number;
  quotaUnits: number;
  peakContextTokens: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  windowElapsedPct: number;
  tokensPerMinute: number;
  usdPerHour: number;
  projectedTokens: number;
  projectedUsd: number;
  needsCompact: boolean;
  providers: string[];
  windowMinutes: number;
}

export interface RollingBlocksInfo {
  windowHours: number;
  activeBlock: RollingBlock | null;
  blocks: RollingBlock[];
}

export interface UsageAnalysis {
  generatedAt: string;
  totals: {
    sessions: number;
    turns: number;
    inputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    outputTokens: number;
    thinkingTokens: number;
    totalTokens: number;
    billableInputTokens: number;
    totalUsd: number;
    quotaUnits: number;
    peakContextTokens: number;
    cacheHitRate: number;
  };
  efficiency: {
    score: number;
    grade: string;
    potentialTokensSaved: number;
    potentialUsdSaved: number;
    potentialQuotaSaved: number;
    potentialSavingsPct: number;
    quotaExtensionMultiplier: number;
  };
  providers: Array<Record<string, unknown>>;
  models: Array<Record<string, unknown>>;
  tools: Array<Record<string, unknown>>;
  timeline: Array<Record<string, unknown>>;
  diagnostics: DiagnosticFinding[];
  sessions: Array<Record<string, unknown>>;
  recentTurns: Array<Record<string, unknown>>;
  thresholds: Record<string, number>;
  rolling5h?: RollingBlocksInfo;
}

export const PROVIDER_META: Record<string, Record<string, string>>;
export const MODEL_CATALOG: Record<string, Record<string, unknown>>;

export function loadConfig(cwd?: string, explicitPath?: string | null): { config: Record<string, unknown>; configPath: string | null; configError?: string };
export function getDefaultConfig(): Record<string, unknown>;
export function getAppConfigBase(platform?: string, env?: Record<string, string | undefined>, home?: string): string;
export function createSampleConfigText(): string;

export function resolveModelPricing(rawModel: string, overrides?: Record<string, unknown>): Record<string, unknown>;
export function calculateTurnCost(turn: NormalizedTurn, overrides?: Record<string, unknown>): Record<string, unknown>;
export function formatModelLabel(rawModel: string): string;

export function scanAllSessions(config: Record<string, unknown>, options?: { providers?: string[]; days?: number; useCache?: boolean }): { sessions: NormalizedSession[]; sources: Array<Record<string, unknown>> };
export function clearParseCache(): void;
export function parseAntigravityTranscript(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseGeminiCliSession(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseClaudeCodeTranscript(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseCodexSession(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseClineTask(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseOpenCodeSession(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseAiderHistory(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseCursorSession(filePath: string, contentOverride?: string | null): NormalizedSession | null;
export function parseCustomJsonlFile(filePath: string, sourceSpec: Record<string, unknown>, contentOverride?: string | null): NormalizedSession | null;

export function analyzeUsage(sessions: NormalizedSession[], options?: Record<string, unknown>): UsageAnalysis;
export function simulateOptimization(analysis: UsageAnalysis, controls?: { compactAt?: number; routeSimpleTurns?: boolean; trimToolOutputs?: boolean; cacheBoostPct?: number; pricingOverrides?: Record<string, unknown> }): Record<string, number>;
export function scoreToGrade(score: number): string;
export function parseDateFilter(raw: string | null | undefined, endOfDay?: boolean): number | null;
export function createDemoSessions(nowMs?: number): NormalizedSession[];
export function injectSimulatedTurn(sessions: NormalizedSession[], presetKey?: 'snowball' | 'bloat' | 'overkill' | 'optimized'): NormalizedTurn | null;
export function aggregateByPeriod(analysis: UsageAnalysis, options?: { granularity?: 'daily' | 'weekly' | 'monthly'; since?: string | null; until?: string | null }): Array<Record<string, unknown>>;
export function computeRollingBlocks(analysis: UsageAnalysis, options?: { windowHours?: number; nowMs?: number }): RollingBlocksInfo;

export function generateFixArtifacts(analysis: UsageAnalysis): { agentRulesMarkdown: string; ignoreFileText: string; detectedCodes: string[]; recommendedIgnoreFiles: string[] };
export function renderLiveTuiFrame(analysis: UsageAnalysis, mode?: string): string;
export function sanitizePath(rawPath: string): string;
export function redactSensitiveText(input: string): string;
export function sanitizePayload<T>(payload: T, options?: { redactPrompts?: boolean }): T;

export function renderTerminalSummary(analysis: UsageAnalysis, modeLabel?: string): string;
export function renderAuditReport(analysis: UsageAnalysis, modeLabel?: string): string;
export function renderMarkdownSummary(analysis: UsageAnalysis): string;
export function renderCsvReport(analysis: UsageAnalysis): string;
export function renderShareCard(analysis: UsageAnalysis, options?: { markdown?: boolean }): string;
export function renderPeriodTable(rows: Array<Record<string, unknown>>, options?: { granularity?: 'daily' | 'weekly' | 'monthly'; modeLabel?: string; breakdown?: boolean }): string;
export function renderPeriodCsv(rows: Array<Record<string, unknown>>): string;
export function renderSessionsTable(analysis: UsageAnalysis, options?: { limit?: number; sort?: string; modeLabel?: string }): string;
export function renderBlocksReport(blockInfo: RollingBlocksInfo, analysis: UsageAnalysis, options?: { modeLabel?: string }): string;
export function renderStatusLine(analysis: UsageAnalysis, blockInfo?: RollingBlocksInfo): string;
export function buildStaticHtmlReport(payload: Record<string, unknown>): string;

export function handleMcpRequest(msg: Record<string, unknown>, config: Record<string, unknown>): Record<string, unknown> | null;
export function startMcpStdioServer(config: Record<string, unknown>): void;
