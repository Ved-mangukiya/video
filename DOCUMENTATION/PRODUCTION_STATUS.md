# Production Status — Honest Feature Matrix

| Component | Status | Notes |
| --- | --- | --- |
| Existing QA Replay Studio (`WrapperScene3D`, `DiagnosticTimeline2D`, `PropsShowcase3D`) | **Implemented & Tested** | Upgraded PBR & CameraRig; 1080p stills visually verified |
| Surat street (`src/surat/world/`) | **Implemented & Tested** | Town blocks on every side, moving traffic, tea stall, falling rain and puddle reflections; 19 fixed QA cameras; layout checked by `scripts/audit_street.mjs`. Draw-call and triangle limits are **not** met (see the QA report) |
| Layered Cambered Indian Road (`src/surat/world/road.tsx`) | **Implemented & Tested** | Parabolic crown, patches, manholes, speed breaker, grates, zebra aligned to crown, wet puddles |
| Stage 01 Hospital (`Stage01Hospital.tsx`, `stages/hospital/`) | **Implemented & Tested** | Porch, lobby, corridor, waiting father, walking nurse, monitor, one failing light, door that stays closed; 10 fixed QA cameras; checked by `scripts/audit_hospital.mjs` |
| Stages 02–07 Interiors & Courtyards (`LifeStages02To08.tsx`) | **Implemented & Tested** | One still of every stage viewed; true-size timber, neighbouring flats outside the windows |
| Stage 08 Old Age (`Stage08OldAge`) | **Implemented & Tested** | Grounded armchair, warm bounce fill, window bird, sheer curtains, silver-haired Arjun w/ cane & shawl; visually verified |
| 8-Stage Character System (`Protagonist3D`) | **Implemented & Tested** | Side-by-side `CharacterLineup-Landscape` visually verified |
| Scene sound, stereo and 7.1 (`scripts/audio/`) | **Implemented & Measured, not yet listened to** | Cues timed from the scene code; 30 checks in `scripts/audio/check_audio.mjs` |
| Five vehicles (`src/surat/vehicles/`) | **Implemented & Tested** | Within 3 % of published sizes; no part touches a tyre at full lock; triangle budgets exceeded (see the audit) |
| FPV / Spline Camera Rig (`cameraRigs.ts`) | **Implemented & Tested** | Used in `Stage01-Hospital-Landscape` & `ALifeInMotion` |
| Wind Cloth Curtain / Wet Puddles / Rain / Birds | **Implemented & Tested (Shader/Procedural)** | Not baked FLIP/XPBD caches (Blender/Houdini unavailable on VM) |
| Full 70s MP4 Video Render & Muxed 7.1 Track | **Planned / Pending** | Run on machine with `ffmpeg` or via 20-worker GitHub Actions workflow |
| Real recordings | **Partly done** | 24 sounds are real; footsteps, engines, siren, horns, crow and pigeon are synthetic |
| Gujarati and Devanagari signs | **Implemented & Tested** | Fonts bundled in `public/fonts/` |
