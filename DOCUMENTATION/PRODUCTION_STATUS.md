# Production Status

Updated 29 December 2026. Measurements and pictures are in [TODAY_QA_REPORT.md](TODAY_QA_REPORT.md).

## Is it ready?

- **Yes, for a preview** of the world, the night hospital, the people, the paper transitions and the sound.
- **No, not for final delivery to the client.** These things are missing:
  1. The number of stages and the exact names of the client's forms and services are not confirmed.
  2. No voice has been recorded, on purpose. The script comes first.
  3. The logo, banners, contact details and the Drive folder for finished films have not been received.
  4. The realistic people and the high-quality Blender pictures need a run on the Colab GPU. That has not happened yet.
  5. Nobody has listened to the sound mixes.

## Languages

Since 29 December 2026 the film is in **Hindi and Gujarati**. There is no English version. The four videos are Hindi upright (first), Gujarati upright, Hindi wide and Gujarati wide. All of them share the same 3D pictures, whose signs show Hindi with Gujarati. The English option stays in the code, unused.

## What is real and what is a placeholder

| Part | Now | Final |
| --- | --- | --- |
| People | MakeHuman bodies with ready-made CC0 clothes in Three.js. This is a preview (Track A), **not photoreal** | MPFB2 people in Blender Cycles (Track B). The scripts are written and tested on a CPU with stand-ins only |
| Street, houses, hospital, office | Three.js, with ready-made CC0 models and CC0 surface photos | The same, or Blender Cycles for the hospital and the office |
| Hero vehicles (auto, motorcycle, scooter, sedan, ambulance) | Built by hand to published sizes, because no free model of the Indian types was found without a login | Can be replaced if the owner downloads better models |
| Other cars, carts and props | Ready-made CC0 models | Same |
| Sound | 7.1 and stereo mixes: 540-file library, 14 real recordings, and sounds made by code | Better recordings of footsteps and engines; licensed music if wanted |
| Voice | None. The slot in the config is empty | Hindi and Gujarati recordings |
| Brand, words, forms | Invented texts in `config/example.client.json` and `config/paper_forms.example.json` | The client's own, in `config/client/`, which Git ignores |

## Where to render

- [ ] A: this computer (Remotion, software rendering). Good for stills and short clips; far too slow for the film.
- [ ] B: a private repository with GitHub Actions.
- [x] **C: Google Colab GPU, with finished MP4 files on Google Drive.**

## Parts

| Part | State | Notes |
| --- | --- | --- |
| Surat street (`src/surat/world/`) | Built, checked | Dry and wet. Layout checked by `scripts/audit_street.mjs`. The limits of 240 draw calls and 450,000 triangles are **not** met |
| Night hospital (`src/lifeInMotion/stages/hospital/`) | Built, checked | Light-box sign with one failing letter, wet forecourt, ambulance lights, corridor. Checked by `scripts/audit_hospital.mjs` |
| Stages 2 to 8 (`LifeStages02To08.tsx`) | Built, viewed | |
| Vehicles (`src/surat/vehicles/`) | Built, checked | Within 3 % of published sizes and inside the triangle budgets. The versions for the far distance are still heavier than their target |
| People (`src/humans/`, `src/characters/`) | Built, checked | `scripts/audit_characters.mjs`: feet, hands, layers of cloth, body proportions |
| Paper world (`src/paperWorld/`) | Built, checked | Office desk, 8 invented forms, 4 transitions. See [PAPER_WORLD_GUIDE.md](PAPER_WORLD_GUIDE.md) |
| Whole film from one config file (`MasterComposition.tsx`) | Built, checked | Any number of stages; logo, words, colours, fonts, sound and voice come from the config |
| Cameras (`cameraRigs.ts`) | Built, checked | 8 presets, 35 to 65 mm lenses; `scripts/check_camera_clips.mjs` finds no wall or prop in the way |
| Sound (`scripts/audio/`) | Built, measured, **not listened to** | 51 checks in `scripts/audio/check_audio.mjs` |
| Blender: hospital, office, vehicles, people | Written, tested on a CPU only | Never run on a GPU |
| Colab notebook (`colab/render_pipeline.ipynb`) | Written, **never run** in this version | Three gates protect the credits: draft, 3-frame strip, full render |
| Scene description files, effect and asset lists | Built, checked | `config/scene_ir/`, `libraries/fx/`, `assets/library/` |

## Next five steps

1. **P0, about 1 hour:** open the Colab notebook, run the draft, then the 3-frame strip of the hospital, and look at them.
2. **P0, about 1 hour:** listen to the sound mixes and look at the hospital preview.
3. **P1, about 30 minutes:** collect the client's details with the list below.
4. **P1, about 2 to 3 hours:** record the approved Hindi and Gujarati voices and put the files in the config.
5. **P2:** run the full Colab render, build the four films on Drive and check their fingerprints.

## What we need from the client

- [ ] Google Drive folder for the finished films, shared privately. Never put it in Git.
- [ ] Final number, order and rough length of the stages.
- [ ] Exact names of forms, services and plans, in Hindi and Gujarati.
- [ ] Logo as transparent PNG (at least 1024 px) or SVG, with a version for dark backgrounds.
- [ ] Banners if wanted: upright 1080×1920 or 1080×600, wide 1920×1080 or 1600×420, with 8 % free space inside the edge.
- [ ] Approved Hindi and Gujarati scripts, word for word, with notes on how to say names and numbers.
- [ ] Voice recordings later: dry 48 kHz, 24-bit WAV, with timestamps if possible.
- [ ] End card: brand name, tagline, phone or WhatsApp, email, website, address, registration number, legal line. Leave out what should not appear.
- [ ] Exact brand colours.
- [ ] Proof of licence, if music is used.
- [ ] Where the films will be published, and how long they should be.
