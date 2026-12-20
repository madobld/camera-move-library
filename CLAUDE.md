# Camera Move Library

A web reference library of camera moves for AI-generated archviz and masterplan video. Each move has
a looping 3D preview, its lens and timing, a top-view camera path, and prompt wording for Kling and
Seedance. Start/end frames export as 1920×1080 PNG to use as first/last-frame inputs in video models.

- **Live:** https://madobld.github.io/camera-move-library/
- **Repo:** `madobld/camera-move-library` (branch `main`)
- **Spec:** `SPEC.md` (the original brief; read it for intent)

## Why it exists

1. **Primary:** showcase for the Executive Director session on **Mon 21 Dec 2026**: proof the team can
   build its own tools with AI. It must open fast, run smoothly on a laptop and look like a product.
2. **Secondary:** a real reference for future archviz / masterplan video projects.

## Run

```bash
npm install
npm run dev      # http://localhost:5174/camera-move-library/ (port set in .claude/launch.json)
npm run build    # tsc --noEmit + vite build → dist/
```

Pushing to `main` deploys automatically (`.github/workflows/deploy.yml`, GitHub Actions → Pages).

## Stack and files

Vite + TypeScript + vanilla three.js (0.187). No framework.

| File | What it does |
|---|---|
| `src/moves.ts` | **All content.** Every move, and the sequences. Adding a move = adding one entry. Scene coordinates are documented at the top. |
| `src/scene.ts` | The one shared scene, built once: masterplan, hero tower, sky, sun, context city. |
| `src/viewports.ts` | `Stage` (the single renderer) and `Player` (plays one move or a sequence, loops). Also `capture()` for PNG export. |
| `src/camera.ts` | Easing functions, lens → FOV, camera path sampling (time-aware Hermite spline through keys). |
| `src/minimap.ts` | 2D top-view map: footprints, camera path with arrows, live camera and view cone, height profile. |
| `src/main.ts` | Page: hero, filters, purpose groups, sequence cards, detail view, hash routing, keyboard shortcuts. |
| `src/style.css` | All styling. Dark, one accent colour (`--accent: #f0a840`). |

## Key decisions (and why)

- **One WebGL renderer for the whole page** (spec requirement). A fixed full-viewport canvas sits *above*
  the page with `pointer-events: none`; each preview is drawn into its element's screen rect with
  `setViewport` + `setScissor`. An IntersectionObserver means only on-screen previews render.
  - Consequence: **nothing can be drawn on top of a preview in HTML** (the canvas covers it). Put
    overlays below/beside the preview (e.g. the camera readout row), or draw them in WebGL.
  - The canvas is cleared every frame with a transparent clear colour, reset explicitly because
    `scene.background` overwrites it on each render.
  - While the detail view is open, all page views are disabled so only the large preview renders.
  - **Rounded preview corners** come from a WebGL corner mask (`cornerMask` in `viewports.ts`), not CSS:
    after each preview renders, a quad erases the pixels outside a rounded rect. The radius is read
    from the element's own CSS `border-radius`, so change the radius in `style.css`. Exported PNGs stay square.
- **Static shadow map:** the model never moves, so `shadowMap.autoUpdate = false` and it renders once.
- **Few draw calls:** buildings are merged into one mesh per material; trees are instanced.
- **"Model" look without post-processing:** storey lines and ground-contact darkening are done in the
  material shader (`modelMaterial` in `scene.ts`). No SSAO, because post-processing per scissored
  viewport is expensive. Kept deliberately simple.
- **Real scale in metres.** Hero tower at (0, 110), 120 m. Boulevard on x = 0. Promenade z 185–205, water
  beyond z 206. Diagonal greenway on the line x = z. Grey context city out to ±770 m so high shots
  never run out of ground. Full layout is in the comments at the top of `scene.ts` and `moves.ts`.
- **Lens convention:** full-frame mm (36 mm wide sensor), converted to three.js vertical FOV per aspect.
- **Masterplan-first.** The user asked for more moves from height that cover a whole masterplan: 11 of
  19 moves are masterplan scale.
- **Organised by purpose, not camera mechanics:** Establish, Reveal, Explain, Experience, Close. Cards
  sort in that story order, masterplan scale first within each group. A scale filter (Masterplan /
  Building / Street) and purpose chips sit on top.
