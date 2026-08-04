import { PNG } from 'pngjs';
import { readFileSync } from 'fs';

// args: file x0 y0 w h cols
const data = PNG.sync.read(readFileSync(process.argv[2]));
const { width, height, data: px } = data;
let [x0, y0, w, h] = [0, 0, width, height];
if (process.argv[3]) x0 = Number(process.argv[3]);
if (process.argv[4]) y0 = Number(process.argv[4]);
if (process.argv[5]) w = Number(process.argv[5]);
if (process.argv[6]) h = Number(process.argv[6]);
const cols = Number(process.argv[7] || 90);
const rows = Math.round(cols * (h / w) * 0.5);
const cellW = w / cols;
const cellH = h / rows;
let out = '';
for (let r = 0; r < rows; r++) {
  let line = '';
  for (let c = 0; c < cols; c++) {
    const sx = x0 + Math.floor(c * cellW), ex = Math.max(sx + 1, x0 + Math.floor((c + 1) * cellW));
    const sy = y0 + Math.floor(r * cellH), ey = Math.max(sy + 1, y0 + Math.floor((r + 1) * cellH));
    let nR = 0, nG = 0, nK = 0, nL = 0, nD = 0;
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        const i = (y * width + x) * 4;
        const rp = px[i], gp = px[i + 1], bp = px[i + 2];
        if (rp > 105 && gp < 95 && bp < 100 && rp > bp + 20) nR++;
        else if (gp > 88 && gp > rp + 8 && gp > bp + 8) nG++;
        else if (rp > 150 && rp > gp + 12 && gp > bp && bp > 105) nK++;
        else if (rp > 222 && gp > 215 && bp > 205) nL++;
        else nD++;
      }
    }
    const tot = nR + nG + nK + nL + nD;
    const fr = nR / tot, fg = nG / tot, fk = nK / tot, fl = nL / tot;
    let ch = ':';
    const mx = Math.max(fr, fg, fk, fl);
    if (fl >= 0.6 && mx === fl) ch = '.';
    else if (fr === mx && fr >= 0.18) ch = 'R';
    else if (fg === mx && fg >= 0.18) ch = 'G';
    else if (fk === mx && fk >= 0.18) ch = 'K';
    line += ch;
  }
  out += line + '\n';
}
console.log(out);
