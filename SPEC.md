# Camera Move Library — spec

A web reference library of camera moves for AI-generated archviz and masterplan video.
Each move has a looping 3D preview, its lens and timing, and the prompt wording to use in
Kling / Magnific video models.

**Primary goal:** showcase for the Executive Director session (Mon 21 Dec 2026): proof that the
team can build its own tools with AI. **Secondary goal:** a real reference for future projects.

## Stack
- Vite + vanilla three.js (no framework needed), TypeScript optional.
- All move data in one file: `src/moves.ts` (or `moves.json`). Adding a move = adding one entry.
- Deploy to GitHub Pages (repo: `madobld/camera-move-library`), same setup as `madobld/tsl-ocean`.

## Scene (shared by every preview)
Generic, abstract "architectural model" look — white/light grey massing, soft sun, subtle AO feel,
dark background. No real project geometry.
- A small masterplan: grid of low blocks (2–6 storeys), one hero tower (~120 m), a podium building,
  a waterfront edge with a flat water plane, a promenade line, a row of simple palm/tree proxies
  (cylinder + sphere), and a short wall/foreground element for reveal moves.
- Real scale in metres. One scene, built once, reused by all previews.

## Moves (12)
Each entry: `id, name, category, description, bestFor, lensMm, durationS, easing,
cameraKeys (positions + look targets over time), prompt.kling, prompt.magnific, tips, clip (optional)`.

| # | Move | Category | Notes |
|---|------|----------|-------|
| 1 | Slow push-in | Dolly | Eye level toward hero facade, 35 mm |
| 2 | Pull-back reveal | Dolly | Starts tight on entrance, ends showing the whole building |
| 3 | Orbit 90° | Orbit | Around hero tower, constant height, 24 mm |
| 4 | Crane up + tilt down | Crane | Rises from street level, ends looking down at the plan |
| 5 | Drone flyover | Aerial | Forward over the masterplan at ~120 m, slight descent |
| 6 | Plan-to-street dive | Aerial | Top-down plan view descending to eye level at a street (Mina Zayed idea) |
| 7 | Lateral truck | Truck | Slides along the waterfront promenade, parallax on trees |
| 8 | Foreground reveal | Truck | Passes behind a wall/palm to reveal the building |
| 9 | Tilt-up | Pan/Tilt | Locked position at the base, tilts up to the tower crown |
| 10 | Top-down drift | Aerial | Straight-down masterplan view, slow drift + slight rotation |
| 11 | Low tracking | Tracking | Low height (~1 m) along the promenade, 24 mm |
| 12 | Rise over wall | Crane | Pedestal up from behind a wall to reveal the site |

## Page layout
- **Header:** title, one-line intro, filter chips by category.
- **Grid of cards:** each card has a live looping preview (autoplay, muted feel), move name,
  lens · duration · easing tags, and the "best for" line.
- **Detail view (click a card):** large preview, a top-view minimap drawing the camera path
  (with direction arrows), playback scrubber, the Kling and Magnific prompts with copy buttons,
  tips, and — when available — the real AI clip beside the preview ("Proof" tab).
- **Export buttons:** download the start frame and end frame as PNG (1920×1080) to use as
  first/last-frame inputs. This is the bridge to real projects.

## Performance
- One WebGL renderer for the whole page. Draw each visible card with scissor/viewport into
  its own rect (IntersectionObserver to only render cards on screen). Don't create 12 renderers.
- Must open fast and stay smooth on a laptop during the meeting.

## Look
Dark, cinematic, minimal. One accent colour. Clean sans typography, generous spacing.
Should look like a product, not a demo.

## Prompts
Prompts are starting points, marked **"Untested"** until a real clip proves them; once a clip
is added, the move is marked **"Verified"** with the model name. Write prompts as:
`[camera move + direction + speed], [lens/height], [subject], [what stays still / no cuts]`.

## Proof of concept (if time allows)
For 2–3 moves, generate a real clip in Magnific (built in a Space, with the exported start/end
frames as keyframes) and add it to `clip` in the move entry, with model name and date.

## Out of scope
Camera blocking/editing UI (Magnific Places already does this), user accounts, backend.
