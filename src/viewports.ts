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
}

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
