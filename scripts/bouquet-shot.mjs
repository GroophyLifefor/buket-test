import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { waitForPort, killProcess } from './vite-util.mjs';

// usage: node scripts/bouquet-shot.mjs <adds> <out.png>
// adds: comma-separated list like "rose-red:4,rose-blush:2" or a bare number of red roses
const addsArg = process.argv[2] || '0';
const out = process.argv[3] || 'shots/bouquet.png';
const width = Number(process.argv[4] || 1280);
const height = Number(process.argv[5] || 800);

const vite = spawn('npx', ['vite', '--port', '5173', '--strictPort'], { shell: true });
try {
  await waitForPort(5173);
  await new Promise((r) => setTimeout(r, 600));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('[console.error]', m.text());
  });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  // wait until app bootstrapped
  await page.waitForFunction(() => window.__app && window.__app.roseTemplate, null, { timeout: 40000 });
  await page.waitForTimeout(500);

  const adds = addsArg === '0' ? {} : Object.fromEntries(
    addsArg.split(',').map((s) => {
      const [id, n] = s.split(':');
      return [id, Number(n)];
    })
  );
  await page.evaluate((a) => {
    for (const [id, n] of Object.entries(a)) {
      for (let i = 0; i < n; i++) window.__ui._add(id, 1);
    }
    window.__app.__snap();
  }, adds);
  await page.waitForTimeout(600); // one render tick for idle sway phase

  await page.screenshot({ path: out });
  console.log('saved', out, JSON.stringify(adds));
  await browser.close();
} finally {
  killProcess(vite);
}
