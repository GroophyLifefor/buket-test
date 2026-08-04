import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const hud = document.getElementById('hud');
const setHud = (s) => { hud.textContent = s; console.log('[hud]', s.split('\n')[0]); };

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const params = new URLSearchParams(location.search);
const dark = params.get('dark') === '1';
scene.background = new THREE.Color(dark ? 0x232323 : 0xf4f1ec);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 20000);
camera.position.set(0, 90, 260);
camera.lookAt(0, 80, 0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 80, 0);
controls.update();

scene.add(new THREE.HemisphereLight(0xfff4e6, 0xcdd3c4, 1.1));
const key = new THREE.DirectionalLight(0xfff1df, 2.2);
key.position.set(200, 400, 150);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 1;
key.shadow.camera.far = 2000;
key.shadow.camera.left = -300;
key.shadow.camera.right = 300;
key.shadow.camera.top = 400;
key.shadow.camera.bottom = -100;
scene.add(key);

scene.add(new THREE.DirectionalLight(0xe8f0ff, 0.7).position.set(-250, 150, -100));
scene.add(new THREE.DirectionalLight(0xfffdf5, 1.2).position.set(0, 300, -250));

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(700, 64),
  new THREE.MeshStandardMaterial({ color: dark ? 0x3a3a3a : 0xe9e4dc, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const loader = new GLTFLoader();

function loadModel(url, targetHeight) {
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => {
      const holder = new THREE.Group();
      holder.name = url.split('/').pop();
      holder.add(gltf.scene);
      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      const size = box.getSize(new THREE.Vector3());
      const scale = targetHeight / size.y;
      holder.scale.setScalar(scale);
      holder.updateMatrixWorld(true);
      resolve(holder);
    }, undefined, (err) => reject(err));
  });
}

async function main() {
  try {
    const bouquet = await loadModel('/models/empty-boucket.glb', 160);
    const bbox = new THREE.Box3().setFromObject(bouquet);
    const bcenter = bbox.getCenter(new THREE.Vector3());
    bouquet.position.sub(bcenter);
    bouquet.position.y += 0;
    scene.add(bouquet);
    setHud(`bouquet size=${bbox.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(1))}`);

    const rose = await loadModel('/models/red_rose_pbr.glb', 60);
    const rbox = new THREE.Box3().setFromObject(rose);
    rose.position.x = 90;
    rose.position.z = 0;
    rose.position.y = 0;
    rose.position.y -= new THREE.Box3().setFromObject(rose).min.y;
    scene.add(rose);
    setHud(`rose size=${rbox.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(1))}`);
  } catch (e) {
    setHud('ERROR: ' + e.message);
  }
}

main();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}
animate();
