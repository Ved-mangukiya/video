# Work Done So Far

Updated on 29 December 2026. What is left is in [NEXT_STEPS.md](NEXT_STEPS.md), measurements are in [TODAY_QA_REPORT.md](TODAY_QA_REPORT.md), and [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md) says how ready each part is.

**The plan changed on 29 December 2026:** the film is in Hindi and Gujarati, with no English version. Only the defaults, titles, example texts and file names were changed for this. The English option is still in the code.

| Prompt | State |
| --- | --- |
| 1. Audit and baseline | **Done** |
| 2. Vehicles | **Done** in Three.js. The Blender builders are written, but have not run on the Colab GPU |
| 3. World, hospital, sound | **Done**, except the draw-call and triangle limits of the street |
| 4. Characters and tools | **Done** for the preview (Track A). The realistic people (Track B) are written and need the Colab GPU |
| 5. Branding, camera, night hospital, paper, sign-off | **Done** in code. The Colab part has never run on a GPU, and no full film has been rendered |
| 6. Ready-made models | **Used** in all of the above. The five hero vehicles are still built by hand |

## Prompt 2: vehicles

- Auto, motorcycle, scooter, sedan and ambulance in `src/surat/vehicles/`, all within 3 % of the published sizes. Measurements: [DIMENSION_AUDIT.md](../src/surat/vehicles/DIMENSION_AUDIT.md).
- Since 29 December all five are inside their triangle budgets: 25,000 to 51,000 instead of 33,000 to 82,000. Their shape moved by less than 2 mm, on the ambulance by up to 4 mm.
- `scripts/check_vehicles.mjs` checks sizes, wheels, lights and triangle counts.

## Prompt 3: street, hospital, sound

**Surat street** (`src/surat/world/`)
- Houses and shops on every side, lanes, a crossing and a skyline. Moving auto, scooter and car, parked vehicles, a tea stall, a vegetable cart and 11 people.
- Signs in Hindi with Gujarati. All words are in `localizedSignage.ts`.
- Wet version: falling rain, drips, wet windows, puddles that mirror the street.
- Every part of the day has its own sky: storm clouds, afternoon clouds, sunset, night (`src/world/Atmosphere.tsx`).

**Night hospital** (`src/lifeInMotion/stages/hospital/`)
- Light-box name board in both languages with a green and white plus sign. One letter fails and comes back; its light falls on the wall and in the puddles, and the crackle in the sound follows it frame by frame.
- Wet forecourt, ambulance lights, warm lobby, cool corridor, doors that never open.
- Father waiting with worry in his face, nurse walking, and a doctor and a relative when wanted.
- When the scene is longer than 12 seconds, the camera slows down and the nurse stops in front of the doors instead of walking into them.

**Sound** (`scripts/audio/`)
- Every scene has a stereo and a 7.1 mix in 24 bit, timed from the scene code. There is no voice anywhere. Nobody has listened to the mixes yet.
- Scenes can last longer than their 12-second mix. The sound then fades into a calm background of the same place, so no stage goes silent.

## Prompt 4: people

- 16 bodies from MakeHuman (CC0), 11 ready-made pieces of clothing and hair built as cards, all in one builder: `src/humans/` and `src/characters/`.
- At most 15,000, 6,000 or 2,500 triangles per person, depending on the distance. Before, it was 100,000 to 280,000.
- Feet stay planted, seats are touched, hands hold their things, and no layer of cloth goes through another. `scripts/audit_characters.mjs` measures this for every person and action.
- Realistic people for Blender: `blender_pipeline/colab_mpfb2_hero.py` and `character_mpfb2_rig.py`, started from the Colab notebook.
- Which outside tools to use, and why: [TOOL_COMPATIBILITY_MATRIX.md](TOOL_COMPATIBILITY_MATRIX.md).

## Prompt 5: brand, cameras, paper, Colab

- **One config file makes the whole film** (`Master-Portrait` and `Master-Landscape`): any number of stages, logo, banners, colours, words, signs, sound and the empty slot for the voice. Example with invented texts: `config/example.client.json`. How to fill it in: [CLIENT_CONFIG_GUIDE.md](CLIENT_CONFIG_GUIDE.md).
- **Signs in the 3D scenes** (hospital name, emergency sign, tea shop, road sign) also take their words from the config, if it gives any.
- **Five Gujarati font families** and the matching Hindi ones are in `public/fonts/`, with licences and fingerprints.
- **Safe areas:** titles, captions and the end card keep clear of the buttons of Reels and Shorts. Guides can be switched on for checking.
- **Eight camera moves** with real lens values, and a check that no camera goes through a wall or a prop.
- **Paper world** (`src/paperWorld/`): old records office, eight invented forms, stamp, ribbon, pen, and four moves that lead from one scene into the next through paper. See [PAPER_WORLD_GUIDE.md](PAPER_WORLD_GUIDE.md).
- **Blender:** night version of the hospital, the records office, sign boards as pictures, and a notebook with three gates that protect the Colab credits.
- **Lists and formats:** scene description files (`config/scene_ir/`), 40 effects, the asset catalogue, five speed settings, and a test that sends one scene through 11 file formats.

## Prompt 6: ready-made instead of from scratch

- Ready-made and imported: people (MakeHuman), clothes, parked and passing cars, carts, bins, plants, hospital furniture, street props and surface photos. Licences are in [ASSET_MANIFEST.md](ASSET_MANIFEST.md).
- Still built by hand: the auto, motorcycle, scooter, sedan and ambulance, the houses with their signs, and the paper world. No free Indian models good enough were found that can be downloaded without a login.

## Checks

| Command | What it checks |
| --- | --- |
| `npx tsc --noEmit` | Types |
| `node scripts/audit_street.mjs`, `node scripts/audit_hospital.mjs` | Nothing overlaps, everything has room |
| `node scripts/check_vehicles.mjs` | Sizes, wheels, lights, number of triangles |
| `node scripts/audit_characters.mjs` | Feet, hands, cloth, body proportions |
| `node scripts/audio/check_audio.mjs --full` | Sound |
| `node scripts/check_camera_clips.mjs` | Cameras against walls and props |
| `node scripts/validate_scene_ir.mjs`, `node scripts/check_catalogs.mjs`, `node scripts/check_acceptance.mjs` | Scene files, lists, test scenes |
| `node scripts/verify_export_roundtrip.mjs` | 11 file formats (needs Blender) |
| `node scripts/qa_verify.mjs <file.mp4>` | A finished clip |

## What is not in Git

These are left out on purpose, because the repository is public or the files are large:

| Missing | How to get it on another computer |
| --- | --- |
| `node_modules/` | `npm install` |
| `public/cc0/` (surface photos) | `python3 -I scripts/textures/fetch_cc0.py` |
| `public/audio/`, `renders/audio/` (sound mixes) | `bash scripts/audio/build_all.sh` (about 5 minutes here; needs `ffmpeg`) |
| `renders/` (check pictures) | Render the compositions with `QA` in their name: `SuratWorldQA-*`, `HospitalWorldQA-*`, `CharacterQA-*`, `VehiclesQA-*`, `PaperWorldQA-*`, `CameraPresetQA-*` |

Nothing has been copied to Google Drive.
