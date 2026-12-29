# Google Colab: Blender Cycles renders

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Ved-mangukiya/video/blob/main/colab/render_pipeline.ipynb)

Two notebooks render the Blender version of the film (Track B) on a Colab NVIDIA GPU. Everything heavy goes to Google Drive, never into this public repository.

| Notebook | What it makes |
| --- | --- |
| [`colab/render_pipeline.ipynb`](render_pipeline.ipynb) | Vehicles, the night hospital, the records office, their moving shots, the final MP4 |
| [`notebooks/colab_cycles_hero_human.ipynb`](../notebooks/colab_cycles_hero_human.ipynb) | The people (MPFB2 bodies) and the acted hospital scene |

**State today: no notebook has been run on Colab or on a GPU yet.** On a Mac (CPU only) these things were checked: the hospital set and its assertions in Blender 4.5.18, both hospital film cameras against the Three.js preview, the render gates with a tiny test scene, and every command that the notebook cells call against the options of the real scripts. Drive, the GPU, the downloads and the speed wait for the first run.

## Before the first run

1. **Push first.** The notebooks copy the code from the `main` branch on GitHub (`REPO_URL` and `GIT_REF` in cell 1). Commits that are only on the local computer are not in Colab. Compare with `git status` and `git log origin/main..HEAD`.
2. In Colab: *Runtime > Change runtime type*, and pick an NVIDIA GPU. A TPU or CPU runtime stops in cell 2 with a clear message.
3. *Runtime > Run all*, and allow the Drive question. The defaults only make drafts.
4. When you are done: *Runtime > Disconnect and delete runtime*. An idle GPU still uses credits.

Cell 2 reads the GPU name and picks a profile:

| Colab name | Profile |
| --- | --- |
| `T4 GPU` | `colab-t4-draft`: drafts only, `hero_approved` falls back to `draft` |
| `L4 GPU` | `colab-l4-24gb` |
| `A100 GPU` | `colab-a100-40gb` or `colab-a100-80gb` |
| `H100 GPU` | `colab-h100-80gb` |
| `G4 GPU` (RTX PRO 6000 Blackwell, 96 GB) | `colab-g4-blackwell-96gb` |

If the paid GPUs are grey, look at Colab's Resources panel: the account has no compute units, or it is not the account with the paid plan.

## The cells of `render_pipeline.ipynb`

| Cell | What it does |
| --- | --- |
| 1 | All settings; mounts Drive; makes the folders; stops when less than 15 GB is free |
| 2 | Finds the GPU and writes `renders/qa_sheets/colab_hardware_report.json` |
| 3 | Clones or updates the repository, installs numpy, scipy and pillow, compiles the scripts |
| 4 | Installs Blender 4.5.18 LTS (SHA-256 pinned, kept on Drive) and renders a 64 x 64 GPU test |
| 5 | CC0 textures and the night sky, only what is missing on Drive |
| 6a | Sign boards as PNG; off by default (`BUILD_SIGNAGE`), the Blender sets do not need them |
| 6 | The five vehicles, with an optional GLB |
| 7 | Hospital: checks, pictures, `.blend`, moving shot |
| 8 | Records office: checks, pictures, `.blend`, moving shot |
| 9 | Sound without voice, and the final MP4 (`BUILD_SFX_AUDIO`, `ASSEMBLE_MP4`; both off by default) |
| 10 | Copies the day's results to `exports_dated/<date>/` and lists them |

Blender 4.5 LTS is used because the scripts need `scene.node_tree` and `action.fcurves`, which Blender 5 removed.

## The four films

| | Upright 9:16 | Wide 16:9 |
| --- | --- | --- |
| Hindi | `hi_portrait` | `hi_landscape` |
| Gujarati | `gu_portrait` | `gu_landscape` |

`LOCALE = "hi"` is the sign set with Hindi and Gujarati, so both languages use the same frames. `VIDEO_LANGUAGE` (`hi` or `gu`) only names the finished MP4. Render each shape once, then assemble it once per language. The `en` signs stay in the code, unused.

## Three gates

Set `RUN_MODE` in cell 1. Turn on `RENDER_HOSPITAL_ANIMATION` or `RENDER_OFFICE_ANIMATION` for a moving shot. Both shots are 12 s: frames 0 to 359 at 30 fps.

| `RUN_MODE` | Result |
| --- | --- |
| `draft` | Half size, at most 32 samples, every third frame: a draft MP4 in `renders/draft_previews/` and an estimate for the full render |
| `qa_strip` | First, last and one frame between them (the middle; in the office the stamp) at full quality, side by side, in `renders/qa_sheets/`. Disconnect, then look at it |
| `hero_approved` with `USER_APPROVED_HERO` | All frames. Refused when the `.blend`, size, samples, format or camera is not the one of the strip |

- **Session lost?** Run the same cells again. Finished frames stay on Drive and are skipped.
- **Scene changed?** Run `draft` again (it builds a new `.blend`), then `qa_strip`. The full render refuses a frame folder that belongs to an older scene: move that folder in `renders/frames_png/` away first.
- **Credits:** type the rate from the Resources panel into `CREDITS_PER_HOUR`. `MAX_CREDITS` and `MAX_MINUTES` stop a render between two frames. The notebook never guesses a rate.

## The people notebook

Eight cells. It installs Blender 4.5.18 and MPFB2 2.0.18 (both checked by SHA-256), builds the characters and the acted corridor, and makes drafts of at most 64 samples. **Look at every draft.** Cell 7 renders nothing until `APPROVED` is ticked and drafts of the same build exist; it works in batches of 24 frames and skips finished ones. No voice, no lip movement, no birth scene and no blood. The people are invented; never build a likeness of a real person.

## Folders on Drive

`MK_DRIVE_ROOT` is `/content/drive/MyDrive/MK_Advisor_3D`.

| Folder | Contents |
| --- | --- |
| `cc0_cache/` | CC0 textures and skies, fonts, the Blender package, the OptiX cache |
| `assets/vehicles/`, `assets/hospital/`, `assets/office/` | `.blend` and `.glb` files |
| `assets/signage_hi/`, `assets/signage_en/` | Sign boards as PNG |
| `qa/vehicles/<key>/`, `qa/hospital/`, `qa/office/` | Draft pictures and GLB reports |
| `renders/draft_previews/`, `renders/qa_sheets/` | Drafts, strips, contact sheets, hardware report |
| `renders/frames_png/`, `renders/frames_exr/` | Frames of the full render |
| `renders/masters_mp4/` | Finished MP4 files with their checksums |
| `renders_draft/`, `renders_exr/`, `characters/`, `caches_abc/` | Results of the people notebook |
| `audio_masters/sfx_stereo/`, `audio_masters/sfx_71/` | Stereo and 7.1 mixes, sounds only |
| `exports_dated/<YYYY-MM-DD>/` | Copies with dated names (India time), made by [`scripts/drive_naming.py`](../scripts/drive_naming.py) |
| `client_private/` | Logo and client settings; never in GitHub |

## Rules

- This repository is public. No MP4, large textures, tokens, phone numbers, emails or client text in it. Save no cell output in a notebook.
- `DRIVE_FOLDER_ID` may be stored as a Colab secret; never write it into a cell.
- Sounds only, no voice-over, until the client confirms the script and the number of stages.
- Forms in the records office are invented (`config/paper_forms.example.json`). No real seals or identity papers.

What each Blender script does: [BLENDER_CYCLES_PIPELINE.md](../DOCUMENTATION/BLENDER_CYCLES_PIPELINE.md).
