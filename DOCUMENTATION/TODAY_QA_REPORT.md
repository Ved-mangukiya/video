# TODAY QA REPORT — Prompts 4, 5 and 6: people, branding, cameras, paper, Colab

- **Date:** 2026-12-29 | **Based on commit:** `93105c9`
- **Computer:** Intel Core i5-6500 (4 cores), 32 GB, GeForce GT 710, macOS 13.6. Node 24.19.0, Python 3.15.0, ffmpeg 9.0.2, Blender 4.5.18 LTS
- **Rendering here:** software WebGL (`--gl=swangle`). **Colab GPU: UNVERIFIED**, nothing of this version has run there
- **Languages:** Hindi and Gujarati, no English version (changed today). Where the prompts ask for English pictures, Gujarati ones were made
- **Which track made the pictures:** everything below is **Track A, Three.js on the CPU, a stylised-realistic preview. It is not photoreal.** The few Blender pictures are small CPU tests and are marked as such. Track B (MPFB2 people in Cycles on the GPU) is written, not run
- The older reports for Prompts 1 to 3 follow below, unchanged

| Check | Result |
| --- | --- |
| Types, `npx tsc --noEmit` | **PASS**, no errors |
| Python files compile | **PASS**, all 51 |
| Notebook and all JSON files are valid | **PASS**, 30 files, and all 11 code cells of the notebook are valid Python |
| Config rules, `node src/config/validateConfig.test.mjs` | **PASS**, 56 of 56 tests: 3, 5 and 8 stages, and broken configs that must be refused |
| Privacy search of all changed files | **Clean**: 157 files. Only invented example addresses, and the authors' addresses inside two font licences, which have to stay as they are |
| Clock or random numbers in `src/` | **None** (table in section 6) |
| Cameras against walls and props, `check_camera_clips.mjs` | **PASS**: 0 collisions in 8,640 frames of the films, 17,640 with the example config, and 123,840 for every camera move in every scene |
| Street and hospital layout | **PASS**: `audit_street.mjs` and `audit_hospital.mjs`. The street check now also refuses cartoon shading and drawn outlines anywhere in `src/` |
| Vehicles, `check_vehicles.mjs` | **PASS**, all five now inside their triangle budgets |
| People, `audit_characters.mjs` | **PASS** for all 26 cases of person and action |
| Flicker between neighbouring frames | **PASS** in the wet street and the hospital corridor. Only rain, traffic, people, leaves in the wind and the failing tube change; walls, wires, shutters, floor joints and shadow edges stay still. Pictures: `renders/qa_surat/shimmer_difference.png`, `renders/qa_hospital/flicker_difference.png`. This closes an open point of the Prompt 3 report below |
| Sound, `check_audio.mjs --full` | **PASS**, 51 of 51. Measured, not listened to |
| Scene files, lists, test scenes | **PASS**: `validate_scene_ir`, `check_catalogs` (40 effects, 91 assets, 5 speed settings, 11 formats), `check_acceptance`, `build_asset_catalog --check` |

## 1. Is it ready?

**Ready to be looked at, not ready for the client.** The blockers are in [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md): no script or number of stages yet, no voice (on purpose), no brand files, no GPU run, and nobody has heard the sound. This phase stays as agreed: world, people, night hospital and sound effects only, no voice, any number of stages, all words from a config file.

## 2. Pictures looked at

All are in `renders/`, which Git ignores. Most were made at 0.4 to 0.5 of full size, because one frame takes 25 to 60 seconds here.

| Folder | What it shows | Result |
| --- | --- | --- |
| `qa_people/` | The cast, Arjun at eight ages, faces, hands holding things, shoes, a walk in eight steps | 45 views looked at. One fault: skin showed through the shoulders of the nurse and the mother after a smoothing change made today. The change was taken back and nine views were made again: clean |
| `qa_hospital/` | Front at night, lobby, corridor, ambulance, group in the corridor, the nurse at the doors, the failing letter of the sign, four frames of the failing ceiling tube | Good. The crackle in the sound is timed by the same formula that makes the letter fail |
| `qa_stills/` | Signs in Hindi and Gujarati, signs with words from the config, safe-area guides, difficult Gujarati letters | Good. The decorative font Shrikhand has no joined form for the rare pair દ્ગ, so boards that need it use Noto Sans Gujarati |
| `qa_surat/` | Street dry and in rain, all four directions, close-ups | Good (made for Prompt 3) |
| `qa_life/` | One frame from each of stages 2 to 8 | Good after one fix: the upright camera of stage 7 cut people off |
| `after/` | The whole film from the config in both languages, paper transitions, and hard cases: very long titles, square and very wide logos, empty fields, a banner | Good |
| `after/paper_*` | Records office with a clerk at work, forms, pointer lines, cut-out, drawer, tied docket, and strips of the four paper moves | Good. The four moves and the clerk were also looked at in upright format. **Not looked at:** the middle of the moving test clip `PaperTransitionDemo-Landscape` |
| `qa/vehicles/` | 40 views of the five vehicles, and pictures before and after making them lighter | No visible difference |
| `camera_presets/` | The eight camera moves | All seen upright, two seen wide. **The other six were not looked at in wide format** |
| `acceptance/` | Test scenes 5, 6 and 7 | Good |
| `qa_regressions/` | The 13 older compositions | Good |
| `qa_blender/` | Records office, hospital and skies from Blender | Small CPU tests only, noisy |

## 3. People (Prompt 4)

One builder makes every person, from Arjun as a baby to the passers-by. Measured by `scripts/audit_characters.mjs`:

| What | Result | Allowed |
| --- | --- | --- |
| A planted foot moves by | at most 2.6 mm | 5 mm |
| Feet or seat into the ground, or above it | at most 0.3 mm | 2 mm |
| Cloth through cloth, hand through cloth | 0.0 mm | 0 |
| Cane tip above the ground while it carries weight | 0.0 mm | 0 |
| Triangles per person, near / middle / far | 14,900 / 5,900 / 2,400 | 15,000 / 6,000 / 2,500 |
| Heights | Father 1.76 m, Mother 1.60 m, Nurse 1.62 m, Doctor 1.74 m, Arjun at 26 1.75 m, at 76 1.66 m | 1.50 to 1.86 m |

**Points where things touch**

| Contact | Result |
| --- | --- |
| Father's clasped hands, elbows on thighs | Touch, no finger goes through another |
| Nurse's clipboard, palm and fingers | Touch |
| Pen, tea glass, cane, stethoscope | Held with curled fingers |
| Seats, bench, bed | Touch, no gap |
| Trouser hem over the shoe | Clean since round 10 |

**Faults found and fixed, by looking at pictures**

| Round | View | Fault | Fix |
| --- | --- | --- | --- |
| 1 | Line-up, faces | Holes in the hair, flat brows, thin limbs on the newborn, ragged saree end | New hair cards and brows, new newborn, cut edge of the saree straightened |
| 2 | Upper bodies | Bell-shaped shoulders, a forearm inside the nurse's tunic, shawl too short, kinked cord | Shoulder shape, arm pushed out of the cloth, longer shawl, smooth cord |
| 3 | Feet and hands | Gap at the ankle, shoe opening too wide, loose watch strap, clipboard corner in the arm | Socks, tighter opening, strap fitted, clipboard moved |
| 4 | Hands and walking | Fingers not touching what they hold; outline of the sole wrong; crawling baby slid | Finger positions solved per object, sole measured from the shoe itself |
| 5 | Skin and shoes | Skin too even, ragged collars, blocky shoes | Skin zones, collars rebuilt, ready-made shoes |
| 6 | Clothes | Clothes looked home-made | Ready-made CC0 clothes put on the same bodies |
| 7 | Standing people | Hands sank into the thighs | Hands stop at the cloth |
| 8 | Details | Bag straps, stethoscope and waistcoat edge floated; a saree point stood 0.32 m out | Laid on the cloth, point removed |
| 9 | Hems | Tunic and trousers overlapped by 25 mm | 0 mm |
| 10 (today) | Hospital, shoes | Ragged trouser hems, doctor too short, father calm, a relative inside the father in the group picture, crumpled trainers | Level hems, doctor 1.74 m, damp forehead and drawn brows, new places, smoothed trainers |

**Outside tools** ([TOOL_COMPATIBILITY_MATRIX.md](TOOL_COMPATIBILITY_MATRIX.md)): of the nine named projects seven were read in their documentation, one was run and one could not be verified; five more were added. Use: MPFB2, ambientCG, physicallybased.info, MediaPipe. Do not use: MakeHuman desktop, Humanoit, blender-mcp, three.ws, smplx, HaMeR.

**Realistic people on Colab:** written and tried on the CPU with stand-in bodies. After the cloth is baked, 0.12 to 0.77 % of the skin points go through it; the goal is 0.1 %. Graphics memory and credits: **UNVERIFIED**, no run yet.

**Known limits that do not block the preview:** the saree sinks between the legs from behind; the moustache is thin up close; the eye has a gloss layer instead of a separate cornea; the badge and clipboard have no readable words.

## 4. Fault list of Prompt 5

