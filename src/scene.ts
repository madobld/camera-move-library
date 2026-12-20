import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * The one shared scene: an abstract white architectural massing model, in metres.
 *
 * Layout (top view, +x east, +z south / towards the water):
 *   around it    grey context city to ±770 m; central park x -180…-60, z -180…-60
 *   diagonal greenway from (-310, -310) to (52, 52) along the line x = z
 *   z -300 … 52   grid of low blocks (2–6 storeys), 60 m cells, 16 m streets, boulevard on x = 0
 *   z  60 … 185   front plaza: hero tower (0, 110), podium building (72, 112), reveal wall
 *   z 185 … 205   waterfront promenade with a row of palms at z = 195
 *   z > 206       water
 */

export const BG = new THREE.Color('#0a0b0d');
/** Horizon haze: the fog and the bottom of the sky share it, so distant ground melts into the sky. */
const HAZE = new THREE.Color('#33373e');
const SUN_DIR = new THREE.Vector3(-800, 380, 520).normalize();
const STOREY = 3.5;

export interface Footprint {
  x: number; z: number; w: number; d: number; h: number;
  kind: 'block' | 'tower' | 'podium' | 'wall' | 'pavilion' | 'context';
}

export const SITE = {
  tower: { x: 0, z: 110, w: 36, d: 36, h: 120 },
  podium: { x: 72, z: 112, w: 56, d: 44, h: 16 },
  wall: { x0: -62, x1: -14, z: 170, h: 6, t: 0.8 },
  park: { x0: -180, x1: -60, z0: -180, z1: -60 },
  greenway: { x0: -310, z0: -310, x1: 52, z1: 52, width: 16 },
  promenade: { z0: 185, z1: 205 },
  palmZ: 195,
  waterZ: 206,
  bounds: { x0: -320, x1: 320, z0: -320, z1: 240 },
};

const inPark = (cx: number, cz: number) =>
  cx > SITE.park.x0 && cx < SITE.park.x1 && cz > SITE.park.z0 && cz < SITE.park.z1;

/** Does a w×d rectangle centred at (x, z) touch the diagonal greenway band (line x = z)? */
function onGreenway(x: number, z: number, w: number, d: number) {
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => (x + (a * w) / 2) - (z + (b * d) / 2));
  const mixed = Math.min(...corners) < 0 && Math.max(...corners) > 0;
  return mixed || Math.min(...corners.map(Math.abs)) / Math.SQRT2 < SITE.greenway.width / 2 + 2;
}

