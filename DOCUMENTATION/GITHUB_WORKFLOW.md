# GitHub Workflow & Asset Tracking Guide

## Repository
- Remote: `origin` → `https://github.com/Ved-mangukiya/video.git`
- Primary branch: `main`
- Git LFS rules: `.gitattributes` (`.wav`, `.mp3`, `.m4a`, `.mp4`, `.mov`, `.blend`, `.glb`, `.gltf`, `.fbx`, `.hdr`, `.exr`, `.psd`).

> Note: `git-lfs` CLI is not preinstalled on the remote Linux build VM. Source code, manifests, docs, and procedural scripts are normal text files committed directly to Git. Install `git lfs install` on your local/office machine before committing large recorded WAVs, Blender files, or GLB meshes.

## Excluded Generated Directories (`.gitignore`)
- `node_modules/`
- `renders/` (QA stills, generated WAV test renders, MP4 exports — regenerate deterministically anytime!)
- `cloud_chunks/`, `all_chunks/`, `chunks.txt`
- `.remotion/`, `.cache/`, `*.log`, `.env*`

## Rebuilding Everything After `git clone`
```bash
npm ci
npm run typecheck

# Render native 8-channel 7.1 surround WAVs + stereo previews
python3 scripts/spatial_audio_71.py --sequence stage01_hospital_opening --out-71 renders/audio/stage01_71.wav --downmix-stereo renders/audio/stage01_stereo.wav
python3 scripts/spatial_audio_71.py --sequence surat_street_ambience --out-71 renders/audio/surat_71.wav --downmix-stereo renders/audio/surat_stereo.wav

# Preview QA still or render full MP4
npx remotion still src/index.ts SuratStreet3D-Landscape renders/surat.png --frame=10 --gl=swangle
npx remotion render src/index.ts ALifeInMotion-Landscape renders/a_life_in_motion.mp4 --gl=swangle
```

## Safe Commit Conventions
Use focused atomic commits (`feat:`, `polish:`, `docs:`, `chore:`). Never force-push or commit credentials/tokens.
