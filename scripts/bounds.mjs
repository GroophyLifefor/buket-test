import { readFile } from 'fs/promises';

function parseGLB(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('Not a GLB');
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

function quatToEuler(q) {
  // q = [x,y,z,w]
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const t0 = 2 * (w * x + y * z);
  const t1 = 1 - 2 * (x * x + y * y);
  const rx = Math.atan2(t0, t1);
  let t2 = 2 * (w * y - z * x);
  t2 = Math.max(-1, Math.min(1, t2));
  const ry = Math.asin(t2);
  const t3 = 2 * (w * z + x * y);
  const t4 = 1 - 2 * (y * y + z * z);
  const rz = Math.atan2(t3, t4);
  return [rx, ry, rz].map(v => (v * 180 / Math.PI).toFixed(1));
}

// Multiply quaternion by vector
function qv(q, v) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const vx = v[0], vy = v[1], vz = v[2];
  const ix = w * vx + y * vz - z * vy;
  const iy = w * vy + z * vx - x * vz;
  const iz = w * vz + x * vy - y * vx;
  const iw = -x * vx - y * vy - z * vz;
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}

function mat4FromTRS(t, r, s) {
  // compose matrix; return as array of 16, column-major
  const x = r[0], y = r[1], z = r[2], w = r[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const sx = s[0], sy = s[1], sz = s[2];
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    t[0], t[1], t[2], 1,
  ];
}

function mulM4(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  const invW = 1 / w;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) * invW,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) * invW,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) * invW,
  ];
}

async function analyze(name) {
  console.log(`\n========== ${name} ==========`);
  const arrayBuffer = (await readFile(name)).buffer;
  const { json, binChunk } = parseGLB(arrayBuffer);

  // Print nodes with full transforms
  console.log('nodes:');
  (json.nodes || []).forEach((n, i) => {
    const t = n.translation ? ` t=[${n.translation.map(v => v.toFixed(3)).join(',')}]` : '';
    const r = n.rotation ? ` r=${quatToEuler(n.rotation)} (deg)` : '';
    const s = n.scale ? ` s=[${n.scale.map(v => v.toFixed(3)).join(',')}]` : '';
    console.log(`  [${i}] ${n.name || '(unnamed)'}${t}${r}${s}${n.mesh !== undefined ? ' mesh=' + n.mesh : ''}${n.children ? ' children=[' + n.children.join(',') + ']' : ''}`);
  });

  // Compute world transform for each node and world bounds for meshes
  const worldMats = new Array((json.nodes || []).length).fill(null);
  function getWorld(i) {
    if (worldMats[i]) return worldMats[i];
    const n = json.nodes[i];
    const local = mat4FromTRS(
      n.translation || [0, 0, 0],
      n.rotation || [0, 0, 0, 1],
      n.scale || [1, 1, 1]
    );
    // find parent by scanning
    let parent = -1;
    for (let j = 0; j < json.nodes.length; j++) {
      const c = json.nodes[j].children;
      if (c && c.includes(i)) { parent = j; break; }
    }
    const m = parent >= 0 ? mulM4(getWorld(parent), local) : local;
    worldMats[i] = m;
    return m;
  }

  console.log('\nmesh world bounds:');
  (json.nodes || []).forEach((n, i) => {
    if (n.mesh === undefined) return;
    const m = getWorld(i);
    const mesh = json.meshes[n.mesh];
    mesh.primitives.forEach((p) => {
      const posAttr = json.accessors[p.attributes.POSITION];
      const bv = json.bufferViews[posAttr.bufferView];
      const start = (bv.byteOffset || 0) + (posAttr.byteOffset || 0);
      const view = new Float32Array(binChunk.buffer, binChunk.byteOffset + start, posAttr.count * 3);
      let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i2 = 0; i2 < posAttr.count; i2++) {
        const p3 = transformPoint(m, [view[i2*3], view[i2*3+1], view[i2*3+2]]);
        for (let a = 0; a < 3; a++) {
          if (p3[a] < min[a]) min[a] = p3[a];
          if (p3[a] > max[a]) max[a] = p3[a];
        }
      }
      const size = max.map((v, k) => (v - min[k]).toFixed(3));
      console.log(`  node[${i}] "${n.name}" size=[${size.join(',')}] center=[${min.map((v,k)=>((v+max[k])/2).toFixed(3)).join(',')}]`);
    });
  });
}

analyze('empty-boucket.glb');
analyze('red_rose.glb');
