import { PNG } from 'pngjs';
import { readFile } from 'fs/promises';

export async function pngToAscii(file, cols = 96) {
  const data = await readFile(file);
  const png = PNG.sync.read(data);
  const { width, height, data: px } = png;
  const rows = Math.round(cols * (height / width) * 0.5);
  const cellW = width / cols;
  const cellH = height / rows;
  const chars = ' .:-=+*#%@';
  let out = '';
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      let lum = 0, n = 0;
      const x0 = Math.floor(c * cellW), x1 = Math.max(x0 + 1, Math.floor((c + 1) * cellW));
      const y0 = Math.floor(r * cellH), y1 = Math.max(y0 + 1, Math.floor((r + 1) * cellH));
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          lum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
          n++;
        }
      }
      lum /= n;
      line += chars[Math.min(chars.length - 1, Math.floor((lum / 255) * (chars.length - 1)))];
    }
    out += line + '\n';
  }
  return out;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop());
if (isMain) {
  const file = process.argv[2] || 'shots/harness.png';
  const cols = Number(process.argv[3] || 96);
  console.log(await pngToAscii(file, cols));
}
