# Physics & Simulation Guide

## Implemented Deterministic Systems (`src/lifeInMotion/physicsSystems.tsx`)
1. **`ClothCurtain`**: Vertex-shader pleated cloth sheet pinned strictly at the top rod (`uv.y == 1.0`). Gravity weighting `(1 - uv.y)^1.55` drives smooth dual-harmonic wind sway with subtle woven fabric self-shadowing.
2. **`WetRoadPuddleLayer`**: Custom GLSL Fresnel puddle mask pooled near gutters (`abs(x) -> 4.1m`), varied asphalt wetness, and concentric raindrop impact ripples.
3. **`RainAndDroplets`**: GPU-instanced falling rain streaks (`InstancedMesh`) with slight wind slant and deterministic wrap.
4. **`AmbientBird`**: Articulated 3D pigeon/sparrow supporting perched head-bobbing and flying wing-beat kinematics.
5. **`CeilingFan`**: Deterministic 3-blade Indian ceiling fan rotation driven by `time`.

## Honest Technical Limitations
- Full offline **FLIP fluid pouring/splashes** and **XPBD self-colliding cloth caches** (blankets/sarees wrapping around bodies) require Blender/Houdini offline baking — not natively executable inside headless Chromium/Three.js.
- Recommended upgrade path: Bake hero Alembic/glTF caches in Blender (`.glb` / `.abc` tracked via Git LFS under `ASSETS/SIMULATIONS/`) and mount via Drei `useGLTF` inside the target life-stage component.
