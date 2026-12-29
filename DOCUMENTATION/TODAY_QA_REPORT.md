# TODAY QA REPORT — Full check of every part, 29 December 2026

Ten agents went through the project at the same time for 14 minutes, each with its own files, and one lead checked and joined their work. The question was: is everything connected, above all the sound with the objects? The report for Prompts 4 to 6, made earlier the same day, follows below. Prompts 1 to 3 are in [QA_HISTORY.md](QA_HISTORY.md).

**Result: ready to be looked at as a preview, not ready for the client.** More than twenty faults were fixed. One large gap is open.

## The largest open gap: sound in long stages

Each scene plays its own sounds for its first 7.5 to 12 seconds. After that the film plays only a calm background of the same place, while people and vehicles go on moving. In the two example films this concerns 11 stages of 28 to 38 seconds: pens, clocks, fans and curtains go silent too early, and on the street all vehicles and steps. The list is at the top of [SOUND_OBJECT_MAP.md](SOUND_OBJECT_MAP.md). The fix is one piece of work: read every scene at the length of the longest stage, make longer mixes from that, and tell `stageMix` in `src/compositions/MasterComposition.tsx` the new lengths.

Inside those first seconds, sound and picture fit: steps, stick, pens, clock, fans, curtains, drops, monitor and wheels are measured against the picture.

## Found and fixed

| Part | Fault | What one would have noticed |
| --- | --- | --- |
| Sound | The 9 drip sounds at the hospital porch matched none of the drops in the picture. Now 76 sounds follow the drops, at most 1 ms off | Drops without sound, and sounds without drops |
| Sound | The street pigeons cooed from a roof edge where no pigeon sits | Sound from the wrong side |
| Sound | One sound maker gave a different file on every run; the loudness curve tool always crashed; swapped left and right front speakers passed the check | Films that differ, and a fault nobody would have seen |
| Film | Paper sounds of the first stage came after the paper had gone (frame 45 instead of 9) | Page flip over an empty picture |
| Stages | In long stages the old man walked through the wall after 31 s and the boy walked 12 m out of the picture. Both now stop | An empty room |
| Stages | The desk lamp of stage 5 glowed but gave no light | |
| People | Seven people were built anew for every frame, about 1.2 s each. Now once | Slow rendering. A picture before and after shows the same people, pixel by pixel |
| Vehicles | In rain, the auto and the scooter had no lights beyond 9 m, and then they popped on | Lamps switching on in view |
| Vehicles | The auto driver sat 6 cm inside his seat | |
| Vehicles | The check for rolling wheels could never fail. Now every wheel is measured, and planted faults are caught | |
| Street | Two of eight brackets of the overhead wires hung in the air, up to 0.88 m from their walls | Only when looking south |
| Settings | 20 of 21 wrong settings passed without a message: misspelled names, "false" in quotation marks, night on the street. All now give one | A setting that silently does nothing |
| Settings | A Hindi shop sign held Gujarati letters, and a badge was only in English | |
| Cloud | The cloud never fetched the surfaces and never built the sound, but would still have ended green. A lost part also passed. Both now stop the job | A grey, silent film |
| Local | A sound mix shorter than the film cut the picture | 30 of 60 pictures |
| Drive | Photos with the same new name replaced each other | Lost pictures |
| Git | Photos, scans, models and key files were not on the ignore list | They could have reached the public repository |
| Colab | The notebook for the people would have stopped with an error in cell 5, after building every person | Lost credits |
| Colab | After a change to a scene, the 3-frame strip and the full render kept old pictures | Approving a picture that is not the current one |
| Colab | The upright hospital camera used the wide path, and the film ran one frame early against the sound | |

## Checks after all changes

| Check | Result |
| --- | --- |
| Types (`npx tsc --noEmit`) | **PASS** |
| Settings (`validateConfig.test.mjs`) | **PASS**, 75 of 75 |
| Hospital, street, vehicles (`audit_hospital`, `audit_street`, `check_vehicles`) | **PASS** |
| People (`audit_characters`, both halves) | **PASS**, 26 cases |
| Cameras (`check_camera_clips`) | **PASS**, 8,640 frames, no collision |
| Lists and scene files (`check_catalogs`, `check_acceptance`, `validate_scene_ir`, `build_asset_catalog --check`) | **PASS** |
| Sound (`check_audio.mjs`) | **PASS**, 52 of 52. Measured, not listened to |
| Links in all docs | No broken link found. Example paths and generated files were not traced one by one |
| Keys, emails, phone numbers in all changes | None |

## Not checked