| Fault | Where | State | Proof |
| --- | --- | --- | --- |
| `DEF-SAFE-01`: header too close to the edge upright | `ModularHeader.tsx` | **Fixed** | `renders/qa_stills/safe_guides_hospital.png` |
| `DEF-SAFE-02`: captions under the buttons of Reels | `SubtitleOverlay.tsx` | **Fixed** | the same picture |
| `DEF-FONT-01`: Gujarati font not in the project, so the first frame could use a wrong one | `loadFonts.ts`, `SubtitleOverlay.tsx` | **Fixed**: five families are included, and no frame is drawn before they are loaded | `renders/after/p05_stress_gujarati_fonts.png` |
| `DEF-SIGN-01`: signs did not change with the language | Hospital and street signs | **Fixed** for Hindi and Gujarati; words can also come from the config | `renders/qa_stills/signboard_*.png` |
| `DEF-STAGE-01`: fixed number of stages | `MasterComposition.tsx` | **Fixed**: 3, 5 and 8 stages give 1,350, 4,500 and 7,200 frames | `render_chunk.mjs --check-only` |
| `DEF-VO-01`: sound only, with a slot for the voice | `audioTracks.voPath` | **Fixed**: the slot is empty, the film works without it, and there is no voice in any file | 56 config tests |
| `DEF-CAM-01`: eight camera moves, real lenses, collision check | `cameraRigs.ts` | **Fixed** | `renders/camera_clip_report.json` |
| `DEF-COLAB-01`: Colab pipeline with cache, credit gates and resume | `colab/render_pipeline.ipynb` | **Unverified**: written and tested in parts on a CPU, never run on Colab | section 11 |
| `DEF-SFX-01`: tense hospital sound in 7.1 | `AUDIO/spatial_manifest.json` | **Fixed and measured, not listened to** | section 9 |
| `DEF-CI-01`: the public cloud workflow could be given private files | `render_parallel.yml` | **Fixed in the file, not run on GitHub yet** | the file |
| Found today: the header stood over the opening hook | `MasterComposition.tsx` | **Fixed**: it comes in when the hook is over | `renders/after/p05_master_hi.png` |
| Found today: a stage longer than its 12-second mix went silent | `MasterComposition.tsx`, `render_beds.py` | **Fixed**: the sound fades into a calm background of the same place | levels measured |
| Found today: in a hospital scene longer than 16 seconds the nurse walked into the closed doors | `layout.ts`, `Stage01Hospital.tsx`, `pose.ts` | **Fixed**: she slows down, puts her last foot down and waits 1.7 m before them. Nothing changes in the first 12 seconds | measured frame by frame; `renders/qa_hospital/nurse_stops_at_doors.png` |
| Found today: seated people and writing hands were 16 mm above seat and desk, the thickness of the shoe sole | `Human.tsx` | **Fixed** in one place for all scenes | `renders/qa_people/hand_pen.png`, `pose_bench.png`, `renders/after/paper_clerk_hands_on_desk.png` |
| Found today: the nurse's neckline was ragged and her badge ribbon ended in the air | `garments.ts`, `clothingShells.ts` | **Fixed**: even edge, and a cord that goes around the neck | `renders/qa_people/face_nurse.png` |
| Found today: finished films were full range without colour tags, so players could show them with shifted contrast | `render_chunk.mjs`, `render_local.sh`, `remotion.config.ts`, `assemble_drive_master.py` | **Fixed**: BT.709 with all its tags | `qa_verify.mjs` on new clips: every format check passes |
| Found today: a part without sound had no sound track, so joining 20 parts could lose the sound; a sound mix shorter than the film cut the picture | `render_chunk.mjs`, `render_parallel.yml`, `assemble_drive_master.py` | **Fixed**: every part has a track, the join takes picture and mix by name and fills up with silence | section 5; the Drive builder was run with 60 pictures and a sound of half their length |
| Found today: in the paper scenes a coffee ring lay over the words, the pointer lines were lost on pale paper, and the sheet came in within 3 frames | `src/paperWorld/` | **Fixed**: ring in the margin, lines with a dark edge, entrance over 10 frames. The black gap through the label of the closed folder is now a hairline | `renders/after/paper_*` |

## 5. Clips and the seam between two workers

| Test | Result |
| --- | --- |
| **Join between two workers.** Frames 180 to 239 of an upright test film, once as two parts and once in one go | **PASS.** All 60 frames are there. Lowest PSNR 50.4 dB (40 needed), lowest SSIM 0.9985 (0.98 needed), and nothing special at the join |
| The same join with the commands of the cloud workflow | **PASS** with the sound of the parts, and with a separate mix that is shorter than the film: picture and sound keep their full length |
| `node scripts/qa_verify.mjs` on that clip | Every format check passes: H.264, yuv420p, BT.709, 30 frames per second, no black or white frames |
| **Opening of the Hindi film, upright** | `renders/qa_slices/hospital_open_hi.mp4`: the first 4 seconds, 432 × 768, 15 pictures per second, with the hospital sound. Looked at picture by picture: the question can be read, the last letter of the name goes dark and comes back, the camera moves in and the doors slide open. **Nobody has watched it in motion or listened to it.** `opening_hi_2_per_second.jpg` shows the same as a strip |
| A long 3D clip at full size, 10 to 15 seconds | **Not made.** One such frame takes 25 to 60 seconds here. This belongs to the 3-frame strip and the full run on Colab |

The test film for the join uses the light scenes (hook, 2D, paper, captions), so that it could be made here in minutes. An earlier join test of its frames 60 to 179, which contain a 3D paper move, gave at least 47.8 dB. The hospital was tested without any film compression: frame 118 of the opening, made in two separate browsers, gave two identical files.

## 6. Search for clocks and random numbers

| File | Found | Kind | Risk |
| --- | --- | --- | --- |
| `src/lifeInMotion/spatialAudioComponents.ts:54` | `Math.random` | Comment that forbids it | None |
| `src/world/Atmosphere.tsx:147`, `:231`, `src/world/MirrorSurface.tsx:122`, `src/world/Tree.tsx:149` | `useFrame(` | Code | None: they copy lights and mirror pictures for the frame that is being drawn and never read a clock |

## 7. The 13 older compositions

At half size, in `renders/qa_regressions/`.

All 13 rendered without errors on the page and were looked at: the whole life film, the character line-up, both 2D timelines, both prop shows, the hospital, old age, the street (wide, upright and in rain) and both wrapper scenes. **13 of 13 good.**

## 8. Test scenes 5 to 8

| Test | Result |
| --- | --- |
| 5, forest | `check_acceptance.mjs` passes; pictures of frames 30 and 90 viewed. Seam, memory and motion **not tested** |
| 6, water and snow | Passes; frame 120 viewed. Under 0.1 % burnt-out pixels |
| 7, rock-cut temple, upright | Passes; frame 170 viewed. 99.7 % of the picture is above the black limit |
| 8, eleven file formats | `verify_export_roundtrip.mjs`: **8 pass, 3 partly, 0 fail**. OBJ, Alembic and multilayer EXR cannot hold everything. The MP4 row used a 2-second test clip, not a 550 MB film |

Prompt 4 names four other tests, for photoreal people. The preview does not satisfy them; they need the Colab run.

## 9. Sound

| Mix | Loudness | Peak |
| --- | --- | --- |
| Whole film, stereo | -15.1 LUFS | -1.3 dBTP |
| Hospital | -19.0 | -2.4 |
| Old age | -21.0 | -2.0 |
| Street, wide | -18.0 | -1.9 |
| Street, upright | -18.0 | -2.1 |
| Street in rain | -18.0 | -4.5 |
| All 7.1 mixes, eight channels, 48 kHz, 24 bit | -24 | below -2 |

- The prompt asks for -16 to -14 LUFS for the finished film; the film mix meets this. The single scenes are quieter on purpose, so that the tense and the quiet ones keep their character.
- 371 sound cues with 1,708 events are timed from the scene code. No spoken words anywhere.
- New today: 11 calm background beds of 24 seconds for stages that last longer than their mix, and 24 paper sounds.
- **Nobody has listened to any of it.** One decision is open: at 10.2 seconds the monitor falls silent while its line keeps moving. See [NEXT_STEPS.md](NEXT_STEPS.md).
- Known gaps: the calm beds have no engine sounds, and the nurse's steps are silent between 12 and 16.8 seconds of a long hospital scene.

## 10. Speed and size

**Vehicles, triangles of the close-up models**

| Vehicle | Before | Now | Allowed | Far version |
| --- | --- | --- | --- | --- |
| Auto-rickshaw | 55,335 | 37,601 | 38,000 | 11,025 |
| Scooter | 32,881 | 25,022 | 27,000 | 6,104 |
| Motorcycle | 38,462 | 31,833 | 35,000 | 8,225 |
| Sedan | 63,776 | 45,574 | 55,000 | 13,348 |
| Ambulance | 82,019 | 50,797 | 52,000 | 12,525 |

Points on flat faces were removed, and nothing else: 99 % of the surface moved by less than 1.2 mm (ambulance 2.2 mm). All far versions are at least 70 % lighter than the close-up ones, but still above their goal of 4,800 to 8,200.

**Street, wide shot** (measured before the vehicles became lighter)

| Moment | Triangles | Draw calls |
| --- | --- | --- |
| Start | 719,000 | 359 |
| Middle | 658,000 | 341 |
| From above | 790,000 | 432 |
| Allowed | 450,000 | 240 |

**This limit is not met.** Most of it is the houses, trees and street furniture. It costs render time and nothing else; the pictures are right.

**Time:** one full-size frame of a 3D scene takes 25 to 60 seconds on this computer. At 0.4 of the size, one picture of the hospital opening takes 5 to 10 seconds when the computer is free. The rain scene was not timed today, because another job was using the computer. Memory: 1.4 to 2.0 GB for each render worker with two browser tabs, measured on the light film parts and on the records office.

## 11. Blender and Colab (CPU tests only)

