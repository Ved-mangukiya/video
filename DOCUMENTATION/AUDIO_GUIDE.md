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
All current `synthType` generators produce clean deterministic procedural signals for offline testing. To upgrade to theatrical final audio, place licensed 48kHz mono/stereo WAV field recordings under `AUDIO/<category>/` (tracked via Git LFS) and set `"wavFile": "AUDIO/..."` on each source in `AUDIO/spatial_manifest.json`.
