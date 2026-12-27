# Creative Production Workflow

## 1. Ten-Step Creative Director Pipeline
1. **Understand**: Confirm platform, aspect ratios (`9:16` Portrait & `16:9` Landscape), target duration (with ±20s locale buffer), and language tracks (`en` / `hi`).
2. **Research**: Audit `config/studio.config.json`, assets, and audio tags (`libraries/audio/voiceTags.ts`).
3. **Art Direction**: Lock palette, typography, lighting mood, and shader finishing preset (`libraries/effects/ShaderPresets.tsx`).
4. **Storyboard**: Draft scene-by-scene beats with camera motion, 4th-wall hook timing, subtitle blocks, and 5-second signature end card.
5. **Technical Plan**: Select `DiagnosticTimeline2D` (flat vector) or `WrapperScene3D` (Three.js PBR + shaders + post-processing).
6. **Production**: Update JSON config or modular scene components; keep header, logo, and end card decoupled from core scene logic.
7. **Workprint Preview**: Render a short 4–12s test slice locally (`node scripts/render_chunk.mjs --duration-sec 6`).
8. **QA Audit**: Run `node scripts/qa_verify.mjs <video.mp4>` and inspect extracted PNG keyframes for framing, text legibility, and WebGL fidelity.
9. **Refinement**: Fix timing, font sizing, or camera bounds before full render.
10. **20x Parallel Cloud Delivery**: Dispatch `.github/workflows/render_parallel.yml` on GitHub Actions to render 20 parallel frame slices and stitch into a fast-start H.264 MP4 artifact.

## 2. Exporting Portrait & Landscape Variants
Run locally or via GitHub Actions `workflow_dispatch`:
- `WrapperScene3D-Portrait` (`1080×1920`) — `en` & `hi`
- `WrapperScene3D-Landscape` (`1920×1080`) — `en` & `hi`
- `DiagnosticTimeline2D-Portrait` (`1080×1920`) — `en` & `hi`
- `DiagnosticTimeline2D-Landscape` (`1920×1080`) — `en` & `hi`