- **Nobody has listened to the sound, and nobody has watched the film in motion.**
- Nothing was run on Colab, on a GPU, or on GitHub.
- The street in rain was looked at in one small picture (`renders/after/street_rain_lights.png`). The new seat of the auto driver was only measured.
- Fetching the free surfaces and models on a fresh computer was not tried again.
- The agents did not read every line. Partly read: the long parts of the clothes, the Blender builders and the office set.

What is still open is in [NEXT_STEPS.md](NEXT_STEPS.md).

---

# Report for Prompts 4, 5 and 6: people, branding, cameras, paper, Colab

- **Date:** 2026-12-29 | **Based on commit:** `93105c9`
- **Computer:** Intel Core i5-6500 (4 cores), 32 GB, GeForce GT 710, macOS 13.6. Node 24.19.0, Python 3.15.0, ffmpeg 9.0.2, Blender 4.5.18 LTS
- **Rendering here:** software WebGL (`--gl=swangle`). **Colab GPU: UNVERIFIED**, nothing of this version has run there
- **Languages:** Hindi and Gujarati, no English version (changed today). Where the prompts ask for English pictures, Gujarati ones were made
- **Which track made the pictures:** everything below is **Track A, Three.js on the CPU, a stylised-realistic preview. It is not photoreal.** The few Blender pictures are small CPU tests and are marked as such. Track B (MPFB2 people in Cycles on the GPU) is written, not run
- The older reports for Prompts 1 to 3 are in [QA_HISTORY.md](QA_HISTORY.md), unchanged

| Check | Result |
| --- | --- |
| Types, `npx tsc --noEmit` | **PASS**, no errors |
| Python files compile | **PASS**, all 51 |
| Notebook and all JSON files are valid | **PASS**, 30 files, and all 11 code cells of the notebook are valid Python |
| Config rules, `node src/config/validateConfig.test.mjs` | **PASS**, 75 of 75 tests: 3, 5 and 8 stages, and broken configs that must be refused |
| Privacy search of all changed files | **Clean**: 157 files. Only invented example addresses, and the authors' addresses inside two font licences, which have to stay as they are |
| Clock or random numbers in `src/` | **None** (table in section 6) |
| Cameras against walls and props, `check_camera_clips.mjs` | **PASS**: 0 collisions in 8,640 frames of the films, 17,640 with the example config, and 123,840 for every camera move in every scene |
| Street and hospital layout | **PASS**: `audit_street.mjs` and `audit_hospital.mjs`. The street check now also refuses cartoon shading and drawn outlines anywhere in `src/` |
| Vehicles, `check_vehicles.mjs` | **PASS**, all five now inside their triangle budgets |
| People, `audit_characters.mjs` | **PASS** for all 26 cases of person and action |
| Flicker between neighbouring frames | **PASS** in the wet street and the hospital corridor. Only rain, traffic, people, leaves in the wind and the failing tube change; walls, wires, shutters, floor joints and shadow edges stay still. Pictures: `renders/qa_surat/shimmer_difference.png`, `renders/qa_hospital/flicker_difference.png`. This closes an open point of the Prompt 3 report |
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
| `DEF-VO-01`: sound only, with a slot for the voice | `audioTracks.voPath` | **Fixed**: the slot is empty, the film works without it, and there is no voice in any file | 75 config tests |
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
| **Opening of the Hindi film, upright** | `renders/qa_slices/hospital_open_hi.mp4`: the first 4 seconds, 432 × 768, 15 pictures per second, with the hospital sound. Looked at picture by picture: the question can be read, the last letter of the name goes dark and comes back, the camera moves in towards the glass entrance, whose doors stand open the whole time. **Nobody has watched it in motion or listened to it.** `opening_hi_2_per_second.jpg` shows the same as a strip |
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
- 371 sound cues with 1,844 events are timed from the scene code. No spoken words anywhere.
- New today: 11 calm background beds of 24 seconds for stages that last longer than their mix, and 24 paper sounds.
- **Nobody has listened to any of it.** One decision is open: at 10.2 seconds the monitor falls silent while its line keeps moving. See [NEXT_STEPS.md](NEXT_STEPS.md).
- Known gaps: the calm beds have no engine sounds, and the nurse's steps are silent between 12 and 16.8 seconds of a long hospital scene.

## 10. Speed and size

**Vehicles, triangles of the close-up models**

| Vehicle | Before | Now | Allowed | Far version |
| --- | --- | --- | --- | --- |
| Auto-rickshaw | 55,335 | 37,601 | 38,000 | 11,025 |
| Scooter | 32,881 | 24,942 | 27,000 | 6,076 |
| Motorcycle | 38,462 | 31,757 | 35,000 | 8,197 |
| Sedan | 63,776 | 45,574 | 55,000 | 13,468 |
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
- Remotion needs a paid licence for larger companies; see section 9 of the Prompt 1 report in [QA_HISTORY.md](QA_HISTORY.md).
