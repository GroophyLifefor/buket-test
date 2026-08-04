import { readFile, writeFile } from 'fs/promises';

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

function buildGLB(json, binChunk) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  // pad to 4 bytes
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const binPad = binChunk ? (4 - (binChunk.byteLength % 4)) % 4 : 0;
  const total = 12 + 8 + jsonBytes.length + jsonPad + (binChunk ? 8 + binChunk.byteLength + binPad : 0);
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  let o = 12;
  dv.setUint32(o, jsonBytes.length + jsonPad, true);
  dv.setUint32(o + 4, 0x4e4f534a, true);
  new Uint8Array(buf, o + 8, jsonBytes.length).set(jsonBytes);
  o += 8 + jsonBytes.length + jsonPad;
  if (binChunk) {
    dv.setUint32(o, binChunk.byteLength + binPad, true);
    dv.setUint32(o + 4, 0x004e4942, true);
    new Uint8Array(buf, o + 8, binChunk.byteLength).set(binChunk);
  }
  return Buffer.from(buf);
}

const src = process.argv[2];
const out = process.argv[3];
const roughness = Number(process.argv[4] || 0.55);

const arrayBuffer = (await readFile(src)).buffer;
const { json, binChunk } = parseGLB(arrayBuffer);

if (!json.materials) throw new Error('no materials');
json.materials.forEach((m) => {
  const sg = m.extensions && m.extensions.KHR_materials_pbrSpecularGlossiness;
  if (!sg) return;
  // Convert to metallic-roughness
  const baseColor = sg.diffuseFactor || [1, 1, 1, 1];
  m.pbrMetallicRoughness = {
    baseColorFactor: baseColor,
    metallicFactor: 0,
    roughnessFactor: 0.1 + (1 - (sg.glossinessFactor ?? 0.5)) * 0.9,
  };
  if (sg.diffuseTexture) {
    m.pbrMetallicRoughness.baseColorTexture = { index: sg.diffuseTexture.index };
  }
  delete m.extensions.KHR_materials_pbrSpecularGlossiness;
  if (m.extensions && Object.keys(m.extensions).length === 0) delete m.extensions;
});

json.extensionsUsed = (json.extensionsUsed || []).filter((e) => e !== 'KHR_materials_pbrSpecularGlossiness');
if (json.extensionsRequired) {
  json.extensionsRequired = json.extensionsRequired.filter((e) => e !== 'KHR_materials_pbrSpecularGlossiness');
}

const result = buildGLB(json, binChunk);
await writeFile(out, result);
console.log('wrote', out, result.length, 'bytes; roughness override arg was', roughness);
