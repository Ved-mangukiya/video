# Tools in This Project

Versions read on 29 December 2026 from `node_modules/` and the installed programs of the project Mac. Outside tools that were checked and accepted or refused are in [TOOL_COMPATIBILITY_MATRIX.md](DOCUMENTATION/TOOL_COMPATIBILITY_MATRIX.md).

## Packages (`package.json`)

| Package | Version | Job |
| --- | --- | --- |
| `remotion`, `@remotion/cli`, `@remotion/renderer` | 4.0.551 | Turns React scenes into pictures and video, frame by frame |
| `@remotion/three` | 4.0.551 | Ties the 3D scene to Remotion's frame number |
| `three` | 0.169.0 | 3D engine |
| `@react-three/fiber`, `@react-three/drei` | 8.18.0, 9.122.0 | 3D scenes written as React components |
| `@react-three/postprocessing`, `postprocessing` | 2.19.1, 6.39.6 | Glow in the older demo scenes |
| `gsap` | 3.15.1 | Installed. Nothing in `src/` or `libraries/` imports it: it runs on its own clock, and the film may only follow the frame number |
| `react`, `typescript` | 18.3.1, 5.9.3 | Base |

## Programs

| Program | Here | Job |
| --- | --- | --- |
| Node | 24.19.0 (the GitHub workflow uses 22) | Renders and checks |
| Python | 3.15.0 | Sound, downloads, Blender scripts |
| `ffmpeg`, `ffprobe` | 9.0.2 | Joins the parts, adds sound, checks files |
| Chrome Headless Shell | Downloaded by Remotion | Draws the frames. Only `--gl=swangle` works on this Mac |
| Blender | 4.5.18 LTS | Track B and the test of the file formats |

## Libraries of our own

| What | Where | Used by |
| --- | --- | --- |
| Voice tags such as `[whispers]` | `libraries/audio/voiceTags.ts` | Captions, which leave the tags out |
| Picture effects | `libraries/effects/ShaderPresets.tsx` | The three older demo compositions |
| List of 40 effects | `libraries/fx/effectsCatalog.json` | `scripts/check_catalogs.mjs` |
| 510 sound recipes in 16 groups | `libraries/audio/sfxCatalog.json` | The film's mixes use a few; `scripts/sfx_synth.py` makes a sound from any of them |
| Older sound helpers | `libraries/audio/sfxLibrary.ts`, `libraries/audio/audioTransitions.ts`, `scripts/audio_master.py` | Nothing in the film |
| 12 showcase objects | `src/components/SceneProps3D.tsx` | `PropsShowcase3D`, `WrapperScene3D` |

The sound of the film is made by `scripts/audio/`. See [AUDIO_GUIDE.md](DOCUMENTATION/AUDIO_GUIDE.md).
