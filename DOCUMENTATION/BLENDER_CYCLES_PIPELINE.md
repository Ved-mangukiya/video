# Blender Cycles pipeline (Track B)

Track A is the Three.js / Remotion preview in `src/`. Track B is the Blender version in `blender_pipeline/`, meant for a Colab GPU. How to run the notebooks: [colab/README.md](../colab/README.md).

## State today

**Track B has never been run on a GPU, and no final picture exists.** Nobody can say yet how the people, the light or the render time turn out.

| Checked on this Mac (Blender 4.5.18, CPU) | Waits for the first Colab run |
| --- | --- |
| Hospital set builds and passes its own `--check` | GPU kernels, OptiX denoiser, memory use |
| Sign, ceiling light and siren timing equal the TypeScript for 600 frames | Drive speed and the cache on Drive |
| Both hospital film cameras equal the preview in path and view angle, frames 0 to 360 | Seconds per frame, credits |
| The three render gates, with a tiny test scene | MPFB2 people at full quality, cloth, hair, skin |
| Every command in both notebooks fits the options of the scripts | Downloads of Blender, MPFB2 and textures |

**Push before the first Colab run.** The notebooks copy the code from GitHub, so commits that are only on the local computer are missing there.

## Versions

- Blender 4.5.18 LTS. Blender 5 removed `scene.node_tree` and `action.fcurves`, which these scripts use.
- MPFB2 2.0.18 from extensions.blender.org, checked by SHA-256; the code accepts 2.0.12 or newer.
- 30 frames per second. The hospital and office shots are 12 s: frames 0 to 359.

## Files

Used by `colab/render_pipeline.ipynb`:

| File | Purpose |
| --- | --- |
| `colab_gpu_probe.py` | Small GPU test render; stops without a GPU |
| `colab_render_runner.py` | Renders the frames of a `.blend` with the three gates; skips finished frames |
| `hospital_set_build.py` | Hospital: front, lobby, corridor, cameras, animation |
| `hospital_night.py` | Night sky, wet ground, lit name board and lamps of the hospital |
| `chapter_skies.py` | Skies of later chapters: `hospital_set_build.py --sky monsoon`, `afternoon` or `dusk`. The notebook has no setting for it |
| `govt_office_set_build.py` | Records office: stamp, pen, dockets, page turn. Has no matching camera in the preview |
| `stage_source.py` | Reads the name board, the dying letter, lamp places and camera paths from the TypeScript files |
| `people_standins.py` | Simple stand-in bodies for tests and for the background |
| `vehicles/` | Five vehicles, materials, sign lettering, GLB export; started by `vehicles/colab_vehicles_driver.py` |

Used by `notebooks/colab_cycles_hero_human.ipynb`:

| File | Purpose |
| --- | --- |
| `character_mpfb2_rig.py` | Switches MPFB2 on; skin and eye materials, hands |
| `colab_mpfb2_hero.py` | Builds one person: body, skin, eyes, hair, clothes |
| `hospital_cast_acting.py` | The acted hospital scene: father, nurse, doctor, mother and two people on a bench |
| `setup_and_run_surat.py` | The notebook uses only its `--audit-only` list of tools |

Not reached by any notebook: `cycles_12_layer_pipeline.py`, `bird_flock_nla.py` and `hand_mediapipe_retarget.py` run only through `setup_and_run_surat.py` on a computer with a Blender window. They need your own rigged bird and hand video.

`camera_presets.json` is a copy of the eight camera moves in `src/lifeInMotion/cameraRigs.ts`, written by `scripts/check_camera_clips.mjs --write-presets`. The scene validator and the camera check read it. No Blender script does yet.

`mcp_config.example.json` is an example for an optional live link to Blender on your own computer. Never use it in Colab: it runs any code it is sent and has no password.

## What is shared with the preview, and what is not

- Read from the preview's files at run time: words of the lit name board, the dying letter, street lamp places, both camera paths; for the acted scene also the places of the father, the benches and the nurse, and the sound cues.
- Copied by hand in `hospital_set_build.py`: the other signs, doors, drip stands, gurney, ambulance, ceilings. When `src/lifeInMotion/stages/hospital/layout.ts` changes, change them too.
- Known difference: the entrance glass stands at z = -3.10 m in Blender and at -0.8 m in the preview, and the end wall at -27.80 instead of -28 m.
- The delivery doors stay shut in both versions. No birth scene, no blood.

## Commands

`blender` is the 4.5 program. Set `MK_DRIVE_ROOT` to a folder outside the repository; the scripts refuse to write into it.

```bash
export MK_DRIVE_ROOT=/path/outside/the/repository
# checks only, about a minute
blender -b --factory-startup --python-exit-code 1 -P blender_pipeline/hospital_set_build.py -- --check --no-scans
# the Python timing against the TypeScript, no Blender needed
python3 blender_pipeline/stage_source.py --parity
# one small draft picture of the upright film camera at the first second
blender -b --factory-startup -P blender_pipeline/hospital_set_build.py -- --views move_portrait --time 1 --size 180x320 --samples 8 --no-scans
# which tools are on this computer
python3 blender_pipeline/setup_and_run_surat.py --audit-only
```

More than 64 samples needs `--approved`, after a person has looked at the drafts.

## Scene descriptions

`config/scene_ir/scene_ir.schema.json` describes a scene as data; five examples are in `config/scene_ir/examples/`. No renderer reads them yet: they are checked, not played.

```bash
node scripts/validate_scene_ir.mjs --self-test
```

The self-test breaks a good document in 21 ways and fails if one gets through. `scripts/verify_export_roundtrip.mjs --blender <path>` writes a test scene in every export format and reads it back.

## Rules

- The repository is public: no renders, large textures, tokens, phone numbers, emails or client text.
- People are invented. Never build a likeness of a real person.
- Signs are Hindi and Gujarati. English stays in the code, unused. No voice-over.
- Office forms are fictional: no State Emblem, no real seals, no Aadhaar or PAN. No Red Cross mark on the hospital or the ambulance.
- Body scans or models whose licence forbids commercial work (`smplx`, HaMeR) are not used. See [TOOL_COMPATIBILITY_MATRIX.md](TOOL_COMPATIBILITY_MATRIX.md).
