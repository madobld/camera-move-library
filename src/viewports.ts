import * as THREE from 'three';
import { applyMove } from './camera';
import type { Move } from './moves';

/**
 * One WebGL renderer for the whole page. The canvas is fixed over the viewport
 * (pointer-events: none) and each preview is drawn into its element's screen rect
 * with setViewport + setScissor. Only elements on screen are rendered.
 */

/** Plays one move, or several back to back (a sequence), looping with a short hold at the end. */
export class Player {
  t = 0;               // seconds into the whole run
  playing = true;
  hold = 0;            // pause at the end of a loop
  readonly moves: Move[];
  readonly total: number;
  constructor(moves: Move | Move[], offset = 0) {
    this.moves = Array.isArray(moves) ? moves : [moves];
    this.total = this.moves.reduce((a, m) => a + m.durationS, 0);
    this.t = offset % this.total;
  }
  /** Index of the move playing now, and the time it started. */
  get segment() {
    let start = 0;
    for (let i = 0; i < this.moves.length; i++) {
      const d = this.moves[i].durationS;
      if (this.t < start + d || i === this.moves.length - 1) return { index: i, start };
      start += d;
    }
    return { index: 0, start: 0 };
  }
  get move() { return this.moves[this.segment.index]; }
  /** Progress through the current move, 0…1. */
  get u() { const s = this.segment; return Math.min(1, (this.t - s.start) / this.moves[s.index].durationS); }
  /** Progress through the whole run, 0…1 (same as u for a single move). */
  get progress() { return Math.min(1, this.t / this.total); }
  set progress(v: number) { this.t = v * this.total; this.hold = 0; }
  tick(dt: number) {
    if (!this.playing) return;
    if (this.t >= this.total) {
      this.hold += dt;
      if (this.hold > 1.1) { this.t = 0; this.hold = 0; }
      return;
    }
    this.t = Math.min(this.total, this.t + dt);
  }
}

export interface View {
  el: HTMLElement;
  player: Player;
  camera: THREE.PerspectiveCamera;
  enabled: boolean;     // switched off e.g. while the detail view covers the grid
  onScreen: boolean;    // maintained by IntersectionObserver
  onFrame?: (v: View) => void;
  radius?: number;      // the element's CSS corner radius, read once on first draw
}

/**
 * Rounded corners for previews. The canvas sits over the page, so CSS border-radius on the
 * preview element can't clip what WebGL draws. After each preview renders, this full-viewport
 * quad erases the pixels outside a rounded rectangle (anti-aliased), letting the element's own
 * rounded frame show through. Exported PNGs don't use it, so they stay full 16:9.
 */
const cornerMask = new THREE.ShaderMaterial({
  uniforms: { size: { value: new THREE.Vector2() }, radius: { value: 0 } },
  vertexShader: `varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform vec2 size; uniform float radius; varying vec2 vUv;
    void main() {
      vec2 q = abs(vUv * size - size * 0.5) - (size * 0.5 - radius);
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius; // rounded-box distance, CSS px
      float outside = smoothstep(-0.5, 0.5, d);
      if (outside <= 0.0) discard;
      gl_FragColor = vec4(0.0, 0.0, 0.0, outside);
    }`,
  depthTest: false, depthWrite: false, transparent: true,
  // dst *= (1 - outside): erases colour and alpha (the canvas is premultiplied)
  blending: THREE.CustomBlending,
  blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
});
const maskScene = new THREE.Scene();
const maskQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cornerMask);
maskQuad.frustumCulled = false;
maskScene.add(maskQuad);
const maskCamera = new THREE.Camera();

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly views = new Set<View>();
  private io: IntersectionObserver;
  private last = performance.now();
  private w = 0;
  private h = 0;

  constructor(public scene: THREE.Scene | null, canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        for (const v of this.views) if (v.el === e.target) v.onScreen = e.isIntersecting;
      }
    }, { rootMargin: '80px' });
    this.renderer.setAnimationLoop(() => this.frame());
  }

  add(el: HTMLElement, move: Move | Move[], offset = 0, onFrame?: (v: View) => void): View {
    const v: View = { el, player: new Player(move, offset), camera: new THREE.PerspectiveCamera(), enabled: true, onScreen: false, onFrame };
    this.views.add(v);
    this.io.observe(el);
    return v;
  }

  remove(v: View) { this.views.delete(v); this.io.unobserve(v.el); }

  private resize() {
    const w = document.documentElement.clientWidth, h = window.innerHeight;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h); }
  }

  frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.resize();
    const r = this.renderer;
    r.setScissorTest(false);
    r.setClearColor(0x000000, 0); // scene.background overwrites the clear colour on every render
    r.clear();
    if (!this.scene) return;
    r.setScissorTest(true);
    for (const v of this.views) {
      if (!v.enabled) continue;
      v.player.tick(dt);
      v.onFrame?.(v);
      if (!v.onScreen) continue;
      const rect = v.el.getBoundingClientRect();
      if (rect.width < 2 || rect.bottom < 0 || rect.top > this.h || rect.right < 0 || rect.left > this.w) continue;
      const y = this.h - rect.bottom;
      r.setViewport(rect.left, y, rect.width, rect.height);
      r.setScissor(rect.left, y, rect.width, rect.height);
      applyMove(v.camera, v.player.move, v.player.u, rect.width / rect.height);
      r.render(this.scene, v.camera);

      v.radius ??= parseFloat(getComputedStyle(v.el).borderTopLeftRadius) || 0;
      if (v.radius > 0) {
        cornerMask.uniforms.size.value.set(rect.width, rect.height);
        cornerMask.uniforms.radius.value = Math.min(v.radius, rect.width / 2, rect.height / 2);
        r.autoClear = false; // keep the preview just drawn
        r.render(maskScene, maskCamera);
        r.autoClear = true;
      }
    }
  }

  /** Render one frame of a move at 1920×1080 with the same renderer and return it as a PNG data URL. */
  capture(move: Move, u: number, width = 1920, height = 1080): string {
    if (!this.scene) return '';
    const r = this.renderer;
    const pr = r.getPixelRatio();
    const cam = new THREE.PerspectiveCamera();
    r.setPixelRatio(1);
    r.setSize(width, height, false);
    r.setScissorTest(false);
    r.setViewport(0, 0, width, height);
    applyMove(cam, move, u, width / height);
    r.render(this.scene, cam);
    const url = r.domElement.toDataURL('image/png');
    r.setPixelRatio(pr);
    this.w = this.h = 0; // force restore on the next frame
    this.frame();
    return url;
  }
}
