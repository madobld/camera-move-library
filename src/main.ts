import './style.css';
import * as THREE from 'three';
import { buildScene } from './scene';
import { Stage, type View } from './viewports';
import { Minimap } from './minimap';
import { easingLabel, sampleMove } from './camera';
import { moves, purposes, scales, sequences, difficultyLabel, type Move, type Purpose } from './moves';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const stage = new Stage(null, canvas);
stage.scene = buildScene(stage.renderer);

const app = document.getElementById('app')!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const byId = (id: string) => moves.find((m) => m.id === id)!;
const statusHtml = (m: Move) =>
  m.clip ? `<span class="status ok">Verified · ${esc(m.clip.model)}</span>` : `<span class="status">Untested</span>`;
const diffHtml = (m: Move) => `<span class="diff d${m.difficulty}" title="Expected difficulty for current video models">${difficultyLabel[m.difficulty]}</span>`;
const easeShort = (m: Move) => easingLabel[m.easing].replace(/ \(.*\)/, '');

const purposeBlurb: Record<Purpose, string> = {
  Establish: 'Set the scene: the site, its context and its scale.',
  Reveal: 'Hold something back, then show it.',
  Explain: 'Make the structure of the plan readable.',
  Experience: 'Put the viewer on the ground, at human scale.',
  Close: 'Pull away and leave the whole picture.',
};

/** Two moves join without a cut when one ends exactly where the next begins. */
function continuous(a: Move, b: Move) {
  const e = sampleMove(a, 1), s = sampleMove(b, 0);
  return e.pos.distanceTo(s.pos) < 0.5 && e.look.clone().sub(e.pos).normalize().distanceTo(s.look.clone().sub(s.pos).normalize()) < 0.01 && Math.abs(e.lens - s.lens) < 0.5;
}

// ---------------------------------------------------------------- page
let filter: string = 'All';
let scaleFilter: string = 'All';
const matches = (m: Move) => (filter === 'All' || m.purpose === filter) && (scaleFilter === 'All' || m.scale === scaleFilter);
const heroSeq = sequences[0];
const nMaster = moves.filter((m) => m.scale === 'Masterplan').length;

app.innerHTML = `
  <div class="wrap">
    <header class="hero">
      <div class="hero-text">
        <h1>Camera Move<br />Library</h1>
        <p class="intro">Camera moves for AI-generated architecture film, organised by what each shot does.
        Every move has a live preview, its lens and timing, and prompt wording for Kling and Seedance.
        Export the first and last frame to drive the real shot.</p>
        <dl class="stats">
          <div><dt>${moves.length}</dt><dd>moves</dd></div>
          <div><dt>${nMaster}</dt><dd>masterplan scale</dd></div>
          <div><dt>${sequences.length}</dt><dd>sequences</dd></div>
        </dl>
      </div>
      <figure class="hero-fig">
        <div class="hero-frame"></div>
        <div class="segbar hero-bar">${heroSeq.steps.map((id) => `<b style="flex:${byId(id).durationS}"><i></i></b>`).join('')}</div>
        <figcaption><span class="now"></span><a href="#seq-${heroSeq.id}" class="link">${esc(heroSeq.name)} sequence ↓</a></figcaption>
      </figure>
    </header>
    <div class="toolbar">
      <div class="filters">
        <div class="seg" role="tablist" aria-label="Scale"></div>
        <div class="chips" role="tablist" aria-label="Purpose"></div>
      </div>
      <div class="count"></div>
    </div>
    <main class="groups"></main>
    <section class="sequences">
      <div class="group-head"><h2>Sequences</h2><p>Moves that work back to back. Where one move ends on the next one's first frame, they join without a cut.</p></div>
      <div class="grid seq-grid"></div>
    </section>
    <footer>
      <span>${moves.length} moves · prompts marked <b>Untested</b> until a real clip proves them · difficulty is our expectation, not a test result.</span>
      <span>One scene, one WebGL renderer, scissored into every preview.</span>
    </footer>
  </div>
  <section class="detail" aria-modal="true" role="dialog"></section>`;

const chipsEl = app.querySelector('.chips')!;
const segEl = app.querySelector('.seg')!;
const groupsEl = app.querySelector('.groups')!;
const countEl = app.querySelector('.count')!;
const detailEl = app.querySelector<HTMLElement>('.detail')!;
const pageViews: View[] = [];

