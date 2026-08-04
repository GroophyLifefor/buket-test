import { PNG } from 'pngjs';
import { readFile } from 'fs/promises';

const file = process.argv[2] || 'shots/finish.png';
const cols = Number(process.argv[3] || 110);
const data = await readFile(file);
const png = PNG.sync.read(data);
const { width, height, data: px } = png;
const rows = Math.round(cols * (height / width) * 0.45);
const cellW = width / cols;
const cellH = height / rows;

function label(r, g, b) {
  // rose red bloom
  if (r > 130 && g < 95 && b < 95 && r > g * 1.7) return 'R';
  // greenery
  if (g > 85 && g > r * 1.12 && g > b * 1.12) return 'g';
  // paper wrapper (warm beige/tan)
  if (r > 150 && g > 120 && b > 90 && b < 200 && Math.abs(r - g) < 90 && r > b) return 'P';
  // ribbon / darker tones
  if (r < 90 && g < 90 && b < 90) return 'k';
  // light background
  if (r > 210 && g > 205 && b > 190) return '.';
  return '+';
}

let out = '';
const counts = {};
for (let r = 0; r < rows; r++) {
  let line = '';
  for (let c = 0; c < cols; c++) {
    const x0 = Math.floor(c * cellW), x1 = Math.max(x0 + 1, Math.floor((c + 1) * cellW));
    const y0 = Math.floor(r * cellH), y1 = Math.max(y0 + 1, Math.floor((r + 1) * cellH));
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * width + x) * 4;
        sr += px[i]; sg += px[i + 1]; sb += px[i + 2]; n++;
      }
    }
    const ch = label(sr / n, sg / n, sb / n);
    counts[ch] = (counts[ch] || 0) + 1;
    line += ch;
  }
  out += line + '\n';
}
console.log(out);
console.log('legend:', JSON.stringify(counts));
