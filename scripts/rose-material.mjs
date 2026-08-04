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

const arrayBuffer = (await readFile('red_rose.glb')).buffer;
const { json, binChunk } = parseGLB(arrayBuffer);

console.log('=== materials ===');
console.log(JSON.stringify(json.materials, null, 2));

console.log('\n=== images ===');
json.images.forEach((im, i) => {
  const bv = json.bufferViews[im.bufferView];
  console.log(`img[${i}] mime=${im.mimeType} byteLength=${bv.byteLength} offset=${bv.byteOffset} stride=${bv.byteStride||0}`);
});

console.log('\n=== samplers ===');
console.log(JSON.stringify(json.samplers, null, 2));

console.log('\n=== textures ===');
json.textures.forEach((t, i) => {
  console.log(`tex[${i}] source=${t.source} sampler=${t.sampler}`);
});

console.log('\n=== bufferViews with image usage ===');
json.bufferViews.forEach((bv, i) => {
  if (bv.byteLength > 0 && !json.meshes.some(m => m.primitives.some(p => Object.values(p.attributes).includes(i)))) {
    console.log(`bv[${i}] offset=${bv.byteOffset} len=${bv.byteLength}`);
  }
});
