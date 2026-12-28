import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createTokenLensServer } from '../src/server.js';
import { getDefaultConfig } from '../src/config.js';

const execFileAsync = promisify(execFile);

function findBrowserBin() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

test('HTTP server rejects oversized POST bodies with 413 and serves UI assets cleanly', async () => {
  const server = createTokenLensServer({ config: getDefaultConfig(), demo: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();

  try {
    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok((await htmlRes.text()).includes('TokenLens'));

    const bigRes = await fetch(`http://127.0.0.1:${port}/api/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'demo', pad: 'x'.repeat(70_000) }),
    });
    assert.equal(bigRes.status, 413);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('Browser E2E renders Overview, Safe View, and Prompt Lab on live server', async (t) => {
  const browser = findBrowserBin();
  if (!browser) {
    t.skip('No local Chrome/Edge binary available in this environment');
    return;
  }

  const server = createTokenLensServer({ config: getDefaultConfig(), demo: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();

  try {
    const { stdout: overviewDom } = await execFileAsync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--virtual-time-budget=2000',
        '--dump-dom',
        `http://127.0.0.1:${port}/?tab=overview&nosse=1`,
      ],
      { timeout: 25_000, maxBuffer: 5 * 1024 * 1024 },
    );
    assert.ok(overviewDom.includes('Your AI quota can last'), 'Overview hero should render');
    assert.ok(overviewDom.includes('$1.96'), 'Formatted USD cost should render');
    assert.ok(overviewDom.includes('data-breakdown="heatmap"'), 'Heatmap toggle should render');
    assert.ok(overviewDom.includes('id="btnHeroShare"'), 'Hero Share Card button should render');
    assert.ok(overviewDom.includes('5h window:'), 'Active 5h window burn line should render');
    assert.ok(overviewDom.includes('id="promptSearchInput"'), 'Prompt search input should render');
    assert.ok(overviewDom.includes('id="btnSources"'), 'Connected sources button should render');
    assert.ok(overviewDom.includes('quota-meter'), '5h visual quota meter should render');

    const { stdout: savingsDom } = await execFileAsync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--virtual-time-budget=2000',
        '--dump-dom',
        `http://127.0.0.1:${port}/?tab=savings&nosse=1`,
      ],
      { timeout: 25_000, maxBuffer: 5 * 1024 * 1024 },
    );
    assert.ok(savingsDom.includes('Copy /compact Handoff Prompt'), 'TL001 quick handoff button should render');
    assert.ok(savingsDom.includes('id="ignoreTargetSelect"'), 'Ignore file selector should render');

    const { stdout: safeDom } = await execFileAsync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--virtual-time-budget=2000',
        '--dump-dom',
        `http://127.0.0.1:${port}/?tab=overview&safe=1&nosse=1`,
      ],
      { timeout: 25_000, maxBuffer: 5 * 1024 * 1024 },
    );
    assert.ok(safeDom.includes('Safe View: ON'), 'Safe View should activate from query param');
    assert.ok(safeDom.includes('Private prompt #1 (hidden in Safe View)'), 'Prompts must be hidden in Safe View');
    assert.ok(!safeDom.includes('Generate a PR summary'), 'Raw prompt text must not appear in Safe View DOM');
  } finally {
    await new Promise((r) => server.close(r));
  }
});
