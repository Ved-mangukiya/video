# How the Project Is Built

## From settings to a finished film

```text
config/studio.config.json  or  config/client/client.json (private, not in Git)
        │  checked by src/config/validateConfig.ts
        ▼
src/config/timeline.ts            stages in order, transitions, total length in frames
        ▼
src/compositions/MasterComposition.tsx     Master-Portrait and Master-Landscape
        ├── picture   one scene per stage: hospital, street, stages 2 to 8, or a finished Blender clip
        │             (src/lifeInMotion/, src/surat/world/), drawn in src/world/CinemaCanvas.tsx
        │             camera: the scene's own, or a preset from src/lifeInMotion/cameraRigs.ts
        │             people: src/characters/ and src/humans/; paper moves between stages: src/paperWorld/
        ├── sound     public/audio/*.m4a, then public/audio/beds/ when a stage is longer than its mix;
        │             public/audio/sfx/ for paper moves and extra cues; voice from the config, later
        └── words     header, opening question, captions, end card (src/components/), signs in the scenes
        ▼
scripts/render_chunk.mjs          one part of the film as MP4  ──►  parts joined with ffmpeg
        ▼
scripts/qa_verify.mjs  ──►  Google Drive (never GitHub)
```

**Two tracks make pictures.** Track A is the Three.js preview above, which runs on a normal computer and is not photoreal. Track B is Blender Cycles on Google Colab: `colab/render_pipeline.ipynb` builds the sets with `blender_pipeline/`, saves frames on Drive, and `scripts/assemble_drive_master.py` turns them into an MP4. Its clips can go into the film as a `blender-plate` stage. Track B has not run on a GPU yet.

**Sound follows the picture.** `scripts/audio/scene_probe.mjs` asks the scene code where people, doors and vehicles are. `build_cue_sheet.mjs` writes that to `AUDIO/scene_cues.json`, and `render_mixes.py` and `render_beds.py` make the mixes. After changing when or where something moves, run `bash scripts/audio/build_all.sh` again.

## Folders

```text
src/
  index.ts, Root.tsx        start of Remotion; every composition with its size and length
  types.ts                  shape of the settings file
  config/                   defaults, checks, languages, timeline; validateConfig.test.mjs tests the checks
  compositions/             MasterComposition (the films), ALifeInMotion, SuratStreet3D, test scenes in acceptance/,
                            CameraPresetQA, FontStress, and three older demos
  components/               header, opening question, captions, end card, safe areas; gallery for the demos
  lifeInMotion/             stages/Stage01Hospital.tsx with stages/hospital/, stages/LifeStages02To08.tsx,
                            cameraRigs.ts, characterSystem.tsx (Arjun at eight ages), sceneBounds.ts
  surat/world/              the street: worldLayout.ts holds every position, localizedSignage.ts every word
  surat/vehicles/           five hero vehicles, their shared parts and size audit
  surat/                    StreetLife.tsx and streetKit.ts: shops, cart, washing, people
  humans/, characters/      bodies, clothes, hair, poses, walking, grip, and the cast
  paperWorld/               records office, forms, stamp, paper transitions and their sounds
  world/                    sky, haze, surfaces, photo scans, imported models, trees, curtains, windows
  audio/SceneAudio.tsx      plays the finished mix of a single scene
  utils/, three/            fonts, text over the picture; textures for the demos
libraries/                  voice tags, sound presets, picture effects, list of 40 effects
config/                     settings, client example, forms, asset lists, scene descriptions (scene_ir/)
AUDIO/                      cue sheet, list of real recordings, sound library lists
assets/library/catalog.json every asset with licence and checksum, written by scripts/build_asset_catalog.mjs
blender_pipeline/, colab/, notebooks/    Track B
scripts/                    render, sound, checks and downloads
public/fonts/               letters with their licences
prompts/, PROMPTS.txt       the owner's instructions
DOCUMENTATION/              the guides, listed in the README
```

Not in Git, because they are large or private: `node_modules/`, `public/cc0/`, `public/audio/`, `renders/`, `config/client/`, `public/client/`.

## Scripts

| Job | Script |
| --- | --- |
| Render a part of a film | `scripts/render_chunk.mjs` (`--help` lists the options), used by `.github/workflows/render_parallel.yml` |
| Short clip on an older Mac | `scripts/render_local.sh` |
| Check a finished clip, compare two pictures | `scripts/qa_verify.mjs`, `scripts/compare_stills.mjs` |
| Check scenes, people, cameras, lists | The table in [WORK_DONE.md](WORK_DONE.md#checks) |
| Sound | `scripts/audio/build_all.sh` runs all of `scripts/audio/`; library: `scripts/build_sound_library_540.py` |
| Download surfaces and models | `scripts/textures/fetch_cc0.py` (preview), `scripts/fetch_cc0_assets.py` and `scripts/fetch_ambientcg_cc0.py` (Blender) |
| Lists of assets | `scripts/build_asset_catalog.mjs`, `scripts/write_asset_table.py` |
| People from MakeHuman | `scripts/humans/build_humans.py`, `scripts/humans/build_clothes.py` |
| Signs as pictures for Blender | `scripts/generate_signage_textures.py` |
| Files on Drive | `scripts/assemble_drive_master.py`, `scripts/drive_naming.py` |
| Older sound tools, not part of the film | `scripts/sfx_synth.py`, `scripts/audio_master.py`, `scripts/generate_sfx_catalog.py` |

## Versions in use

Remotion 4.0.551, Three.js 0.169.0, React Three Fiber 8.18.0, Drei 9.122.0, React 18.3.1, TypeScript 5.9.3, Blender 4.5.18 LTS.

## Movement comes from the frame number

Every movement is worked out from `frame / fps`. `Date.now()`, `Math.random()` and `useFrame(delta)` are not allowed in `src/`. Only this way do parts rendered on different computers fit together without a jump.
