import fs from 'node:fs';
import { discoverAntigravityFiles, parseAntigravityTranscript } from './antigravity.js';
import { discoverGeminiCliFiles, parseGeminiCliSession } from './gemini-cli.js';
import { discoverClaudeCodeFiles, parseClaudeCodeTranscript } from './claude-code.js';
import { discoverCodexFiles, parseCodexSession } from './codex.js';
import { discoverCustomFiles, parseCustomJsonlFile } from './custom.js';

/**
 * Scan all configured local provider log directories and return normalized sessions + discovery diagnostics.
 */
export function scanAllSessions(config, options = {}) {
  const onlyProviders = options.providers && options.providers.length > 0 ? new Set(options.providers) : null;
  const maxAgeDays = typeof options.days === 'number' && options.days > 0 ? options.days : null;
  const cutoffMs = maxAgeDays ? Date.now() - maxAgeDays * 86_400_000 : null;

  const sessions = [];
  const sources = [];

  const builtInSpecs = [
    {
      id: 'antigravity',
      discover: discoverAntigravityFiles,
      parse: parseAntigravityTranscript,
    },
    {
      id: 'gemini-cli',
      discover: discoverGeminiCliFiles,
      parse: parseGeminiCliSession,
    },
    {
      id: 'claude-code',
      discover: discoverClaudeCodeFiles,
      parse: parseClaudeCodeTranscript,
    },
    {
      id: 'codex',
      discover: discoverCodexFiles,
      parse: parseCodexSession,
    },
  ];

  for (const spec of builtInSpecs) {
    const cfg = config.providers?.[spec.id];
    const enabled = cfg?.enabled !== false && (!onlyProviders || onlyProviders.has(spec.id));
    const paths = cfg?.paths || [];
    const existingPaths = paths.filter((p) => {
      try {
        return Boolean(p) && fs.existsSync(p);
      } catch {
        return false;
      }
    });

    const files = enabled ? spec.discover(paths) : [];
    let parsedCount = 0;

    for (const file of files) {
      try {
        const session = spec.parse(file);
        if (!session) continue;
        if (cutoffMs && Date.parse(session.updatedAt) < cutoffMs) continue;
        sessions.push(session);
        parsedCount++;
      } catch {
        // Ignore unreadable or partially written files
      }
    }

    sources.push({
      id: spec.id,
      enabled,
      paths,
      detected: existingPaths.length > 0,
      filesFound: files.length,
      sessionsParsed: parsedCount,
    });
  }

  for (const custom of config.customSources || []) {
    const enabled = !onlyProviders || onlyProviders.has(custom.id || 'custom');
    const files = enabled ? discoverCustomFiles(custom.paths) : [];
    let parsedCount = 0;

    for (const file of files) {
      try {
        const session = parseCustomJsonlFile(file, custom);
        if (!session) continue;
        if (cutoffMs && Date.parse(session.updatedAt) < cutoffMs) continue;
        sessions.push(session);
        parsedCount++;
      } catch {
        // ignore
      }
    }

    sources.push({
      id: custom.id || 'custom',
      name: custom.name || custom.id || 'Custom',
      enabled,
      paths: custom.paths || [],
      detected: files.length > 0,
      filesFound: files.length,
      sessionsParsed: parsedCount,
    });
  }

  sessions.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return { sessions, sources };
}
