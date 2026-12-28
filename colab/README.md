# Google Colab 96 GB GPU — Blender 4.2+ Cycles Setup

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Ved-mangukiya/video/blob/main/colab/render_pipeline.ipynb)

This folder sets up **turnkey headless Blender 4.2+ Cycles rendering on Google Colab (96 GB NVIDIA GPU)** with **all heavy assets, caches, frames, and MP4s stored on Google Drive** — never inside this public GitHub repo.

## Quick Start (3 Steps)

1. Click **Open In Colab** above (or open `colab/render_pipeline.ipynb` in Google Colab).
2. In Colab, pick **Runtime → Change runtime type → your 96 GB NVIDIA GPU** (e.g. RTX PRO 6000 / Blackwell / H100 class).
3. Run cells **1 → 9** in order:
   - Default `RUN_MODE = "draft"` renders **low-res previews** first so you never burn credits blindly.
   - Review the PNG previews saved to Drive (and shown inline in Colab).
   - **Disconnect the Colab runtime** while reviewing!
   - When happy, set `RUN_MODE = "hero_approved"` and `USER_APPROVED_HERO = True` for full 1080p/4K Cycles renders and MP4 assembly.

## Optional Colab Secret (Recommended)

In Colab's left sidebar (**🔑 Secrets**), you may optionally store:
- `DRIVE_FOLDER_ID` — your private target Drive folder ID (read at runtime by Cell 1; never committed to GitHub).

## Google Drive Layout (`MK_DRIVE_ROOT`)

Default: `/content/drive/MyDrive/MK_Advisor_3D`

| Folder | Contents |
| --- | --- |
| `cc0_cache/ambientcg/` | Cached CC0 AmbientCG textures & 8K sky HDRIs (fetched once, reused forever) |
| `cc0_cache/fonts/` | Verified OFL Noto Sans fonts (Latin, Devanagari, Gujarati) |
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

- Cell 2 runs `nvidia-smi` and **locks to `draft` only** if free VRAM is `< 24 GB`.
- Cell 4 runs `blender_pipeline/colab_gpu_probe.py` (64×64 2-sample cube) confirming **OptiX/CUDA** works before heavy work starts.
- Cell 5 skips already-cached AmbientCG packs automatically.
- `blender_pipeline/colab_render_runner.py` renders **atomically per frame** to local SSD (`/content/colab_render_tmp`), verifies PNG/EXR headers, then moves to Drive. Re-running skips valid cached frames automatically.
- **Disconnect and delete runtime** right after Cell 9 finishes so idle GPU credits stop burning.

## Current Phase Notes

- **SFX only, zero voiceovers (VO)** until the client confirms the final script & stage count.
- **Prompt 2 vehicles** (`blender_pipeline/vehicles/`): ready to draft-render and GLB-export on GPU right now.
- **Prompt 3 hospital** (`blender_pipeline/hospital_set_build.py`): marked WIP in `DOCUMENTATION/NEXT_STEPS.md` (stand-in sleeves & bare neem trees need polish) — Cell 7 runs `--check` first and lets you opt into rendering drafts.