| Part | Tested on this computer (CPU) | Not tested |
| --- | --- | --- |
| Night hospital, records office, skies, sign boards | Built and rendered small; all checks of the builders pass | Full size, moving pictures |
| Realistic people (MPFB2) | The rig, with stand-in bodies | The real bodies, skin and hair |
| Three gates for the credits, resume after a stop, refusal to write films into the repository | Work, tried with a tiny scene | On Colab with Drive |
| Building the MP4 from PNG or EXR pictures | Works; both ways give the same film (SSIM 0.997) | A film of 550 MB |
| The notebook | Valid file | **Never run** |

The notebook copies the project from `main` on GitHub. **Today's commits must be pushed before the notebook is run**, or it will use the old version.

## 12. Roadmap of Prompt 5

| Phase | State |
| --- | --- |
| 1. Foundation, no clocks or random numbers | **Done** |
| 2. Surat street and vehicles | **Done**, except the size limit of the street |
| 3. People, tense hospital, eight stages of life | **Done** as a preview; the realistic people wait for Colab |
| 4. Tense 7.1 sound without a voice | **Done**, measured, not listened to |
| 5. Exchangeable brand, two languages, any number of stages | **Done** |
| 6. Camera moves | **Done** |
| 7. Colab and Drive | **Written, not run** |
| 8. Scene files, 40 effects, speed settings, 11 formats | **Done**: 28 effects run in Remotion, 5 partly, 7 are only described. Three formats cannot hold everything |
| 9. Checking and sign-off | **Done for the preview.** Not signed off for the client |

## 13. Prompt 6: ready-made models

| Needed | What is used now | Ready-made? |
| --- | --- | --- |
| People | 16 bodies from the MakeHuman project | **Yes** |
| Clothes and shoes | 11 ready-made CC0 pieces on those bodies; the saree, shawls and doctor's coat are made here | **Mostly** |
| Parked and passing cars, carts, bins, plants, street props, hospital and office furniture | CC0 models | **Yes** |
| Surfaces: road, walls, wood, metal, cloth | CC0 photographs from ambientCG | **Yes** |
| Auto, motorcycle, scooter, sedan, ambulance | Built here to published sizes | **No.** No free Indian models were found that can be downloaded without a login |
| Houses, street, hospital building, paper world | Built here | **No.** Built here so that the shops carry Hindi and Gujarati signs from the config |

The list of all 71 ready-made items, with page, licence and fingerprint, is in [ASSET_MANIFEST.md](ASSET_MANIFEST.md).

## 14. Licences to keep in mind

- All models, pictures and recordings are CC0 or public domain, and every file is pinned by its fingerprint. The list is in [ASSET_MANIFEST.md](ASSET_MANIFEST.md).
- 13 recordings are marked "public domain" by their authors, which is not one of the licence names in the prompt's list. They are kept and marked.
- Some street props come from a site whose models are made with AI. Their pages say CC0, but the site's general terms do not promise that no one else has rights in them.
- Fonts are under the Open Font License, with the licence texts in `public/fonts/`.
- Remotion needs a paid licence for larger companies; see section 9 of the Prompt 1 report below.

---

# TODAY QA REPORT — Baseline Visual QA & 3-Tier Compute Audit (Prompt 1 of 5)

- **Date (UTC):** 2026-12-28
- **Checkout Commit:** `5e557c1` (clean — branch `main`, level with `origin/main`)
- **Comparison Reference:** Forensic leads `a`–`j` originally logged at `63e1c1e`. The 5 commits since then are docs/prompts only; no code changed.
- **Repository:** `Ved-mangukiya/video` (**PUBLIC** — code/scripts/notebooks ONLY)
- **Client Project:** M & K Advisor (Surat, Gujarat) — Timeless 3D Wrapper Bundle
- **Delivery Order:** 1. Hindi 9:16 -> 2. English 9:16 -> 3. Hindi 16:9 -> 4. English 16:9
- **Current Phase:** **WORLD / ASSETS / TENSE HOSPITAL / SFX / PIPELINE ONLY** *(no final script, no stage-count lock, no spoken VO)*
- **Heavy Media Storage:** **Google Drive ONLY** (folder link is in `DOCUMENTATION/HOME_OFFICE_WORKFLOW.md`; not repeated here because Prompt 5 forbids Drive URLs in public files)
- **Code Changes Made in Prompt 1:** **NONE** (read-only baseline audit)

### Project Understanding Confirmed

- One client film, delivered as 4 masters of about 4 minutes (Hindi and English, 9:16 and 16:9), Hindi portrait first.
- This phase builds the world, vehicles, hospital opening, characters and SFX. There is no locked script, no locked stage count and no voiceover.
- The look is timeless and naturalistic (*Oppenheimer* / *Fighter* references): no year stamps, neon or template graphics.
- The hospital opening is the priority scene. It must feel tense through light, props and sound, with the delivery wing door always closed.
- Signs must follow the locale: English for `en`, Hindi/Gujarati for `hi`.
- GitHub holds code only. MP4, EXR and texture caches go to Google Drive.
- The office PC does code, stills and previews. Blender Cycles and MPFB2 hero work is planned for a Colab GPU, never the GT 710.
- Prompt 1 is an audit. Every fix below belongs to Prompts 2–5.

---

## 1. Executive Summary & Overall Client-Approval Verdict

- **Overall Client Approval Today:** `NO`
- **Top 5 Blockers Found Today:**
  1. **`RND-002` — daytime scenes render with black skies and windows.** Stages 2–8 of the film show exact container colour `#1A1815` where the sky should be (`film_s02`…`film_s08`; the courtyard in `film_s03_childhood_f720.png` looks like midnight). Each stage puts `<color attach="background">` inside a `<group>`, so it is set on the group and not the scene (`LifeStages02To08.tsx:76,138,181,243,294,330,365`). Not in the original lead list.
  2. **`CHAR-001/002/010` — every person is an ivory mannequin.** No hair, nose, mouth, ears or skin tone; box torsos; the hospital nurse and father use the same model (`character_lineup_f010.png`, `film_s01_birth_f180.png`; `characterSystem.tsx:116,225-231`, `Stage01Hospital.tsx:279-296`).
  3. **`MAT-008` — the wet-road scene has no visible water.** The puddle layer sits at `y=0.011`, under a road crowned to 0.065 m (`surat_wetrain_f090.png`; `physicsSystems.tsx:120`, `SuratRoad.tsx:46-60`).
  4. **`VEH-001/003/014` — vehicles read as boxes, and the auto has a yellow drum over its front wheel** that also hides half the number plate (`surat_landscape_f180.png`; `SuratVehicles.tsx:69-73`, `Stage01Hospital.tsx:144`).
  5. **`CAM-009` / `TYP-005` / `TYP-003` — the first deliverable (Hindi 9:16) cannot be made yet.** The film has no portrait version, no header/hook/captions/end card and no Hindi or Gujarati signage (`Root.tsx:55-93`, `ALifeInMotion.tsx:122-205`).
- **Office Workstation Tier:** `Tier 1 DRAFT` (32 GB RAM + GeForce GT 710 2 GB, CUDA Cycles: `UNSUPPORTED / GT 710`)
- **Selected Local GL Backend:** `--gl=swangle` (22.2 s / 1080p still including bundling, warm cache)
- **Colab 96 GB GPU + Drive Readiness:** `MISSING NOTEBOOKS`
- **Typecheck Status:** `PASS (0 errors)`
- **Total Baseline Stills Rendered & Inspected:** `19 / 19`

**What already works:** street layout and depth, branching trees with leaf cards, building facades with balconies and window frames, sunlight direction on the west facades, foot contact in the character lineup, deterministic rendering (repeat renders were byte-identical) and a closed, non-graphic hospital wing door.

---

## 2. 3-Tier Compute, Workstation & Storage Audit

### 2.1 Office Workstation Hardware (`ved-invica`)

| Item | Exact Measured Value | Practical Role / Limit |
| --- | --- | --- |
| OS & Kernel | macOS 13.6 (22G120), Darwin 22.6.0 x86_64 | The docs assume a generic "Office PC"; use macOS commands here |
| CPU | Intel Core i5-6500 @ 3.20 GHz, 4 cores / 4 threads | Does all WebGL rendering in software |
| RAM | 34,359,738,368 bytes (32 GB) total; available not measured | Matches expected `32 GB RAM` |
| Free Disk (local) | 62 GiB free of 223 GiB | QA stills/node_modules only; MP4s -> Drive |
| GPU & VRAM | NVIDIA GeForce GT 710, 2 GB, Metal 2 | Matches expected `GT 710` — **NO CUDA/OptiX Cycles** |
| GPU Driver / APIs | `nvidia-smi`, `vulkaninfo`, `glxinfo`, `/dev/dri` not available on macOS | Chromium cannot open a GPU WebGL context (Section 3) |
| Display Server | `DISPLAY` / `WAYLAND_DISPLAY` unset (native macOS desktop) | Headless rendering works |

### 2.2 Exact Toolchain & Runtime Versions

| Tool | Exact Version / Status | Used By | Impact if Missing |
| --- | --- | --- | --- |
| `git` | 2.39.2 (Apple Git-143) | All | Core VCS |
| `git-lfs` | NOT INSTALLED | Optional small assets only | None today; no LFS files are tracked |
| `node` | v24.19.0 (CI uses 22) | Remotion / scripts | Build & QA blocker |
| `npm` | 11.17.0 | Lockfile installs | `npm ci` reproducibility |
| `python3` | 3.15.0 | 7.1 SFX & Blender scripts | Audio/audit scripts |
| `ffmpeg` / `ffprobe` | 9.0.2 | `qa_verify.mjs`, muxing | Blocks slicing/muxing |
| `blender` | NOT INSTALLED | Script checks (GPU Cycles -> Colab) | Deferred to Colab |
| Chrome / Chromium | Chrome 159.0.8154.113; Remotion headless shell 158.0.8127.2 | Remotion headless | Informational |

