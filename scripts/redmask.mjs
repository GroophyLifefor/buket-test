import { PNG } from 'pngjs';
import { readFileSync } from 'fs';

const data = PNG.sync.read(readFileSync(process.argv[2]));
const { width, height, data: px } = data;
const cols = Number(process.argv[3] || 70);
const rows = Math.round(cols * (height / width) * 0.55);
const cellW = width / cols;
const cellH = height / rows;
let out = '';
for (let r = 0; r < rows; r++) {
  let line = '';
  for (let c = 0; c < cols; c++) {
    const x0 = Math.floor(c * cellW), x1 = Math.max(x0 + 1, Math.floor((c + 1) * cellW));
    const y0 = Math.floor(r * cellH), y1 = Math.max(y0 + 1, Math.floor((r + 1) * cellH));
    let nRed = 0, nTotal = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * width + x) * 4;
        if (px[i] > 120 && px[i+1] < 90 && px[i+2] < 90) nRed++;
        nTotal++;
      }
    }
    const frac = nRed / nTotal;
    line += frac > 0.5 ? '#' : frac > 0.2 ? '+' : frac > 0.02 ? '.' : ' ';
  }
  out += line + '\n';
}
console.log(out);
