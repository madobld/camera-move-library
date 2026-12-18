# Camera Move Library

Reference library of camera moves for AI-generated archviz and masterplan video. Each move has a live
looping 3D preview, its lens and timing, a top-view path, and prompt wording for Kling and Magnific.
Start and end frames export as 1920×1080 PNG to use as first/last-frame inputs.

Live: https://madobld.github.io/camera-move-library/

## Run

```bash
npm install
npm run dev
```

## Add a move

Add one entry to `src/moves.ts` (camera keys, lens, duration, easing, scale, prompts, tips).
Scene coordinates are documented at the top of that file and in `src/scene.ts`.
When a real clip proves a prompt, put the video in `public/clips/` and set `clip` on the move:
it then shows as **Verified** with a Proof tab.

## How it renders

One WebGL renderer for the whole page: a fixed canvas over the page, with each preview drawn into its
card's rectangle using scissor viewports. Only cards on screen are rendered; the static shadow map is
rendered once.

Pushing to `main` builds and deploys via GitHub Actions (`.github/workflows/deploy.yml`).
