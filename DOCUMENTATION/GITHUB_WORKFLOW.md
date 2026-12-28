# GitHub Workflow & Asset Tracking Guide

## Repository
- Remote: `origin` → `https://github.com/Ved-mangukiya/video.git`
- Primary branch: `main` (direct push by owner + collaborator `ved-invica`)
- Heavy video/asset storage (NOT GitHub!): **Google Drive** → `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
- Git LFS rules: `.gitattributes` (`.wav`, `.mp3`, `.m4a`, `.mp4`, `.mov`, `.blend`, `.glb`, `.gltf`, `.fbx`, `.hdr`, `.exr`, `.psd`).

> Note: **All heavy rendered `.mp4` videos (~500–600 MB), EXR sequences, large `.blend`/`.glb` files, and CC0 texture caches belong on Google Drive — NOT in GitHub.** GitHub holds code, scripts, Colab notebooks, manifests, and docs only.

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
