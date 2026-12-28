# Next Steps — Continue From Here

What is already finished is in [WORK_DONE.md](WORK_DONE.md). Work through this list from the top.

## 1. Finish Prompt 3

- [ ] **Look at stages 2 to 8 of the long film.** Their camera moves changed with the camera fix, and no picture has been checked since. One frame from the middle of each: 470, 700, 960, 1190, 1420, 1660 and 1930 of `ALifeInMotion-Landscape`.
- [ ] **Look at the last wet street pictures.** The four shimmer frames and the puddle close-up were rendered again after the rain was fixed, but not viewed. Then compare the shimmer frames 60 to 63 with `node scripts/compare_stills.mjs`.
- [ ] **Measure render time of the wet street.** Only the dry street has been timed.
- [ ] **Listen to the sound mixes**, starting with the long film: its loudest peak is held back by up to about 6 dB. Then try the hospital's silent moment at 10.2 seconds.
- [ ] **Decide on the hospital's silent moment.** The monitor's sound stops at 10.2 seconds, but its trace keeps moving and the nurse keeps walking without footsteps. Keep this as an effect, or change the picture.
- [ ] **Finish the Blender hospital** (`blender_pipeline/hospital_set_build.py`, `people_standins.py`). It is **unfinished and unreviewed**. It builds and its own checks passed, but work stopped in the middle of fixes:
  - Skin showed through the shirt sleeves of the stand-in people.
  - The neem trees were nearly bare.
  - Compare its positions with `src/lifeInMotion/stages/hospital/layout.ts`.
  - Run `--check` first, then small test pictures, before any Colab GPU time.
- [ ] **Try `scripts/fetch_cc0_assets.py` for real.** Only `--dry-run` was checked at the end (188 MB for the small set).

## 2. Prompt 4: characters and tools (v3.0 §21 added)

- [ ] Work through `prompts/04_characters_and_tools.txt` (including **Section 21 v3.0 addendum**).
- [ ] Reduce triangles per person from **100,000–280,000** down to **LOD0 <=15k / LOD1 <=6k / LOD2 <=2.5k** using the existing **MakeHuman CC0** base mesh (`src/humans/humanData.json`), keeping hero photoreal **MPFB2 2.0.12+** + Alembic cloth on **Colab Blender 4.5.18 LTS**.
- [ ] Enforce **ZERO cloth/hand/body/prop clipping** (capsule colliders, sleeve skin-occlusion, kurta side slits, `Father` clasped fingers, `Nurse` clipboard, `chai-sip`, cane grip) + ultra-natural **walking & sitting** weight-shift/IK.
- [ ] Use ALL relevant **45 `.claude/skills/`**, **540 WAVs + 14 CC0 + 510 DSP SFX**, and **21+ ambientCG CC0 texture packs**.

## 3. Prompt 5: branding, camera, night hospital, paper/stamps, skies & sign-off (v3.0 §6 added)

- [ ] Work through `prompts/05_branding_camera_signoff.txt` (including **Section 6 v3.0 addendum**).
- [ ] Bundle **5 SIL-OFL Gujarati font families** (`Noto Sans Gujarati`, `Noto Serif Gujarati`, `Anek Gujarati`, `Hind Vadodara`, `Shrikhand`) with conjunct QA.
- [ ] Upgrade `Stage01Hospital` to a **cinematic NIGHT scene** with **3D backlit fascia**, **stylized medical `+` emblem** (no protected Red Cross trademark!), **ONE flickering signboard letter synced to electricity crackle/buzz SFX**, and **tense heartbeat pulse**.
- [ ] Upgrade **dynamic chapter-based skies** (night → monsoon overcast → volumetric afternoon → golden sunset) & **Schlick Fresnel water/wet-asphalt reflections**.
- [ ] Build **vintage Indian govt office + scholarship props + 3D paper/rubber-stamp transitions** (brown docket folder, brass eyelets, red cotton ribbon, wet-to-dry ink stamp slam, curved page-curl/split-reveal transitions, fictional forms only — no Ashoka Lion trademark!).

## 4. Before the final film

- [ ] **Cloud render.** `.github/workflows/render_parallel.yml` does not add the sound, and does not list the new check scenes. Changing it needs a GitHub login with the `workflow` permission. Until then, add the sound afterwards with the ffmpeg line in [AUDIO_GUIDE.md](AUDIO_GUIDE.md).
- [ ] **Colab GPU.** Run the vehicle builders & hospital drafts via [`colab/render_pipeline.ipynb`](../colab/render_pipeline.ipynb) (pushed & verified with Blender 4.5.18 LTS; see **Office PC Colab Trick** below). Compare vehicle renders with the Three.js versions.
- [ ] **Better recordings.** Footsteps, engines, siren and horns are still made by code.
- [ ] **Script and number of stages** have to be approved before voices and the final render.

## Office PC (`ved-invica` / Claude Opus) — Use the Google Colab GPU Trick!

