import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { waitForPort, killProcess } from './vite-util.mjs';

const addsArg = process.argv[2] || 'rose-red:7';
const out = process.argv[3] || 'shots/probe.png';
const adds = Object.fromEntries(addsArg.split(',').map((s) => {
  const [id, n] = s.split(':');
  return [id, Number(n)];
}));

const vite = spawn('npx', ['vite', '--port', '5173', '--strictPort'], { shell: true });
try {
  await waitForPort(5173);
  await new Promise((r) => setTimeout(r, 600));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('[console.error]', m.text());
  });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__app && window.__app.roseTemplate, null, { timeout: 40000 });
  await page.waitForTimeout(500);

  await page.evaluate((a) => {
    for (const [id, n] of Object.entries(a)) {
      for (let i = 0; i < n; i++) window.__ui._add(id, 1);
    }
    window.__app.__snap();
  }, adds);
  await page.waitForTimeout(300);

  const state = await page.evaluate(() => {
    const T = window.__THREE;
    const app = window.__app;
    const out = { roses: [], counts: {}, wrapper: null, camZ: +app.camZ.toFixed(1), rot: [app.bouquetGroup.rotation.x.toFixed(3), app.bouquetGroup.rotation.y.toFixed(3)] };
    out.counts = { ...app.counts };
    if (app.holders) {
      app.holders.forEach((ch, i) => {
        if (ch.userData && ch.userData.variant) {
          const t = ch.userData.target;
          const q = t.quat;
          const dir = new T.Vector3(0, 1, 0).applyQuaternion(q);
          const bloom = t.pos.clone().add(dir.clone().multiplyScalar(0.78 * 62));
          const wp = new T.Vector3();
          ch.getWorldPosition(wp);
          const bS = bloom.clone().project(app.camera);
          const pS = t.pos.clone().project(app.camera);
          out.roses.push({
            i,
            variant: ch.userData.variant,
            bloomWorld: bloom.toArray().map((v) => +v.toFixed(1)),
            bloomScreen: [Math.round((bS.x * 0.5 + 0.5) * 794), Math.round((-bS.y * 0.5 + 0.5) * 800)],
            holderScreen: [Math.round((pS.x * 0.5 + 0.5) * 794), Math.round((-pS.y * 0.5 + 0.5) * 800)]
          });
        }
      });
    }
    if (app.bouquetModel) {
      const b = new T.Box3().setFromObject(app.bouquetModel);
      out.wrapper = [b.min.toArray().map((v) => +v.toFixed(1)), b.max.toArray().map((v) => +v.toFixed(1))];
      const corners = [
        new T.Vector3(b.min.x, b.min.y, b.min.z),
        new T.Vector3(b.max.x, b.max.y, b.max.z),
      ];
      const cs = corners.map((v) => {
        const p = v.project(app.camera);
        return [Math.round((p.x * 0.5 + 0.5) * 794), Math.round((-p.y * 0.5 + 0.5) * 800)];
      });
      out.wrapperScreen = cs;
    }
    return out;
  });

  await page.screenshot({ path: out });
  console.log(JSON.stringify(state, null, 1));
  await browser.close();
} finally {
  killProcess(vite);
}