// ---- hero: the opener sequence on loop
{
  const seqMoves = heroSeq.steps.map(byId);
  const bars = [...app.querySelectorAll<HTMLElement>('.hero-bar i')];
  const now = app.querySelector<HTMLElement>('.hero-fig .now')!;
  const frame = app.querySelector<HTMLElement>('.hero-frame')!;
  let last = -1;
  const v = stage.add(frame, seqMoves, 0, (v) => {
    const { index } = v.player.segment;
    bars.forEach((b, i) => (b.style.width = i < index ? '100%' : i > index ? '0%' : `${(v.player.u * 100).toFixed(2)}%`));
    if (index !== last) { last = index; now.innerHTML = `<b>Now playing</b> ${esc(seqMoves[index].name)} · ${seqMoves[index].lensMm} mm`; }
  });
  frame.addEventListener('click', () => (location.hash = v.player.move.id));
  pageViews.push(v);
}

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
  const all = ['All', ...purposes.filter((c) => inScope.some((m) => m.purpose === c))];
  if (!all.includes(filter)) filter = 'All';
  chipsEl.innerHTML = all
    .map((c) => {
      const n = c === 'All' ? inScope.length : inScope.filter((m) => m.purpose === c).length;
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

// ---- library, grouped by purpose
for (const p of purposes) {
  const group = document.createElement('section');
  group.className = 'group';
  group.dataset.purpose = p;
  group.innerHTML = `<div class="group-head"><h2>${p}</h2><p>${purposeBlurb[p]}</p></div><div class="grid"></div>`;
  groupsEl.appendChild(group);
}
moves.forEach((m, i) => {
  const card = document.createElement('article');
  card.className = 'card';
  card.tabIndex = 0;
  card.dataset.id = m.id;
  card.innerHTML = `
    <div class="frame"></div>
    <div class="progress"><b></b></div>
    <div class="meta"><h3><span class="num">${pad(i + 1)}</span>${esc(m.name)}</h3><span class="cat">${m.scale} · ${m.category}</span></div>
    <div class="tags"><span class="tag">${m.lensMm} mm</span><span class="tag">${m.durationS} s</span><span class="tag">${easeShort(m)}</span>${diffHtml(m)}${statusHtml(m)}</div>
    <p class="best">${esc(m.bestFor)}</p>`;
  groupsEl.querySelector(`.group[data-purpose="${m.purpose}"] .grid`)!.appendChild(card);
  const bar = card.querySelector<HTMLElement>('.progress b')!;
  // stagger start times so the grid doesn't move in lockstep
  const v = stage.add(card.querySelector('.frame')!, m, (i * 1.7) % m.durationS, (v) => {
    if (v.onScreen) bar.style.width = `${(v.player.u * 100).toFixed(2)}%`;
  });
  pageViews.push(v);
  card.addEventListener('click', () => (location.hash = m.id));
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = m.id; });
});

// ---- sequences
const seqGrid = app.querySelector('.seq-grid')!;
sequences.forEach((sq, si) => {
  const ms = sq.steps.map(byId);
  const total = ms.reduce((a, m) => a + m.durationS, 0);
  const card = document.createElement('article');
  card.className = 'card seq';
  card.id = `seq-${sq.id}`;
  const steps = ms
    .map((m, i) => {
      const join = i === 0 ? '' : continuous(ms[i - 1], m) ? '<span class="join cont" title="Continuous: same frame">→</span>' : '<span class="join cut" title="Cut">cut</span>';
      return `${join}<a class="step" href="#${m.id}" data-i="${i}">${esc(m.name)}</a>`;
    })
    .join('');
  card.innerHTML = `
    <div class="frame"></div>
    <div class="segbar">${ms.map((m) => `<b style="flex:${m.durationS}"><i></i></b>`).join('')}</div>
    <div class="meta"><h3><span class="num">S${si + 1}</span>${esc(sq.name)}</h3><span class="cat">${total} s · ${ms.length} moves</span></div>
    <div class="steps">${steps}</div>
    <p class="best">${esc(sq.description)}</p>`;
  seqGrid.appendChild(card);
  const bars = [...card.querySelectorAll<HTMLElement>('.segbar i')];
  const links = [...card.querySelectorAll<HTMLElement>('.step')];
  const v = stage.add(card.querySelector('.frame')!, ms, si * 3, (v) => {
    if (!v.onScreen) return;
    const { index } = v.player.segment;
    bars.forEach((b, i) => (b.style.width = i < index ? '100%' : i > index ? '0%' : `${(v.player.u * 100).toFixed(2)}%`));
    links.forEach((l, i) => l.classList.toggle('on', i === index));
  });
  card.querySelector('.frame')!.addEventListener('click', () => (location.hash = v.player.move.id));
  pageViews.push(v);
});

