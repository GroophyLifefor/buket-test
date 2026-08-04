import { readFile } from 'fs/promises';

function parseGLB(arrayBuffer) {  const dv = new DataView(arrayBuffer);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('Not a GLB: ' + magic.toString(16));
  const version = dv.getUint32(4, true);
  const totalLen = dv.getUint32(8, true);
  console.log(`GLB version ${version}, total ${totalLen} bytes`);

  let offset = 12;
  let json = null;
  let binChunk = null;
  while (offset < totalLen) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const data = new Uint8Array(arrayBuffer, offset + 8, chunkLen);
    if (chunkType === 0x4e4f534a) {
      json = JSON.parse(new TextDecoder().decode(data));
    } else if (chunkType === 0x004e4942) {
      binChunk = data;
    }
    offset += 8 + chunkLen;
  }
  return { json, binChunk };
}

async function analyze(name) {
  console.log(`\n========== ${name} ==========`);
  const arrayBuffer = (await readFile(name)).buffer;
  const { json, binChunk } = parseGLB(arrayBuffer);

  console.log('asset:', JSON.stringify(json.asset));
  if (json.extensionsUsed) console.log('extensionsUsed:', json.extensionsUsed.join(', '));

  // nodes
  console.log('\nnodes:');
  (json.nodes || []).forEach((n, i) => {
    const t = n.translation ? ` t=[${n.translation.map(v => v.toFixed(3)).join(',')}]` : '';
    const s = n.scale ? ` s=[${n.scale.map(v => v.toFixed(3)).join(',')}]` : '';
    console.log(`  [${i}] ${n.name || '(unnamed)'}${t}${s}${n.mesh !== undefined ? ' mesh=' + n.mesh : ''}`);
  });

  // scenes
  console.log('\nscenes:', json.scenes ? json.scenes.map(s => s.name + ' roots:' + (s.nodes||[]).join(',')).join(' | ') : 'none');

  // meshes + primitives
  console.log('\nmeshes:');
  (json.meshes || []).forEach((m, i) => {
    console.log(`  [${i}] ${m.name || '(unnamed)'}`);
    (m.primitives || []).forEach((p, pi) => {
      const attrs = Object.entries(p.attributes || {}).map(([k, v]) => `${k}->${v}`).join(', ');
      console.log(`     prim ${pi}: mode=${p.mode} attrs: ${attrs} mat=${p.material}`);
    });
  });

  // materials
  console.log('\nmaterials:');
  (json.materials || []).forEach((m, i) => {
    const base = m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorFactor
      ? ' baseColor=' + JSON.stringify(m.pbrMetallicRoughness.baseColorFactor) : '';
    console.log(`  [${i}] ${m.name || '(unnamed)'} type=${m.extensions && m.extensions.KHR_materials_pbrSpecularGlossiness ? 'specGloss' : 'metRough'}${base}`);
  });

  // textures / images
  console.log('\nimages:', (json.images || []).length, 'textures:', (json.textures || []).length);
  (json.images || []).forEach((im, i) => {
    console.log(`  img[${i}] ${im.uri || ('bufferView=' + im.bufferView + ' mime=' + im.mimeType)}`);
  });

  // accessors — print bounding info for POSITION accessors
  console.log('\naccessors (position):');
  (json.accessors || []).forEach((a, i) => {
    if (a.type === 'VEC3' && a.count > 500 && a.min) {
      console.log(`  [${i}] min=[${a.min.map(v => v.toFixed(2)).join(',')}] max=[${a.max.map(v => v.toFixed(2)).join(',')}]`);
    }
  });

  // compute exact bounds from position data
  console.log('\ncomputed bounds per mesh primitive:');
  (json.meshes || []).forEach((m, mi) => {
    (m.primitives || []).forEach((p, pi) => {
      const posAttr = json.accessors[p.attributes.POSITION];
      if (!posAttr) return;
      const bv = json.bufferViews[posAttr.bufferView];
      const start = (bv.byteOffset || 0) + (posAttr.byteOffset || 0);
      const stride = posAttr.byteStride || 12;
      const view = new Float32Array(binChunk.buffer, binChunk.byteOffset + start, posAttr.count * 3);
      let min = [Infinity, Infinity, Infinity];
      let max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < posAttr.count * 3; i++) {
        const c = view[i];
        const axis = i % 3;
        if (c < min[axis]) min[axis] = c;
        if (c > max[axis]) max[axis] = c;
      }
      const size = max.map((v, i) => (v - min[i]).toFixed(3));
      console.log(`  mesh[${mi}] prim[${pi}] count=${posAttr.count} size=[${size.join(',')}] min=[${min.map(v=>v.toFixed(3)).join(',')}]`);
    });
  });
}

analyze('empty-boucket.glb');
analyze('red_rose.glb');
