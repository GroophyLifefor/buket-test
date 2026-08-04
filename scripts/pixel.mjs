import { PNG } from 'pngjs';
import { readFileSync } from 'fs';

const data = PNG.sync.read(readFileSync(process.argv[2]));
const { width, height, data: px } = data;
const samples = process.argv.slice(3);
for (const s of samples) {
  const [xs, ys] = s.split(',');
  const x = Number(xs), y = Number(ys);
  // average 5x5 around point
  let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const xx = Math.max(0, Math.min(width - 1, x + dx));
      const yy = Math.max(0, Math.min(height - 1, y + dy));
      const i = (yy * width + xx) * 4;
      r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
    }
  }
  console.log(`(${x},${y}) rgb=${Math.round(r/n)},${Math.round(g/n)},${Math.round(b/n)}`);
}
