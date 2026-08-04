import * as THREE from 'three';
import { createRendererView, createScene, createCamera, loadGLB, BOUQUET_HEIGHT, NECK_Y } from './scene.js';
import { paintBouquet } from './bouquet-material.js';
import { computeLayout, applyTarget } from './composition.js';

export const FLOWER_DEFS = [
  { id: 'rose-red', name: 'Mme Aurore', kind: 'Rose', color: 'Crimson', price: 4.5, tint: 0xffffff, emoji: null },
  { id: 'rose-blush', name: 'Opaline', kind: 'Rose', color: 'Blush', price: 5.5, tint: 0xffb7a5, emoji: null },
  { id: 'rose-burgundy', name: 'Velvet Noir', kind: 'Rose', color: 'Bordeaux', price: 6.5, tint: 0x8f1d2c, emoji: null },
  { id: 'rose-cream', name: 'Alba', kind: 'Rose', color: 'Ivory', price: 6.0, tint: 0xffe2cf, emoji: null },
];

const EASE_OUT_BACK = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export class BouquetApp {
  constructor(container, previewEl) {
    this.container = container;
    this.previewEl = previewEl;
    this.renderer = createRendererView(container);
    this.scene = createScene(this.renderer);
    this.camera = createCamera(container.clientWidth / container.clientHeight);
    this.bouquetGroup = new THREE.Group();
    this.scene.add(this.bouquetGroup);

    this.roseTemplate = null;
    this.holders = [];
    this.counts = {};
    this.animIn = new Map(); // holder -> 0..1
    this.animOut = new Map(); // holder -> 1..0
    this.onChange = null;
    this.thumbRenderer = null;
    this.thumbScene = null;
    this.thumbCamera = null;

    // view state
    this.idle = true;
    this.viewYaw = 0;
    this.viewTilt = 0;
    this.camZ = 366;
    this.dragging = false;

    this._bindInteractions();
    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(container);
    this._animate();
  }

  async loadModels() {
    const [bouquetGltf, roseGltf] = await Promise.all([
      loadGLB('/models/empty-boucket.glb'),
      loadGLB('/models/red_rose_pbr.glb'),
    ]);
    this._setupBouquet(bouquetGltf.scene);
    this._setupRoseTemplate(roseGltf.scene);
  }

  _setupBouquet(model) {
    model.scale.setScalar(BOUQUET_HEIGHT / 182);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.sub(c);
    model.position.y += (box.max.y - box.min.y) / 2; // bottom at y = 0
    this.paint = paintBouquet(model, { seed: 7 });
    this.bouquetGroup.add(model);
    this.bouquetModel = model;

    // Ribbon band tied around the paper neck
    const neckR = this._coneRadiusAt(NECK_Y);
    const ribbon = new THREE.Mesh(
      new THREE.TorusGeometry(neckR + 0.9, 1.7, 14, 72),
      new THREE.MeshStandardMaterial({ color: 0xd8c9b0, roughness: 0.62, metalness: 0.0 })
    );
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = NECK_Y;
    ribbon.castShadow = true;
    this.bouquetGroup.add(ribbon);
    this.ribbonMesh = ribbon;
  }

  // Largest cone radius at a given world height (used to seat the ribbon).
  _coneRadiusAt(y) {
    let r = 1;
    const v = new THREE.Vector3();
    this.bouquetModel.updateMatrixWorld(true);
    this.bouquetModel.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.getAttribute('position');
      if (!pos) return;
      for (let i = 0; i < pos.count; i += 4) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (Math.abs(v.y - y) < 4) {
          const rr = Math.hypot(v.x, v.z);
          if (rr > r) r = rr;
        }
      }
    });
    return r;
  }

  setRibbon(color) {
    if (!this.ribbonMesh) return;
    this.ribbonMesh.material.color.set(color);
  }

  _setupRoseTemplate(gltfScene) {
    const holder = new THREE.Group();
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltfScene);
    const size = box.getSize(new THREE.Vector3());
    const scale = 62 / size.y;
    const b2 = new THREE.Box3();
    gltfScene.updateWorldMatrix(true, true);
    b2.setFromObject(gltfScene);
    const c2 = b2.getCenter(new THREE.Vector3());
    // Wrap so origin = stem bottom, centred on the stem axis
    const root = new THREE.Group();
    const inner = new THREE.Group();
    inner.position.set(-c2.x, -b2.min.y, -c2.z);
    inner.add(gltfScene);
    root.add(inner);
    root.scale.setScalar(scale);
    this.roseTemplate = root;

    // Build one shared material template per variant. Holders clone these
    // templates (clone shares geometry + material references) so adding many
    // stems stays cheap — only node graphs are duplicated, not GPU resources.
    this._variantTemplates = {};
    for (const def of FLOWER_DEFS) {
      const tpl = root.clone(true);
      const swaps = [];
      gltfScene.traverse((o) => {
        if (!o.isMesh) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const clone = m.clone();
        clone.color.setHex(def.tint);
        clone.color.convertSRGBToLinear();
        swaps.push({ from: m, to: clone });
      });
      tpl.traverse((o) => {
        if (o.isMesh) {
          for (const s of swaps) {
            if (o.material === s.from || (Array.isArray(o.material) && o.material.includes(s.from))) {
              o.material = s.to;
            }
          }
        }
      });
      this._variantTemplates[def.id] = tpl;
    }
  }

  _cloneRose(variantId) {
    const tpl = this._variantTemplates[variantId] || this._variantTemplates[FLOWER_DEFS[0].id];
    const holder = new THREE.Group();
    holder.add(tpl.clone(true));
    holder.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return holder;
  }

  setFlowerCounts(counts) {
    this.counts = { ...counts };
    const total = Object.values(this.counts).reduce((a, b) => a + b, 0);
    const layout = computeLayout(total, 3);

    // reconcile holders
    while (this.holders.length < total) {
      const variant = this._variantForIndex(this.holders.length);
      const holder = this._cloneRose(variant);
      const t = layout[this.holders.length];
      const anchor = 0.78 * 62;
      const dir = t.dir;
      holder.userData = {
        variant,
        baseY: t.bloom.y - dir.y * anchor,
        scale: t.scale,
      };
      // start hidden at the grip
      holder.position.set(0, 40, 0);
      holder.quaternion.copy(t.quaternion || this._defaultQuat(t));
      holder.scale.setScalar(0.001);
      holder.visible = false;
      this.bouquetGroup.add(holder);
      this.holders.push(holder);
      this.animIn.set(holder, 0);
      this.animOut.delete(holder);
    }
    while (this.holders.length > total) {
      const holder = this.holders.pop();
      this.animOut.set(holder, 1);
      this.animIn.delete(holder);
    }

    // update targets for all remaining holders
    for (let i = 0; i < this.holders.length; i++) {
      const holder = this.holders[i];
      const t = layout[i];
      holder.userData.target = {
        pos: new THREE.Vector3(t.bloom.x - t.dir.x * 0.78 * 62, t.bloom.y - t.dir.y * 0.78 * 62, t.bloom.z - t.dir.z * 0.78 * 62),
        quat: this._dirQuat(t.dir, t.roll),
        scale: t.scale,
        bloom: t.bloom.clone(),
      };
    }
    if (this.onChange) this.onChange(total);
  }

  _variantForIndex(i) {
    // distribute variants deterministically across positions
    const keys = Object.keys(this.counts).filter((k) => this.counts[k] > 0);
    if (!keys.length) return FLOWER_DEFS[0].id;
    const flat = [];
    for (const k of keys) {
      for (let j = 0; j < this.counts[k]; j++) flat.push(k);
    }
    return flat[i % flat.length];
  }

  _defaultQuat(t) {
    return this._dirQuat(t.dir, t.roll);
  }

  _dirQuat(dir, roll) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll);
    return q.multiply(qr);
  }

  /**
   * Debug helper: instantly place every holder at its computed target.
   * Used by automated screenshot tooling (deterministic layout on slow renders).
   */
  __snap() {
    for (const holder of this.holders) {
      const t = holder.userData.target;
      if (!t) continue;
      holder.position.copy(t.pos);
      holder.quaternion.copy(t.quat);
      holder.scale.setScalar(t.scale);
      holder.visible = true;
      this.animIn.delete(holder);
      this.animOut.delete(holder);
    }
  }

  _bindInteractions() {
    const el = this.renderer.domElement;
    let down = false;
    let lastX = 0;
    let lastY = 0;

    el.addEventListener('pointerdown', (e) => {
      down = true;
      this.idle = false;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.viewYaw += dx * 0.0052;
      this.viewTilt = THREE.MathUtils.clamp(this.viewTilt + dy * 0.0028, -0.28, 0.3);
    });
    const up = () => {
      if (down) {
        down = false;
        this.idle = true;
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.camZ = THREE.MathUtils.clamp(this.camZ + e.deltaY * 0.12, 280, 480);
    }, { passive: false });

    // two-finger pinch zoom on touch
    let pinch = null;
    el.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinch) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        this.camZ = THREE.MathUtils.clamp(this.camZ + (pinch - d) * 0.35, 280, 480);
        pinch = d;
      }
    }, { passive: true });
    el.addEventListener('touchend', () => { pinch = null; }, { passive: true });
  }

  zoom(delta) {
    this.camZ = THREE.MathUtils.clamp(this.camZ + delta, 280, 480);
  }

  resetView() {
    const t0 = { yaw: this.viewYaw, tilt: this.viewTilt, z: this.camZ };
    const t1 = { yaw: 0, tilt: 0, z: 366 };
    const dur = 700;
    const start = performance.now();
    const step = () => {
      const p = Math.min(1, (performance.now() - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      this.viewYaw = t0.yaw + (t1.yaw - t0.yaw) * e;
      this.viewTilt = t0.tilt + (t1.tilt - t0.tilt) * e;
      this.camZ = t0.z + (t1.z - t0.z) * e;
      if (p < 1) requestAnimationFrame(step);
    };
    step();
  }

  _resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /**
   * Renders a product-photo thumbnail of a rose variant using the real 3D model.
   * Returns a promise resolving to a data URL.
   */
  renderThumbnail(variantId, size = 320) {
    return new Promise((resolve) => {
      if (!this.roseTemplate) return resolve(null);
      if (!this.thumbRenderer) {
        this.thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        this.thumbRenderer.setPixelRatio(1.5);
        this.thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.thumbRenderer.toneMappingExposure = 1.0;
        this.thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
        this.thumbScene = new THREE.Scene();
        this.thumbScene.background = new THREE.Color(0xf4f0e8);
        this.thumbScene.add(new THREE.HemisphereLight(0xfff3e4, 0xcfc9bb, 1.0));
        const k = new THREE.DirectionalLight(0xfff1de, 2.4);
        k.position.set(1.5, 2.5, 1.8);
        this.thumbScene.add(k);
        const f = new THREE.DirectionalLight(0xe9f0ff, 0.7);
        f.position.set(-2, 0.8, -1);
        this.thumbScene.add(f);
        this.thumbCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
      }
      const rose = (this._variantTemplates[variantId] || this._variantTemplates[FLOWER_DEFS[0].id]).clone(true);
      this.thumbScene.add(rose);
      const box = new THREE.Box3().setFromObject(rose);
      const sizeV = box.getSize(new THREE.Vector3());
      const r = sizeV.length();
      this.thumbCamera.position.set(r * 0.9, r * 0.75, r * 1.1);
      this.thumbCamera.near = r * 0.1;
      this.thumbCamera.far = r * 20;
      this.thumbCamera.updateProjectionMatrix();
      this.thumbCamera.lookAt(0, sizeV.y * 0.42, 0);
      this.thumbRenderer.setSize(size, Math.round(size * 0.85));
      this.thumbRenderer.render(this.thumbScene, this.thumbCamera);
      this.thumbScene.remove(rose);
      resolve(this.thumbRenderer.domElement.toDataURL('image/jpeg', 0.82));
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const time = performance.now() / 1000;

    // Idle drift
    if (this.idle) {
      this.bouquetGroup.rotation.y = Math.sin(time * 0.22) * 0.035 + this.viewYaw;
      this.bouquetGroup.rotation.x = Math.sin(time * 0.14) * 0.008 + this.viewTilt;
    } else {
      this.bouquetGroup.rotation.y = this.viewYaw;
      this.bouquetGroup.rotation.x = this.viewTilt;
    }

    // Animate holders toward targets
    const k = Math.min(1, 1 - Math.exp(-6.5 / 60));
    for (const holder of this.holders) {
      const t = holder.userData.target;
      if (!t) continue;
      if (this.animIn.has(holder)) {
        let p = this.animIn.get(holder);
        p = Math.min(1, p + 1.2 / 60);
        this.animIn.set(holder, p);
        const ease = EASE_OUT_BACK(p);
        holder.visible = true;
        holder.position.lerp(t.pos, k);
        holder.quaternion.slerp(t.quat, k * 0.85);
        holder.scale.setScalar(t.scale * Math.max(0.001, ease));
      } else {
        holder.position.lerp(t.pos, k);
        holder.quaternion.slerp(t.quat, k * 0.85);
        holder.scale.setScalar(THREE.MathUtils.lerp(holder.scale.x, t.scale, k));
      }
    }
    for (const [holder, p] of this.animOut) {
      const np = p - 1.4 / 60;
      if (np <= 0) {
        this.bouquetGroup.remove(holder);
        this.animOut.delete(holder);
      } else {
        this.animOut.set(holder, np);
        holder.scale.setScalar(holder.scale.x * (1 - 0.12));
        holder.position.y -= 1.6;
      }
    }

    // camera
    this.camera.position.z = this.camZ;
    this.camera.position.y = 128 + (366 - this.camZ) * -0.12;
    this.camera.lookAt(0, 118, 0);

    this.renderer.render(this.scene, this.camera);
  }
}
