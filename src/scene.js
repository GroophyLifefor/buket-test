import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const BOUQUET_HEIGHT = 160;
export const ROSE_HEIGHT = 62;
export const GRIP_Y = 62; // world y where stems gather inside the wrapper
export const NECK_Y = 47; // wrapper grip height
export const BLOOM_TOP = 216;
export const BLOOM_BOTTOM = 170;
export const BLOOM_MAX_R = 52;

export function createRendererView(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}

export function createScene(renderer) {
  const scene = new THREE.Scene();

  // Soft vertical gradient background (editorial studio backdrop)
  const bg = document.createElement('canvas');
  bg.width = 4;
  bg.height = 256;
  const bctx = bg.getContext('2d');
  const grad = bctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#efeae2');
  grad.addColorStop(0.55, '#e9e3d9');
  grad.addColorStop(1, '#ddd5c8');
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, 4, 256);
  const bgTex = new THREE.CanvasTexture(bg);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;

  // Studio lighting
  const hemi = new THREE.HemisphereLight(0xfff6ea, 0xcfc9bb, 0.9);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff3e2, 3.0);
  key.position.set(180, 320, 160);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 900;
  key.shadow.camera.left = -140;
  key.shadow.camera.right = 140;
  key.shadow.camera.top = 260;
  key.shadow.camera.bottom = -40;
  key.shadow.bias = -0.0005;
  key.shadow.radius = 6;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xdfe9f2, 1.0);
  fill.position.set(-260, 120, -140);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xfffdf4, 1.6);
  rim.position.set(0, 260, -260);
  scene.add(rim);

  // Soft ground disc with radial fade
  const gc = document.createElement('canvas');
  gc.width = 512;
  gc.height = 512;
  const gctx = gc.getContext('2d');
  const rg = gctx.createRadialGradient(256, 256, 40, 256, 256, 256);
  rg.addColorStop(0, 'rgba(224,217,206,1)');
  rg.addColorStop(0.72, 'rgba(224,217,206,0.9)');
  rg.addColorStop(1, 'rgba(224,217,206,0)');
  gctx.fillStyle = rg;
  gctx.fillRect(0, 0, 512, 512);
  const groundTex = new THREE.CanvasTexture(gc);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(320, 64),
    new THREE.MeshStandardMaterial({ map: groundTex, transparent: true, roughness: 0.95, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle reflection environment for petals/greenery sheen
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  return scene;
}

export function createCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 4000);
  camera.position.set(0, 128, 366);
  camera.lookAt(0, 118, 0);
  return camera;
}

export function loadGLB(url) {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(url, resolve, undefined, reject);
  });
}
