# Audio Guide — Dynamic 7.1 Surround Spatial Audio

## Architecture
- **Manifest**: `AUDIO/spatial_manifest.json`
- **Renderer**: `scripts/spatial_audio_71.py` (pure Python 3.12 stdlib, zero external dependencies)
- **Format**: Native **8-channel 48kHz 16-bit PCM WAV** following standard SMPTE/ITU 7.1 order:
  `FL (-30°), FR (+30°), FC (0°), LFE (<110Hz), BL (-150°), BR (+150°), SL (-90°), SR (+90°)`
- **Honest Stereo Fallback**: Pass `--downmix-stereo <out.wav>` for headphones/laptops. Never label stereo downmix as native 7.1 surround.

## Physical Spatial Pipeline
Every sound source moves independently in world space relative to the moving listener path:
1. **Horizontal Azimuth VBAP-style Panning** across the 7 horizontal speakers.
2. **Inverse-Square Distance Attenuation** (`refDistM / (refDistM + rolloff * max(0, dist - 0.5))`).
3. **Doppler Pitch Shift** derived from radial velocity (`v_rel / 343 m/s`).
4. **Wall/Door Occlusion & Air Absorption** one-pole low-pass damping (`280Hz..14kHz`).
5. **Environment-Specific Early Reflections** (`hospital_corridor`, `open_street`, `home_room`, `classroom`) routed to side/rear surround channels.
6. **Peak Headroom Limiter** normalized safely to `-1.5 dBFS` (`0.84` peak).

## Stage 01 Hospital Off-Screen Birth Storytelling
- `offscreen_newborn_cry` originates behind the closed wing door (`z = -28.0 → -19.5`).
- `occlusionStart: 0.88` (muffled behind closed door) smoothly transitions to `occlusionEnd: 0.24` as the listener glides down the corridor (`z = 6.2 → -14.8`).
- No childbirth or delivery-room visuals appear on screen.

## Running the Pipeline
```bash
python3 scripts/spatial_audio_71.py \
  --sequence stage01_hospital_opening \
  --out-71 renders/audio/stage01_71.wav \
  --downmix-stereo renders/audio/stage01_stereo.wav

python3 scripts/spatial_audio_71.py \
  --sequence surat_street_ambience \
  --out-71 renders/audio/surat_71.wav \
  --downmix-stereo renders/audio/surat_stereo.wav
```

## Replacing Placeholders with Licensed Field Recordings
All current `synthType` generators and the 540 stems in `AUDIO/` produce clean deterministic `original_synthesis` stems for offline testing. To upgrade to theatrical final audio, place licensed 48kHz mono/stereo WAV field recordings under `AUDIO/<category>/` (tracked via Git LFS; see `AUDIO/METADATA/acquisition_plan.csv`) and set `"wavFile": "AUDIO/..."` on each source in `AUDIO/spatial_manifest.json`.

## 540-Asset Cinematic Sound Library (`scripts/build_sound_library_540.py`)
- Exact category targets built & QC-verified (`0` duplicates, `0` clipping, `0` near-silent files):
  `human: 80`, `thriller: 60`, `vehicles: 65`, `environment: 45`, `nature: 45`, `weather: 45`, `foley: 100`, `hospital: 35`, `home: 35`, `school_office: 30` (**Total: 540**).
- Searchable metadata committed to Git:
  - `AUDIO/METADATA/sound_library.json`
  - `AUDIO/METADATA/sound_library.csv`
  - `AUDIO/METADATA/licenses.csv`
  - `AUDIO/METADATA/acquisition_plan.csv`
  - `AUDIO/METADATA/AUDIO_INDEX.md`
- Reusable TypeScript integration helpers: `src/lifeInMotion/spatialAudioComponents.ts` (`VehicleAudioSource`, `HumanFootstepAudio`, `BirdAudioSource`, `RainAudioSystem`, `WindAudioSystem`, `DoorFoleySystem`, `CinematicImpactSystem`, `FPVDroneAudio`, `pickNonRepeatingVariation`).
- Rebuild all 540 bit-identical 48kHz WAV stems anytime:
  ```bash
  python3 scripts/build_sound_library_540.py
  ```