- **`npm ci`:** exit 0, 37.0 s, 318 packages. Separate read-only `npm audit`: 0 vulnerabilities. Two notices: `three-mesh-bvh@0.7.8` is deprecated, and the `esbuild` install script was not run (bundling still works).
- **`npm ls` key versions:** `remotion=4.0.551`, `@remotion/three=4.0.551`, `three=0.169.0`, `@react-three/fiber=8.18.0`, `react=18.3.1`, `typescript=5.9.3`
- **`npm run typecheck`:** PASS, exit 0, 5.5 s
- **`python3 blender_pipeline/setup_and_run_surat.py --audit-only`:** exit 0. `ffmpeg` found; `blender`, `uvx`, `bpy`, `mpfb`, `mediapipe`, `cv2`, `smplx`, `torch` all absent; audio manifest and renderer present.
- **`py_compile` (`blender_pipeline/*.py`, `scripts/*.py`):** PASS, 10 of 10. The hand-retarget self-test also passes.
- **Fonts & `public/`:** `public/` exists? **NO**. Hindi OS fonts: Kohinoor Devanagari, ITF Devanagari, Devanagari MT/Sangam. Gujarati OS fonts: Kohinoor Gujarati, Gujarati MT/Sangam. This Mac can therefore show scripts that Colab or CI might not.

**Missing tools (nothing below was installed; each needs approval)**

| Tool | Needed for | Impact if absent | Suggested command |
| --- | --- | --- | --- |
| Blender 4.2 LTS | Optional local script checks | Blender scripts stay unverified until Colab | `brew install --cask blender@lts` (confirm version first) |
| `git-lfs` | Only if small LFS assets are ever approved | None today | `brew install git-lfs` |
| `jq` | Convenience only | None; Python was used | `brew install jq` |
| `numpy`, `Pillow` | Optional image comparison | None; `ffmpeg` was used | `python3 -m venv .venv && .venv/bin/pip install numpy pillow` (keep `.venv` untracked) |
| `mediapipe`, `opencv-python` | Hand-motion extraction (Prompt 4) | Extraction unavailable | Install on Colab |

### 2.3 Google Colab (`96 GB NVIDIA GPU`, ~200 Free Credits) & Google Drive Readiness

| Item | Status | Notes |
| --- | --- | --- |
| Colab `.ipynb` launcher notebook(s) in repo | `MISSING` | 0 tracked `*.ipynb` files |
| Blender 4.2+ headless install + `OPTIX`/`CUDA` check | `MISSING` | `cycles_12_layer_pipeline.py:59-69` requests OptiX but silently falls back to CPU, which could burn credits unnoticed |
| Drive mount (`/content/drive/MyDrive/MK_Advisor_3D/`) | `MISSING` | No mount or `DRIVE_FOLDER_ID` in any code; output paths are local `renders/…` |
| Checkpoint / frame-resume logic | `MISSING` | `setup_and_run_surat.py:84` renders the whole range; no skip for finished frames |
| ~200 credit budget tracker (draft -> approve -> final) | `MISSING` | Plan below; nothing in code |
| Drive folder layout (`01_cc0_cache`..`06_sfx_wavs`) | `UNVERIFIED` | Drive was not accessed |
| Uncapped CC0 policy (`AmbientCG` / HDRI -> Drive cache) | `MISSING` | No fetcher in code; `ASSET_MANIFEST.md` has no source URL / ID / resolution / licence columns |
| `.gitignore` & `.gitattributes` vs Drive-only MP4 rule | `MISSING` | See lead `m` |
| 96 GB GPU class and ~200 credits actually available | `UNVERIFIED` | No Colab session was opened |

**Credit plan (from Prompt 1; not measured)**

| Work | Credits |
| --- | --- |
| Draft / look-dev stills (16–32 spp + denoise) | ~1–3 |
| Vehicle / hospital turntables (48–64 spp) | ~5–10 |
| MPFB2 close-up skin and hair look-dev | ~5–15 |
| Tense hospital opening (1080p, 96–128 spp) | ~15–35 |
| Reserve for final approved-script renders | ~120–160 |

Rule: no full-sequence render until 1–3 draft frames are approved.

---

## 3. GL Backend Benchmark & 3-Tier Profiling Profile

Test frame: `SuratStreet3D-Landscape` (`1920x1080`, `--frame=10`). Runs were made one at a time in the order swangle, angle, swangle, angle.

| Backend | Exit | Wall Time (s) | Size (KB) | Console/WebGL Errors | Visual Check | Selected? |
| --- | --- | --- | --- | --- | --- | --- |
| `--gl=swangle` | 0 / 0 | 77.2 cold, 22.2 warm | 2,328 | None; SwiftShader deprecation and `ReadPixels` performance notices only | Correct, complete frame | **YES** |
| `--gl=angle` | 1 / 1 | 13.4, 12.9 (failed) | no file | `Error creating WebGL context` | No image produced | NO |
| `--gl=egl` *(opt)* | not run | — | — | EGL is a Linux path; not applicable on macOS | — | NO |

- **Pixel Parity:** The two `swangle` renders have the same SHA-256, and the later matrix render of the same frame is also byte-identical. `swangle` vs `angle` parity (`RND-003`) is `UNVERIFIED` because `angle` produces no image here.
- **Office PC Bottleneck & Rough 7,200f Estimate:** The CPU is the bottleneck. A measured 30-frame PNG sequence of the Surat street at 1080p took 113 s with 2 parallel tabs (about 3.8 s per frame, start-up included). Scaled to 7,200 frames (240 s at 30 fps) that is **roughly 7.5 hours per video**, before encoding, at today's scene complexity. 4K was not measured.
- **CI Drift (`.github/workflows/render_parallel.yml`):** None. CI already passes `--gl swangle` (line 89). `CLAUDE.md` section 5 is what still says `--gl angle`.

---

## 4. Baseline Render Matrix (`renders/qa_baseline/`, gitignored)

GL backend: `--gl=swangle`. Verified PNGs on disk: **19/19**. All decode cleanly in `ffmpeg`.

Timing note: the project was bundled once (16.2 s) and stills were rendered two at a time from that bundle, so times below exclude bundling and are not directly comparable with Section 3.

| # | Composition ID | Frame | Output PNG | Dim | Size | Time (s) | Exit | Inspected? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `SuratStreet3D-Portrait` | 10 | `surat_portrait_f010.png` | 1080x1920 | 1,838 KB | 19.4 | 0 | YES |
| 2 | `SuratStreet3D-Portrait` | 180 | `surat_portrait_f180.png` | 1080x1920 | 1,764 KB | 19.4 | 0 | YES |
| 3 | `SuratStreet3D-Portrait` | 340 | `surat_portrait_f340.png` | 1080x1920 | 1,842 KB | 16.0 | 0 | YES |
| 4 | `SuratStreet3D-Landscape` | 10 | `surat_landscape_f010.png` | 1920x1080 | 2,328 KB | 17.6 | 0 | YES |
| 5 | `SuratStreet3D-Landscape` | 180 | `surat_landscape_f180.png` | 1920x1080 | 2,248 KB | 15.3 | 0 | YES |
| 6 | `SuratStreet3D-Landscape` | 340 | `surat_landscape_f340.png` | 1920x1080 | 2,242 KB | 17.7 | 0 | YES |
| 7 | `SuratStreet3D-WetRain-Landscape` | 90 | `surat_wetrain_f090.png` | 1920x1080 | 1,968 KB | 14.8 | 0 | YES |
| 8 | `Stage01-Hospital-Landscape` | 90 | `stage01_hospital_f090.png` | 1920x1080 | 702 KB | 12.1 | 0 | YES |
| 9 | `Stage08-OldAge-Landscape` | 90 | `stage08_oldage_f090.png` | 1920x1080 | 479 KB | 5.8 | 0 | YES |
| 10 | `CharacterLineup-Landscape` | 10 | `character_lineup_f010.png` | 1920x1080 | 238 KB | 5.4 | 0 | YES |
| 11 | `ALifeInMotion-Landscape` | 180 | `film_s01_birth_f180.png` | 1920x1080 | 642 KB | 12.4 | 0 | YES |
| 12 | `ALifeInMotion-Landscape` | 480 | `film_s02_infancy_f480.png` | 1920x1080 | 581 KB | 10.9 | 0 | YES |
| 13 | `ALifeInMotion-Landscape` | 720 | `film_s03_childhood_f720.png` | 1920x1080 | 1,795 KB | 8.3 | 0 | YES |
| 14 | `ALifeInMotion-Landscape` | 960 | `film_s04_school_f960.png` | 1920x1080 | 557 KB | 8.1 | 0 | YES |
| 15 | `ALifeInMotion-Landscape` | 1200 | `film_s05_adolescence_f1200.png` | 1920x1080 | 634 KB | 6.3 | 0 | YES |
| 16 | `ALifeInMotion-Landscape` | 1440 | `film_s06_youngadult_f1440.png` | 1920x1080 | 574 KB | 6.7 | 0 | YES |
| 17 | `ALifeInMotion-Landscape` | 1680 | `film_s07_family_f1680.png` | 1920x1080 | 540 KB | 12.4 | 0 | YES |
| 18 | `ALifeInMotion-Landscape` | 1950 | `film_s08_oldage_f1950.png` | 1920x1080 | 514 KB | 12.5 | 0 | YES |
| 19 | `WrapperScene3D-Portrait` | 45 | `wrapper_portrait_f045.png` | 1080x1920 | 2,015 KB | 16.0 | 0 | YES |