export const footprints: Footprint[] = [];
export const trees: { x: number; z: number; palm: boolean }[] = [];

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** World-space storey lines + a soft ground-contact darkening (cheap AO feel). */
function modelMaterial(color: string) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
        float vertical = 1.0 - abs(fn.y);
        float fw = fwidth(vWPos.y);
        float d = abs(fract(vWPos.y / ${STOREY.toFixed(1)} + 0.5) - 0.5) * ${STOREY.toFixed(1)};
        float line = 1.0 - smoothstep(0.05, 0.12 + fw, d);
        line *= 1.0 - smoothstep(0.25, 0.9, fw);
        float ao = mix(0.62, 1.0, smoothstep(0.0, 7.0, vWPos.y));
        diffuseColor.rgb *= ao * (1.0 - 0.16 * line * vertical);`,
      );
  };
  return m;
}

function box(list: THREE.BufferGeometry[], x: number, y: number, z: number, w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  list.push(g);
}

export function buildScene(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = BG;
  scene.fog = new THREE.FogExp2(HAZE, 0.0006);

  // Gradient sky dome with a faint warm glow toward the low sun.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(4500, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color('#10141a') }, horizon: { value: HAZE },
        glow: { value: new THREE.Color('#5c4029') }, sunDir: { value: SUN_DIR },
      },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir; varying vec3 vDir;
        void main() {
          float h = max(vDir.y, 0.0);
          vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.75, h), 0.75));
          float s = pow(max(dot(normalize(vDir), sunDir), 0.0), 5.0) * (1.0 - smoothstep(0.0, 0.4, h));
          gl_FragColor = vec4(c + glow * s, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;
  pmrem.dispose();

  // ---- light: one soft, low-ish sun from the south-west ----
  // ---- light: low, warm late-afternoon sun from the south-west; cool fill in the shadows ----
  scene.add(new THREE.HemisphereLight('#c3d2e6', '#2a2622', 0.3));
  const sun = new THREE.DirectionalLight('#ffdcb6', 2.6);
  sun.position.copy(SUN_DIR).multiplyScalar(1000);
  sun.target.position.set(0, 0, -20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = -820; sc.right = 820; sc.top = 820; sc.bottom = -820; sc.near = 200; sc.far = 2600;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.9;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const rand = rng(7);
  const white: THREE.BufferGeometry[] = [];
  const plinths: THREE.BufferGeometry[] = [];
  const paving: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const context: THREE.BufferGeometry[] = [];

  // ---- ground + water ----
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(12000, 6000).rotateX(-Math.PI / 2).translate(0, 0, -3000 + SITE.waterZ),
    new THREE.MeshStandardMaterial({ color: '#1f2125', roughness: 1 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(12000, 5000).rotateX(-Math.PI / 2).translate(0, -0.8, SITE.waterZ + 2500),
    new THREE.MeshStandardMaterial({ color: '#121a21', roughness: 0.42, metalness: 0.1, envMapIntensity: 0.35 }),
  );
  water.receiveShadow = true;
  scene.add(water);

  // ---- block grid ----
  const CELL = 60, BLOCK = 44;
  for (let cx = -270; cx <= 270; cx += CELL) {
    for (let cz = -270; cz <= 30; cz += CELL) {
      if (inPark(cx, cz)) continue;
      box(plinths, cx, 0, cz, BLOCK, 0.25, BLOCK);
      const near = Math.max(0, 1 - Math.hypot(cx, cz - 40) / 320); // taller towards the centre
      const storeys = () => 2 + Math.min(4, Math.floor(rand() * 3 + near * 3.2));
      const type = rand();
      const parts: [number, number, number, number][] = []; // x, z, w, d (local)
      if (type < 0.3) {
        // perimeter block around a courtyard
        parts.push([0, -17, 40, 10], [0, 17, 40, 10], [-17, 0, 10, 24], [17, 0, 10, 24]);
      } else if (type < 0.55) {
        parts.push([0, -11, 40, 18], [0, 11, 40, 18]); // two slabs
      } else if (type < 0.85) {
        parts.push([-10.5, -10.5, 19, 19], [10.5, -10.5, 19, 19], [-10.5, 10.5, 19, 19], [10.5, 10.5, 19, 19]);
      } else {
        parts.push([-11, 0, 18, 40], [11, 0, 18, 40]);
      }
      for (const [px, pz, w, d] of parts) {
        if (rand() < 0.12) continue; // the odd empty plot
        if (onGreenway(cx + px, cz + pz, w, d)) continue;
        const h = storeys() * STOREY;
        box(white, cx + px, 0.25, cz + pz, w, h, d);
        footprints.push({ x: cx + px, z: cz + pz, w, d, h, kind: 'block' });
      }
    }
  }

  // ---- central park: 2×2 cells of open ground with scattered trees ----
  const PK = SITE.park;
  box(paving, (PK.x0 + PK.x1) / 2, 0, (PK.z0 + PK.z1) / 2, PK.x1 - PK.x0, 0.18, PK.z1 - PK.z0);
  for (let i = 0; i < 70; i++) {
    const x = PK.x0 + 6 + rand() * (PK.x1 - PK.x0 - 12), z = PK.z0 + 6 + rand() * (PK.z1 - PK.z0 - 12);
    if (Math.hypot(x - (PK.x0 + PK.x1) / 2, z - (PK.z0 + PK.z1) / 2) < 16) continue; // central lawn
    trees.push({ x, z, palm: false });
  }

  // ---- diagonal greenway: NW corner → through the park → the plaza, beside the tower ----
  const G = SITE.greenway;
  const gLen = Math.hypot(G.x1 - G.x0, G.z1 - G.z0);
  const gw = new THREE.BoxGeometry(G.width, 0.2, gLen);
  gw.rotateY(Math.atan2(G.x1 - G.x0, G.z1 - G.z0));
  gw.translate((G.x0 + G.x1) / 2, 0.2, (G.z0 + G.z1) / 2);
  paving.push(gw);
  for (let i = 0; i <= gLen; i += 13) {
    const f = i / gLen, x = G.x0 + (G.x1 - G.x0) * f, z = G.z0 + (G.z1 - G.z0) * f;
    const o = (G.width / 2 + 1) / Math.SQRT2;
    trees.push({ x: x + o, z: z - o, palm: false }, { x: x - o, z: z + o, palm: false });
  }

  // ---- surrounding city (grey context) so high shots never run out of ground ----
  const CC = 70, CB = 52;
  for (let cx = -735; cx <= 735; cx += CC) {
    for (let cz = -805; cz <= 175; cz += CC) {
      const inSite = cx > -350 && cx < 350 && cz > -345;
      if (inSite || cz + CB / 2 > SITE.waterZ - 4) continue;
      if (rand() < 0.08) continue;
      const n = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const w = n === 1 ? CB - 6 : 14 + rand() * 18, d = n === 1 ? CB - 6 : 14 + rand() * 18;
        const x = cx + (n === 1 ? 0 : (rand() - 0.5) * (CB - w)), z = cz + (n === 1 ? 0 : (rand() - 0.5) * (CB - d));
        const h = (2 + Math.floor(rand() * rand() * 9)) * STOREY;
        box(context, x, 0, z, w, h, d);
        footprints.push({ x, z, w, d, h, kind: 'context' });
      }
    }
  }

  // ---- plaza paving + promenade ----
  box(paving, 0, 0, 122, 640, 0.12, 126);        // front zone z 59 … 185
  box(paving, 0, 0, 195, 640, 0.3, 20);          // promenade z 185 … 205
  box(white, 0, 0.3, 205.6, 640, 0.6, 0.8);       // promenade edge / kerb line

  // ---- hero tower: shaft, setback, crown frame, entrance canopy ----
  const T = SITE.tower;
  // glazed double-height lobby, recessed behind the shaft's edge columns
  box(glass, T.x, 0, T.z, T.w - 3, 9, T.d - 3);
  for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(white, T.x + ox * (T.w / 2 - 1), 0, T.z + oz * (T.d / 2 - 1), 2, 9, 2);
  }
  box(white, T.x, 9, T.z, T.w, 75, T.d);
  box(white, T.x, 84, T.z, T.w - 6, 28, T.d - 6);
  // vertical fins on every face so the facade reads up close
  const fins = (w: number, y0: number, h: number) => {
    for (let o = -w / 2 + 3; o <= w / 2 - 3 + 0.01; o += 3) {
      box(white, T.x + o, y0, T.z + w / 2 + 0.35, 0.35, h, 0.7);
      box(white, T.x + o, y0, T.z - w / 2 - 0.35, 0.35, h, 0.7);
      box(white, T.x + w / 2 + 0.35, y0, T.z + o, 0.7, h, 0.35);
      box(white, T.x - w / 2 - 0.35, y0, T.z + o, 0.7, h, 0.35);
    }
  };
  fins(T.w, 9, 75);
  fins(T.w - 6, 84, 28);
  box(white, T.x, 112, T.z, T.w - 10, 2, T.d - 10);
  for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(white, T.x + ox * (T.w / 2 - 5.6), 112, T.z + oz * (T.d / 2 - 5.6), 1.2, T.h - 112, 1.2);
  }
  box(white, T.x, T.h - 1.5, T.z, T.w - 10, 1.5, T.d - 10);
  box(white, T.x, 6, T.z + T.d / 2 + 3, 18, 0.6, 6);  // entrance canopy (faces the water)
  footprints.push({ x: T.x, z: T.z, w: T.w, d: T.d, h: T.h, kind: 'tower' });

  // ---- podium building ----
  const P = SITE.podium;
  box(white, P.x, 0, P.z, P.w, P.h, P.d);
  box(white, P.x - 8, P.h, P.z - 4, P.w - 24, 4, P.d - 16);
  footprints.push({ x: P.x, z: P.z, w: P.w, d: P.d, h: P.h, kind: 'podium' });

  // two small pavilions on the plaza for scale
  for (const [x, z] of [[-78, 110], [-120, 140]] as const) {
    box(white, x, 0, z, 22, 7, 14);
    footprints.push({ x, z, w: 22, d: 14, h: 7, kind: 'pavilion' });
  }

  // waterfront buildings either side of the hero plaza
  for (const x of [-290, -235, 150, 205, 260]) {
    const w = 40, d = 34, z = 128, h = (4 + Math.floor(rand() * 4)) * STOREY;
    box(white, x, 0, z, w, h, d);
    footprints.push({ x, z, w, d, h, kind: 'block' });
  }

  // landscaped plaza: tree groves either side of the tower (clear of the camera paths on the axis)
  for (let x = 34; x <= 130; x += 12) for (const z of [152, 166]) trees.push({ x, z, palm: false });
  for (let x = -158; x <= -98; x += 12) for (const z of [160, 174]) trees.push({ x, z, palm: false });

  // ---- foreground wall for reveal moves ----
  const W = SITE.wall;
  box(white, (W.x0 + W.x1) / 2, 0, W.z, W.x1 - W.x0, W.h, W.t);
  footprints.push({ x: (W.x0 + W.x1) / 2, z: W.z, w: W.x1 - W.x0, d: W.t, h: W.h, kind: 'wall' });

  // ---- merged meshes: few draw calls per viewport ----
  const whiteMesh = new THREE.Mesh(mergeGeometries(white), modelMaterial('#e9e8e4'));
  whiteMesh.castShadow = whiteMesh.receiveShadow = true;
  const plinthMesh = new THREE.Mesh(mergeGeometries(plinths), new THREE.MeshStandardMaterial({ color: '#34373c', roughness: 1 }));
  plinthMesh.receiveShadow = true;
  const pavingMesh = new THREE.Mesh(mergeGeometries(paving), new THREE.MeshStandardMaterial({ color: '#3b3e43', roughness: 1 }));
  pavingMesh.receiveShadow = true;
  const glassMesh = new THREE.Mesh(mergeGeometries(glass), new THREE.MeshStandardMaterial({ color: '#20262d', roughness: 0.15, metalness: 0.3, envMapIntensity: 2 }));
  glassMesh.receiveShadow = true;
  const contextMesh = new THREE.Mesh(mergeGeometries(context), modelMaterial('#76777b'));
  contextMesh.castShadow = contextMesh.receiveShadow = true;
  scene.add(whiteMesh, plinthMesh, pavingMesh, glassMesh, contextMesh);

  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(whiteMesh.geometry, 30),
    new THREE.LineBasicMaterial({ color: '#8d8c88', transparent: true, opacity: 0.45 }),
  );
  scene.add(edges);

  // ---- trees: palms on the promenade, street trees along the boulevard ----
  for (let x = -300; x <= 300; x += 14) trees.push({ x, z: SITE.palmZ, palm: true });
  for (let z = -290; z <= 40; z += 12) {
    trees.push({ x: -6.4, z, palm: false }, { x: 6.4, z, palm: false });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1, 6).translate(0, 0.5, 0);
  const crownGeo = new THREE.SphereGeometry(1, 12, 8);
  const treeMat = modelMaterial('#dcdcd6');
  const trunks = new THREE.InstancedMesh(trunkGeo, treeMat, trees.length);
  const crowns = new THREE.InstancedMesh(crownGeo, treeMat, trees.length);
  const m = new THREE.Matrix4();
  trees.forEach((t, i) => {
    const h = t.palm ? 7 + rand() * 2 : 4;
    const y0 = t.palm ? 0.3 : 0.12;
    m.compose(new THREE.Vector3(t.x, y0, t.z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
    trunks.setMatrixAt(i, m);
    const r = t.palm ? 2.3 : 1.7;
    m.compose(new THREE.Vector3(t.x, y0 + h + (t.palm ? 0.4 : 0.8), t.z), new THREE.Quaternion(),
      new THREE.Vector3(r, t.palm ? r * 0.55 : r, r));
    crowns.setMatrixAt(i, m);
  });
  for (const im of [trunks, crowns]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }

  // The model never moves: render the shadow map once, not once per viewport per frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  return scene;
}
