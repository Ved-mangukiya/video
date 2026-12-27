# QA Replay Studio

Programmatic 2D and 3D video rendering engine built with **Remotion**, **Three.js**, **React Three Fiber**, **Postprocessing**, **GSAP**, and **FFmpeg** for automated bug-report walkthroughs, incident timelines, and telemetry visualizations.

## Key Capabilities
- **Dual Render Tiers**:
  - `DiagnosticTimeline2D`: Clean vector diagnostic timeline with modular header and synced captions.
  - `WrapperScene3D`: Full WebGL 3D pipeline featuring procedural beveled geometry, PBR materials, `InstancedMesh` architecture, custom GLSL floor wave shader, deterministic atmospheric particles, selective Bloom + ACES Filmic tone mapping, and a 4th-wall-break opening hook.
- **Data-Driven Modular Config (`config/studio.config.json`)**: Swap logos, header titles, color tokens, bilingual (`en` / `hi`) ElevenLabs-tagged captions, stage cards, and the 5-second closing card without touching React components.
- **20-Job Parallel Cloud Rendering**: `.github/workflows/render_parallel.yml` shards any composition across 20 parallel GitHub Actions runners and stitches slices with FFmpeg.

## Quick Start
```bash
npm install
npm run typecheck
node scripts/render_chunk.mjs --worker 0 --total-workers 1 --composition WrapperScene3D-Portrait --duration-sec 6 --out-dir renders
node scripts/qa_verify.mjs renders/chunk_00.mp4
```