Every PNG was opened at full resolution. In addition, 14 zoomed crops were checked from 9 of them (vehicles, scooters, pedestrians, wet road, birds, foliage, crib, curtain, table, ambulance, sign, desk).

**What each still shows**

| Still | Main observations |
| --- | --- |
| `surat_portrait_f010` | Auto fills only about 20% of frame width (roughly 2.7% of area). About the bottom third is empty asphalt. Yellow drum fender. Pedestrians cut by the left edge, sedan by the right. |
| `surat_portrait_f180` | Auto sliced by the left edge. Empty road fills roughly the lower quarter. Visible shadow cut-off line across the road. |
| `surat_portrait_f340` | **No hero subject at all.** Trees, road and towers only. Striped shadow artefacts on leaves. |
| `surat_landscape_f010` | Best composition of the set. Same tower facade repeats; far tower blocks the road end. Chai sign partly hidden by its awning. |
| `surat_landscape_f180` | Clearest view of vehicle faults: drum fender over plate, box sedan, no wheel arches. Faceless pedestrians. English signs. |
| `surat_landscape_f340` | Scooter mirrors float above the handlebars. Shadow cut-off line across road and median. |
| `surat_wetrain_f090` | Dry-looking road, blue sunny sky, faint rain. No puddles or reflections, although the caption says "Fresnel Puddles". No z-fighting stripes. |
| `stage01_hospital_f090` | Hospital name overruns its red border on both sides. Ambulance is a cropped grey box. Bright and flat, not tense. Wing door closed. |
| `stage08_oldage_f090` | Peach window (container colour). Hair is a cap, shawl is a ring. Light leaks through a wall seam. Bird hidden by curtain. |
| `character_lineup_f010` | Heights progress sensibly and feet touch the ground. All are white mannequins; legs and pelvis are separate blocks; glasses are tiny rings. |
| `film_s01_birth_f180` | Closed door, clear corridor, some floor sheen. Hard-edged sunlight enters through the ceiling. Bare walls, no props, IV pole without a base. |
| `film_s02_infancy_f480` | Black window. Crib has loose bars on one side and no top rail. Window frame pokes through curtain. |
| `film_s03_childhood_f720` | **Black sky outdoors at midday.** Bare courtyard, single wall, paving edge visible. |
| `film_s04_school_f960` | Black void on the left. Student sits on air. Board is blank; empty desks. |
| `film_s05_adolescence_f1200` | Black window. Teen sits on air. Window frame spikes through curtain. Laptop screen blank. |
| `film_s06_youngadult_f1440` | Desk has no legs, monitors have no stands, adult sits on air, black surround. |
| `film_s07_family_f1680` | Black window. No chairs or food at the table. Spouse intersects the table edge. |
| `film_s08_oldage_f1950` | Same set as `stage08_oldage_f090`, but the window is black instead of peach. No end card. |
| `wrapper_portrait_f045` | Overlays work here, but the hook card covers the 3D card's text, header and hook fall back to a serif font, header and captions sit in unsafe zones, and the copy is QA demo text with cyan accents. |

---

## 5. Hospital Tension & Realism Audit (`Stage01Hospital.tsx` + `spatial_manifest.json`)

- **Taste Rule (NO graphic childbirth / delivery room):** `PASS` — the far door is a closed slab (`Stage01Hospital.tsx:268-271`), confirmed in `film_s01_birth_f180.png` and `stage01_hospital_f090.png`.
- **Spoken VO Ban (SFX & ambience ONLY right now):** `PASS` — 0 VO entries in the manifest and no audio files in the repo.
- **Visual Readiness:** `NOT READY`

| Element | Status | Evidence |
| --- | --- | --- |
| Portico, glass entrance, sightline into corridor | PRESENT-PRIMITIVE | Reads clearly; windows are flat dark panels |
| Nameboard | PRESENT-PRIMITIVE | English only (`:18-28`); title overflows its border |
| Ambulance | PRESENT-PRIMITIVE | One `RoundedBox`, 4.6 m long (target 5.1–5.5 m), `:144`; static red/blue blocks `:158-165`; plain tyres, no headlights, mirrors, bumpers or ramp; private-style white plate `:29` |
| Corridor floor | PRESENT-PRIMITIVE | Flat `#CFD4D1`, no tile or grout map (`:185-188`) |
| Ceiling lights | PRESENT-PRIMITIVE | Constant `emissiveIntensity={0.9}`, no flicker (`:194-202`) |
| Sunlight | DEFECT | Ceiling and walls do not cast shadows (`:190-210`), so sun crosses the corridor |
| Ward doors | PRESENT-PRIMITIVE | Flat boxes, no handles or signs (`:225-236`) |
| Waiting bench, IV stand | PRESENT-PRIMITIVE | Box bench; IV stand is a pole and a bottle with no base (`:239-261`) |
| Far wing door | PRESENT-PRIMITIVE | Single slab; no double-door seam, porthole or push plates |
| Nurse and waiting father | PRESENT-PRIMITIVE | Same `<Protagonist3D age="young-adulthood">` twice (`:279-296`) |
| Reception, gurney, charts, ECG, sanitiser, wheelchair, clock, dust | MISSING | Not in file |

- **Tense Non-Vocal SFX (`AUDIO/spatial_manifest.json`):**
  - Present as cues, WAV missing (4): HVAC bed, nurse footsteps, off-screen newborn cry, ambulance idle. All fall back to synth.
  - Missing (9): heartbeat/sub-bass pulse, ECG beep, fluorescent ballast hum, gurney squeak, door hinge creak, siren tail, portico glass wind, cloth rustle, rising swell into silence.
  - The sound-library catalogue already describes usable stems for some of these (`LOC_HS_005/006` monitor, `LOC_HS_010` trolley, `LOC_HS_035` fluorescent hum), but no WAV is on disk.
- **7.1 renderer test (scratch output only):** 12 s hospital mix rendered in 27 s: 8 channels, 48 kHz, 16-bit, peak **-13.2 dBFS** (passes the -1.0 dBFS limit but is quiet). The file has no channel-layout tag, so players may guess the speaker order.

---

## 6. Forensic Leads Verification (`a`–`j` + Bonus `k`–`o`)

| Lead | Summary | Code Status | Visual Status | Verdict | Evidence (`file:line` & PNG) | Fix |
| --- | --- | --- | --- | --- | --- | --- |
| `a` | Auto vertical fender + Wheel single torus / no spin | Confirmed | Fender confirmed; sidewall difference not visible (no still shows both sides of a wheel) | **CONFIRMED** | `SuratVehicles.tsx:69-73, 20-24`; `surat_landscape_f180`. The scooter mudguard has the same fault (`:257-260`). Street vehicles are parked, so missing spin is not visible yet. | P2 |
| `b` | Boxy RoundedBox vehicles + Hospital ambulance | Confirmed | Confirmed | **CONFIRMED** | `SuratVehicles.tsx:66,147,211,253,263,289,347`; `Stage01Hospital.tsx:144`; `surat_landscape_f180/f340`, `stage01_hospital_f090` | P2 |
| `c` | Faceless mannequins, gaps, cloned hospital extras | Confirmed | Confirmed | **CONFIRMED** | `characterSystem.tsx:116,225-231`; `Stage01Hospital.tsx:279-296`; `character_lineup_f010`, `film_s01_birth_f180` | P4/P3 |
| `d` | Repetitive flat skyline + empty 9:16 lower third | Confirmed | Confirmed | **CONFIRMED** | 9 towers share 3 textures (`SuratEnvironment.tsx:719-729`); `surat_portrait_f010/f180/f340` | P3/P5 |
| `e` | Duplicate `SuratRoad` overlap + weak wet Fresnel | Partly as described | No z-fighting; no water visible | **PARTIAL** | Duplicate roads are real (`ALifeInMotion.tsx:287-288` + `SuratEnvironment.tsx:788-799`), but `SuratEnvironment` has its own road and does not mount `<SuratRoad />`. No stripes in the still, and 4 consecutive frames (88–91) differ by under 1 level of 255 on average in the road area. The real fault is the buried puddle layer (`physicsSystems.tsx:120`). | P3 |
| `f` | Missing header/hook/captions/end card on 3D films | Confirmed | Confirmed | **CONFIRMED** | `SuratStreet3D.tsx` ignores `config`/`locale`; film takes no props (`ALifeInMotion.tsx:122`); only `wrapper_portrait_f045` has overlays | P5 |
| `g` | Static JSON duration / no `calculateMetadata` | Confirmed | N/A | **CONFIRMED** | 0 uses of `calculateMetadata`; `Root.tsx:57,65,73,81,89` hardcode seconds | P5 |
| `h` | Missing 9:16 Portrait variants (`ALifeInMotion` etc.) | Confirmed | N/A | **CONFIRMED** | No portrait for the film, Stage01, Stage08, WetRain or CharacterLineup (`Root.tsx:55-93`) | P5 |
| `i` | Missing `public/` & bundled Latin/Devanagari/Gujarati fonts | Confirmed | Serif fallback seen in header and hook | **CONFIRMED** | No `public/`, `@font-face` or `loadFont`; `ModularHeader.tsx:67` uses `staticFile`, which needs `public/`; `wrapper_portrait_f045` | P3/P5 |
| `j` | Hardcoded English stage/road/chai/hospital signage | Confirmed | Confirmed | **CONFIRMED** | `worldConstants.ts:157-164`; `suratTextures.ts:439-441, 738-740`; `SuratEnvironment.tsx:183,305,310`; `Stage01Hospital.tsx:18-28` | P3/P5 |
| `k` | `Stage08` duration mismatch (`8s` vs `10s`) | Confirmed | N/A | **CONFIRMED** | `Root.tsx:73` vs `worldConstants.ts:164`. The film itself is consistent: stages total 70 s = 2,100 frames. | P5 |
| `l` | Determinism grep (`Math.random`, `Date.now`, `delta`) | 0 calls in `src/` and `libraries/` (1 comment mention) | N/A | **CLEAN in TS; 1 Python fault** | `scripts/sfx_synth.py:35` seeds from `hash()`, which changes per run. Two runs of one preset gave different files. | P3 |
| `m` | `.gitattributes` LFS vs Drive-only + `.gitignore` gaps | Confirmed | N/A | **CONFIRMED** | `.gitattributes` routes `mp4/mov/wav/mp3/m4a/blend/glb/gltf/fbx/hdr/exr/psd` to LFS. Not ignored: `*.mp4`, `*.mov`, `*.exr`, `*.hdr`, `*.blend1`, `config/client/`, `public/client/`, `cc0_cache/`, `drive_cache/`, `.DS_Store`. | P5 |
| `n` | Missing Colab 96 GB `.ipynb` + `DRIVE_FOLDER_ID` | Confirmed | N/A | **CONFIRMED** | 0 notebooks; 0 Drive references in code | P5 |
| `o` | CI `--gl angle` on GPU-less `ubuntu-latest` | Not present | N/A | **REFUTED** | `render_parallel.yml:89` uses `swangle`; `render_chunk.mjs:26` defaults to it. Only `CLAUDE.md` is stale. | P5 (docs) |

