import { readFile } from 'fs/promises';

function parseGLB(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const totalLen = dv.getUint32(8, true);
  let offset = 12;
  let json = null, binChunk = null;
  while (offset < totalLen) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const data = new Uint8Array(arrayBuffer, offset + 8, chunkLen);
    if (chunkType === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data));
    else if (chunkType === 0x004e4942) binChunk = data;
    offset += 8 + chunkLen;
  }
  return { json, binChunk };
}

async function main() {
  const name = process.argv[2] || 'public/models/empty-boucket.glb';
  const arrayBuffer = (await readFile(name)).buffer;
  const { json, binChunk } = parseGLB(arrayBuffer);

  // Apply node transforms (handle node.matrix too)
  const nodes = json.nodes || [];
  const mats = new Array(nodes.length).fill(null);
  function getM(i) {
    if (mats[i]) return mats[i];
    const n = nodes[i];
    let local;
    if (n.matrix) {
      local = n.matrix.slice();
    } else {
      const t = n.translation || [0, 0, 0];
      const q = n.rotation || [0, 0, 0, 1];
      const s = n.scale || [1, 1, 1];
      local = compose(t, q, s);
    }
    let parent = -1;
    for (let j = 0; j < nodes.length; j++) {
      if (nodes[j].children && nodes[j].children.includes(i)) { parent = j; break; }
    }
    const m = parent >= 0 ? mul(getM(parent), local) : local;
    mats[i] = m;
    return m;
  }

  // Collect vertices in world space
  let verts = [];
  nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    const mesh = json.meshes[n.mesh];
    mesh.primitives.forEach((p) => {
      const pa = json.accessors[p.attributes.POSITION];
      const bv = json.bufferViews[pa.bufferView];
      const start = (bv.byteOffset || 0) + (pa.byteOffset || 0);
      const view = new Float32Array(binChunk.buffer, binChunk.byteOffset + start, pa.count * 3);
      const m = getM(i);
      for (let k = 0; k < pa.count; k++) {
        verts.push(tf(m, [view[k*3], view[k*3+1], view[k*3+2]]));
      }
    });
  });

  let minY = Infinity, maxY = -Infinity;
  for (const v of verts) {
    if (v[1] < minY) minY = v[1];
    if (v[1] > maxY) maxY = v[1];
  }
  const bands = 40;
  const bh = (maxY - minY) / bands;
  console.log(`model: y ${minY.toFixed(2)} .. ${maxY.toFixed(2)}, ${verts.length} verts`);
  console.log('height band : maxRadius(radial) | meanRadius | verts');
  for (let b = 0; b < bands; b++) {
    const y0 = minY + b * bh, y1 = y0 + bh;
    let maxR = 0, sumR = 0, n = 0;
    for (const v of verts) {
      if (v[1] >= y0 && v[1] < y1) {
        const r = Math.hypot(v[0], v[2]);
        if (r > maxR) maxR = r;
        sumR += r; n++;
      }
    }
    if (!n) continue;
    const bar = '#'.repeat(Math.max(1, Math.round(maxR / 60 * 40)));
    console.log(`  ${y0.toFixed(1).padStart(6)} | ${maxR.toFixed(1).padStart(6)} | ${(sumR/n).toFixed(1).padStart(6)} | ${String(n).padStart(7)} ${bar}`);
  }
}

function tf(m, p) {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3]*x + m[7]*y + m[11]*z + m[15];
  const iw = 1 / w;
  return [ (m[0]*x+m[4]*y+m[8]*z+m[12])*iw, (m[1]*x+m[5]*y+m[9]*z+m[13])*iw, (m[2]*x+m[6]*y+m[10]*z+m[14])*iw ];
}

function mul(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k];
    out[c*4+r] = s;
  }
  return out;
}

function compose(t, q, s) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const x2 = x+x, y2 = y+y, z2 = z+z;
  const xx = x*x2, xy = x*y2, xz = x*z2, yy = y*y2, yz = y*z2, zz = z*z2;
  const wx = w*x2, wy = w*y2, wz = w*z2;
  return [
    (1-(yy+zz))*s[0], (xy+wz)*s[0], (xz-wy)*s[0], 0,
    (xy-wz)*s[1], (1-(xx+zz))*s[1], (yz+wx)*s[1], 0,
    (xz+wy)*s[2], (yz-wx)*s[2], (1-(xx+yy))*s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

main();
