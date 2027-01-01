# What Exists Now

As of 29 December 2026. What is left is in [NEXT_STEPS.md](NEXT_STEPS.md), measurements are in [TODAY_QA_REPORT.md](TODAY_QA_REPORT.md), and [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md) says how ready each part is.

The code for all six prompts is written. Two limits hold everywhere: the pictures are a Three.js preview and not photoreal, and nothing of the Blender version has run on a Colab GPU.

## The film

- **One settings file makes the whole film** (`Master-Portrait`, `Master-Landscape`): any number of stages, logo, banners, colours, words, signs, sound and an empty slot for the voice. The neutral settings give 8 stages and 240 seconds, the invented client example 5 stages and 150 seconds. How to fill it in: [CLIENT_CONFIG_GUIDE.md](CLIENT_CONFIG_GUIDE.md).
- **Hindi and Gujarati**, with the fonts and licences in `public/fonts/`. English is still in the code, unused.
- **Safe areas:** titles, captions and the end card keep clear of the buttons of Reels and Shorts.
- **Eight camera moves** with real lens values (`src/lifeInMotion/cameraRigs.ts`).

## Scenes

- **Surat street** (`src/surat/world/`): houses and shops on every side, lanes, a crossing, a skyline, traffic, a tea stall, a vegetable cart, passers-by. Dry, and in rain with puddles that mirror the street. Signs in Hindi with Gujarati.
- **Night hospital** (`src/lifeInMotion/stages/hospital/`): lit name board with one failing letter, wet forecourt, ambulance lights, warm lobby, cool corridor, doors that never open. Father waits, a nurse walks. The crackle in the sound follows the failing letter.
- **Stages 2 to 8** (`src/lifeInMotion/stages/LifeStages02To08.tsx`): home with a cradle, courtyard, classroom, study room, first job, family home, old age.
- **Paper world** (`src/paperWorld/`): records office, invented forms, stamp, ribbon, pen, and four moves that lead through paper into the next scene. See [PAPER_WORLD_GUIDE.md](PAPER_WORLD_GUIDE.md).

## People, vehicles, things

- **People** (`src/humans/`, `src/characters/`): MakeHuman bodies with ready-made clothes and hair, all CC0. Feet stay planted, hands hold their things, no cloth goes through another. See [CHARACTER_BIBLE.md](CHARACTER_BIBLE.md).
- **Five hero vehicles** (`src/surat/vehicles/`): auto, motorcycle, scooter, sedan and ambulance, built by hand to published sizes. Since 1 January 2027 they are also the traffic and the parked cars of the street; only the coach is downloaded. See [DIMENSION_AUDIT.md](../src/surat/vehicles/DIMENSION_AUDIT.md).
- **Ready-made and imported:** 111 models (cars, coach, carts, furniture, plants, hospital, school, wedding, Indian people who stand still), 20 people with a skeleton and 22 recorded movements, 6 photographed places that light them, 21 surface photos, 6 skins. Licences: [ASSET_MANIFEST.md](ASSET_MANIFEST.md).
- **To look at them:** the composition `ModelShelf-Landscape` (`src/compositions/ModelShelf.tsx`), eight pages in photographed places, with our own people, vehicles, tea stall and mandap (the downloaded ones looked pasted in). Only the things on the last page, the table, are downloaded. `src/world/photoPlace.tsx` is the light and the place, `src/world/realMaterial.ts` the skin, cloth and glass. None of this is used in a film scene yet.
- **Built in code:** the houses, their signs and the paper world. No free Indian models good enough were found that can be downloaded without a login.

## Sound

- Every scene has a stereo and a 7.1 mix, timed from the scene code. No voice anywhere. Measured, but nobody has listened yet.
- When a stage is longer than its mix, a calm background of the same place carries on.
- See [AUDIO_GUIDE.md](AUDIO_GUIDE.md).

## Blender and Colab

- Written: night hospital, records office, five vehicles, skies, realistic people (MPFB2), signs as pictures, and a notebook with three gates that protect the credits. Tested on a CPU with small pictures and stand-in people only. See [colab/README.md](../colab/README.md).
- Which outside tools may be used, and why: [TOOL_COMPATIBILITY_MATRIX.md](TOOL_COMPATIBILITY_MATRIX.md).

## Checks

Run the ones that cover your change, from the project folder.

| Command | What it checks |
| --- | --- |
| `npx tsc --noEmit` | Types |
| `node src/config/validateConfig.test.mjs` | Rules of the settings file, also with broken files |
| `node scripts/audit_street.mjs`, `node scripts/audit_hospital.mjs` | Nothing overlaps, everything has room |
| `node scripts/check_vehicles.mjs` | Sizes, wheels, lights, number of triangles |
| `node scripts/audit_characters.mjs` | Feet, hands, cloth, body proportions |
| `node scripts/check_camera_clips.mjs` | Cameras against walls and props |
| `node scripts/audio/check_audio.mjs --full` | Sound; build it first |
| `node scripts/validate_scene_ir.mjs`, `node scripts/check_catalogs.mjs`, `node scripts/check_acceptance.mjs` | Scene descriptions, lists, test scenes |
| `node scripts/build_asset_catalog.mjs --check`, `python3 -I scripts/write_asset_table.py --check` | Asset lists are up to date |
| `node scripts/verify_export_roundtrip.mjs` | 11 file formats (needs Blender) |
| `node scripts/qa_verify.mjs <file.mp4>` | A finished clip |

## What is not in Git

| Missing | How to get it on another computer |
| --- | --- |
| `node_modules/` | `npm ci` |
| `public/cc0/` (surface photos, models, skins) | `python3 -I scripts/textures/fetch_cc0.py` |
| `public/audio/`, `renders/audio/` (sound mixes) | `bash scripts/audio/build_all.sh` (needs `ffmpeg`) |
| `renders/` (check pictures) | Render the compositions with `QA` in their name, listed in `src/Root.tsx` |

Nothing has been copied to Google Drive.
