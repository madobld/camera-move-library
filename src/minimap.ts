import { sampleMove } from './camera';
import type { Move } from './moves';
import { SITE, footprints, trees } from './scene';

const ACCENT = '#f0a840';

/** Top-view plan of the site with the camera path, direction arrows and the live camera + frustum. */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private path: { x: number; z: number; y: number }[] = [];
  private bounds = { x0: 0, x1: 0, z0: 0, z1: 0 };

  constructor(private canvas: HTMLCanvasElement, private profile: HTMLCanvasElement, private move: Move) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i <= 240; i++) {
      const s = sampleMove(move, i / 240);
      this.path.push({ x: s.pos.x, z: s.pos.z, y: s.pos.y });
    }
    // Frame the path with plenty of site context around it.
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i <= 20; i++) {
      const s = sampleMove(move, i / 20);
      for (const p of [s.pos, s.look]) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
      }
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const half = Math.max(150, (x1 - x0) / 2 + 70, ((z1 - z0) / 2 + 70) * 1.25);
    this.bounds = { x0: cx - half, x1: cx + half, z0: cz - half / 1.25, z1: cz + half / 1.25 };
  }

  private fit() {
    const dpr = Math.min(devicePixelRatio, 2);
    for (const c of [this.canvas, this.profile]) {
      const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    }
    return dpr;
  }

  draw(u: number) {
    const dpr = this.fit();
    const { ctx, canvas, bounds: b } = this;
    const W = canvas.width, H = canvas.height;
    const scale = Math.min(W / (b.x1 - b.x0), H / (b.z1 - b.z0));
    const ox = W / 2 - ((b.x0 + b.x1) / 2) * scale, oz = H / 2 - ((b.z0 + b.z1) / 2) * scale;
    const X = (x: number) => ox + x * scale, Z = (z: number) => oz + z * scale;

    ctx.fillStyle = '#0f1113';
    ctx.fillRect(0, 0, W, H);
    // water
    ctx.fillStyle = '#0d1820';
    ctx.fillRect(0, Z(SITE.waterZ), W, H);
    // promenade
    ctx.fillStyle = '#1d2024';
    ctx.fillRect(0, Z(SITE.promenade.z0), W, (SITE.promenade.z1 - SITE.promenade.z0) * scale);

    for (const f of footprints) {
      const l = 0.22 + Math.min(1, f.h / 120) * 0.5;
      ctx.fillStyle = f.kind === 'tower' ? 'rgba(235,234,230,0.85)'
        : f.kind === 'context' ? 'rgba(150,150,150,0.16)' : `rgba(220,219,214,${l.toFixed(2)})`;
      ctx.fillRect(X(f.x - f.w / 2), Z(f.z - f.d / 2), Math.max(1, f.w * scale), Math.max(1, f.d * scale));
    }
    ctx.fillStyle = 'rgba(200,200,190,0.35)';
    for (const t of trees) { ctx.beginPath(); ctx.arc(X(t.x), Z(t.z), 2.2 * scale, 0, Math.PI * 2); ctx.fill(); }

    // path: full (dim) and travelled (bright)
    const line = (upto: number, style: string, width: number) => {
      ctx.strokeStyle = style; ctx.lineWidth = width * dpr; ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      const n = Math.max(1, Math.round(upto * (this.path.length - 1)));
      for (let i = 0; i <= n; i++) {
        const p = this.path[i];
        i ? ctx.lineTo(X(p.x), Z(p.z)) : ctx.moveTo(X(p.x), Z(p.z));
      }
      ctx.stroke();
    };
    line(1, 'rgba(240,168,64,0.35)', 2);
    line(u, ACCENT, 2.5);

    // direction arrows along the path (skipped where the camera barely moves in plan)
    const len = this.path.reduce((a, p, i) => (i ? a + Math.hypot(p.x - this.path[i - 1].x, p.z - this.path[i - 1].z) : 0), 0);
    if (len * scale > 30 * dpr) {
      ctx.fillStyle = ACCENT;
      for (const f of [0.2, 0.45, 0.7, 0.92]) {
        const i = Math.round(f * (this.path.length - 1));
        const a = this.path[i - 2], c = this.path[i + 2] ?? this.path[i];
        const ang = Math.atan2(Z(c.z) - Z(a.z), X(c.x) - X(a.x));
        const px = X(this.path[i].x), pz = Z(this.path[i].z), s = 6 * dpr;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(ang) * s, pz + Math.sin(ang) * s);
        ctx.lineTo(px + Math.cos(ang + 2.5) * s, pz + Math.sin(ang + 2.5) * s);
        ctx.lineTo(px + Math.cos(ang - 2.5) * s, pz + Math.sin(ang - 2.5) * s);
        ctx.fill();
      }
    }

    // start (hollow) / end (filled) markers
    const p0 = this.path[0], p1 = this.path[this.path.length - 1];
    ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = ACCENT;
    ctx.beginPath(); ctx.arc(X(p0.x), Z(p0.z), 4.5 * dpr, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.beginPath(); ctx.arc(X(p1.x), Z(p1.z), 3.5 * dpr, 0, Math.PI * 2); ctx.fill();

    // live camera + horizontal frustum wedge toward the aim point
    const s = sampleMove(this.move, u);
    const cx = X(s.pos.x), cz = Z(s.pos.z);
    const dx = s.look.x - s.pos.x, dz = s.look.z - s.pos.z;
    const flat = Math.hypot(dx, dz);
    const half = Math.atan(18 / s.lens);
    if (flat > 0.5) {
      const ang = Math.atan2(dz, dx);
      const reach = Math.min(Math.hypot(dx, dz, s.look.y - s.pos.y), 260) * scale;
      const grad = ctx.createRadialGradient(cx, cz, 0, cx, cz, reach);
      grad.addColorStop(0, 'rgba(255,255,255,0.28)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(cx, cz); ctx.arc(cx, cz, reach, ang - half, ang + half); ctx.closePath(); ctx.fill();
    } else {
      // looking straight down: draw the footprint of the view on the ground
      const halfW = s.pos.y * Math.tan(half), halfH = halfW / (16 / 9);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]);
      ctx.save(); ctx.translate(cx, cz); ctx.rotate((-s.roll * Math.PI) / 180);
      ctx.strokeRect(-halfW * scale, -halfH * scale, halfW * 2 * scale, halfH * 2 * scale);
      ctx.restore(); ctx.setLineDash([]);
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cz, 4 * dpr, 0, Math.PI * 2); ctx.fill();

    // scale bar
    const m = 50 * scale;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(12 * dpr, H - 14 * dpr, m, 2 * dpr);
    ctx.font = `${10 * dpr}px ui-sans-serif, system-ui`;
    ctx.fillText('50 m', 12 * dpr, H - 20 * dpr);
    ctx.fillText('N ↑', W - 34 * dpr, 18 * dpr);

    this.drawProfile(u, dpr);
  }

  /** Camera height over time — makes crane, dive and pedestal moves readable. */
  private drawProfile(u: number, dpr: number) {
    const c = this.profile, ctx = c.getContext('2d')!;
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    const ys = this.path.map((p) => p.y);
    const max = Math.max(...ys) * 1.1 || 1;
    const pad = 4 * dpr;
    const X = (i: number) => (i / (ys.length - 1)) * W, Y = (y: number) => H - pad - (y / max) * (H - pad * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(W, Y(0)); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,168,64,0.8)'; ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ys.forEach((y, i) => (i ? ctx.lineTo(X(i), Y(y)) : ctx.moveTo(X(i), Y(y))));
    ctx.stroke();
    const i = Math.round(u * (ys.length - 1));
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(X(i), Y(ys[i]), 3 * dpr, 0, Math.PI * 2); ctx.fill();
  }

  heights() {
    const ys = this.path.map((p) => p.y);
    return { start: ys[0], end: ys[ys.length - 1], min: Math.min(...ys), max: Math.max(...ys) };
  }
}

