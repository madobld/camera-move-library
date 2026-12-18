import './style.css';
import { buildScene } from './scene';
import { Stage, type View } from './viewports';
import { Minimap } from './minimap';
import { easingLabel } from './camera';
import { moves, categories, scales, type Move } from './moves';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const stage = new Stage(null, canvas);
stage.scene = buildScene(stage.renderer);

const app = document.getElementById('app')!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const statusHtml = (m: Move) =>
  m.clip ? `<span class="status ok">Verified · ${esc(m.clip.model)}</span>` : `<span class="status">Untested</span>`;
const easeShort = (m: Move) => easingLabel[m.easing].replace(/ \(.*\)/, '');

// ---------------------------------------------------------------- grid page
let filter: string = 'All';
let scaleFilter: string = 'All';
const matches = (m: Move) => (filter === 'All' || m.category === filter) && (scaleFilter === 'All' || m.scale === scaleFilter);

app.innerHTML = `
  <div class="wrap">
    <header class="top">
      <div class="eyebrow"><i></i>Archviz · Masterplan · AI video</div>
      <h1>Camera Move Library</h1>
      <p class="intro">Camera moves for AI-generated architecture film — each with a live preview, its lens and timing,
      and the prompt wording to use in Kling and Magnific. Export the first and last frame to drive the real shot.</p>
      <div class="toolbar">
        <div class="filters">
          <div class="seg" role="tablist" aria-label="Scale"></div>
          <div class="chips" role="tablist" aria-label="Camera move type"></div>
        </div>
        <div class="count"></div>
      </div>
    </header>
    <main class="grid"></main>
    <footer>
      <span>${moves.length} moves · prompts marked <b>Untested</b> until a real clip proves them.</span>
      <span>One scene, one WebGL renderer, scissored into every preview.</span>
    </footer>
  </div>
  <section class="detail" aria-modal="true" role="dialog"></section>`;

const chipsEl = app.querySelector('.chips')!;
const segEl = app.querySelector('.seg')!;
const gridEl = app.querySelector('.grid')!;
const countEl = app.querySelector('.count')!;
const detailEl = app.querySelector<HTMLElement>('.detail')!;

function renderSeg() {
  segEl.innerHTML = ['All', ...scales]
    .map((c) => `<button class="${c === scaleFilter ? 'on' : ''}" data-scale="${c}">${c === 'All' ? 'All scales' : c}</button>`)
    .join('');
}
segEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  scaleFilter = b.dataset.scale!;
  renderSeg();
  renderChips();
  applyFilter();
});

function renderChips() {
  const inScope = moves.filter((m) => scaleFilter === 'All' || m.scale === scaleFilter);
  const all = ['All', ...categories.filter((c) => inScope.some((m) => m.category === c))];
  if (!all.includes(filter)) filter = 'All';
  chipsEl.innerHTML = all
    .map((c) => {
      const inScale = moves.filter((m) => scaleFilter === 'All' || m.scale === scaleFilter);
      const n = c === 'All' ? inScale.length : inScale.filter((m) => m.category === c).length;
      return `<button class="chip ${c === filter ? 'on' : ''}" data-cat="${c}">${c}<span class="n">${n}</span></button>`;
    })
    .join('');
}
chipsEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
  if (!b) return;
  filter = b.dataset.cat!;
  renderChips();
  applyFilter();
});

const cardViews: View[] = [];
moves.forEach((m, i) => {
  const card = document.createElement('article');
  card.className = 'card';
  card.tabIndex = 0;
  card.dataset.id = m.id;
  card.dataset.cat = m.category;
  card.dataset.scale = m.scale;
  card.innerHTML = `
    <div class="frame"></div>
    <div class="progress"><b></b></div>
    <div class="meta"><h3><span class="num">${pad(i + 1)}</span>${esc(m.name)}</h3><span class="cat">${m.scale} · ${m.category}</span></div>
    <div class="tags"><span class="tag">${m.lensMm} mm</span><span class="tag">${m.durationS} s</span><span class="tag">${easeShort(m)}</span>${statusHtml(m)}</div>
    <p class="best">${esc(m.bestFor)}</p>`;
  gridEl.appendChild(card);
  const bar = card.querySelector<HTMLElement>('.progress b')!;
  // stagger start times so the grid doesn't move in lockstep
  const v = stage.add(card.querySelector('.frame')!, m, (i * 1.7) % m.durationS, (v) => {
    if (v.onScreen) bar.style.width = `${(v.player.u * 100).toFixed(2)}%`;
  });
  cardViews.push(v);
  card.addEventListener('click', () => (location.hash = m.id));
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = m.id; });
});

