import * as THREE from 'three';
import type { CameraKey, Easing, Move } from './moves';

export const easings: Record<Easing, (x: number) => number> = {
  linear: (x) => x,
  easeInOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  easeInOutQuad: (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  easeInOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  easeOutCubic: (x) => 1 - (1 - x) ** 3,
  easeInCubic: (x) => x * x * x,
};

export const easingLabel: Record<Easing, string> = {
  linear: 'Linear',
  easeInOutSine: 'Ease in-out (soft)',
  easeInOutQuad: 'Ease in-out',
  easeInOutCubic: 'Ease in-out (strong)',
  easeOutCubic: 'Ease out',
  easeInCubic: 'Ease in',
};

/** Full-frame (36 mm wide) focal length → three.js vertical FOV for a given aspect. */
export function lensToFov(mm: number, aspect: number) {
  const halfW = 18 / mm;
  return THREE.MathUtils.radToDeg(2 * Math.atan(halfW / aspect));
}

/**
 * Time-aware cubic Hermite through the keys (C1 smooth, passes through every key).
 * Tangents use neighbouring keys and their times, so unevenly spaced keys stay smooth.
 */
function hermite(keys: CameraKey[], get: (k: CameraKey) => number[], u: number): number[] {
  const n = keys.length;
  if (n === 1) return get(keys[0]);
  let i = 0;
  while (i < n - 2 && u > keys[i + 1].t) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  const h = k1.t - k0.t || 1e-6;
  const s = THREE.MathUtils.clamp((u - k0.t) / h, 0, 1);
  const tangent = (j: number) => {
    const a = keys[Math.max(0, j - 1)], b = keys[Math.min(n - 1, j + 1)];
    const pa = get(a), pb = get(b);
    const dt = b.t - a.t || 1e-6;
    return pa.map((v, c) => (pb[c] - v) / dt);
  };
  const p0 = get(k0), p1 = get(k1), m0 = tangent(i), m1 = tangent(i + 1);
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  return p0.map((v, c) => h00 * v + h10 * h * m0[c] + h01 * p1[c] + h11 * h * m1[c]);
}

export interface CameraState { pos: THREE.Vector3; look: THREE.Vector3; roll: number; lens: number }

/** u = linear progress 0…1 through the move (easing is applied here). */
export function sampleMove(move: Move, u: number): CameraState {
  const e = easings[move.easing](THREE.MathUtils.clamp(u, 0, 1));
  const keys = move.cameraKeys;
  const pos = hermite(keys, (k) => k.pos, e);
  const look = hermite(keys, (k) => k.look, e);
  const [roll] = hermite(keys, (k) => [k.roll ?? 0], e);
  const [lens] = hermite(keys, (k) => [k.lens ?? move.lensMm], e);
  return { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look), roll, lens };
}

export function applyMove(camera: THREE.PerspectiveCamera, move: Move, u: number, aspect: number) {
  const s = sampleMove(move, u);
  camera.position.copy(s.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(s.look);
  if (s.roll) camera.rotateZ(THREE.MathUtils.degToRad(s.roll));
  camera.aspect = aspect;
  camera.fov = lensToFov(s.lens, aspect);
  camera.near = 0.3;
  camera.far = 5000;
  camera.updateProjectionMatrix();
  return s;
}
