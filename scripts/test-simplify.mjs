import { readFileSync } from 'fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

globalThis.self = globalThis;

const buf = readFileSync('public/models/empty-boucket.glb');
const gltf = await new Promise((resolve, reject) => {
  new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', resolve, reject);
});
const mesh = (() => { let m; gltf.scene.traverse((o) => { if (o.isMesh && !m) m = o; }); return m; })();

console.log('original tris:', mesh.geometry.getAttribute('position').count / 3, 'indexed:', !!mesh.geometry.index);

const merged = mergeVertices(mesh.geometry, 0.001);
console.log('after mergeVertices:', merged.getAttribute('position').count, 'verts,', merged.index.count / 3, 'tris');

const nonIndexed = merged.toNonIndexed();
const sm = new SimplifyModifier();
const t0 = performance.now();
try {
  const targetVerts = nonIndexed.getAttribute('position').count * 0.4; // remove 60%
  const out = sm.modify(nonIndexed, Math.floor(targetVerts));
  console.log('after simplify:', out.getAttribute('position').count / 3, 'tris in', Math.round((performance.now() - t0) / 1000), 's');
} catch (e) {
  console.log('simplify error:', e.message);
}
