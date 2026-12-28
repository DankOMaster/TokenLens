export type ProviderId = 'antigravity' | 'gemini-cli' | 'claude-code' | 'codex' | string;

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
}

export function loadConfig(cwd?: string, explicitPath?: string | null): { config: Record<string, unknown>; configPath: string | null };
export function scanAllSessions(config: Record<string, unknown>, options?: { providers?: string[]; days?: number }): { sessions: NormalizedSession[]; sources: Array<Record<string, unknown>> };
export function analyzeUsage(sessions: NormalizedSession[], options?: Record<string, unknown>): UsageAnalysis;
export function simulateOptimization(analysis: UsageAnalysis, controls?: { compactAt?: number; routeSimpleTurns?: boolean; trimToolOutputs?: boolean; cacheBoostPct?: number }): Record<string, number>;
export function createDemoSessions(nowMs?: number): NormalizedSession[];
export function injectSimulatedTurn(sessions: NormalizedSession[], presetKey?: 'snowball' | 'bloat' | 'overkill' | 'optimized'): NormalizedTurn | null;
export function aggregateByPeriod(analysis: UsageAnalysis, options?: { granularity?: 'daily' | 'weekly' | 'monthly'; since?: string | null; until?: string | null }): Array<Record<string, unknown>>;
export function computeRollingBlocks(analysis: UsageAnalysis, options?: { windowHours?: number; nowMs?: number }): { windowHours: number; activeBlock: Record<string, unknown> | null; blocks: Array<Record<string, unknown>> };
export function renderShareCard(analysis: UsageAnalysis, options?: { markdown?: boolean }): string;
export function renderPeriodTable(rows: Array<Record<string, unknown>>, options?: { granularity?: 'daily' | 'weekly' | 'monthly'; modeLabel?: string; breakdown?: boolean }): string;
export function renderSessionsTable(analysis: UsageAnalysis, options?: { limit?: number; sort?: string; modeLabel?: string }): string;
export function renderBlocksReport(blockInfo: Record<string, unknown>, analysis: UsageAnalysis, options?: { modeLabel?: string }): string;
export function renderStatusLine(analysis: UsageAnalysis, blockInfo?: Record<string, unknown>): string;