- **No test-status labels:** the user dropped both the Untested and Verified badges on 2026-12-21 (no time to test before the meeting). A move with a real clip (`clip` on the move) still gets a Proof tab. Difficulty (Reliable / Needs keyframes / Hard) is
  marked on the page as an expectation, not a test result.
- **Sequences:** a join is shown as continuous (→) only when one move ends exactly on the next move's
  first frame (checked in code by `continuous()` in `main.ts`); otherwise it's labelled "cut".
  `top-down-descent` was built to end exactly on `plan-to-street`'s start frame.
- **Deploy via GitHub Actions**, not the "serve `main` root" setup used by `madobld/tsl-ocean`, because
  Vite needs a build step. Same URL pattern.
- **Style guidance from the user:** keep it presentable and restrained, "not too crazy". Polish over
  new features.

## Current state (2026-12-20)

- 19 moves:
  - Establish: masterplan-orbit, top-down-descent, drone-flyover, coastline-truck, orbit-90
  - Reveal: aerial-tilt-reveal, descending-spiral, pull-back-reveal, rise-over-wall, foreground-reveal
  - Explain: plan-to-street, axial-approach, top-down-drift
  - Experience: push-in, tilt-up, lateral-truck, low-tracking
  - Close: masterplan-pull-out, crane-up-tilt-down
- 3 sequences: masterplan-opener (descent → dive, continuous; then cut to low tracking),
  waterfront-arrival, landmark-to-plan.
- Page: hero preview playing the opener sequence, purpose groups, sequence cards, detail view with
  minimap + height profile, scrubber, camera readout (timecode at 25 fps, lens, height, speed, tilt),
  prompts with copy buttons, tips, start/end PNG export.
- URLs: `#<move-id>` opens a move's detail view; `#seq-<id>` scrolls to a sequence.
  Detail-view keys: ← → change move, Space play/pause, Esc close.
- Look: gradient sky with horizon haze, warm low late-afternoon sun from the south-west, cool fill,
  white model on a dark base, grey context city.
- Proof clips: **top-down-descent verified** (Kling 4.0, start + end frame, first take, 2026-12-20, `public/clips/`).
  It stayed plan-on with rigid buildings and landed on the end frame. Others are untested. No badge is shown either way.
- Checked: every move's start/middle/end frame was reviewed; 60 fps with 6 previews on screen in the
  desktop app's browser pane; live site loads with no console errors.

## Next steps

1. **Before Monday:** open the live site on the meeting laptop and check it's smooth. If it isn't,
   lower `setPixelRatio` in `viewports.ts` (currently capped at 1.75) or the shadow map size in
   `scene.ts` (4096).
2. **Proof clips (optional, user said "not now" for the moment):** for 2–3 masterplan moves, export
   start/end frames, generate clips in a Magnific Space with them as keyframes, put the videos in
   `public/clips/`, and set `clip: { src, model, date }` on the move. Good candidates: top-down-descent
   + plan-to-street (they chain), masterplan-orbit, axial-approach.
3. After real clips: update each move's `difficulty` and tips from what actually happened.
4. Possible later polish (only if asked): letterbox / framing guides drawn in WebGL, more sequences,
   a print/one-page summary for the meeting.

## Working notes

- Debug handle in dev only: `window.__stage` and `window.__moves`. Example contact sheet of frames:
  `__stage.capture(move, u, 480, 270)` returns a PNG data URL for any move at progress `u`.
- `Player.u` = progress through the current move; `Player.progress` = progress through the whole
  sequence (the same thing for a single move). Set `progress` to scrub.
- Camera keys: `{ t, pos, look, roll?, lens? }`; `t` is 0–1 after easing. For straight-down views keep
  the look point a few metres off-axis (the direction sets which way is "up" on screen); use the
  `orbit()` helper in `moves.ts` for arcs and spirals.
- Durations stay ≤ 10 s to match what Kling / Seedance generate per clip.
- Prompt patterns: Kling `[camera move + direction + speed], [lens/height], [subject], [what stays still / no cuts]`; Seedance `[subject], [one camera move + speed], [lens/height], [what stays fixed], single continuous shot` (Seedance follows one named move per clip best and prefers positive phrasing).
- Out of scope (per spec): camera blocking/editing UI, accounts, backend.
