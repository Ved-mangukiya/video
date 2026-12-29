# Google Colab GPU — Blender 4.5.18 LTS Cycles Setup

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Ved-mangukiya/video/blob/main/colab/render_pipeline.ipynb)

Turnkey headless **Blender 4.5.18 LTS Cycles (OptiX / CUDA)** pipeline that auto-detects **whichever Colab NVIDIA GPU you pick** — **`T4 GPU`**, **`L4 GPU`**, **`A100 GPU`**, **`G4 GPU`** *(RTX PRO 6000 Blackwell 96 GB)*, or **`H100 GPU`** — with **all heavy assets, caches, frames, and MP4s stored on Google Drive** (never committed to this public GitHub repo).

## Supported Colab GPUs (Colab Picker Names)

| Colab Picker Name | Hardware | VRAM | Auto Profile | Best For |
| --- | --- | --- | --- | --- |
| **`T4 GPU`** | Tesla T4 (`sm_75`) | 15 GB | `colab-t4-draft` | Free tier — drafts & GLB export |
| **`L4 GPU`** | NVIDIA L4 (`sm_89`) | 22.5 GB | `colab-l4-24gb` | Best value per credit (OptiX RT cores) |
| **`A100 GPU`** | NVIDIA A100 (`sm_80`) | 40 / 80 GB | `colab-a100-40gb` / `80gb` | Large scenes (CUDA) |
| **`G4 GPU`** | RTX PRO 6000 Blackwell (`sm_120`) | 96 GB | `colab-g4-blackwell-96gb` | Fastest for 4K / hero Cycles (4th-gen RT cores) |
| **`H100 GPU`** | NVIDIA H100 (`sm_90`) | 80 GB | `colab-h100-80gb` | Supported (no RT cores — `G4`/`L4` are better value for Cycles) |

> **Skip `v5e-1 TPU` / `v6e-1 TPU`** — Blender Cycles cannot use TPUs.

> **Why Blender 4.5.18 LTS (not 4.2 or 5.x)?**
> - **Blender 4.2.x** lacks native precompiled `sm_120` kernels for **`G4 GPU`** (Blackwell).
> - **Blender 5.x** removed `scene.node_tree` and legacy `action.fcurves`, which breaks `cycles_12_layer_pipeline.py`, `hospital_set_build.py`, `bird_flock_nla.py`, and `hand_mediapipe_retarget.py`.
> - **Blender 4.5.18 LTS** bundles native kernels for **all** Colab GPUs (`sm_75`, `sm_86`/`sm_89`, `sm_120`) + OptiX, keeps all 4.x Python APIs working, and supports **MPFB2 2.0.12+**.

## Quick Start (3 Clicks)

1. Click **Open In Colab** above.
2. Click **Runtime → Change runtime type → pick `T4 GPU`, `L4 GPU`, `A100 GPU`, or `G4 GPU`** → **Save**.
3. Click **Runtime → Run all** (and click **Allow** on the single Google Drive mount popup).
   - Defaults run safe **`draft`** previews first, save PNGs to Drive, and display them inline.
   - When done reviewing, click **Runtime → Disconnect and delete runtime**.
   - Full-quality renders come later, through the three gates below.

## The Four Videos: Hindi and Gujarati

| | Upright (9:16) | Wide (16:9) |
| --- | --- | --- |
| **Hindi** | `hi_portrait` | `hi_landscape` |
| **Gujarati** | `gu_portrait` | `gu_landscape` |

`LOCALE = "hi"` (the default) is the sign set with Hindi and Gujarati together, so both languages use the same rendered frames. `VIDEO_LANGUAGE` (`hi` or `gu`) in Cell 1 sets the name of the finished MP4. Render each orientation once, then assemble it once per language. The `en` sign set stays in the code but is not used.

## Three Gates (Save Credits)

Set `RUN_MODE` in Cell 1, and turn on `RENDER_HOSPITAL_ANIMATION` or `RENDER_OFFICE_ANIMATION` for the moving shots.

| Gate | `RUN_MODE` | What you get |
| --- | --- | --- |
| 1 | `draft` | Half size, at most 32 samples: a draft MP4 in `renders/draft_previews/` and a time estimate for the full render |
| 2 | `qa_strip` | First, hero and last frame at full quality, side by side, in `renders/qa_sheets/`. **Disconnect the runtime, then look at it.** |
| 3 | `hero_approved` + `USER_APPROVED_HERO` | All frames. Refused if the `.blend`, size, samples or camera changed since the strip |

- **Disconnected?** Run the same cells again. Finished frames stay on Drive and are skipped; a half-written frame is never kept.
- **Credits:** type the rate from Colab's **Resources** panel into `CREDITS_PER_HOUR`. `MAX_CREDITS` and `MAX_MINUTES` then stop the session between two frames. The notebook never guesses a rate.
- Cell 1 stops if Drive has less than 15 GB free.

