# A Life in Motion — Photorealistic 3D Cinematic World (Surat, Gujarat)

Built on top of **QA Replay Studio** (`Remotion 4 + Three.js + React Three Fiber + Python 7.1 Spatial Audio`).
All eight human life stages — from birth (off-screen hospital storytelling) to old age — unfold inside a continuous, *Oppenheimer*-inspired real-world Surat environment with layered Indian roads, articulated 3D stick-man age progression, wind/rain/puddle physics, spline/FPV cameras, and native 8-channel 7.1 surround spatial audio.

> Original QA Replay Studio compositions (`WrapperScene3D`, `PropsShowcase3D`, `DiagnosticTimeline2D`) are preserved intact.

## Quick Start
```bash
npm ci
npm run typecheck

# Build & QC-validate all 540 unique 48kHz WAV sound assets + metadata
python3 scripts/build_sound_library_540.py

# Generate native 8-channel 48kHz 7.1 surround WAVs + stereo downmix previews
python3 scripts/spatial_audio_71.py --sequence stage01_hospital_opening --out-71 renders/audio/stage01_71.wav --downmix-stereo renders/audio/stage01_stereo.wav
python3 scripts/spatial_audio_71.py --sequence surat_street_ambience --out-71 renders/audio/surat_71.wav --downmix-stereo renders/audio/surat_stereo.wav

# Render key compositions (1920x1080, software WebGL)
npx remotion render src/index.ts Stage01-Hospital-Landscape renders/stage01_hospital.mp4 --gl=swangle
npx remotion render src/index.ts SuratStreet3D-Landscape renders/surat_street.mp4 --gl=swangle
npx remotion render src/index.ts SuratStreet3D-WetRain-Landscape renders/surat_wet_rain.mp4 --gl=swangle
npx remotion render src/index.ts ALifeInMotion-Landscape renders/a_life_in_motion.mp4 --gl=swangle
```

## Production Documentation & AI Handoff (Home ↔ Office ↔ Colab 96 GB GPU)
- **Heavy Rendered MP4s & Asset Cache (Google Drive ONLY):** https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N (ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
- [`PROMPTS.txt`](PROMPTS.txt) — **Pointer to the 5 master 2,000+ line prompts under `prompts/`**
- [`DOCUMENTATION/HOME_OFFICE_WORKFLOW.md`](DOCUMENTATION/HOME_OFFICE_WORKFLOW.md) — **M & K Advisor 4-video plan (Hindi Portrait first), Colab 96 GB GPU + Drive split, tense hospital + SFX, localized signage & timeless look**
- [`AUDIO/METADATA/AUDIO_INDEX.md`](AUDIO/METADATA/AUDIO_INDEX.md) — **540-asset sound library index, QC report & rebuild**
- [`DOCUMENTATION/BLENDER_CYCLES_PIPELINE.md`](DOCUMENTATION/BLENDER_CYCLES_PIPELINE.md) — **12-layer Cycles, MPFB2 humans, MediaPipe hands, rigged bird NLA & `blender-mcp` bridge**
- [`DOCUMENTATION/PROJECT_ARCHITECTURE.md`](DOCUMENTATION/PROJECT_ARCHITECTURE.md)
- [`DOCUMENTATION/SCENE_INDEX.md`](DOCUMENTATION/SCENE_INDEX.md)
- [`DOCUMENTATION/ASSET_MANIFEST.md`](DOCUMENTATION/ASSET_MANIFEST.md)
- [`DOCUMENTATION/CHARACTER_BIBLE.md`](DOCUMENTATION/CHARACTER_BIBLE.md)
- [`DOCUMENTATION/ENVIRONMENT_BIBLE.md`](DOCUMENTATION/ENVIRONMENT_BIBLE.md)
- [`DOCUMENTATION/CINEMATOGRAPHY_GUIDE.md`](DOCUMENTATION/CINEMATOGRAPHY_GUIDE.md)
- [`DOCUMENTATION/LIGHTING_GUIDE.md`](DOCUMENTATION/LIGHTING_GUIDE.md)
- [`DOCUMENTATION/AUDIO_GUIDE.md`](DOCUMENTATION/AUDIO_GUIDE.md)
- [`DOCUMENTATION/PHYSICS_GUIDE.md`](DOCUMENTATION/PHYSICS_GUIDE.md)
- [`DOCUMENTATION/GITHUB_WORKFLOW.md`](DOCUMENTATION/GITHUB_WORKFLOW.md)
- [`DOCUMENTATION/PRODUCTION_STATUS.md`](DOCUMENTATION/PRODUCTION_STATUS.md)
- [`DOCUMENTATION/WORK_DONE.md`](DOCUMENTATION/WORK_DONE.md) — what is finished
- [`DOCUMENTATION/NEXT_STEPS.md`](DOCUMENTATION/NEXT_STEPS.md) — what is left, in order