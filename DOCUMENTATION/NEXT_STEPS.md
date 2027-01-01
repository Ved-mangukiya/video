# Next Steps — Continue From Here

What exists is in [WORK_DONE.md](WORK_DONE.md). How ready each part is, and what we need from the client, is in [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md). The film is in **Hindi and Gujarati**, with no English version.

## 1. Only the owner can do these

- [ ] **Listen to the sound mixes** in `public/audio/`, the hospital first. No one has heard them yet.
- [ ] **Decide on the hospital's silent moment.** At 10.2 seconds the monitor's sound stops, but its line keeps moving. Keep it as an effect, or change the picture?
- [ ] **Run the Colab notebook** once with `RUN_MODE = "draft"`: [`colab/README.md`](../colab/README.md). It copies the code from `main` on GitHub, so push first. Nothing of the new version has run on a GPU: not the realistic people, the night hospital or the records office.
- [ ] **Decide on the five hero vehicles.** They are built by hand. Better Indian models exist on Sketchfab, but need a login and a look at each licence.
- [ ] **Give the client's details** (list in [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md)). They go into `config/client/`, which Git ignores.
- [ ] **Answer two questions.** How many people work in the team and at M & K Advisor? This decides whether Remotion needs a paid licence. And is the Google Drive folder in `CLAUDE.md` restricted to named accounts? The repository is public, so anyone can see that link.

## 2. Known faults and limits

- [ ] **First: sound in long stages.** Each scene plays its own sounds for 7.5 to 12 seconds, then only a calm background, while people and vehicles go on moving. This concerns 11 stages of the two example films, listed at the top of [SOUND_OBJECT_MAP.md](SOUND_OBJECT_MAP.md). Read every scene at the length of the longest stage (`scripts/audio/build_cue_sheet.mjs`), render those mixes, and give `stageMix` in `src/compositions/MasterComposition.tsx` the new lengths. The nurse's steps after 12 seconds belong to the same work.
- [ ] **Street too heavy.** 719,000 triangles and 359 draw calls at the start of the wide shot; the prompt allows 450,000 and 240. The far town blocks, the trees and the street furniture cost the most.
- [ ] **Vehicles far away.** The five hero models are inside their budgets (25,000 to 51,000 triangles). Their versions for the far distance have 6,100 to 13,500; the goal was 4,800 to 8,200.
- [ ] **Clothes in Blender.** After the cloth is baked, 0.12 to 0.77 % of the skin points still go through; the goal is 0.1 %.
- [ ] **People up close.** The saree sinks between the legs from behind and the moustache is thin.
- [ ] **Paper moves in motion.** Single frames were looked at in both formats, but no one has watched a whole move. `PaperTransitionDemo-Landscape` is made for this.
- [ ] **Better recordings.** Footsteps, engines, siren and horns are still made by code.
- [ ] **Hands.** The chai seller's left hand stops 65 to 70 mm short (`src/surat/world/SuratStreetScene.tsx:63`; `[0.231, 0.978, 0.358]` can be reached). In the family scene three people's hands lie 14 to 19 mm inside their clothes.
- [ ] **Lights in the rain.** The coach has none: it is the only downloaded vehicle left in the street, and it has no lamps.
- [ ] **Paper sounds come from the middle.** The side given in `paperCues.ts` (`pan`) is not used by the film.
- [ ] **Blender hospital.** The entrance glass stands 2.3 m further back than in the preview, and the end wall 0.2 m nearer.
- [ ] **Settings without effect.** Nothing reads `config/performance.presets.json`, `timing.localeBufferSec`, `audioTracks.surroundLayout`, or the water, snow, fire and destruction options in `src/surat/world/worldConfig.ts`.
- [ ] **Files that nothing uses.** The list is in [ARSENAL_AUDIT.md](ARSENAL_AUDIT.md). The surfaces `rust` and `oldpaint` are loaded by every film and used by none (9.2 MB).
- [ ] **Five recordings are "public domain"**, which is not on the list of allowed licences. Keep or replace them?

## 3. Before the final film

- [ ] Approve the script and the number of stages. Then record the Hindi and Gujarati voices and put their paths in the config.
- [ ] Render short clips at full size on a faster computer or on Colab. This computer only managed small ones.
- [ ] Run the three gates of the notebook, build the four MP4 files on Drive, and check them with `scripts/qa_verify.mjs`.
- [ ] Run the cloud workflow `.github/workflows/render_parallel.yml` again with a scene that has sound. The first time (1 January 2027, hospital, 8 seconds) the parts did not fit together exactly. `scripts/join_parts.sh` repairs this: with the same 20 parts all checks pass on the Mac, but not yet in the cloud.

## 4. Working at the office (`ved-invica`)

The office PC has 32 GB RAM and a GT 710, which cannot run Cycles. Use it for code and small stills, and send every Blender render to Colab.

1. Run `git pull`, then `npm ci`.
2. Get the ready-made files back; they are not in Git. The commands are in the [README](../README.md).
3. Look in the Drive folder `MK_Advisor_3D` for finished drafts and models before you render anything again.
4. Edit code and scripts on the PC. Render in Colab with [`colab/render_pipeline.ipynb`](../colab/render_pipeline.ipynb); the GPU choices, the three credit gates and the Drive folders are explained in [`colab/README.md`](../colab/README.md).
5. Use **Blender 4.5.18 LTS only**. Version 4.2 does not support the newest Colab GPU, and 5.x removed functions these scripts need.
6. The five reference videos are for inspiration ([REFERENCE_VIDEOS_GUIDE.md](REFERENCE_VIDEOS_GUIDE.md)). Extract stills only into `renders/ref_frames/`, which Git ignores.
7. Disconnect the Colab runtime when you are done looking, so that it does not use credits.