The office workstation has `32 GB RAM + GT 710` (cannot run CUDA/OptiX Cycles). **Do NOT try to render heavy Cycles frames on the office CPU/GT 710.** Instead, use the turnkey Colab notebook that is already built, tested, and pushed to `main`:

- **Notebook link:** https://colab.research.google.com/github/Ved-mangukiya/video/blob/main/colab/render_pipeline.ipynb
- **Docs:** [`colab/README.md`](../colab/README.md) · **Runners:** [`blender_pipeline/colab_gpu_probe.py`](../blender_pipeline/colab_gpu_probe.py), [`blender_pipeline/colab_render_runner.py`](../blender_pipeline/colab_render_runner.py), [`scripts/assemble_drive_master.py`](../scripts/assemble_drive_master.py)
- **Use Blender `4.5.18 LTS` ONLY** (NOT 4.2 or 5.x):
  - 4.2 lacks native `sm_120` kernels for `G4 GPU` (RTX PRO 6000 Blackwell 96 GB).
  - 5.x removed `scene.node_tree` and `action.fcurves`, breaking existing repo scripts.
  - 4.5.18 LTS bundles `sm_75` (`T4`), `sm_86`/`sm_89` (`L4`), `sm_120` (`G4`), and OptiX, and keeps all 4.x APIs + MPFB2 2.0.12+ working.
- **Auto-detected Colab picker names:**
  - **`T4 GPU` (15 GB, free tier):** works right now — auto-locks to `draft` mode (great for vehicle turntables, hospital drafts, and verified `.glb` exports).
  - **`L4 GPU` (22.5 GB):** best value per paid compute unit (OptiX RT cores).
  - **`A100 GPU` (40 / 80 GB):** supported (CUDA).
  - **`G4 GPU` (96 GB, RTX PRO 6000 Blackwell):** fastest for 4K / hero Cycles (4th-gen RT cores).
  - *(Skip `v5e-1 TPU` / `v6e-1 TPU` — Cycles cannot use TPUs. Skip `H100` for Cycles — no RT cores.)*
- **First-run Drive cache reuse ([`MK_Advisor_3D`](https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd), ID `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd`):**
  - `cc0_cache/tools/blender-4.5.18-linux-x64.tar.xz` (skips re-download next session)
  - `cc0_cache/ambientcg/` (2K/4K/8K CC0 PBR & HDRIs, skips cached packs)
  - `cc0_cache/optix_cache/` (cached OptiX compiled kernels for fast startup)
  - `qa/vehicles/`, `assets/vehicles/`, `qa/hospital/`, `assets/hospital/` (draft PNGs, verified `.glb`s, `.blend` files)
  - `reference/` (5 cinematic reference videos + `REFERENCE_VIDEOS_GUIDE.md`, ID `1jx2gkiptxdu8XTlXkVmBztTfk7afp7KT`)
  - `exports_dated/<YYYY-MM-DD>/` (auto-organized `photos/`, `videos/`, `assets_3d/` with IST date names via [`scripts/drive_naming.py`](../scripts/drive_naming.py) + `MANIFEST_<YYYY-MM-DD>.md`)
- **Workflow rule for Claude Opus tomorrow:**
  1. Run `git pull` first.
  2. Read [`REFERENCE_VIDEOS_GUIDE.md`](REFERENCE_VIDEOS_GUIDE.md) — all **5 cinematic reference videos** sit in Google Drive ([`MK_Advisor_3D / reference`](https://drive.google.com/drive/folders/1jx2gkiptxdu8XTlXkVmBztTfk7afp7KT), root [`MK_Advisor_3D`](https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd)) for inspiration and local screenshot extraction into gitignored `renders/ref_frames/` (never commit copyrighted stills/MP4s to GitHub!).
  3. Check Google Drive ([`MK_Advisor_3D`](https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd)) for the **already-rendered T4 drafts & GLBs** before re-rendering anything.
  4. Only edit code/scripts locally on the office PC (push to GitHub); send **all** Cycles rendering to Colab (`colab/render_pipeline.ipynb`) and keep heavy `.blend`/`.glb`/`.png`/`.exr`/`.mp4` on **Google Drive only**!
  5. When using `colab_render_runner.py` for multi-frame animations, keep `--checkpoint-dir` on Drive — valid cached frames skip automatically on resume. Always disconnect the Colab runtime when done reviewing stills.
- **Note on Google AI Pro Colab credits:** If Colab shows `"You are not subscribed / 0 compute units"` despite Google AI Pro, check the Gmail avatar matches the direct-paid AI Pro account (partner/promo/Jio bundles often exclude Colab compute units). Free `T4 GPU` still runs draft mode cleanly.

## Questions for the owner

1. How many people work in the team and at M & K Advisor? This decides whether Remotion needs a paid licence.
2. Is the Google Drive folder link in `CLAUDE.md` restricted? The repository is public, so anyone can see that link.