function applyFilter() {
  let n = 0;
  groupsEl.querySelectorAll<HTMLElement>('.group').forEach((g) => {
    let shown = 0;
    g.querySelectorAll<HTMLElement>('.card').forEach((c) => {
      const show = matches(byId(c.dataset.id!));
      c.style.display = show ? '' : 'none';
      if (show) shown++;
    });
    g.style.display = shown ? '' : 'none';
    n += shown;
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
        <div class="crumbs"><button class="iconbtn back">← Library</button><span>${pad(idx + 1)} / ${pad(moves.length)}</span><span>${m.purpose} · ${m.scale} · ${m.category}</span></div>
        <div class="d-nav"><button class="iconbtn prev" title="Previous (←)">←</button><button class="iconbtn next" title="Next (→)">→</button></div>
      </div>
      <div class="d-body">
        <div>
          <div class="d-title"><div class="badges">${diffHtml(m)}${statusHtml(m)}</div><h2>${esc(m.name)}</h2><p>${esc(m.description)}</p></div>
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
          <div class="hud" aria-label="Camera readout">
            <span><small>TC</small><b class="h-tc">00:00:00:00</b></span>
            <span><small>Lens</small><b class="h-lens">${m.lensMm} mm</b></span>
            <span><small>Height</small><b class="h-y">–</b></span>
            <span><small>Speed</small><b class="h-v">–</b></span>
            <span><small>Tilt</small><b class="h-tilt">–</b></span>
          </div>
          <div class="exports">
            <button class="btn" data-u="0">↓ Start frame <small>PNG 1920×1080</small></button>
            <button class="btn" data-u="1">↓ End frame <small>PNG 1920×1080</small></button>
          </div>
          <div class="prompts">
            ${(['kling', 'seedance'] as const)
              .map((k) => `<div class="prompt"><header><b>${k === 'kling' ? 'Kling' : 'Seedance'}</b>
                <button class="iconbtn copy" data-k="${k}">Copy</button></header><p>${esc(m.prompt[k])}</p></div>`)
              .join('')}
          </div>
          <p class="formula">Kling: [camera move + direction + speed], [lens / height], [subject], [what stays still / no cuts]<br />Seedance: [subject], [one camera move + speed], [lens / height], [what stays fixed], single continuous shot</p>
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
              <dt>Purpose</dt><dd>${m.purpose}</dd>
              <dt>Difficulty</dt><dd>${difficultyLabel[m.difficulty]} <span style="color:var(--dim)">(expected)</span></dd>
              <dt>Best for</dt><dd style="text-align:right;color:var(--muted)">${esc(m.bestFor)}</dd>
            </dl>
          </div>
        </aside>
      </div>
    </div>`;
  detailEl.classList.add('open');
  detailEl.scrollTop = 0;
  document.body.classList.add('locked');
  for (const v of pageViews) v.enabled = false;

  const playBtn = detailEl.querySelector<HTMLButtonElement>('.play')!;
  const range = detailEl.querySelector<HTMLInputElement>('input[type=range]')!;
  const time = detailEl.querySelector<HTMLElement>('.time')!;
  minimap = new Minimap(detailEl.querySelector('.minimap')!, detailEl.querySelector('.profile')!, m);
  const h = minimap.heights();
  detailEl.querySelector('.hrange')!.textContent = `${fm(h.start)} m → ${fm(h.end)} m`;

  const hud = (sel: string) => detailEl.querySelector<HTMLElement>(sel)!;
  const [hTc, hY, hV, hTilt] = ['.h-tc', '.h-y', '.h-v', '.h-tilt'].map(hud);
  detailView = stage.add(detailEl.querySelector('.big')!, m, 0, (v) => {
    const u = v.player.u;
    if (document.activeElement !== range) range.value = String(Math.round(u * 1000));
    time.textContent = `${v.player.t.toFixed(1)} / ${m.durationS.toFixed(1)} s`;
    minimap?.draw(u);
    // camera readout: timecode at 25 fps, height, speed and tilt from the sampled path
    const du = 0.004, ua = Math.min(u, 1 - du);
    const a = sampleMove(m, ua), b = sampleMove(m, ua + du), s = sampleMove(m, u);
    const fr = Math.floor(v.player.t * 25);
    hTc.textContent = `00:00:${pad(Math.floor(fr / 25))}:${pad(fr % 25)}`;
    hY.textContent = `${s.pos.y.toFixed(s.pos.y < 10 ? 1 : 0)} m`;
    hV.textContent = `${(a.pos.distanceTo(b.pos) / (du * m.durationS)).toFixed(1)} m/s`;
    const d = s.look.clone().sub(s.pos);
    hTilt.textContent = `${THREE.MathUtils.radToDeg(Math.atan2(d.y, Math.hypot(d.x, d.z))).toFixed(0)}°`;
  });
  const dv = detailView;
  const setPlaying = (p: boolean) => { dv.player.playing = p; playBtn.innerHTML = p ? ICON_PAUSE : ICON_PLAY; };
  playBtn.onclick = () => {
    if (dv.player.progress >= 1) dv.player.progress = 0;
    setPlaying(!dv.player.playing);
  };
  range.oninput = () => { setPlaying(false); dv.player.progress = Number(range.value) / 1000; };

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
      await navigator.clipboard.writeText(m.prompt[b.dataset.k as 'kling' | 'seedance']);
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
        if (proof) { vid.currentTime = 0; dv.player.progress = 0; setPlaying(true); vid.play(); } else vid.pause();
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
  for (const v of pageViews) v.enabled = true;
}

function step(d: number) {
  const visible = moves.filter(matches);
  const cur = visible.findIndex((m) => m.id === location.hash.slice(1));
  location.hash = visible[(cur + d + visible.length) % visible.length].id;
}

function route() {
  if (location.hash.startsWith('#seq-')) {
    closeDetail();
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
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
