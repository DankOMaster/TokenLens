/**
 * Generates copy-pasteable, tailored token-saving guardrails (AGENTS.md / CLAUDE.md
 * and .geminiignore / .claudeignore) based on the user's actual detected waste diagnostics.
 */

export function generateFixArtifacts(analysis) {
  const codes = new Set((analysis.diagnostics || []).map((d) => d.code));
  const rules = [
    '# TokenLens Token-Efficiency Guardrails',
    '',
    'Follow these rules to minimize wasted context, preserve prompt caching, and extend quota:',
    '',
  ];

  if (codes.size === 0 || codes.has('TL004')) {
    rules.push(
      '- **Slice file reads & cap command output (`TL004`):** Always pass explicit line ranges (`StartLine`/`EndLine`) when inspecting files >250 lines. Never dump full lockfiles, `dist/`, or verbose build logs into context — pipe long outputs through `tail -n 40` / `Select-Object -Last 40`.',
    );
  }
  if (codes.size === 0 || codes.has('TL001')) {
    rules.push(
      '- **Prevent context snowballing (`TL001`):** Keep each thread focused on one sub-task (<15 turns). When context passes ~60k tokens or after finishing a milestone, run `/compact` or start a fresh session with a 3-line handoff summary.',
    );
  }
  if (codes.size === 0 || codes.has('TL002')) {
    rules.push(
      '- **Protect prompt cache hits (`TL002`):** Batch related edits into continuous <5-minute bursts. Avoid editing root instruction files (`AGENTS.md`, `CLAUDE.md`) mid-session so the cached prefix stays warm.',
    );
  }
  if (codes.size === 0 || codes.has('TL003')) {
    rules.push(
      '- **Match model tier to task (`TL003`):** Use fast models (`Gemini 4 Hydrogen`, `Gemini 2.5 Flash`, `Claude Haiku 4.5`, `GPT-5 Mini`) for status checks, renames, formatting, and quick lookups. Reserve flagship reasoning models for architecture and tricky debugging.',
    );
  }
  if (codes.has('TL005')) {
    rules.push(
      '- **Avoid redundant file re-reads (`TL005`):** Batch independent file reads in parallel once per task instead of re-reading the same file across turns.',
    );
  }
  if (codes.has('TL006')) {
    rules.push(
      '- **Stop retry loops early (`TL006`):** After 2 consecutive failures on the same command, inspect the full stack trace and run only the single failing test file instead of re-running the entire suite.',
    );
  }
  if (codes.has('TL007')) {
    rules.push(
      '- **Tune reasoning effort (`TL007`):** Use `Low` or `Medium` thinking effort for straightforward implementation steps; save `High` / `Extra` for multi-file architecture or root-cause debugging.',
    );
  }

  const ignoreEntries = [
    '# TokenLens Recommended Ignore Rules (.claudeignore / .cursorignore / .geminiignore)',
    '# Prevents AI coding agents from ingesting giant generated files into context.',
    'node_modules/',
    'dist/',
    'build/',
    '.next/',
    '.nuxt/',
    'coverage/',
    '*.min.js',
    '*.min.css',
    '*.map',
    'package-lock.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'Cargo.lock',
    'poetry.lock',
    '*.log',
    '*.sqlite',
    '*.db',
  ];

  // Pick smart ignore targets based on detected providers (never forces .geminiignore on Claude-only users)
  const detectedProviders = new Set((analysis.providers || []).map((p) => p.id));
  const recommendedIgnoreFiles = [];
  if (detectedProviders.has('claude-code')) recommendedIgnoreFiles.push('.claudeignore');
  if (detectedProviders.has('cursor')) recommendedIgnoreFiles.push('.cursorignore');
  if (detectedProviders.has('antigravity') || detectedProviders.has('gemini-cli')) {
    recommendedIgnoreFiles.push('.geminiignore');
  }
  if (recommendedIgnoreFiles.length === 0) {
    recommendedIgnoreFiles.push('.claudeignore', '.geminiignore');
  }

  return {
    agentRulesMarkdown: rules.join('\n') + '\n',
    ignoreFileText: ignoreEntries.join('\n') + '\n',
    detectedCodes: [...codes],
    recommendedIgnoreFiles,
  };
}
