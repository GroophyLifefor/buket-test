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
  const name = 'empty-boucket.glb';
  const arrayBuffer = (await readFile(name)).buffer;
  const { json, binChunk } = parseGLB(arrayBuffer);

  const meshes = json.meshes;
  let allVerts = [];
  meshes.forEach((m, mi) => {
    m.primitives.forEach((p) => {
      const posAttr = json.accessors[p.attributes.POSITION];
      const bv = json.bufferViews[posAttr.bufferView];
      const start = (bv.byteOffset || 0) + (posAttr.byteOffset || 0);
      const view = new Float32Array(binChunk.buffer, binChunk.byteOffset + start, posAttr.count * 3);
      for (let i = 0; i < posAttr.count * 3; i += 3) {
        allVerts.push([view[i], view[i+1], view[i+2], mi]);
      }
    });
  });

  let minZ = Infinity, maxZ = -Infinity;
  for (const v of allVerts) {
    if (v[2] < minZ) minZ = v[2];
    if (v[2] > maxZ) maxZ = v[2];
  }
  const slices = 24;
  const dz = (maxZ - minZ) / slices;
  console.log('bouquet long axis (z):', minZ.toFixed(2), '→', maxZ.toFixed(2));
  console.log('\nslice | z range         | verts     | x-extent | y-extent');
  for (let s = 0; s < slices; s++) {
    const z0 = minZ + s * dz;
    const z1 = z0 + dz;
    const inSlice = allVerts.filter(v => v[2] >= z0 && v[2] < z1);
    if (!inSlice.length) continue;
    const xs = inSlice.map(v => v[0]);
    const ys = inSlice.map(v => v[1]);
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (const v of inSlice) {
      if (v[0] < xMin) xMin = v[0];
      if (v[0] > xMax) xMax = v[0];
      if (v[1] < yMin) yMin = v[1];
      if (v[1] > yMax) yMax = v[1];
    }
    const xe = (xMax - xMin).toFixed(1);
    const ye = (yMax - yMin).toFixed(1);
    console.log(`${String(s).padStart(2)} | ${z0.toFixed(1)}–${z1.toFixed(1)} | ${String(inSlice.length).padStart(8)} | ${xe.padStart(8)} | ${ye.padStart(8)}`);
  }
}

main();
