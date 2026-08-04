import * as THREE from 'three';
import {
  ROSE_HEIGHT,
  GRIP_Y,
  BLOOM_TOP,
  BLOOM_BOTTOM,
  BLOOM_MAX_R,
} from './scene.js';

const UP = new THREE.Vector3(0, 1, 0);
const GOLDEN = 2.399963229728653; // golden angle in radians

export const BLOOM_ANCHOR = 0.78; // fraction of rose height where the bloom centre sits

// Deterministic jitter so re-layout is stable between frames
function mulberry(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Florist spiral / dome composition.
 * Returns an array of layout targets for `count` roses:
 *   { index, bloom: Vector3, dir: Vector3, roll: number, scale: number }
 * where `dir` is the stem direction (from base to bloom), `bloom` is where
 * the rose head should sit. The stem base is derived: base = bloom - dir * (anchor*ROSE_HEIGHT).
 */
export function computeLayout(count, seed = 3) {
  const rng = mulberry(seed);
  const targets = [];
  for (let i = 0; i < count; i++) {
    const theta = i * GOLDEN;
    const f = count <= 1 ? 0 : i / (count - 1);

    // Radial position of the bloom, denser in the centre
    const r = (7 + Math.pow(f, 1.35) * (BLOOM_MAX_R - 7)) + (rng() - 0.5) * 4;
    // Dome: taller in the centre, lower at the rim
    const h = (BLOOM_TOP - Math.pow(f, 1.6) * (BLOOM_TOP - BLOOM_BOTTOM)) + (rng() - 0.5) * 5;
    // Lean outward with radius
    const tilt = 0.02 + f * 0.42 + (rng() - 0.5) * 0.03;

    const cx = Math.cos(theta);
    const cz = Math.sin(theta);

    const bloom = new THREE.Vector3(r * cx, h, r * cz);
    const dir = new THREE.Vector3(Math.sin(tilt) * cx, Math.cos(tilt), Math.sin(tilt) * cz).normalize();
    const roll = rng() * Math.PI * 2;
    const scale = 0.93 + rng() * 0.14;

    targets.push({ index: i, bloom, dir, roll, scale });
  }
  return targets;
}

/**
 * Repositions a rose holder so its bloom lands at `target.bloom`,
 * its stem points along `target.dir`, plus roll + scale variety.
 */
export function applyTarget(holder, target) {
  const dir = target.dir;
  const anchor = BLOOM_ANCHOR * ROSE_HEIGHT;
  holder.position.set(
    target.bloom.x - dir.x * anchor,
    target.bloom.y - dir.y * anchor,
    target.bloom.z - dir.z * anchor
  );
  holder.quaternion.setFromUnitVectors(UP, dir);
  // roll around the stem axis
  const q = new THREE.Quaternion().setFromAxisAngle(UP, target.roll);
  holder.quaternion.multiply(q);
  holder.scale.setScalar(target.scale);
}

// Base height where stems vanish into the wrapper
export function baseHeight() {
  return GRIP_Y - 8;
}

/**
 * Fades a rose in from the grip point and out again — used when
 * adding/removing. t in [0,1].
 */
export function setReveal(holder, t) {
  holder.visible = t > 0.001;
  if (!holder.visible) return;
  const s = 0.001 + Math.max(0, t) * 1.0;
  holder.scale.setScalar(holder.userData.scale * s);
  holder.position.y = holder.userData.baseY + (GRIP_Y - 12 - holder.userData.baseY) * (1 - t);
}
