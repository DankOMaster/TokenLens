import os from 'node:os';

/**
 * Privacy & redaction helpers so OS usernames, absolute home directories,
 * emails, and API tokens never leak into UI payloads, HTML exports, or screenshots.
 */

export function sanitizePath(rawPath) {
  if (!rawPath) return '';
  let p = String(rawPath);
  const home = os.homedir();
  if (home) {
    const normalizedHome = home.replace(/[\\/]+$/, '');
    const escapedHome = normalizedHome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    p = p.replace(new RegExp(`^${escapedHome}(?=[\\\\/]|$)`, 'i'), '~');
  }
  // Also scrub any generic Windows/macOS/Linux home prefixes
  p = p.replace(/^[A-Za-z]:\\Users\\[^\\]+/i, '~');
  p = p.replace(/^\/(?:Users|home)\/[^/]+/i, '~');
  return p.replace(/\\/g, '/');
}

export function redactSensitiveText(input) {
  if (!input) return '';
  let text = String(input);
  // Scrub current user's exact OS home path first (handles usernames containing spaces)
  const home = os.homedir();
  if (home) {
    const normalizedHome = home.replace(/[\\/]+$/, '');
    const escapedHome = normalizedHome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(escapedHome, 'gi'), '~');
  }
  // Scrub generic Windows/macOS/Linux home paths (including usernames with spaces before a slash)
  text = text.replace(/[A-Za-z]:\\Users\\[^\\/:*?"<>|\r\n]+(?=\\)/gi, '~');
  text = text.replace(/[A-Za-z]:\\Users\\[^\\\s"']+/gi, '~');
  text = text.replace(/\/(?:Users|home)\/[^/\s"']+/gi, '~');
  // Scrub common API keys / tokens / emails
  text = text.replace(
    /\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|npm_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g,
    '[REDACTED_KEY]',
  );
  text = text.replace(/\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi, 'Bearer [REDACTED]');
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]');
  return text;
}

export function sanitizePayload(payload, options = {}) {
  const redactPrompts = Boolean(options.redactPrompts);
  const projectMap = new Map();
  const maskProject = (name) => {
    if (!redactPrompts) return redactSensitiveText(name);
    if (!projectMap.has(name)) {
      const idx = projectMap.size;
      const suffix = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
      projectMap.set(name, `project-${suffix}`);
    }
    return projectMap.get(name);
  };

  const cleanSources = (payload.sources || []).map((s) => ({
    ...s,
    paths: (s.paths || []).map(sanitizePath),
  }));

  const cleanTurn = (t, idx) => ({
    ...t,
    project: maskProject(t.project || 'workspace'),
    prompt: redactPrompts ? `Redacted prompt #${idx + 1}` : redactSensitiveText(t.prompt),
    toolCalls: (t.toolCalls || []).map((tc) => ({
      name: tc.name,
      target: redactPrompts ? '' : sanitizePath(redactSensitiveText(tc.target)),
    })),
  });

  const cleanAnalysis = payload.analysis
    ? {
        ...payload.analysis,
        sessions: (payload.analysis.sessions || []).map((s, sIdx) => ({
          ...s,
          project: maskProject(s.project || `workspace-${sIdx + 1}`),
          title: redactPrompts ? `Redacted session #${sIdx + 1}` : redactSensitiveText(s.title),
          filePath: s.filePath ? sanitizePath(s.filePath) : undefined,
          turns: (s.turns || []).map((t, idx) => cleanTurn(t, idx)),
        })),
        recentTurns: (payload.analysis.recentTurns || []).map((t, idx) => cleanTurn(t, idx)),
        diagnostics: (payload.analysis.diagnostics || []).map((d) => ({
          ...d,
          examples: redactPrompts
            ? [`${d.affectedTurns} turns affected across ${d.affectedSessions} session(s)`]
            : (d.examples || []).map(redactSensitiveText),
        })),
      }
    : payload.analysis;

  return {
    ...payload,
    sources: cleanSources,
    analysis: cleanAnalysis,
  };
}
