import { PNG } from 'pngjs';
import { readFileSync } from 'fs';

const data = PNG.sync.read(readFileSync(process.argv[2]));
const { width, height, data: px } = data;
const cols = Number(process.argv[3] || 110);
const rows = Math.round(cols * (height / width) * 0.5);
const cellW = width / cols;
const cellH = height / rows;
let out = '';
for (let r = 0; r < rows; r++) {
  let line = '';
  for (let c = 0; c < cols; c++) {
    const x0 = Math.floor(c * cellW), x1 = Math.max(x0 + 1, Math.floor((c + 1) * cellW));
    const y0 = Math.floor(r * cellH), y1 = Math.max(y0 + 1, Math.floor((r + 1) * cellH));
    let nR = 0, nG = 0, nC = 0, nB = 0, nD = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * width + x) * 4;
        const r = px[i], g = px[i + 1], b = px[i + 2];
        if (r > 110 && g < 90 && b < 90) nR++;
        else if (g > 80 && g > r + 5 && g > b + 5) nG++;
        else if (b > 160 && g > 160 && r > 120) nC++;
        else if (r > 200 && g > 200 && b > 200) nB++;
        else nD++;
      }
    }
    const tot = nR + nG + nC + nB + nD;
    const fr = nR / tot, fg = nG / tot, fc = nC / tot, fb = nB / tot;
    let ch = ' ';
    if (Math.max(fr, fg, fc, fb) < 0.35) ch = ':';
    else if (fr >= fg && fr >= fc && fr >= fb) ch = 'R';
    else if (fg >= fr && fg >= fc && fg >= fb) ch = 'G';
    else if (fc >= fr && fc >= fg && fc >= fb) ch = 'C';
    else if (fb >= fr && fb >= fg && fb >= fc) ch = '.';
    line += ch;
  }
  out += line + '\n';
}
console.log(out);
