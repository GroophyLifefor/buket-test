import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { waitForPort, killProcess } from './vite-util.mjs';

const url = process.argv[2] || 'http://localhost:5173/test-harness.html';
const out = process.argv[3] || 'shots/harness.png';

const vite = spawn('npx', ['vite', '--port', '5173', '--strictPort'], { shell: true });
try {
  await waitForPort(5173);
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning' || msg.type() === 'log') {
      console.log('[console.' + msg.type() + ']', msg.text());
    }
  });
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  page.on('requestfailed', (req) => console.log('[requestfailed]', req.url(), req.failure()?.errorText));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  // Poll until rose loaded or error, up to 30s
  const deadline = Date.now() + 30000;
  let hud = '';
  while (Date.now() < deadline) {
    hud = await page.evaluate(() => document.getElementById('hud')?.textContent || '');
    if (/rose|ERROR/.test(hud)) break;
    await page.waitForTimeout(500);
  }
  console.log('--- HUD ---\n' + hud);
  await page.screenshot({ path: out });
  console.log('screenshot saved:', out);
  await browser.close();
} finally {
  killProcess(vite);
}
