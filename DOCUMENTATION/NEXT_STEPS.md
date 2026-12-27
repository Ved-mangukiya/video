# Next Steps — Claude Opus 5.6 High-Effort Polishing Guide

Prioritized roadmap for continuing **PROJECT: A LIFE IN MOTION** seamlessly without rebuilding:

1. **Per-Stage Visual QA & Interior Enrichment (Stages 02–07)**
   - Render dedicated 1080p stills for Stages `02`, `03`, `04`, `05`, `06`, and `07`.
   - Enrich furniture detail (framed family photographs using CanvasTextures showing Arjun growing up across rooms, classroom wall charts & clock hands, kitchen utensils, balcony potted plants, power switchboards).
2. **Real Licensed Audio Assets (`AUDIO/`)**
   - Install `git lfs install` locally, place licensed 48kHz WAV recordings (real newborn cry, Surat morning traffic, Enfield/Activa pass-by, neem birds, ceiling fan hum, monsoon rain on tin roof) inside `AUDIO/`, and point `wavFile` entries in `AUDIO/spatial_manifest.json` at them.
   - Extend `scripts/spatial_audio_71.py` to read `wavFile` WAV streams directly alongside the existing procedural synth fallback.
3. **Hero Architecture & Surat Authenticity**
   - Install/bundle `NotoSansGujarati-Regular.ttf` and add authentic bilingual Gujarati + English signage.
   - Add hero micro-details on Surat streets: transformer box, electrical meter boards, roadside tea kettle steam curl, curb weathering decals, painted shop pillars, slight asphalt potholes with puddles.
4. **Character Refinement**
   - Replace cylindrical limbs in `characterSystem.tsx` and `SuratCharacters.tsx` with smooth lathe-turned anatomical limbs + dedicated `Nurse`, `Doctor`, `Mother`, `Spouse`, and `Child` profiles.
5. **Hero Offline Simulations (Optional Blender / glTF)**
   - For close-up hero shots, optionally bake cloth blankets/curtains or water-pour meshes in Blender as glTF/GLB (`ASSETS/SIMULATIONS/`, Git LFS) and import via `@react-three/drei`'s `useGLTF`.
6. **Final Master Render & 7.1 Mux**
   - Dispatch `.github/workflows/render_parallel.yml` (20 parallel workers) for `ALifeInMotion-Landscape` (`1920×1080`), then mux the video with the final 7.1 EAC-3/AAC surround track via FFmpeg (`-c:v copy -c:a eac3`).
