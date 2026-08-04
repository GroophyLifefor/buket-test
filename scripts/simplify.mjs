import { readFileSync, writeFileSync, existsSync } from 'fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';

globalThis.self = globalThis;
globalThis.URL = globalThis.URL || { createObjectURL: () => '', revokeObjectURL: () => {} };

async function loadGLB(path) {
  const buf = readFileSync(path);
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', (gltf) => resolve(gltf), reject);
  });
}

function simplifyMesh(mesh, targetTris) {
  let geo = mesh.geometry;
  // SimplifyModifier needs non-indexed geometry
  if (geo.index) geo = geo.toNonIndexed();
  const triCount = geo.getAttribute('position').count / 3;
  if (triCount <= targetTris) return mesh;
  const vertices = geo.getAttribute('position').count;
  // removing one vertex removes roughly two triangles
  const toRemove = vertices - Math.ceil(targetTris * 2);
  const t0 = performance.now();
  const sm = new SimplifyModifier();
  const out = sm.modify(geo, Math.max(1, Math.floor(toRemove)));
  console.log(`  simplify ${mesh.name}: ${triCount} -> ${out.getAttribute('position').count / 3} tris (${Math.round((performance.now() - t0) / 1000)}s)`);
  mesh.geometry = out;
  return mesh;
}

function exportGLB(scene, outPath) {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        // result is ArrayBuffer for binary:true
        writeFileSync(outPath, Buffer.from(result));
        console.log('wrote', outPath, Buffer.byteLength(result), 'bytes');
        resolve();
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

async function main() {
  console.log('== empty-boucket.glb (wrapper) ==');
  const wrapper = await loadGLB('public/models/empty-boucket.glb');
  const wrapperScene = wrapper.scene;
  const meshes = [];
  wrapperScene.traverse((o) => o.isMesh && meshes.push(o));
  // budget: ~26k tris across all meshes
  const total = meshes.reduce((a, m) => a + m.geometry.getAttribute('position').count / 3, 0);
  for (const m of meshes) {
    const tris = m.geometry.getAttribute('position').count / 3;
    simplifyMesh(m, Math.max(2000, Math.round(tris / total * 26000)));
  }
  // export only wrapper scene
  await exportGLB(wrapperScene, 'public/models/empty-boucket-lite.glb');

  console.log('== red_rose_pbr.glb ==');
  const rose = await loadGLB('public/models/red_rose_pbr.glb');
  const roseMeshes = [];
  rose.scene.traverse((o) => o.isMesh && roseMeshes.push(o));
  for (const m of roseMeshes) {
    const tris = m.geometry.getAttribute('position').count / 3;
    simplifyMesh(m, Math.max(1500, Math.round(tris / 215000 * 24000)));
  }
  await exportGLB(rose.scene, 'public/models/red_rose_pbr_lite.glb');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
