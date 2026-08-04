import { PNG } from 'pngjs';
import { readFileSync } from 'fs';

function classify(file) {
  const data = PNG.sync.read(readFileSync(file));
  const { width, height, data: px } = data;
  const classes = {
    red: [],      // red rose
    green: [],    // leaves
    cyan: [],     // bouquet wrapper (pale cyan)
    beige: [],    // background
    dark: [],     // ground
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3];
      if (a < 128) continue;
      if (r > 120 && g < 90 && b < 90) classes.red.push([x, y]);
      else if (g > 90 && g > r + 10 && g > b + 10) classes.green.push([x, y]);
      else if (b > 180 && g > 180 && r > 140) classes.cyan.push([x, y]);
      else if (r > 200 && g > 200 && b > 200) classes.beige.push([x, y]);
      else classes.dark.push([x, y]);
    }
  }
  for (const [name, pts] of Object.entries(classes)) {
    if (!pts.length) { console.log(`${name}: 0 px`); continue; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let sx = 0, sy = 0;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sx += x; sy += y;
    }
    const n = pts.length;
    console.log(`${name}: ${n} px, bbox=[${minX},${minY}]-[${maxX},${maxY}], centroid=(${Math.round(sx/n)},${Math.round(sy/n)})`);
  }
}

classify(process.argv[2]);