---

## 7. Master Visual & Engineering Defect Table (Sort `P0` -> `P1` -> `P2`)

IDs follow the Prompt 1 taxonomy. IDs ending in `-N` are new, because the taxonomy had no match.

| ID | Severity | Still Filename | What Is Wrong | Verified Cause (`file:line`) | Fix Prompt |
| --- | --- | --- | --- | --- | --- |
| `RND-002` | P0 | `film_s02`–`film_s08` | Black sky/windows in daytime scenes (sampled pixels are exactly `#1A1815`) | `<color attach="background">` inside `<group>`: `LifeStages02To08.tsx:76,138,181,243,294,330,365`; film backdrop `ALifeInMotion.tsx:153` | P3 |
| `VEH-001` | P0 | `surat_landscape_f180.png` | Yellow drum instead of a wheel arch; hides the plate's second line | `SuratVehicles.tsx:69-73` | P2 |
| `VEH-005` | P0 | `surat_wetrain_f090.png` | Tyres sink about 4 cm into the crowned wet road (calculated; hard to see in the still) | Vehicles at `y=0`, crown in `SuratRoad.tsx:46-60` | P2/P3 |
| `ENV-012` / `RND-001` | P0 | `surat_wetrain_f090.png` | Two roads, footpaths and medians stacked in one scene (no visible flicker today) | `ALifeInMotion.tsx:287-288` + `SuratEnvironment.tsx:788-799` | P3 |
| `CAM-009` | P0 | N/A | No 9:16 version of the film, hospital or wet scene | `Root.tsx:55-93` | P5 |
| `RND-007` / `TYP-005` | P0 | `film_s01`–`film_s08` | Config and locale ignored; no header, hook, captions or end card | `SuratStreet3D.tsx`, `ALifeInMotion.tsx:122-205` | P5 |
| `TYP-001` | P0 | `wrapper_portrait_f045.png` | No bundled fonts; Hindi/Gujarati depend on the machine | `public/` absent; `SubtitleOverlay.tsx:58` | P3/P5 |
| `ENV-005` | P0 | `film_s04`, `film_s05`, `film_s06` | Figures sit on air; Stage 6 desk has no legs or monitor stands | `LifeStages02To08.tsx:233, 283, 320, 308-317` | P3 |
| `LGT-012-N` | P1 | `surat_landscape_f010.png`, all stages | Fog never applies, so there is no distance haze (same `<group>` mistake) | `SuratEnvironment.tsx:762`, `LifeStages02To08.tsx:139,366`, `Stage01Hospital.tsx:37`, `SceneEnvironment3D.tsx:901` | P3 |
| `CHAR-001` | P1 | `character_lineup_f010.png` | No nose, mouth, ears, brows or hair | `characterSystem.tsx:225-238` | P4 |
| `CHAR-002` / `CHAR-008` | P1 | `character_lineup_f010.png` | Box torsos, painted clothing, ring shawl | `characterSystem.tsx:180` and its 6 `RoundedBox` parts | P4 |
| `CHAR-003` | P1 | `film_s07_family_f1680.png` | Ball shoulders beside the torso; separate pelvis block; neck gap | `characterSystem.tsx:130-200` | P4 |
| `CHAR-010` | P1 | `film_s01_birth_f180.png` | Nurse and father are the same model; mother and spouse reuse it too | `Stage01Hospital.tsx:279-296`, `LifeStages02To08.tsx:127` | P3/P4 |
| `CHAR-011` | P1 | all people | Ivory colour instead of skin | `characterSystem.tsx:116` | P4 |
| `CHAR-005` | P1 | N/A | Blender path makes the same default human for all 8 ages: age and height values are never used | `character_mpfb2_rig.py:146-161` | P4 |
| `VEH-002` | P1 | N/A (code only) | Tyre sidewall on one side only | `SuratVehicles.tsx:21` | P2 |
| `VEH-003` / `VEH-004` | P1 | `surat_landscape_f180/f340.png` | Box hulls; tyres stick out with no wheel arches | `SuratVehicles.tsx:66,147,289,347` | P2 |
| `VEH-006` | P1 | `surat_landscape_f340.png` | Sedan glass is one solid dark block; no interior | `SuratVehicles.tsx:356-369` | P2 |
| `VEH-008` | P1 | `surat_landscape_f180.png` | Auto roof is a flat rounded slab | `SuratVehicles.tsx:211` | P2 |
| `VEH-011` | P1 | `surat_landscape_f180.png` | Auto plate half hidden by the fender | `SuratVehicles.tsx:69-73` | P2 |
| `VEH-015-N` | P1 | `surat_landscape_f340.png` | Scooter mirrors float about 4 cm above the handlebar; mudguard is a half drum | `SuratVehicles.tsx:257-260, 270-286` | P2 |
| `VEH-014` | P1 | `stage01_hospital_f090.png` | Box ambulance; no strobes, headlights, mirrors or ramp; undersized | `Stage01Hospital.tsx:139-180` | P2 |
| `MAT-008` | P1 | `surat_wetrain_f090.png` | No visible water or reflections | `physicsSystems.tsx:120`; road roughness about 0.5 (`SuratRoad.tsx:57`), target 0.06–0.18 | P3 |
| `LGT-013-N` | P1 | `surat_wetrain_f090.png` | Rain falls from a clear sunny sky; overcast preset never used | `worldConstants.ts:46,96` has no users | P3 |
| `LGT-004` | P1 | `surat_portrait_f180/f340`, `surat_landscape_f180/f340` | Shadow stops in a straight line across the road. Calculated edge of the shadow map matches the line. | `SuratEnvironment.tsx:778-781` (fixed ±22 m, does not follow camera) | P3 |
| `LGT-002` | P1 | `surat_portrait_f340.png`, `film_s06` | Striped shadow artefacts on leaves and torsos | Shadow bias in `SuratEnvironment.tsx:782-783` and default stage lights | P3 |
| `LGT-014-N` | P1 | `film_s01`, `stage08_oldage_f090.png` | Sun passes through ceilings and walls; light leaks at wall seams | No `castShadow` in `Stage01Hospital.tsx:190-210`, `LifeStages02To08.tsx:24-61` | P3 |
| `LGT-011` | P1 | `film_s01_birth_f180.png` | Even, static lighting; no tension | `Stage01Hospital.tsx:194-202` | P3 |
| `ENV-013` / `MAT-010` | P1 | `film_s01_birth_f180.png` | Missing hospital props; plain floor | `Stage01Hospital.tsx:182-276` | P3 |
| `ENV-002` / `ENV-003` | P1 | `surat_landscape_f010.png` | Repeating towers; no cross-lanes, tanks or dishes | `SuratEnvironment.tsx:715-729` | P3 |
| `ENV-007` | P1 | `film_s03`, `film_s04`, `film_s07` | Bare sets: empty courtyard, blank board, no dining chairs | `LifeStages02To08.tsx:133-345` | P3 |
| `ENV-011` / `ANM-004` | P1 | `film_s02`, `film_s05`, `film_s07` | Window frame cuts through curtain; spouse overlaps table | `LifeStages02To08.tsx:45,64` | P3 |
| `ANM-002` | P1 | N/A (code only) | Feet will slide: travel speed does not match stride; Stage 3 child moves sideways | `Stage01Hospital.tsx:32`, `characterSystem.tsx:88-91`, `LifeStages02To08.tsx:171` | P4 |
| `CAM-001` / `CAM-002` | P1 | `surat_portrait_f010/f180/f340.png` | Empty lower third; small or absent hero | `SuratStreet3D.tsx:28-35` | P5 |
| `CAM-003` | P1 | `surat_portrait_f180.png` | Auto sliced by the frame edge | `SuratStreet3D.tsx:28-35` | P5 |
| `CAM-005` | P1 | `wrapper_portrait_f045.png` | Header in top 14%, captions in bottom 20% | `ModularHeader.tsx:31`, `SubtitleOverlay.tsx:38` | P5 |
| `TYP-003` | P1 | `surat_landscape_f010.png`, `stage01_hospital_f090.png` | English-only signs and captions | See lead `j` | P3/P5 |
| `TYP-008` | P1 | `stage01_hospital_f090.png` | Hospital name overflows its border | `suratTextures.ts:404` (no width check) | P3 |
| `TYP-010-N` | P1 | `wrapper_portrait_f045.png` | Hook card covers card text; header and hook use fallback serif | `FourthWallHook.tsx`, `ModularHeader.tsx` set no `fontFamily` | P5 |
| `RND-014-N` | P1 | N/A | The documented Blender command exits with code 2: the scripts read Blender's own arguments | `setup_and_run_surat.py:96`, `hand_mediapipe_retarget.py:158` (reproduced) | P4 |
| `RND-015-N` | P1 | N/A | The Blender run imports no street or hospital, and the wet-road material is never put on an object | `setup_and_run_surat.py:63-78` | P4/P5 |
| `RND-005` / `RND-006` | P1 | N/A | Fixed durations; Stage 8 is 8 s in one place and 10 s in another | `Root.tsx:57-89`, `worldConstants.ts:164` | P5 |
| `RND-010` | P1 | N/A | Blender not installed locally (`ffmpeg`/`ffprobe` are) | Section 2.2 | P4 |
| `RND-011` | P1 | N/A | No Colab notebook, Drive mount or resume | Section 2.3 | P5 |
| `RND-012` | P1 | N/A | LFS rules conflict with Drive-only rule; ignore gaps | `.gitattributes`, `.gitignore` | P5 |
| `AUD-002` / `AUD-004` | P1 | N/A | 0 of 7 manifest WAVs exist; 9 tension cues missing | `AUDIO/spatial_manifest.json` | P3 |
| `ANM-001` | P1 | N/A | SFX synth output changes on every run | `scripts/sfx_synth.py:35` | P3 |
| `VEH-010` | P2 | N/A | No commuter motorbike | `SuratVehicles.tsx` | P2 |
| `VEH-009` / `VEH-013` | P2 | `surat_landscape_f340.png` | Flat disc headlamps; sedan 4.22 m (target 3.99 m); scooter wheels 0.185 m (target 0.20–0.22 m) | `SuratVehicles.tsx:266-269, 313-314, 347` | P2 |
| `ENV-004` / `ENV-009` | P2 | `surat_landscape_f010.png` | Clean curbs; no tapri steam, transformer or insulators | `SuratEnvironment.tsx` | P3 |
| `MAT-012-N` | P2 | `surat_wetrain_f090.png` | Road repair patches mostly buried under the crown | `SuratRoad.tsx:64` | P3 |
| `CAM-008` | P2 | N/A | Street camera is 80% linear | `SuratStreet3D.tsx:26` | P5 |
| `LGT-008` | P2 | `wrapper_portrait_f045.png` | Cyan neon strips in the demo gallery (not in Surat scenes) | `SceneEnvironment3D.tsx:450` (column light fins) | P5 |
| `RND-008` | P2 | N/A | Canvas textures are cached and never disposed; no failure seen | `suratTextures.ts`, `proceduralPBR.ts` | P5 |
| `RND-016-N` | P2 | N/A | Blender runs at 24 fps, project at 30 fps | `cycles_12_layer_pipeline.py:44`, `setup_and_run_surat.py:76` | P4 |
| `AUD-003` | P2 | N/A | 7.1 file lacks a channel-layout tag | `scripts/spatial_audio_71.py` | P3 |

