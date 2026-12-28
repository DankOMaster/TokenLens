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

function buildFileStamp(filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return null;
  }
  if (!stat.isDirectory()) {
    return `${stat.mtimeMs}:${stat.size}`;
  }
  // Include child file mtimes/sizes so edits to existing files inside a session directory bust cache
  try {
    const entries = fs.readdirSync(filePath, { withFileTypes: true });
    let maxMtime = stat.mtimeMs;
    let totalSize = 0;
    let count = 0;
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      try {
        const st = fs.statSync(`${filePath}/${entry.name}`);
        count++;
        totalSize += st.size;
        if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
      } catch {
        // ignore transient file
      }
    }
    return `dir:${count}:${maxMtime}:${totalSize}`;
  } catch {
    return `dir:${stat.mtimeMs}`;
  }
}

function parseWithCache(cacheKey, filePath, parserFn) {
  const stamp = buildFileStamp(filePath);
  if (!stamp) {
    parseCache.delete(cacheKey);
    return null;
  }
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
    const activeKeys = new Set();
    let parsedCount = 0;

    for (const file of files) {
      const cacheKey = `${spec.id}:${file}`;
      activeKeys.add(cacheKey);
      try {
        const session = useCache
          ? parseWithCache(cacheKey, file, spec.parse)
          : spec.parse(file);
        if (!session) continue;
        const updatedMs = Date.parse(session.updatedAt);
        if (cutoffMs && Number.isFinite(updatedMs) && updatedMs < cutoffMs) continue;
        sessions.push(session);
        parsedCount++;
      } catch {
        // Ignore unreadable or partially written files
      }
    }

    if (enabled && useCache) {
      const prefix = `${spec.id}:`;
      for (const k of parseCache.keys()) {
        if (k.startsWith(prefix) && !activeKeys.has(k)) parseCache.delete(k);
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
        const updatedMs = Date.parse(session.updatedAt);
        if (cutoffMs && Number.isFinite(updatedMs) && updatedMs < cutoffMs) continue;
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
