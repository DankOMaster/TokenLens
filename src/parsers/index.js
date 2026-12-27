import fs from 'node:fs';
import { discoverAntigravityFiles, parseAntigravityTranscript } from './antigravity.js';
import { discoverGeminiCliFiles, parseGeminiCliSession } from './gemini-cli.js';
import { discoverClaudeCodeFiles, parseClaudeCodeTranscript } from './claude-code.js';
import { discoverCodexFiles, parseCodexSession } from './codex.js';
import { discoverClineFiles, parseClineTask } from './cline.js';
import { discoverOpenCodeFiles, parseOpenCodeSession } from './opencode.js';
import { discoverAiderFiles, parseAiderHistory } from './aider.js';
import { discoverCursorFiles, parseCursorSession } from './cursor.js';
import { discoverCustomFiles, parseCustomJsonlFile } from './custom.js';

// In-memory mtime+size parse cache so 2.5s live polling skips untouched transcripts (<2ms overhead)
const parseCache = new Map();

export function clearParseCache() {
  parseCache.clear();
}

function parseWithCache(cacheKey, filePath, parserFn) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return null;
  }
  const stamp = stat.isDirectory() ? `dir:${stat.mtimeMs}` : `${stat.mtimeMs}:${stat.size}`;
  const cached = parseCache.get(cacheKey);
  if (cached && cached.stamp === stamp) {
    return cached.session;
  }
  const session = parserFn(filePath);
  parseCache.set(cacheKey, { stamp, session });
  return session;
}

/**
 * Scan all configured local provider log directories and return normalized sessions + discovery diagnostics.
 */
export function scanAllSessions(config, options = {}) {
  const onlyProviders = options.providers && options.providers.length > 0 ? new Set(options.providers) : null;
  const maxAgeDays = typeof options.days === 'number' && options.days > 0 ? options.days : null;
  const cutoffMs = maxAgeDays ? Date.now() - maxAgeDays * 86_400_000 : null;
  const useCache = options.useCache !== false;

  const sessions = [];
  const sources = [];

  const builtInSpecs = [
    { id: 'antigravity', discover: discoverAntigravityFiles, parse: parseAntigravityTranscript },
    { id: 'gemini-cli', discover: discoverGeminiCliFiles, parse: parseGeminiCliSession },
    { id: 'claude-code', discover: discoverClaudeCodeFiles, parse: parseClaudeCodeTranscript },
    { id: 'codex', discover: discoverCodexFiles, parse: parseCodexSession },
    { id: 'cline', discover: discoverClineFiles, parse: parseClineTask },
    { id: 'opencode', discover: discoverOpenCodeFiles, parse: parseOpenCodeSession },
    { id: 'aider', discover: discoverAiderFiles, parse: parseAiderHistory },
    { id: 'cursor', discover: discoverCursorFiles, parse: parseCursorSession },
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
        const session = useCache
          ? parseWithCache(`${spec.id}:${file}`, file, spec.parse)
          : spec.parse(file);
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
        const session = useCache
          ? parseWithCache(`custom:${custom.id || 'custom'}:${file}`, file, (f) => parseCustomJsonlFile(f, custom))
          : parseCustomJsonlFile(file, custom);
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