---

## 8. Verdict Per Area — Would This Pass Client Approval Today?

| Area | Pass Today? | Concrete Reason (Live Code + Inspected PNGs) | Primary Fix |
| --- | --- | --- | --- |
| Vehicles (`Auto`, `Scooter`, `Bike`, `Sedan`, `Ambulance`) | `NO` | Drum fender, box bodies, floating mirrors, no wheel arches, no bike | Prompt 2 |
| Surat Street World, Scale & 360 Skyline | `NO` | Good base layout, but repeated towers, no haze and visible shadow cut-off | Prompt 3 |
| Hospital Tension, Props & SFX Readiness (NO VO) | `NO` | Taste rule passes; no tension lighting, key props or 9 of 13 cues | Prompt 3 |
| Road, Wet Fresnel Water Reflections & PBR Shaders | `NO` | Wet scene shows no water | Prompt 3 |
| Characters (Three.js Previz vs Colab MPFB2 SSS Target) | `NO` | White faceless mannequins; Colab path not runnable yet | Prompt 4 |
| Timeless Grade (*Oppenheimer*/*Fighter*, Zero Year Stamps) | `NO` | No 202x/203x stamps found and street colour is natural, but black skies break the grade. Shop signs carry "EST. 1938" and "EST. 1988": founding dates, for the client to accept or drop. | Prompts 3 & 5 |
| Localized Signage (`en` English vs `hi` Hindi/Gujarati) | `NO` | All signs are English only | Prompts 3 & 5 |
| Portrait 9:16 Framing & Reels/Shorts Safe Zones | `NO` | Empty lower third, no subject at f340, overlays in unsafe zones, no portrait film | Prompt 5 |
| Dynamic Config (Unconfirmed Stage Count, Overlays, Fonts) | `NO` | Durations and 8 stages hardcoded; config ignored by the 3D films | Prompt 5 |
| Colab 96 GB GPU + Drive-Only Split & Repo Hygiene | `NO` | No notebook, broken Blender launch command, ignore/LFS gaps. No heavy media is tracked, which is good. | Prompt 5 / Immediate |

---

## 9. Remotion License Assessment (Task 5)

*Engineering summary of `.claude/skills/remotion-license/SKILL.md` — not legal advice. Confirm current Terms & FAQ before commercial release.*

- **Rule:** Free for individuals and organizations with a headcount of **up to 3**; a paid **Company License** is needed at **4 or more**.
- **Version Drift:** `package.json` allows `remotion@^4.0.242`; the installed version is `4.0.551`, the same as the skill. No drift in practice.
- **User Confirmation Required:** (1) headcount of the producing team, counting everyone the Terms count; (2) M & K Advisor headcount, and whether they only receive MP4s or will run Remotion; (3) Creator vs Automator use, since the repo has a 20-worker automated render workflow; (4) whether the home and office machines belong to the same team of 3 or fewer. Status: `PENDING USER CONFIRMATION`.
- **References:** https://www.remotion.dev/docs/license.md · https://www.remotion.dev/docs/license/faq.md · https://www.remotion.dev/docs/terms-4-0 · https://www.remotion.dev/docs/terms.md · https://www.remotion.dev/docs/license/5-0-changes.md · https://www.remotion.dev/docs/license/pricing

| Scenario | Headcount | License Needed |
| --- | --- | --- |
| Solo / small team delivering MP4s | 3 or fewer | Free |
| Studio or agency rendering videos | 4 or more | Company License (Creator) |
| Automated rendering | 4 or more | Company License (Automator) |
| Client runs Remotion itself | Client 4 or more | Client needs its own licence |
| Unknown | Unconfirmed | **PENDING USER CONFIRMATION** |

No licence was bought, no terms accepted and no key added.

---

## 10. Public-Repo Privacy, No-MP4, Determinism & Drift Checks

- **Secrets / Tokens:** `PASS`. No live credentials found in tracked files or in a pattern scan of git history (history scan excluded vendored skills and the lockfile). The matches are placeholder examples and the prompt's own search pattern.
- **Drive URLs:** `FLAG`. The Drive folder link appears in 11 tracked public files, while Prompt 5 forbids that. Folder permissions were not checked: confirm the folder is not open to "anyone with the link".
- **PII / Client Copy / Year Stamps:** `PASS` for file contents. Config uses synthetic contact details only, and no 202x/203x year stamps appear in scenes. One commit in public history has a personal Gmail address as its author (address withheld here).
- **No MP4s / EXRs / `node_modules/` / `renders/` Tracked:** `PASS`. The only tracked binaries are 4 PNGs and 54 fonts, all inside vendored skills. Largest file: 1.4 MB.
- **Determinism Scan:** 0 calls in `src/` and `libraries/`. One Python fault: `scripts/sfx_synth.py:35`.
- **Data validity:** All 8 project JSON files parse. 540 library entries with 540 unique IDs and hashes; 510 SFX presets with unique IDs. All 45 skill folders contain `SKILL.md`.
- **Docs Drift Logged:**
  - `CLAUDE.md` section 5 says CI uses `--gl angle`; it uses `swangle`. Section 4 still describes the voiceover pipeline.
  - `PROMPTS.txt` keeps an old prompt queue below its new header.
  - `README.md`, `PROJECT_ARCHITECTURE.md`, `CHARACTER_BIBLE.md` and `SCENE_INDEX.md` treat 8 stages as fixed.
  - `BLENDER_CYCLES_PIPELINE.md` describes a local GPU workstation, 24 fps and local output; no Colab or Drive.
  - `PHYSICS_GUIDE.md`, `AUDIO_GUIDE.md`, `NEXT_STEPS.md`, `PRODUCTION_STATUS.md` and `AUDIO_INDEX.md` still recommend Git LFS for heavy files.
  - `PRODUCTION_STATUS.md` marks wet puddles and Stage 08 "Implemented & Tested"; today's stills do not support that.
  - `AUDIO_INDEX.md` is titled "540 Verified Assets", but no WAV files exist on disk or in git. They must be rebuilt with the script.
  - `CREATIVE_TOOL_REGISTRY.md` lists old Node/FFmpeg versions and 8 props (there are 12).
  - `CINEMATOGRAPHY_GUIDE.md` bans whip-pans; `HOME_OFFICE_WORKFLOW.md` asks for a whip-tilt.

---

## 11. Handoff to Prompts 2–5

**Quick win for whichever prompt runs first:** move the `background` and `fog` elements out of the `<group>` in each stage. This was tested in a throwaway copy outside the repo by setting both directly on the scene: the Stage 3 sky changed from black to daylight, and the Surat street gained distance haze. The existing fog values then wash the far towers out to near-white against the blue sky, so fog colour and range need tuning in Prompt 3.

- **Prompt 2 (`prompts/02_vehicles.txt`):** (1) Real wheel arch for the auto and scooter. (2) Shaped bodies with wheel-arch cut-outs and see-through glass. (3) Ambulance at 5.1–5.5 m with animated strobes, headlights, mirrors and ramp. (4) Two-sided wheels that turn with distance; attach the scooter mirrors. (5) Add a commuter bike and seat tyres on the road crown.
- **Prompt 3 (`prompts/03_world_and_materials.txt`):** (1) Background and fog fix. (2) One road only, with the puddle layer above its surface, and an overcast sky. (3) Hospital floor, props, flicker and shadow-casting ceiling. (4) 9 missing SFX cues. (5) Localized signs that fit their boards. (6) Shadow map that follows the camera; varied skyline; missing chairs and desk legs.
- **Prompt 4 (`prompts/04_characters_and_tools.txt`):** (1) Faces, hair, skin tone and shaped torsos. (2) Distinct nurse, father, mother and spouse. (3) Match walking speed to stride. (4) Fix Blender argument parsing and use the age/height values. (5) Fill in the 9-tool matrix below.
- **Prompt 5 (`prompts/05_branding_camera_signoff.txt`):** (1) Portrait versions with a framed subject. (2) Overlays, `calculateMetadata` and flexible stages. (3) Bundled Latin, Devanagari and Gujarati fonts. (4) Colab notebook with Drive output, GPU check and resume. (5) `.gitignore`, `.gitattributes` and stale docs.

**9-tool matrix seed (nothing cloned, installed or verified)**

| Project | Role | Runtime Target | Verified Status |
| --- | --- | --- | --- |
| MPFB2 | Hero human generator | Colab (Blender 4.2+) | UNVERIFIED |
| Humanoit | Browser sculpting, hair, cloth | To check | UNVERIFIED |
| MakeHuman | Older standalone creator | To check | UNVERIFIED |
| Bob | Procedural modelling comparison | To check | UNVERIFIED |
| Physically Based API | Material reference values | Either | UNVERIFIED |
| AmbientCG | CC0 textures and HDRIs | Colab / Drive cache | UNVERIFIED |
| Blender MCP | Live Blender bridge | To check | UNVERIFIED |
| avatar-studio | Avatar comparison | To check | UNVERIFIED |
| three.ws-3D-AI-Agents-Framework | Three.js workflow audit | To check | UNVERIFIED |

Repo, licence, automation, priority and limitation columns are for Prompt 4 to research.

**Unverified Items Remaining**

- All Blender, MPFB2 and Cycles behaviour: Blender is not installed here and the GT 710 cannot run it. Script findings come from reading the code, except the argument error, which was reproduced.
- Colab GPU type, credit balance, and Drive folder contents and permissions: not accessed.
- `swangle` vs `angle` pixel comparison: `angle` cannot start on this machine.
- Hindi/Gujarati text shaping: no composition in the 19 stills uses the Hindi locale.
- Motion between frames (sliding feet, camera feel, curtain and bird movement): judged from stills and code, not full playback.
- CI workflow: read, not run.
- Not read line by line: parts of `SceneEnvironment3D.tsx`, `SceneProps3D.tsx`, `proceduralPBR.ts` and `build_sound_library_540.py` (searched and sampled); four supplementary skills (skimmed: `lightweight-3d-effects`, `blender-web-pipeline`, `substance-3d-texturing`, `impeccable`).

---

## 12. Prompt 3 — World Split Parity (Commit 1)

- `src/surat/SuratEnvironment.tsx` (751 lines) is now `src/surat/world/`. The old file only re-exports it.
- **Baseline time (`T_baseline_sec`)**, frame 30, full size, `--gl=swangle`, mean of three warm renders including browser start: **46.8 s portrait, 57.3 s landscape** (portrait 47.3 / 46.9 / 46.1; landscape 55.4 / 59.0 / 57.6).
- **Pixel parity**, `scripts/compare_stills.mjs`: RMSE 0.000000 and largest difference 0/255 in both formats.
- One landscape pixel differed by 9/255 at first. Three.js draws by material number, and the paving materials had moved later in that order. They are created first again, as before the split.

## 13. Prompt 3 — Surat Street

The street and hospital pictures are in one commit, because they were checked together; the sound has its own.

Checked on an Intel Mac with software WebGL (`--gl=swangle`). Nothing here ran in the cloud or on a GPU.

| Check | How | Result |
| --- | --- | --- |
| Overlaps, near misses, clearances | `node scripts/audit_street.mjs`: 360 frames, 11 people and the camera; 721-frame traffic loop | **PASS**. It first found 14 faults (a moving auto clipping a parked sedan by 5 cm, a scooter 35 cm from the lens); the layout was changed until none were left |
| Wheels and feet on the ground | Same script | **PASS**. Wheels within 5.2 mm over 9,799 contacts; feet 0.0 mm |
| No two similar people close together | Same script | **PASS** within 6 m |
| Vehicles | `node scripts/check_vehicles.mjs` | **PASS** |
| Types | `npx tsc --noEmit` | **PASS** |
| No clock, random number or download while rendering | Search of `src/surat`, `src/world`, `src/humans`, `src/lifeInMotion` | **PASS** |
| Render time at most 2.5 × the baseline | Frame 30, full size, against section 12 | **PASS**: portrait 50.9 s (1.09 ×), landscape 58.2 s (1.02 ×), measured before rain and deeper puddles were added; both are in the wet scene only |
| At most 240 draw calls and 450,000 triangles in view | Counted by the QA cameras | **FAIL**: 76 to 576 calls and 0.45 to 2.96 million triangles in view, depending on the camera. People are 100,000 to 280,000 triangles each and were in the baseline too. Render time is what the limit protects, and that passes |
| Rain film camera | Same script, 300 frames: clear of all traffic, never backwards, at most 2.6 m/s | **PASS** |
| 19 fixed views | `SuratWorldQA-Portrait`, `SuratWorldQA-Landscape` at full size | **Partly viewed**: 14 of 19 are final and look right. The four shimmer frames and the puddle close-up were rendered again after the last rain fix and not viewed |

**7,200 frames on 20 workers**, by the formula in the prompt: portrait 360 min, landscape 412 min. This uses the speed of this Mac, not of a cloud worker, so treat it as a rough size only.

**Differences from the prompt**
- Rooms behind windows are traced in the window's own shader instead of being built, which saves tens of thousands of objects.
- `windowStreaks` and `roofDrips` work in the wet street. Snow, fire and destruction are switched off by type.
- Camera moves with only two points used to back up before going forward, in the rain film and seven stages of the long film. Three.js reuses one scratch vector for both ends of such a spline. They are straight moves now, and the audit fails if a street camera backs up.
- Hair colour used to be painted on everyone's left forearm, thumb and first finger, because those share a corner of the skin picture with the head. Fixed for all people.

## 14. Prompt 3 — Hospital Opening

| Check | How | Result |
| --- | --- | --- |
| Overlaps, aisle, camera | `node scripts/audit_hospital.mjs`: 360 frames | **PASS**. Aisle beside the gurney 3.40 m; hardest camera speed change 2.9 m/s² |
| Only one light fails | Same script, and frames 127 to 130 compared | **PASS**. Light 3 of 5 drops from 0.94 to 0.42 on frames 128 and 129 and returns to 0.92 on 130; the others stay at 1 |
| 10 fixed views | `HospitalWorldQA-Portrait`, `HospitalWorldQA-Landscape` at full size | **PASS** by eye: all 10 viewed |
| Taste | Looked at every view | Doors stay closed; no birth, blood or gore; no emergency number, red cross or real name |
| Sound | `node scripts/audio/check_audio.mjs` | **PASS**: 50 of 50, after a full rebuild. Not listened to |

**Differences from the prompt, and why**
- The ceiling step is at z −21.0, not −20.5, where it would cut a light fitting.
- Doors are numbered 201 to 206, because the prompt's "102" is an emergency number in India.
- The hospital name board is 6.4 m wide, not 9.2 m, so an upright frame shows all of it.
- Nobody sits at reception. An empty desk is tenser and saves a person.
- The corridor camera starts nearer the lobby, because the father would be out of frame from the prompt's position.
- The flicker is checked on frames 127 to 130. In frames 64 to 67 its level only drifts between 0.94 and 0.98.

**Not checked:** the other seven film stages after the camera fix, wet-street render time, shimmer between wet frames, the Blender hospital, the cloud render and the Colab GPU. See [NEXT_STEPS.md](NEXT_STEPS.md).