## Why Paid GPUs (`L4`/`A100`/`G4`/`H100`) Might Show Greyed Out

If Colab's **Resources** panel says `"You are not subscribed / zero compute units available"` even though you have **Google AI Pro**:
- Make sure Colab is signed into the **same Gmail** as your paid Google AI Pro plan (top-right avatar).
- **Partner-bundled / promotional / trial AI Pro plans** (for example, Jio-bundled offers in India) often exclude the 200 monthly Colab compute units.
- Even on the free **`T4 GPU`**, this notebook runs end-to-end in `draft` mode so you can test and preview everything for free right away.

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
| `cc0_cache/optix_cache/` | Cached OptiX compiled kernels (faster startup next session!) |
| `assets/vehicles/` | Saved `*_hero.blend` & exported `.glb` vehicles |
| `assets/hospital/` | Saved `hospital_set_<locale>.blend` |
| `assets/office/` | Saved `office_set_<locale>.blend` |
| `assets/signage_en/` & `signage_hi/` | 2K sign board PNGs and their letter masks |
| `qa/vehicles/<key>/` | Turntable QA PNGs & GLB round-trip JSONs |
| `qa/hospital/` & `qa/office/` | Hospital and records office QA PNGs |
| `renders/qa_sheets/` | Three-frame strips, contact sheets, hardware report |
| `renders/draft_previews/` | Draft frames and `*_draft_preview.mp4` |
| `renders/frames_png/` / `frames_exr/` | Atomic per-frame checkpoints (safe resume on disconnect!) |
| `renders/masters_mp4/` | Final H.264 `bt709` MP4 masters + `.qa.json` + `SHA256SUMS.txt` |
| `exports_dated/<YYYY-MM-DD>/` | Auto-organized dated `photos/`, `videos/`, `assets_3d/`, + `MANIFEST_<YYYY-MM-DD>.md` |
| `audio_masters/sfx_stereo/` & `sfx_71/` | Built SFX/ambience WAV masters (NO voiceover right now) |
| `client_private/` | Private logo/banner/config JSON (never committed to GitHub) |

## Automatic Dated File Naming (IST `YYYY-MM-DD`)

Every delivered render on Google Drive is named cleanly with **asset/scene, view/orientation, locale, mode, and India date (`IST`)** via [`scripts/drive_naming.py`](../scripts/drive_naming.py) (while keeping contiguous `frame_%04d.(png|exr)` inside dated checkpoint folders so `ffmpeg` & resume stay intact):

- **Vehicle photos:** `<vehicle>_<view>_<locale>_<mode>_<YYYY-MM-DD>.png` (e.g. `ambulance_front34_hi_draft_2026-12-28.png`)
- **Hospital photos:** `hospital_<view>_<locale>_<mode>_<YYYY-MM-DD>.png` (e.g. `hospital_ext_portrait_hi_draft_2026-12-28.png`)
- **Office photos:** `office_<view>_<locale>_<mode>_<YYYY-MM-DD>.png`
- **Master videos:** `<scene>_<hi|gu>_<orientation>_<mode>_<YYYY-MM-DD>.mp4` (e.g. `hospital_gu_portrait_hero_approved_2026-12-28.mp4`)
- **3D assets:** `<asset>_<YYYY-MM-DD>.(glb|blend)`
- **Run manually anytime:** `python3 scripts/drive_naming.py --organize /content/drive/MyDrive/MK_Advisor_3D`

## Current Phase Notes

- **SFX only, zero voiceovers (VO)** until the client confirms the final script & stage count.
- **Prompt 2 vehicles** (`blender_pipeline/vehicles/`): ready to draft-render and GLB-export on GPU right now.
- **Hospital** (`blender_pipeline/hospital_set_build.py`): night by default (`--time-of-day day` for the old evening look). The sign words and the timing of the one failing letter are read from the TypeScript files, and `--check` compares both versions when Node is installed.
- **Records office** (`blender_pipeline/govt_office_set_build.py`): a 12 second shot with rubber stamp, signing pen, docket ribbon and page turn. Forms come from `config/paper_forms.example.json`; everything on them is invented.
- **Skies of the later chapters** (`blender_pipeline/chapter_skies.py`): `monsoon`, `afternoon` and `dusk`. Try them with `--still` or `--check`, or put one over the hospital with `hospital_set_build.py --sky dusk`.
- **Night sky:** `python3 scripts/fetch_ambientcg_cc0.py --tier 4K --slot hdri_night` (pinned CC0 file). Without it the hospital makes its own clouds and moon.
- **Sign boards:** `python3 scripts/generate_signage_textures.py --locale hi` needs no GPU, so run it on any PC with `MK_DRIVE_ROOT` set to your synced Drive folder.
- Not run on a Colab GPU yet: everything above was tested on a CPU with small pictures only.
