import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAllSessions } from './parsers/index.js';
import { analyzeUsage } from './analyzer.js';
import { createDemoSessions, injectSimulatedTurn } from './demo.js';
import { createSampleConfigText, PROVIDER_META } from './config.js';
import { generateFixArtifacts } from './fixer.js';
import { sanitizePayload } from './privacy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_DIR = path.resolve(__dirname, '..', 'ui');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/**
 * Create the local-only TokenLens HTTP + SSE dashboard server.
 */
export function createTokenLensServer(options = {}) {
  const config = options.config;
  const pollIntervalMs = options.pollIntervalMs ?? 2500;
  let mode = options.demo ? 'demo' : 'live';
  let demoSessions = createDemoSessions();
  const sseClients = new Set();

  function buildPayload(queryParams = {}) {
    const providerFilter = queryParams.provider && queryParams.provider !== 'all'
      ? [queryParams.provider]
      : options.providers || [];
    const days = queryParams.days ? Number(queryParams.days) : options.days;

    if (mode === 'demo') {
      const cutoffMs = typeof days === 'number' && days > 0 ? Date.now() - days * 86_400_000 : null;
      const filtered = demoSessions.filter((s) => {
        if (providerFilter.length > 0 && !providerFilter.includes(s.provider)) return false;
        if (cutoffMs && Date.parse(s.updatedAt) < cutoffMs) return false;
        return true;
      });
      const analysis = analyzeUsage(filtered, {
        pricingOverrides: config.pricingOverrides,
        thresholds: config.thresholds,
      });
      return sanitizePayload({
        mode: 'demo',
        autoFallback: Boolean(options._autoFallback),
        providerMeta: PROVIDER_META,
        sampleConfig: createSampleConfigText(),
        fixArtifacts: generateFixArtifacts(analysis),
        sources: Object.entries(config.providers || {}).map(([id, spec]) => ({
          id,
          enabled: spec.enabled !== false,
          paths: spec.paths || [],
          detected: true,
          filesFound: demoSessions.filter((s) => s.provider === id).length,
          sessionsParsed: demoSessions.filter((s) => s.provider === id).length,
        })),
        analysis,
      });
    }

    const scanned = scanAllSessions(config, { providers: providerFilter, days });
    const analysis = analyzeUsage(scanned.sessions, {
      pricingOverrides: config.pricingOverrides,
      thresholds: config.thresholds,
    });

    return sanitizePayload({
      mode: 'live',
      autoFallback: false,
      providerMeta: PROVIDER_META,
      sampleConfig: createSampleConfigText(),
      fixArtifacts: generateFixArtifacts(analysis),
      sources: scanned.sources,
      analysis,
    });
  }

  // If live mode starts with zero local sessions found and allowDemoFallback is true, switch cleanly to demo so UI is immediately rich
  if (mode === 'live' && options.allowDemoFallback) {
    const initial = scanAllSessions(config, { providers: options.providers, days: options.days });
    if (initial.sessions.length === 0) {
      mode = 'demo';
      options._autoFallback = true;
    }
  }

  let lastSignature = '';

  function broadcastUpdate(reason = 'update', prebuiltPayload = null) {
    if (sseClients.size === 0) return;
    const payload = prebuiltPayload || buildPayload();
    const sig = `${payload.mode}:${payload.analysis.totals.turns}:${payload.analysis.totals.totalTokens}`;
    if (reason === 'poll' && sig === lastSignature) return;
    lastSignature = sig;

    const frame = `event: snapshot\ndata: ${JSON.stringify({ reason, ...payload })}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  // Poll local transcript dirs safely (cross-platform, handles newly created brain/<uuid>/ subdirs on Windows/macOS/Linux)
  const pollTimer = setInterval(() => {
    if (mode === 'live' && sseClients.size > 0) {
      broadcastUpdate('poll');
    }
  }, pollIntervalMs);
  pollTimer.unref?.();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    // Strict security headers for local dashboard
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'",
    );
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    // Block DNS rebinding attacks (only allow loopback Host headers)
    const hostHeader = String(req.headers.host || '');
    if (hostHeader && !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(hostHeader)) {
      return sendJson(res, 403, { error: 'Forbidden host header' });
    }

    // Block cross-origin POSTs from external websites (localhost CSRF protection)
    if (req.method === 'POST') {
      const origin = req.headers.origin;
      const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
      if (fetchSite === 'cross-site') {
        return sendJson(res, 403, { error: 'Forbidden cross-site request' });
      }
      if (origin && !/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(origin)) {
        return sendJson(res, 403, { error: 'Forbidden cross-origin request' });
      }
    }

    if (pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode, clients: sseClients.size });
    }

    if (pathname === '/api/snapshot' && req.method === 'GET') {
      const payload = buildPayload({
        provider: reqUrl.searchParams.get('provider') || 'all',
        days: reqUrl.searchParams.get('days') || '',
      });
      return sendJson(res, 200, payload);
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      sseClients.add(res);
      const payload = buildPayload();
      lastSignature = `${payload.mode}:${payload.analysis.totals.turns}:${payload.analysis.totals.totalTokens}`;
      res.write(`event: snapshot\ndata: ${JSON.stringify({ reason: 'connected', ...payload })}\n\n`);

      const keepAlive = setInterval(() => {
        try {
          res.write(': keepalive\n\n');
        } catch {
          clearInterval(keepAlive);
          sseClients.delete(res);
        }
      }, 20_000);
      keepAlive.unref?.();

      req.on('close', () => {
        clearInterval(keepAlive);
        sseClients.delete(res);
      });
      return;
    }

    if (pathname === '/api/mode' && req.method === 'POST') {
      const parsed = await readJsonBody(req);
      if (parsed.error === 'too_large') return sendJson(res, 413, { error: 'Payload too large' });
      if (parsed.error === 'invalid_json') return sendJson(res, 400, { error: 'Invalid JSON body' });
      const body = parsed.data;
      if (body.mode === 'demo' || body.mode === 'live') {
        mode = body.mode;
        options._autoFallback = false;
        const payload = buildPayload();
        broadcastUpdate('mode-change', payload);
        return sendJson(res, 200, payload);
      }
      return sendJson(res, 400, { error: 'mode must be "live" or "demo"' });
    }

    if (pathname === '/api/simulate' && req.method === 'POST') {
      const parsed = await readJsonBody(req);
      if (parsed.error === 'too_large') return sendJson(res, 413, { error: 'Payload too large' });
      if (parsed.error === 'invalid_json') return sendJson(res, 400, { error: 'Invalid JSON body' });
      const body = parsed.data;
      if (mode !== 'demo') {
        mode = 'demo';
      }
      if (body.reset) {
        demoSessions = createDemoSessions();
      } else {
        injectSimulatedTurn(demoSessions, body.preset || 'snowball');
      }
      const payload = buildPayload();
      broadcastUpdate('simulated-turn', payload);
      return sendJson(res, 200, payload);
    }

    // Serve static UI assets strictly from UI_DIR (airtight path-boundary check)
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(UI_DIR, safeRel);
    const isInsideUi = filePath === UI_DIR || filePath.startsWith(UI_DIR + path.sep);
    if (!isInsideUi || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  server.on('close', () => {
    clearInterval(pollTimer);
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
  });

  return server;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let totalBytes = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > 64_000) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (tooLarge) return resolve({ error: 'too_large', data: null });
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({ error: null, data: {} });
      try {
        resolve({ error: null, data: JSON.parse(raw) });
      } catch {
        resolve({ error: 'invalid_json', data: null });
      }
    });
    req.on('error', () => resolve({ error: 'invalid_json', data: null }));
  });
}
