import { PNG } from 'pngjs';
import { readFileSync, writeFileSync } from 'fs';

const data = PNG.sync.read(readFileSync(process.argv[2]));
const { width, height, data: px } = data;
const x0 = Number(process.argv[3] || 0), y0 = Number(process.argv[4] || 0);
const w = Number(process.argv[5] || width), h = Number(process.argv[6] || height);
const out = process.argv[7] || 'shots/crop.png';
const targetW = Number(process.argv[8] || 240);
const targetH = Math.round(targetW * (h / w));
const outPng = new PNG({ width: targetW, height: targetH });
for (let y = 0; y < targetH; y++) {
  for (let x = 0; x < targetW; x++) {
    const sx = Math.min(width - 1, x0 + Math.floor((x / targetW) * w));
    const sy = Math.min(height - 1, y0 + Math.floor((y / targetH) * h));
    const si = (sy * width + sx) * 4;
    const di = (y * targetW + x) * 4;
    outPng.data[di] = px[si];
    outPng.data[di + 1] = px[si + 1];
    outPng.data[di + 2] = px[si + 2];
    outPng.data[di + 3] = 255;
  }
}
writeFileSync(out, PNG.sync.write(outPng));
console.log('cropped', out, targetW, 'x', targetH);
