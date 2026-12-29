# Next Steps — Continue From Here

What is finished is in [WORK_DONE.md](WORK_DONE.md); how ready each part is, and what we need from the client, is in [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md). The film is in **Hindi and Gujarati**, with no English version.

## 1. Only the owner can do these

- [ ] **Listen to the sound mixes** in `public/audio/`, starting with the hospital. No one has heard them yet.
- [ ] **Decide on the hospital's silent moment.** At 10.2 seconds the monitor's sound stops, but its line keeps moving and the nurse keeps walking without footsteps. Keep it as an effect, or change the picture?
- [ ] **Run the Colab notebook** once with `RUN_MODE = "draft"`: [`colab/README.md`](../colab/README.md). Nothing of the new version has run on a GPU: not the realistic people, the night hospital or the records office.
- [ ] **Decide on the five hero vehicles.** They are built by hand. Better Indian models exist on Sketchfab, but need a login and a look at each licence.
- [ ] **Give the client's details** (list in [PRODUCTION_STATUS.md](PRODUCTION_STATUS.md)). They go into `config/client/`, which Git ignores.

## 2. Known faults and limits

- [ ] **Street too heavy.** 719,000 triangles and 359 draw calls at the start of the wide shot; the prompt allows 450,000 and 240. The far town blocks, the trees and the street furniture cost the most.
- [ ] **Vehicles far away.** The five hero models are inside their budgets since 29 December (25,000 to 51,000 triangles). Their versions for the far distance have 6,100 to 13,300; the goal was 4,800 to 8,200.
- [ ] **Clothes in Blender.** After the cloth is baked, 0.12 to 0.77 % of the skin points still go through; the goal is 0.1 %.
- [ ] **People up close.** The saree sinks between the legs from behind and the moustache is thin.
- [ ] **Paper moves in motion.** Single frames were looked at in both formats, but no one has watched a whole move. `PaperTransitionDemo-Landscape` is made for this.
- [ ] **Better recordings.** Footsteps, engines, siren and horns are still made by code.

## 3. Before the final film

- [ ] Approve the script and the number of stages. Then record the Hindi and Gujarati voices and put their paths in the config.
- [ ] Render short clips at full size on a faster computer or on Colab. This computer only managed small ones.
- [ ] Run the three gates of the notebook for each of the four videos, build the MP4 files on Drive, and check them with `scripts/qa_verify.mjs`.
- [ ] The cloud workflow `.github/workflows/render_parallel.yml` was changed. Pushing it needs a GitHub login with the `workflow` permission.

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
