# Blender 4.x Cycles Photorealism Pipeline — Setup & Execution Guide

This directory (`blender_pipeline/`) upgrades **PROJECT: A LIFE IN MOTION** from real-time Three.js/Remotion previz to **cinema-grade Blender Cycles** with anti-primitive parametric humans, expressive faces, natural hand/finger motion, lifelike feathered birds, and the **12-layer photorealism render pipeline**.

> **Google Colab GPU Quick Start (`T4` / `L4` / `A100` / `G4`):** Open [`colab/render_pipeline.ipynb`](../colab/render_pipeline.ipynb) (see [`colab/README.md`](../colab/README.md)) for turnkey headless **Blender 4.5.18 LTS** Cycles rendering that auto-detects any Colab NVIDIA GPU — `T4 GPU` (free draft), `L4 GPU` (22.5 GB), `A100 GPU` (40/80 GB), or `G4 GPU` (RTX PRO 6000 Blackwell 96 GB, `sm_120`) — with Drive-persisted `OPTIX_CACHE_PATH`, CC0 asset caching, atomic frame checkpoints, and Drive-only MP4 assembly.

## Why This Pipeline Exists
Pure primitive code (`bpy.ops.mesh.primitive_*`) always produces stiff mannequins and plastic geometry. This pipeline orchestrates:
- **`makehumancommunity/mpfb2`** (pinned to 2.0.18) — anatomically accurate humans, eyes, eyelashes, hair, clothing and armatures. This is the confirmed route for hero people.
- **`google-ai-edge/mediapipe`** (0.10.21) — 21-point hand landmarks from our own reference video, mapped to finger bones.
- **ambientCG, Poly Haven and `physicallybased.info`** — CC0 surfaces, skies and measured material values.
- **`ahujasid/mcp-for-blender`** (formerly `blender-mcp`) — optional live link between an editor and a Blender window on your own computer. Never run it in Colab: it executes any Python it is sent and has no password.
- Kept for later, not used now: Rokoko Studio Live (needs a paid capture setup) and TripoSR (rough shapes only). Not used: `smplx` and HaMeR, whose licences exclude commercial work.

The full comparison with sources is in [TOOL_COMPATIBILITY_MATRIX.md](TOOL_COMPATIBILITY_MATRIX.md).

## Files Included
| File | Purpose |
| --- | --- |
| `cycles_12_layer_pipeline.py` | Full 12-layer Cycles setup (Object-coord procedural textures, bump, roughness variation, 3500K Nishita golden-hour sun, 2.5° soft shadows, crevice AO, SSS, puddle/clearcoat reflections, bounded volumetric fog domain, Fog Glow bloom, 180° motion blur at 30 fps, AgX/ACES, DOF + handheld noise, 3-frame QA strip, FFmpeg CRF 16 assembly). |
| `character_mpfb2_rig.py` | MPFB2/GLB loader (strict anti-primitive gate!), Random Walk SSS skin shader (`0.45`, radius `(1.0, 0.35, 0.2)`, T-zone `0.28` vs cheeks `0.55`, pore bump `0.12`), cornea glass eye shader (`IOR 1.376`, `Roughness 0.01`), natural blink/breathing, and pinky-to-index hand curl cascade with Bezier easing + F-Curve Noise. |
| `colab_mpfb2_hero.py` | MPFB2 hero people for the Colab GPU: body, skin, eyes, hair, clothes, saved to the Drive cache. |
| `hospital_cast_acting.py` | The four hospital performances (father, nurse, doctor, mother). `--check` tests them without rendering. |
| `hospital_set_build.py` | Tapi Memorial Hospital: corridor and night front. |
| `hand_mediapipe_retarget.py` | Extracts 21-point 3D hand motion from real reference video and applies curl rotations onto Rigify finger bones with zero linear keyframes. |
| `bird_flock_nla.py` | Imports rigged feathered bird `.glb`/`.fbx`, configures backlit SSS/Sheen feather shader, builds 14-frame asymmetric NLA wingbeat cycle, and spawns flocks along curved Bezier splines with staggered frame offsets. |
| `setup_and_run_surat.py` | Master 6-step orchestrator (tool audit → anti-primitive import → animation → 12-layer Cycles → 3-frame test strip → optional full render). |
| `mcp_config.example.json` | Drop-in MCP server config template for Claude Code / Antigravity IDE. |

## Workstation Quick Start (GPU Machine with Blender 4.x)
```bash
# 1. Audit local tools & Python modules
python3 blender_pipeline/setup_and_run_surat.py --audit-only

# 2. Optional: Extract real hand movement from webcam/reference video
pip install mediapipe opencv-python
python3 blender_pipeline/hand_mediapipe_retarget.py --extract ref_hand.mp4 --out renders/hand_motion.json

# 3. Run full 12-layer Cycles setup + 3-frame QA test strip
blender --background --python blender_pipeline/setup_and_run_surat.py -- \
  --stage 08-old-age \
  --hero-glb ASSETS/arjun_76.glb \
  --bird-glb ASSETS/pigeon_rigged.glb \
  --hand-json renders/hand_motion.json \
  --samples 128

# 4. Assemble PNG/EXR sequence + mux with native 7.1 surround WAV from scripts/spatial_audio_71.py
python3 scripts/spatial_audio_71.py --sequence stage01_hospital_opening --out-71 renders/audio/stage01_71.wav
ffmpeg -y -framerate 30 -i renders/blender_exr/frame_%04d.exr -i renders/audio/stage01_71.wav \
  -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a eac3 -movflags +faststart renders/stage01_master_71.mp4
```

## Verified Status on Remote Devbox VM
- All 5 Python modules pass `python3 -m py_compile`.
- `hand_mediapipe_retarget.py --self-test` passes synthetic 21-point joint bend angle verification.
- `setup_and_run_surat.py --audit-only` executes cleanly and accurately reports no GPU/`blender`/`ffmpeg` on this CPU-only remote VM.
- Full GPU Cycles rendering, MPFB2 human generation, Sketchfab bird imports, and MediaPipe video extraction **must run on a workstation with Blender 4.x and GPU**.
