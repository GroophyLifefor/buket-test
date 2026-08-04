import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3, Vector3 } from 'three';
import { readFile } from 'fs/promises';

if (!globalThis.self) globalThis.self = globalThis;

process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION:', err && err.stack || err);
});

async function inspect(relPath) {
  const loader = new GLTFLoader();
  const data = await readFile(relPath);
  const gltf = await new Promise((resolve, reject) => {
    try {
      loader.parse(data.buffer, '', resolve, reject);
    } catch (e) {
      console.error('SYNC ERROR:', e && e.stack || e);
      reject(e);
    }
  });
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);

  const box = new Box3().setFromObject(scene);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  console.log(`\n========== ${path} ==========`);
  console.log(`size: x=${size.x.toFixed(3)} y=${size.y.toFixed(3)} z=${size.z.toFixed(3)}`);
  console.log(`center: x=${center.x.toFixed(3)} y=${center.y.toFixed(3)} z=${center.z.toFixed(3)}`);
  console.log(`min: x=${box.min.x.toFixed(3)} y=${box.min.y.toFixed(3)} z=${box.min.z.toFixed(3)}`);
  console.log(`max: x=${box.max.x.toFixed(3)} y=${box.max.y.toFixed(3)} z=${box.max.z.toFixed(3)}`);

  const meshes = [];
  scene.traverse((obj) => {
    if (obj.isMesh) {
      meshes.push(obj);
    }
  });
  console.log(`mesh count: ${meshes.length}`);
  console.log('top-level children:');
  scene.children.forEach((c) => {
    console.log(`  ${c.name || '(unnamed)'} (${c.type}) pos=${c.position.x.toFixed(3)},${c.position.y.toFixed(3)},${c.position.z.toFixed(3)}`);
    c.traverse((o) => {
      if (o.isMesh && o !== c) {
        const b = new Box3().setFromObject(o);
        const s = b.getSize(new Vector3());
        console.log(`    ${o.name || '(unnamed)'} size=${s.x.toFixed(3)},${s.y.toFixed(3)},${s.z.toFixed(3)} pos=${o.position.x.toFixed(3)},${o.position.y.toFixed(3)},${o.position.z.toFixed(3)}`);
      }
    });
  });

  // material summary
  const matNames = new Set();
  scene.traverse((obj) => {
    if (obj.isMesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => matNames.add(m.type + ':' + (m.name || 'unnamed')));
    }
  });
  console.log('materials:');
  [...matNames].forEach((m) => console.log('  ' + m));

  // If the rose has useful child names, print them
  const roseParts = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      roseParts.push(o.name || 'unnamed');
    }
  });
  console.log('mesh names:', roseParts.slice(0, 40).join(', '));
}

for (const p of ['empty-boucket.glb', 'red_rose.glb']) {
  try {
    await inspect(p);
  } catch (e) {
    console.error(p, 'FAILED:', e.message);
  }
}
