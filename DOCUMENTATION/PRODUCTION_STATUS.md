# Production Status — Honest Feature Matrix

| Component | Status | Notes |
| --- | --- | --- |
| Existing QA Replay Studio (`WrapperScene3D`, `DiagnosticTimeline2D`, `PropsShowcase3D`) | **Implemented & Tested** | Upgraded PBR & CameraRig; 1080p stills visually verified |
| Real-World Surat Street (`SuratStreet3D`, `SuratEnvironment`) | **Implemented & Tested** | Kshetrapal heritage + Ghod Dod Rd, neem leaf cards, GJ-05 vehicles, NPCs, skyline; visually verified |
| Layered Cambered Indian Road (`SuratRoad.tsx`) | **Implemented & Tested** | Parabolic crown, patches, manholes, speed breaker, grates, zebra aligned to crown, wet puddles |
| Stage 01 Hospital (`Stage01Hospital.tsx`) | **Implemented & Tested** | Exterior portico, windows, GJ-05 ambulance, glazed corridor, nurse, closed wing door (no childbirth); visually verified |
| Stages 02–07 Interiors & Courtyards (`LifeStages02To08.tsx`) | **Implemented & Typechecked** | Shared family home shell, wind curtains, fans, toys, school desks, laptop, office, family table (awaiting dedicated per-stage still QA) |
| Stage 08 Old Age (`Stage08OldAge`) | **Implemented & Tested** | Grounded armchair, warm bounce fill, window bird, sheer curtains, silver-haired Arjun w/ cane & shawl; visually verified |
| 8-Stage Character System (`Protagonist3D`) | **Implemented & Tested** | Side-by-side `CharacterLineup-Landscape` visually verified |
| Native 7.1 Surround Audio Pipeline (`scripts/spatial_audio_71.py`) | **Implemented & Tested (Procedural Signals)** | Verified 8ch 48kHz PCM WAV + stereo downmix, peak headroom safe, zero clipping; placeholder synth ready for real licensed WAV field recordings |
| FPV / Spline Camera Rig (`cameraRigs.ts`) | **Implemented & Tested** | Used in `Stage01-Hospital-Landscape` & `ALifeInMotion` |
| Wind Cloth Curtain / Wet Puddles / Rain / Birds | **Implemented & Tested (Shader/Procedural)** | Not baked FLIP/XPBD caches (Blender/Houdini unavailable on VM) |
| Full 70s MP4 Video Render & Muxed 7.1 Track | **Planned / Pending** | Run on machine with `ffmpeg` or via 20-worker GitHub Actions workflow |
| Licensed Real-World Foley WAV Recordings | **Planned / Pending** | Drop into `AUDIO/` via Git LFS and set `wavFile` in `AUDIO/spatial_manifest.json` |
| Gujarati Script Signage Fonts | **Blocked on Local VM Font** | Add `NotoSansGujarati-Regular.ttf` to `public/fonts/` for bilingual signs |