function applyFilter() {
  let n = 0;
  gridEl.querySelectorAll<HTMLElement>('.card').forEach((c) => {
    const show = matches(moves.find((m) => m.id === c.dataset.id)!);
    c.style.display = show ? '' : 'none';
    if (show) n++;
  });
  countEl.textContent = `${n} of ${moves.length} moves`;
}
renderSeg();
renderChips();
applyFilter();

// ---------------------------------------------------------------- detail view
const ICON_PLAY = '<svg viewBox="0 0 14 14"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 14 14"><path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" fill="currentColor"/></svg>';

let detailView: View | null = null;
let minimap: Minimap | null = null;

function openDetail(m: Move) {
  closeDetail(false);
  const idx = moves.indexOf(m);
  const fm = (n: number) => (n >= 10 ? n.toFixed(0) : n.toFixed(1));
  detailEl.innerHTML = `
    <div class="wrap">
      <div class="d-top">
        <div class="crumbs"><button class="iconbtn back">← Library</button><span>${pad(idx + 1)} / ${pad(moves.length)}</span><span>${m.scale} · ${m.category}</span></div>
        <div class="d-nav"><button class="iconbtn prev" title="Previous (←)">←</button><button class="iconbtn next" title="Next (→)">→</button></div>
      </div>
      <div class="d-body">
        <div>
          <div class="d-title">${statusHtml(m)}<h2>${esc(m.name)}</h2><p>${esc(m.description)}</p></div>
          <div class="tabs">
            <button class="tab on" data-tab="preview">Preview</button>
            ${m.clip ? '<button class="tab" data-tab="proof">Proof</button>' : ''}
          </div>
          <div class="screens">
            <div><div class="big"></div></div>
            ${m.clip ? `<div class="proofcol" hidden><div class="clipbox"><video src="${import.meta.env.BASE_URL}${esc(m.clip.src)}" muted loop playsinline preload="metadata"></video></div>
              <div class="cap">${esc(m.clip.model)} · ${esc(m.clip.date)}${m.clip.notes ? ' · ' + esc(m.clip.notes) : ''}</div></div>` : ''}
          </div>
          <div class="transport">
            <button class="play" aria-label="Play / pause">${ICON_PAUSE}</button>
            <input type="range" min="0" max="1000" value="0" aria-label="Scrub" />
            <span class="time">0.0 / ${m.durationS.toFixed(1)} s</span>
          </div>
          <div class="exports">
            <button class="btn" data-u="0">↓ Start frame <small>PNG 1920×1080</small></button>
            <button class="btn" data-u="1">↓ End frame <small>PNG 1920×1080</small></button>
          </div>
          <div class="prompts">
            ${(['kling', 'magnific'] as const)
              .map((k) => `<div class="prompt"><header><b>${k === 'kling' ? 'Kling' : 'Magnific'}</b>
                <button class="iconbtn copy" data-k="${k}">Copy</button></header><p>${esc(m.prompt[k])}</p></div>`)
              .join('')}
          </div>
          <p class="formula">Prompt pattern: [camera move + direction + speed], [lens / height], [subject], [what stays still / no cuts]</p>
          <div class="tips"><h4>Tips</h4><ol>${m.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></div>
        </div>
        <aside class="side">
          <div class="panel">
            <h4>Camera path · top view</h4>
            <canvas class="minimap"></canvas>
            <canvas class="profile"></canvas>
            <div class="legend"><span>Height</span><span class="hrange"></span></div>
          </div>
          <div class="panel">
            <h4>Specs</h4>
            <dl class="specs">
              <dt>Lens</dt><dd>${m.lensMm} mm (full frame)</dd>
              <dt>Duration</dt><dd>${m.durationS} s</dd>
              <dt>Easing</dt><dd>${easingLabel[m.easing]}</dd>
              <dt>Category</dt><dd>${m.category}</dd>
              <dt>Scale</dt><dd>${m.scale}</dd>
              <dt>Best for</dt><dd style="text-align:right;color:var(--muted)">${esc(m.bestFor)}</dd>
            </dl>
          </div>
        </aside>
      </div>
    </div>`;
  detailEl.classList.add('open');
  detailEl.scrollTop = 0;
  document.body.classList.add('locked');
  for (const v of cardViews) v.enabled = false;

  const playBtn = detailEl.querySelector<HTMLButtonElement>('.play')!;
  const range = detailEl.querySelector<HTMLInputElement>('input[type=range]')!;
  const time = detailEl.querySelector<HTMLElement>('.time')!;
  minimap = new Minimap(detailEl.querySelector('.minimap')!, detailEl.querySelector('.profile')!, m);
  const h = minimap.heights();
  detailEl.querySelector('.hrange')!.textContent = `${fm(h.start)} m → ${fm(h.end)} m`;

  detailView = stage.add(detailEl.querySelector('.big')!, m, 0, (v) => {
    const u = v.player.u;
    if (document.activeElement !== range) range.value = String(Math.round(u * 1000));
    time.textContent = `${v.player.t.toFixed(1)} / ${m.durationS.toFixed(1)} s`;
    minimap?.draw(u);
  });
  const dv = detailView;
  const setPlaying = (p: boolean) => { dv.player.playing = p; playBtn.innerHTML = p ? ICON_PAUSE : ICON_PLAY; };
  playBtn.onclick = () => {
    if (dv.player.u >= 1) dv.player.u = 0;
    setPlaying(!dv.player.playing);
  };
  range.oninput = () => { setPlaying(false); dv.player.u = Number(range.value) / 1000; };

  detailEl.querySelector<HTMLButtonElement>('.back')!.onclick = () => (location.hash = '');
  detailEl.querySelector<HTMLButtonElement>('.prev')!.onclick = () => step(-1);
  detailEl.querySelector<HTMLButtonElement>('.next')!.onclick = () => step(1);

  detailEl.querySelectorAll<HTMLButtonElement>('.exports .btn').forEach((b) => {
    b.onclick = () => {
      const u = Number(b.dataset.u);
      const a = document.createElement('a');
      a.href = stage.capture(m, u);
      a.download = `${m.id}_${u ? 'end' : 'start'}_1920x1080.png`;
      a.click();
    };
  });
  detailEl.querySelectorAll<HTMLButtonElement>('.copy').forEach((b) => {
    b.onclick = async () => {
      await navigator.clipboard.writeText(m.prompt[b.dataset.k as 'kling' | 'magnific']);
      b.textContent = 'Copied';
      b.classList.add('done');
      setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('done'); }, 1400);
    };
  });
  detailEl.querySelectorAll<HTMLButtonElement>('.tab').forEach((t) => {
    t.onclick = () => {
      detailEl.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === t));
      const proof = t.dataset.tab === 'proof';
      detailEl.querySelector('.screens')!.classList.toggle('proof', proof);
      const col = detailEl.querySelector<HTMLElement>('.proofcol');
      const vid = detailEl.querySelector('video');
      if (col) col.hidden = !proof;
      if (vid) {
        if (proof) { vid.currentTime = 0; dv.player.u = 0; setPlaying(true); vid.play(); } else vid.pause();
      }
    };
  });
}

function closeDetail(restore = true) {
  if (detailView) stage.remove(detailView);
  detailView = null;
  minimap = null;
  if (!restore) return;
  detailEl.classList.remove('open');
  detailEl.innerHTML = '';
  document.body.classList.remove('locked');
  for (const v of cardViews) v.enabled = true;
}

function step(d: number) {
  const visible = moves.filter(matches);
  const cur = visible.findIndex((m) => m.id === location.hash.slice(1));
  location.hash = visible[(cur + d + visible.length) % visible.length].id;
}

function route() {
  const m = moves.find((x) => x.id === location.hash.slice(1));
  if (m) openDetail(m);
  else closeDetail();
}
window.addEventListener('hashchange', route);
window.addEventListener('keydown', (e) => {
  if (!detailView) return;
  if (e.key === 'Escape') location.hash = '';
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
    e.preventDefault();
    detailEl.querySelector<HTMLButtonElement>('.play')?.click();
  }
});
route();

// Dev-only handle for checking frames from the console.
if (import.meta.env.DEV) Object.assign(window, { __stage: stage, __moves: moves });
