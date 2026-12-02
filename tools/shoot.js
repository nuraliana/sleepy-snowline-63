// Play-test + screenshot driver for Sleepy Snowline GP. Serves game/ on localhost,
// opens each ?shot= scene in Playwright Chromium, records console/page errors,
// screenshots each scene, re-shoots the play scene to check determinism, and plays
// the live game with real keys.
const { chromium } = require('/home/hatch/workspace/makefun/.pwtest/node_modules/playwright-core');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const GAME = path.join(ROOT, 'game');
const SHOTS = path.join(ROOT, 'screenshots');
const PORT = 8093;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';

const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: 'pipe' });
  server.stdout.on('data', (d) => console.log('[serve]', d.toString().trim()));
  server.stderr.on('data', (d) => console.log('[serve:err]', d.toString().trim()));
  server.on('exit', (c) => console.log('[serve] exited', c));
  const http = require('node:http');
  for (let i = 0; i < 50; i += 1) {
    const up = await new Promise((resolve) => {
      const req = http.get({ host: '127.0.0.1', port: PORT, path: '/' }, (res) => { res.resume(); resolve(true); });
      req.on('error', () => resolve(false));
    });
    if (up) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  const errors = [];
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const results = {};
  try {
    // --- deterministic shots ---
    for (const [shot, file] of [['start', '1-start.jpg'], ['play', '2-play.jpg'], ['action', '3-action.jpg'], ['end', '4-end.jpg']]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${shot}: ${m.text()}`); });
      page.on('pageerror', (e) => errors.push(`${shot}: pageerror ${e.message}`));
      await page.goto(`${BASE}/?shot=${shot}&seed=7`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
      await page.waitForTimeout(150);
      const out = path.join(SHOTS, file);
      await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
      results[file] = { size: fs.statSync(out).size, sha256: sha256(out) };
      await page.close();
    }

    // --- determinism: same play shot twice, byte compare ---
    const page2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page2.goto(`${BASE}/?shot=play&seed=7`, { waitUntil: 'load' });
    await page2.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    const tmp = path.join('/tmp', 'snowline-play-repeat.jpg');
    await page2.screenshot({ path: tmp, type: 'jpeg', quality: 82 });
    const repeatSha = sha256(tmp);
    results.determinism = {
      playShotSha: results['2-play.jpg'].sha256,
      repeatSha,
      identical: repeatSha === results['2-play.jpg'].sha256,
    };
    await page2.close();

    // --- live play with real keyboard input ---
    const page3 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page3.on('console', (m) => { if (m.type() === 'error') errors.push(`live: ${m.text()}`); });
    page3.on('pageerror', (e) => errors.push(`live: pageerror ${e.message}`));
    await page3.goto(BASE, { waitUntil: 'load' });
    await page3.waitForTimeout(800);
    await page3.keyboard.press('Space'); // start the countdown
    await page3.waitForTimeout(4200); // let the 3-2-1-GO finish
    await page3.keyboard.down('ArrowUp');
    await page3.waitForTimeout(4000);
    await page3.keyboard.down('ArrowLeft');
    await page3.waitForTimeout(1200);
    await page3.keyboard.up('ArrowLeft');
    await page3.keyboard.down('ArrowRight');
    await page3.waitForTimeout(1200);
    await page3.keyboard.up('ArrowRight');
    await page3.keyboard.down('Space');
    await page3.waitForTimeout(1500);
    await page3.keyboard.up('Space');
    await page3.keyboard.up('ArrowUp');
    const liveState = await page3.evaluate(() => {
      const c = document.querySelector('#game');
      return { title: document.title, canvas: c ? `${c.width}x${c.height}` : 'none' };
    });
    // Pause and resume, then check no request ever left the machine (offline check via performance entries).
    await page3.keyboard.press('KeyP');
    await page3.waitForTimeout(300);
    await page3.keyboard.press('KeyP');
    const net = await page3.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
    results.live = { ...liveState, resourceUrls: net };
    await page3.close();
  } finally {
    await browser.close();
    server.kill();
  }
  results.consoleErrors = errors;
  console.log(JSON.stringify(results, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
