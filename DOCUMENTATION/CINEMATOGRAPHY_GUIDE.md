# Camera Guide

How the cameras of the Three.js preview work, which moves there are and how they are checked. Code: `src/lifeInMotion/cameraRigs.ts` (the moves), `src/lifeInMotion/sceneBounds.ts` (where they may go).

Every camera depends only on the frame number, so any render worker can start at any frame.

## 1. A stage's own camera

`"cameraPreset": "stage-default"`, or no `cameraPreset` at all.

- **Stage 1, hospital** (`HospitalCamera`, path in `src/lifeInMotion/stages/hospital/layout.ts`): from the wet forecourt over the threshold and down the corridor in 12 seconds, always at the same pace. In a shorter stage it ends sooner. In a longer one it creeps on towards the doors, at most 4.2 m, and never stops. The lens goes from 35 to 50 mm, and up to 55 mm in a long stage.
- **Stages 2 to 8** (`CinemaSplineCamera`, paths in `LIFE_SHOTS` of `src/compositions/MasterComposition.tsx`): one slow push that fills the whole stage, however long it is. Upright video has a path of its own, nearer the middle of the room; it is not a crop.

| Stage | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lens, wide | 35 to 50 | 40 | 35 | 40 | 42 | 45 | 38 | 50 |
| Lens, upright | 35 to 50 | 35 | 35 | 35 | 35 | 35 | 35 | 40 |

`focalLengthMm` on a stage replaces its lens.

## 2. The eight camera moves

Name one in `cameraPreset` of a stage. The scene decides where the hero stands and how much room there is.

| Name | Lens | What it does |
| --- | --- | --- |
| `fighter-kinetic-opener` | 35 mm | Fast and low, leans into the bend, lands on the hero within 1.5 s, then holds |
| `asphalt-skim-to-viewer` | 35 mm | Skims the ground up to the face within 1.5 s, then holds |
| `hospital-corridor-push` | 40 mm | Even, slow push down a corridor |
| `hospital-door-hold` | 50 mm | Almost still in front of the doors |
| `oppenheimer-atmospheric-pullback` | 65 mm | Pulls back from a face to the whole place |
| `whip-tilt-to-reveal` | 35 mm | Tilts up from the ground to the hero |
| `gentle-orbit` | 40 mm | An arc of 42 degrees round the hero |
| `golden-years-slow-push` | 50 mm | Slow push towards an older person |

Blender reads the same eight from `blender_pipeline/camera_presets.json`. That file is written by a script; never edit it by hand. After a change in `cameraRigs.ts`:

```bash
node scripts/check_camera_clips.mjs --write-presets
```

## 3. Rules for a new move

- Starts and stops are soft. Only the two fast openers may be quick, and only for 1.5 seconds.
- Leaning is never more than 8 degrees. No other tilted horizons, no fisheye, no made-up miniature look.
- The camera breathes by at most 12 mm, and by nothing at the first and last frame of a move, so cuts match.
- The hero stays inside the safe area: in 1080×1920, 250 pixels free at the top, 400 at the bottom, 40 at the left and 160 at the right.

Lens to angle: `lensMmToFovDeg` in `worldConstants.ts` counts 24 mm of picture height in wide format and 36 mm in upright. The eight moves use `focalLengthToFovDeg`, which crops a wide picture to 16:9 and is about 5 degrees tighter at 35 mm.

## 4. The check

```bash
node scripts/check_camera_clips.mjs                                      # all films and the eight moves
node scripts/check_camera_clips.mjs --config config/studio.config.json   # and every stage of a config, both formats
node scripts/check_camera_clips.mjs --all                                # every move in every scene
```

It goes through every frame without a graphics card and fails when a camera comes within 18 cm of something solid, 22 cm of the floor or 45 cm of a person, jerks, loses its subject, lands its opening late, or when the Blender file differs. The full list goes to `renders/camera_clip_report.json`.

Two demo films fly through their glass cards on purpose; the check lists that as "known". It does not judge how a picture looks. Look at the moves with `CameraPresetQA-Portrait` and `CameraPresetQA-Landscape`, one move per frame.
