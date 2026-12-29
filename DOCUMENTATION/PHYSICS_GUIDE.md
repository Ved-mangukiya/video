# Physics & Simulation Guide

## What moves, and where it lives
Everything is worked out from the frame number, so any render worker can start at any frame.

1. **Curtains** (`src/world/Curtain.tsx`): pleated cloth pinned at the rod; the lower it hangs, the more the wind moves it.
2. **Wet ground** (`src/world/MirrorSurface.tsx`, `src/surat/world/road.tsx`): puddles by the gutters mirror the scene; rings spread where drops land.
3. **Rain** (`src/surat/world/rain.tsx`): slanted streaks, splashes, and drips from the roof edges that land in time with the sound.
4. **`AmbientBird`** (`src/lifeInMotion/physicsSystems.tsx`) and the pigeons on the ledges (`src/surat/world/pigeons.tsx`).
5. **`CeilingFan`** (`src/lifeInMotion/physicsSystems.tsx`): Deterministic 3-blade Indian ceiling fan rotation driven by `time`.

## Honest Technical Limitations
- Full offline **FLIP fluid pouring/splashes** and **XPBD self-colliding cloth caches** (blankets/sarees wrapping around bodies) require Blender/Houdini offline baking — not natively executable inside headless Chromium/Three.js.
- Recommended upgrade path: Bake hero Alembic/glTF caches in Blender (`.glb` / `.abc` tracked via Git LFS under `ASSETS/SIMULATIONS/`) and mount via Drei `useGLTF` inside the target life-stage component.
