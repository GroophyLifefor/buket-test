import * as THREE from 'three';

// Muted Scandinavian paper palette
const PAPER = {
  base: new THREE.Color(0xa88f76),
  rim: new THREE.Color(0xc9b6a0),
};

function mulberry(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a subtle craft-paper texture: fibrous streaks, faint mottling and
 * a soft vertical grain. Mostly neutral so vertex colours tint it.
 */
function paperTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  const rng = mulberry(23);
  ctx.fillStyle = '#f2ece2';
  ctx.fillRect(0, 0, 256, 512);
  // fibrous vertical streaks
  for (let i = 0; i < 420; i++) {
    const x = rng() * 256;
    const y = rng() * 512;
    const h = 40 + rng() * 260;
    const w = 0.5 + rng() * 1.6;
    const shade = 0.9 + rng() * 0.2;
    ctx.fillStyle = `rgba(${Math.round(170 * shade)},${Math.round(145 * shade)},${Math.round(120 * shade)},${0.05 + rng() * 0.07})`;
    ctx.fillRect(x, y, w, h);
  }
  // faint cross grain
  for (let i = 0; i < 160; i++) {
    const x = rng() * 256;
    const y = rng() * 512;
    ctx.fillStyle = `rgba(150,126,100,${0.04 + rng() * 0.05})`;
    ctx.fillRect(x, y, 2 + rng() * 6, 0.8);
  }
  // mottled light blotches
  for (let i = 0; i < 50; i++) {
    const x = rng() * 256;
    const y = rng() * 512;
    const rad = 4 + rng() * 18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,252,246,0.05)');
    g.addColorStop(1, 'rgba(255,252,246,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Pre-computed fold angles (radians) so folds stay stable across recolours
const FOLD_ANGLES = (() => {
  const rng = mulberry(31);
  return Array.from({ length: 7 }, () => rng() * Math.PI * 2);
})();

/**
 * Applies per-vertex colours to the wrapper so it reads as premium wrapping
 * paper: darker at the base, lighter toward the rim, with soft vertical fold
 * shading around the cone. Works in WORLD space.
 * Returns an array of { mesh, material } so wrapping can be recoloured later.
 */
export function paintBouquet(model, opts = {}) {
  const paper = opts.paperColor ? new THREE.Color(opts.paperColor) : PAPER.base;
  const paperRim = opts.paperRimColor ? new THREE.Color(opts.paperRimColor) : PAPER.rim;
  const rng = mulberry(opts.seed ?? 7);
  const out = [];

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const minY = box.min.y;
  const maxY = box.max.y;
  const v = new THREE.Vector3();
  const foldDark = new THREE.Color(0x7d6a58);

  model.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const colors = new Float32Array(pos.count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const t = Math.max(0, Math.min(1, (v.y - minY) / (maxY - minY)));
      color.copy(paper).lerp(paperRim, Math.pow(t, 1.25));
      // vertical fold creases
      const ang = Math.atan2(v.x, v.z);
      let nearest = Infinity;
      for (const f of FOLD_ANGLES) {
        let d = Math.abs(ang - f);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d < nearest) nearest = d;
      }
      const fold = Math.max(0, 1 - nearest / 0.22);
      color.lerp(foldDark, fold * fold * 0.42);
      // mottling
      color.multiplyScalar(0.93 + rng() * 0.12);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: paperTexture(),
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    o.material = mat;
    o.castShadow = true;
    o.receiveShadow = true;
    out.push({ mesh: o, material: mat });
  });
  return out;
}

/**
 * Recolors the wrapping paper — used by the "Choose wrapping" step.
 */
export function recolorWrapping(model, color, rimColor) {
  const c = new THREE.Color(color);
  const rc = new THREE.Color(rimColor ?? color);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const minY = box.min.y;
  const maxY = box.max.y;
  const v = new THREE.Vector3();
  const rng = mulberry(11);
  const foldDark = new THREE.Color(0x7d6a58);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const colors = o.geometry.getAttribute('color');
    if (!colors) return;
    const pos = o.geometry.getAttribute('position');
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const t = Math.max(0, Math.min(1, (v.y - minY) / (maxY - minY)));
      col.copy(c).lerp(rc, Math.pow(t, 1.25));
      const ang = Math.atan2(v.x, v.z);
      let nearest = Infinity;
      for (const f of FOLD_ANGLES) {
        let d = Math.abs(ang - f);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d < nearest) nearest = d;
      }
      const fold = Math.max(0, 1 - nearest / 0.22);
      col.lerp(foldDark, fold * fold * 0.42);
      col.multiplyScalar(0.93 + rng() * 0.12);
      colors.setXYZ(i, col.r, col.g, col.b);
    }
    colors.needsUpdate = true;
  });
}
