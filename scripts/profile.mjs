import { PNG } from 'pngjs';
import { readFileSync } from 'fs';

const data = PNG.sync.read(readFileSync(process.argv[2]));
const { width, height, data: px } = data;
const bands = 16;
const bh = height / bands;
// find red bbox
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
const red = [];
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (px[i] > 120 && px[i+1] < 90 && px[i+2] < 90) red.push([x, y]);
  }
}
for (const [x, y] of red) {
  if (x < minX) minX = x;
  if (x > maxX) maxX = x;
  if (y < minY) minY = y;
  if (y > maxY) maxY = y;
}
console.log(`red bbox: [${minX},${minY}]-[${maxX},${maxY}], total ${red.length} px`);
console.log('vertical red distribution (band: y-range : count, row of * = relative width)');
const w = maxX - minX;
for (let b = 0; b < bands; b++) {
  const y0 = Math.floor(b * bh), y1 = Math.floor((b + 1) * bh);
  const inBand = red.filter(([, y]) => y >= y0 && y < y1);
  if (!inBand.length) { console.log(`${String(b).padStart(2)} y${y0}-${y1}: 0`); continue; }
  let lo = Infinity, hi = -Infinity;
  for (const [x] of inBand) { if (x < lo) lo = x; if (x > hi) hi = x; }
  const n = inBand.length;
  const barLen = Math.max(1, Math.round(((hi - lo) / w) * 40));
  console.log(`${String(b).padStart(2)} y${String(y0).padStart(4)}-${String(y1).padStart(4)}: ${String(n).padStart(6)} px  width=${String(hi-lo).padStart(4)} ${'#'.repeat(barLen)}`);
}
