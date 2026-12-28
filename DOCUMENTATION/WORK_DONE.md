# Work Done So Far

Paused on 28 December 2026, near the end of Prompt 3. What is left is in [NEXT_STEPS.md](NEXT_STEPS.md). Measurements are in [TODAY_QA_REPORT.md](TODAY_QA_REPORT.md).

| Prompt | State |
| --- | --- |
| 1. Audit and baseline | **Done** |
| 2. Vehicles | **Done** in Three.js. The Blender builders are written, but have not run on the Colab GPU |
| 3. World, hospital, sound | **Almost done**: a few checks and the Blender hospital are left |
| 4. Characters and tools | Not started |
| 5. Branding, camera, sign-off | Not started |
| Colab GPU pipeline (`colab/`) | **Done & verified in Blender 4.5.18 LTS** (`T4`/`L4`/`A100`/`G4`/`H100` auto-detect, all 5 vehicle GLBs verified, hospital EN+HI checks pass, atomic resume + Drive MP4 encode verified) |

## Prompt 3: what exists now

**Surat street** (`src/surat/world/`)
- Rows of houses and shops on every side, lanes, a crossing and a skyline. Windows have real depth.
- Moving auto, scooter and car, parked vehicles, a tea stall, a vegetable cart and 11 people.
- Signs in English, or in Hindi with Gujarati. All words are in `localizedSignage.ts`.
- Wet version: falling rain, drips from balconies and the tea stall, wet windows, puddles that mirror the street.

**Hospital opening** (`src/lifeInMotion/stages/hospital/`)
- Porch with name board, ambulance bay, lobby, reception and corridor.
- Father waiting with clasped hands, nurse walking away, heart monitor, one failing light, doors that never open.
- Upright and wide versions: `Stage01-Hospital-Portrait` and `Stage01-Hospital-Landscape`.

**Sound** (`scripts/audio/`)
- Every scene has a stereo and a 7.1 mix, timed from the scene code. There is no voice anywhere.
- 50 of 50 checks pass. Nobody has listened to the mixes yet.

**Old faults fixed on the way**
- Hair colour was painted on everyone's left forearm and fingers.
- Camera moves with only two points went backwards first (rain film and seven stages of the long film).
- The rain film had an older rain layer that also fell under roofs. It is replaced.

**Checks that pass**
- `npx tsc --noEmit`
- `node scripts/audit_street.mjs`
- `node scripts/audit_hospital.mjs`
- `node scripts/check_vehicles.mjs`
- `node scripts/audio/check_audio.mjs`

**Limit that is not met:** the prompt allows 240 draw calls and 450,000 triangles in view. The street reaches 576 calls and 2.96 million triangles. Render time stays within its limit, at 1.09 times the earlier baseline.

## What is not in Git

These are left out on purpose, because the repository is public or the files are large:

| Missing | How to get it on another computer |
| --- | --- |
| `node_modules/` | `npm install` |
| `public/cc0/` (surface photos) | `python3 -I scripts/textures/fetch_cc0.py` |
| `public/audio/`, `renders/audio/` (sound mixes) | `bash scripts/audio/build_all.sh` (about 5 minutes here; needs `ffmpeg`) |
| `renders/` (check pictures) | Render the `SuratWorldQA-*` and `HospitalWorldQA-*` compositions |

Nothing has been copied to Google Drive.
