# Google Colab — NVIDIA RTX PRO 6000 Blackwell Server Edition (96 GB) Setup

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Ved-mangukiya/video/blob/main/colab/render_pipeline.ipynb)

Turnkey headless **Blender 4.5.18 LTS Cycles (OptiX, native `sm_120` Blackwell)** pipeline tuned for the **96 GB NVIDIA RTX PRO 6000 Blackwell Server Edition** (188 4th-gen RT Cores, Compute Capability 12.0, CUDA 12.8+ / driver R580+) included with Google AI Pro.

> **Why Blender 4.5.18 LTS (not 4.2 or 5.x)?**
> - **Blender 4.2.x** lacks native precompiled `sm_120` (Blackwell) Cycles kernels.
> - **Blender 5.x** removed `scene.node_tree` and legacy `action.fcurves`, which breaks `cycles_12_layer_pipeline.py`, `hospital_set_build.py`, `bird_flock_nla.py`, and `hand_mediapipe_retarget.py`.
> - **Blender 4.5.18 LTS** has **native Blackwell `sm_120` CUDA/OptiX support**, keeps all 4.x Python APIs working, and supports **MPFB2 2.0.12+**.

## The ONLY Manual Steps (Lazy 3-Click Version)

1. Click **Open In Colab** above.
2. Click **Runtime → Change runtime type → G4 GPU** *(that's the NVIDIA RTX PRO 6000 Blackwell 96 GB)* → **Save**.
3. Click **Runtime → Run all** (and approve the single Google Drive mount popup).
   - That's it! Defaults run safe **`draft`** previews first, save PNGs to Drive, and display them inline.
   - When done reviewing, click **Runtime → Disconnect and delete runtime** so you don't burn idle credits.
   - For final full-res renders later: toggle `RUN_MODE = "hero_approved"` and `USER_APPROVED_HERO = True` in Cell 1 and hit **Run all** again.

## Optional Colab Secret

In Colab's left sidebar (**🔑 Secrets**), you may optionally add:
- `DRIVE_FOLDER_ID` — your private target Drive folder ID (read at runtime by Cell 1; never committed to GitHub).

## Google Drive Layout (`MK_DRIVE_ROOT`)

Default: `/content/drive/MyDrive/MK_Advisor_3D`

| Folder | Contents |
| --- | --- |
| `cc0_cache/ambientcg/` | Cached CC0 AmbientCG textures & 8K sky HDRIs (fetched once, reused forever) |
| `cc0_cache/fonts/` | Verified OFL Noto Sans fonts (Latin, Devanagari, Gujarati) |
| `cc0_cache/tools/` | Cached `blender-4.5.18-linux-x64.tar.xz` (skips re-download next session) |
| `cc0_cache/optix_cache/` | Cached OptiX compiled kernels for RTX PRO 6000 Blackwell (instant startup next session!) |
| `assets/vehicles/` | Saved `*_hero.blend` & exported `.glb` vehicles |
| `assets/hospital/` | Saved `hospital_set_<locale>.blend` |
| `qa/vehicles/<key>/` | Turntable QA PNGs & GLB round-trip JSONs |
| `qa/hospital/` | Hospital set QA PNGs |
| `renders/draft_previews/` | Draft previews & contact sheets |
| `renders/frames_png/` / `frames_exr/` | Atomic per-frame checkpoints (safe resume on disconnect!) |
| `renders/masters_mp4/` | Final H.264 `bt709` MP4 masters + `.qa.json` + `SHA256SUMS.txt` |
| `audio_masters/sfx_stereo/` & `sfx_71/` | Built SFX/ambience WAV masters (NO voiceover right now) |
| `client_private/` | Private logo/banner/config JSON (never committed to GitHub) |

## Credit-Saving Rules (~200 Free Colab Credits)

- Cell 2 runs `nvidia-smi`, confirms **RTX PRO 6000 Blackwell (`sm_120`, driver >= 580)**, and locks to `draft` only if free VRAM is `< 24 GB`.
- Cell 4 persists `OPTIX_CACHE_PATH` on Google Drive and runs `blender_pipeline/colab_gpu_probe.py` (64×64 2-sample cube) confirming **OptiX/CUDA** compiles cleanly before heavy work starts.
- Cell 5 skips already-cached AmbientCG packs automatically.
- `blender_pipeline/colab_render_runner.py` renders **atomically per frame** to local SSD (`/content/colab_render_tmp`), verifies PNG/EXR headers, then moves to Drive. Re-running skips valid cached frames automatically.
- **Disconnect and delete runtime** right after Cell 9 finishes so idle GPU credits stop burning.

## Current Phase Notes

- **SFX only, zero voiceovers (VO)** until the client confirms the final script & stage count.
- **Prompt 2 vehicles** (`blender_pipeline/vehicles/`): ready to draft-render and GLB-export on GPU right now.
- **Prompt 3 hospital** (`blender_pipeline/hospital_set_build.py`): marked WIP in `DOCUMENTATION/NEXT_STEPS.md` (stand-in sleeves & bare neem trees need polish) — Cell 7 runs `--check` first and lets you opt into rendering drafts.
