# Creative Tool Registry

Verified rendering, 3D, motion, and verification tools configured in **QA Replay Studio**.

## 1. Installed Node / NPM Stack (`package.json`)
| Tool / Package | Version | Role |
| --- | --- | --- |
| `remotion`, `@remotion/cli`, `@remotion/renderer` | `^4.0.242` | Deterministic React video compositions & frame-range slice rendering |
| `@remotion/three` | `^4.0.242` | Frame-synced `<ThreeCanvas>` bridge between Remotion and R3F |
| `three`, `@types/three` | `^0.169.0` | Core WebGL 3D scene graph, PBR materials, GLSL shaders, instancing |
| `@react-three/fiber`, `@react-three/drei` | `^8.17.10` / `^9.114.3` | Declarative React 3D components, rounded beveled boxes, 3D text |
| `@react-three/postprocessing`, `postprocessing` | `^2.16.3` / `^6.36.4` | Selective Bloom and filmic post-processing composer (`multisampling={0}`) |
| `gsap` | `^3.12.7` | Easing curves and timeline choreography |

## 2. System & CI Binaries
| Binary | Status | Purpose |
| --- | --- | --- |
| `node` (`v22.23.5`) / `npm` | Available | Bundling, TypeScript check, Remotion renderer |
| `ffmpeg` / `ffprobe` (`6.1.1`) | Installed | Chunk concatenation, AAC 320kbps audio muxing, QA keyframe extraction |
| `google-chrome` / Remotion headless shell | Installed | Headless ANGLE/SwiftShader WebGL frame capture |
| `fonts-noto-core`, `fonts-lohit-deva` | Installed | Clean Latin + Hindi/Devanagari glyph rendering |

## 3. Procedural 3D Props & 510-Preset Audio DSP Engine
| Module | Path | Role |
| --- | --- | --- |
| `SceneProp3D` (8 procedural PBR props) | `src/components/SceneProps3D.tsx` | `portal-rings`, `document-stack`, `shield-emblem`, `academic-crest`, `arch-pavilion`, `passport-compass`, `growth-bars`, `terrace-lamp` |
| 510-Preset 3D SFX Catalog | `libraries/audio/sfxCatalog.json`, `libraries/audio/sfxLibrary.ts` | 16 categories covering risers, sub impacts, 4th-wall glass FX, paper/stamps, reverb tails, 3D binaural sweeps & ambience beds |
| Procedural SFX Synthesizer | `scripts/sfx_synth.py` | Generates 48kHz stereo spatial WAV/M4A cues from any preset ID |
| Cinematic Audio DSP & Mastering | `scripts/audio_master.py`, `libraries/audio/audioTransitions.ts` | Hall ending reverb tails (`ending-reverb`), 5s→15s slowed-to-rise filter curves (`rise-curve`), VO sidechain ducking & -14 LUFS `loudnorm` |

## 4. Optional External Extensions (Add When Needed)
- **3D Mesh/CAD Pipeline**: `wrong-nebula/sculta`, `wrong-nebula/hullyeah`, `wrong-nebula/bonedry`, `wrong-nebula/jolteon`, `shefq/blendrelay-mcp`
- **Local Video QA MCP**: `OAMaestro/video-vision-mcp` or `Kling-Keye/VibeVideoAgent`
- **HTML-to-MP4 Alternative**: `heygen-com/hyperframes`, `blixvip/NullMotion`
