# Render speed: work that nobody sees

Three.js films are drawn without a graphics card on GitHub. We tested ways to skip hidden work and kept only what helped and changed no picture. Code: `src/world/hiddenPixels.tsx`, mounted in `CinemaCanvas`.

## What is on

**Shadows once per frame.** A shiny floor or wet road needs a second picture of the whole scene for its reflection. Three.js then made the same shadows twice. Now the first pass makes them and the next one uses them. Scenes without a mirror gain nothing. Three.js itself already skips single objects outside the view.

## Measured

Mac, 4 cores, `--gl=swangle`, 1920x1080. CPU seconds for one more drawn frame. Other jobs ran at the same time, so CPU seconds are given, not clock time. Start-up (models, surfaces, shaders) took about 110 to 160 CPU seconds and does not change.

| Scene | Off | On | Draw calls | Triangles |
|---|---|---|---|---|
| Hospital, frame 150 (mean of 3) | 29.6 | 27.2 (8 % less) | 601 to 474 | 1.59 M to 1.07 M |
| Dry street, frame 90 (no mirror, 2 runs) | 37.6 | 37.6 | 661 | 1.49 M |
| Wet street, frame 90 (mean of 2) | 60.1 | 53.7 (11 % less) | 1526 to 1222 | 2.93 M to 2.20 M |

Pictures with it on and off are the same in every pixel: hospital frame 150 and wet street frame 90, half size. Not measured: a GitHub runner, a real graphics card, a whole film.

## Tried and left out

| Idea | Result |
|---|---|
| Skip single copies of leaves, windows and railings outside the view | At most 7 % of the triangles in the dry street view. All geometry together is about 3 % of the time of that view. |
| Depth first (draw depth, then colour) | Slower: about 42 to 40 instead of 38 in the street, 29.4 instead of 27.5 in the hospital. |
| Near objects first, sky last | No gain in either scene. |
| Skip objects smaller than one pixel | There were none in the two test views. |
| Draw only the part of the mirror that the floor shows | 1 to 2 % alone, nothing clear on top of shadows once. |

The time goes into the surfaces that are seen, not into hidden ones.

## Switch it off

- One render: `REMOTION_HIDDEN_PIXELS=off npx remotion still ...`
- With `scripts/render_chunk.mjs`, use the input prop `{"hiddenPixels":"off"}`.

Check the rules: `node scripts/check_culling.mjs`. Compare two pictures: `node scripts/compare_stills.mjs off.png on.png`.

## The other two ways to save time

- **Cloud tests:** `render_parallel.yml` splits a film into 20, 30, 40 or 50 parts that are drawn at the same time. Every part pays the start-up again, so short films gain less from 50 parts.
- **Blender on Colab:** Cycles uses adaptive sampling: easy pixels, such as a flat wall or background, get fewer samples. It also keeps scene data between frames (`blender_pipeline/colab_render_runner.py`).
