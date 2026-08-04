import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { waitForPort, killProcess } from './vite-util.mjs';

const vite = spawn('npx', ['vite', '--port', '5173', '--strictPort'], { shell: true });
try {
  await waitForPort(5173);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__app && window.__app.roseTemplate, null, { timeout: 40000 });
  const report = await page.evaluate(() => {
    const app = window.__app;
    const model = app.bouquetModel;
    const out = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.getAttribute('position');
      const col = o.geometry.getAttribute('color');
      if (!col) { out.push({ mesh: o.name || 'mesh', note: 'NO COLOR ATTR', vcount: pos.count, material: o.material.type }); return; }
      // bucket colors by y
      const bands = {};
      const v = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 2000))) {
        v.y = pos.getY(i);
        const b = Math.floor(v.y / 20) * 20;
        if (!bands[b]) bands[b] = { r: 0, g: 0, b: 0, n: 0 };
        bands[b].r += col.getX(i); bands[b].g += col.getY(i); bands[b].b += col.getZ(i); bands[b].n++;
      }
      const summary = Object.entries(bands).map(([k, s]) => `${k}-${+k + 20}:(${Math.round(s.r / s.n * 255)},${Math.round(s.g / s.n * 255)},${Math.round(s.b / s.n * 255)})`).join(' ');
      out.push({ mesh: o.name || 'mesh', vcount: pos.count, summary });
    });
    // rose template info
    const T = window.__THREE;
    const roseBox = (() => {
      const b = new T.Box3().setFromObject(app.roseTemplate);
      return b.getSize(new T.Vector3()).toArray().map((n) => n.toFixed(1)).join(',');
    })();
    return { out, roseTemplateSize: roseBox };
  });
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
} finally {
  killProcess(vite);
}
