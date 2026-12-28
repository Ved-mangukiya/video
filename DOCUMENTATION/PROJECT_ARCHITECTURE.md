# PROJECT: A LIFE IN MOTION — Project Architecture

## Engine & Stack
- **Framework**: Remotion `4.0.551` (deterministic frame-accurate video pipeline)
- **3D Engine**: Three.js `0.169.0` + `@react-three/fiber` `8.18` + `@react-three/drei` `9.122` + `@remotion/three` `4.0.551`
- **Post-Processing**: `@react-three/postprocessing` (disabled on *A Life in Motion* realistic film compositions for clean natural ACES Filmic grading)
- **Audio Pipeline**: Pure Python 3.12 native 8-channel 48kHz 7.1 surround renderer (`scripts/spatial_audio_71.py`) + existing 510-preset SFX catalog (`libraries/audio/sfxCatalog.json`)
- **Cloud Rendering**: 20-worker parallel GitHub Actions shard pipeline (`.github/workflows/render_parallel.yml`)

> **Important Honesty Note**: Blender / Houdini / XPBD fluid-cloth solvers and `ffmpeg` are not preinstalled on the build VM. All 3D geometry, PBR maps, vertex cloth sway, puddle ripple shaders, and 7.1 audio renders are authored deterministically inside TypeScript/GLSL/Python so every worker reproduces bit-identical frames and audio without external cloud downloads.

## Directory Structure
```text
src/
├── Root.tsx                            # Master Remotion composition registry
├── types.ts                            # Shared studio & Prop3DType schemas
├── three/
│   └── proceduralPBR.ts                # Legacy/gallery PBR & offline plaque generator
├── components/
│   ├── SceneEnvironment3D.tsx          # Vaulted gallery environment + CameraRig
│   └── SceneProps3D.tsx                # 12 procedural PBR showcase props
├── surat/
│   ├── suratTextures.ts                # Real-world Surat PBR maps, signs, foliage, skyline
│   ├── world/                          # The street, one file per job:
│   │   ├── worldLayout.ts              #   every position and height (road, plots, trees, poles, parked vehicles, wind)
│   │   ├── townBlocks.tsx, facadeKit.tsx, openings.tsx   # Houses, merged by street side; windows with a room traced behind the glass
│   │   ├── road.tsx, footpath.tsx, groundMesh.ts, rain.tsx   # Ground, wet film, falling rain, drips
│   │   ├── traffic.ts, Vehicles.tsx, chaiStall.tsx           # Moving and parked vehicles, tea stall
│   │   ├── localizedSignage.ts, signSheet.ts   # Every word on every board (en, hi + gu) and how it is painted
│   │   ├── materials.ts, worldConfig.ts        # Surface limits; weather presets; what a client version may change
│   │   ├── collisionAudit.ts           #   used by scripts/audit_street.mjs and audit_hospital.mjs
│   │   └── WorldQA.tsx                 #   fixed QA cameras: SuratWorldQA-Portrait / -Landscape
│   ├── vehicles/                       # Five vehicles, shared parts, QA studio, size audit
│   ├── SuratVehicles.tsx               # Re-exports the vehicles under their old names
│   ├── streetKit.ts, StreetLife.tsx    # Shops, cart, washing, poles, litter, people
│   └── SuratEnvironment.tsx            # Re-exports ./world for older imports
├── humans/                             # MakeHuman CC0 people, clothing, hair, poses
├── world/                              # Sky, sun, surfaces, scans, interiors, trees, curtains, neighbours
├── audio/SceneAudio.tsx                # Plays the mix of a composition when it exists
├── lifeInMotion/
│   ├── worldConstants.ts               # Shared 1m=1u scale, lighting moods, lens math, 8 stages
│   ├── cameraRigs.ts                   # Catmull-Rom spline & FPV drone banking camera rig
│   ├── physicsSystems.tsx              # Birds and ceiling fan
│   ├── characterSystem.tsx             # Unified 8-stage Protagonist3D ("Arjun") age system
│   └── stages/
│       ├── Stage01Hospital.tsx         # Tapi Memorial Hospital: porch, lobby, corridor, closed doors
│       ├── hospital/                   # Its layout, shell, equipment, doors, lights, floor and QA cameras
│       ├── hospitalFlicker.ts          # The one failing light, from frame numbers only
│       └── LifeStages02To08.tsx        # Stages 02–08 modular interiors & courtyards
└── compositions/
    ├── ALifeInMotion.tsx               # Master 8-stage film, Hospital, OldAge, Lineup, WetRain
    ├── SuratStreet3D.tsx               # Standalone cinematic Surat boulevard dolly
    ├── WrapperScene3D.tsx              # Upgraded 3D milestone corridor composition
    ├── PropsShowcase3D.tsx             # 12-prop PBR gallery walkthrough
    └── DiagnosticTimeline2D.tsx        # Original 2D explainer (preserved)

AUDIO/
└── spatial_manifest.json               # World-space 3D 7.1 surround source & listener manifest
scripts/
├── spatial_audio_71.py                 # Native 8ch 48kHz 7.1 WAV + stereo downmix renderer
├── sfx_synth.py                        # Legacy 510-preset SFX generator
├── audio_master.py                     # FFmpeg mastering helper
├── audit_street.mjs, audit_hospital.mjs   # Overlaps, clearances, wheels and feet on the ground, look-alikes
├── check_vehicles.mjs                  # Vehicle sizes, geometry and tyre clearance, in seconds
├── render_local.sh                     # MP4 with sound where Remotion's encoder does not start
├── audio/, textures/                   # Sound mixes; CC0 surface downloads
├── render_chunk.mjs                    # 20-worker parallel render shard CLI
└── qa_verify.mjs                       # ffprobe + keyframe extractor
DOCUMENTATION/                          # Complete Claude Opus handoff bible
```

## Determinism Contract
Every animation, camera spline, particle, cloth sway, fan rotation, raindrop, and spatial audio sample is driven purely by `frame / fps` (never `Date.now()`, `Math.random()`, or `useFrame(delta)`). This guarantees seamless frame-accurate parallel cloud rendering across 20 workers.
