# Audio Guide — Prop Sounds, 7.1 Surround and Playback

## Quick start
```bash
bash scripts/audio/build_all.sh          # stems, recordings, cue sheet, every mix
node scripts/audio/check_audio.mjs       # tests (add --full to render everything twice)
```
Needs node with `node_modules` installed, python3 and ffmpeg; no other packages. After that the Remotion compositions play their mix. Without it they stay silent and still render.

## How sound gets from a prop to the film
| Step | File | What it does |
|---|---|---|
| 1. Look at the scene | `scripts/audio/scene_probe.mjs` | Runs the real compositions in Node and records where the camera, people, birds, fans, clocks, curtains and vehicles are over time. |
| 2. Write the cues | `scripts/audio/build_cue_sheet.mjs` → `AUDIO/scene_cues.json` | Solves heel strikes, cane taps, pen strokes, blade passes, gusts and ticks from the formulas that move them. Birdsong, far traffic and next-room sounds are placed by hand in this script. |
| 3. Find a stem | `10_PROCESSED` (recordings) → `09_ORIGINAL_SYNTHESIS` (`hero_stems.py`) → `01`–`07` (540-sound library) | First match wins, so a recording replaces synthesis by having the same name. |
| 4. Render | `scripts/audio/render_mixes.py`, using `render_cue_scene()` in `scripts/spatial_audio_71.py` | Hears each source from the moving camera: panning with camera yaw, distance, air and wall damping, Doppler, room. Joins the film with 1 s cross-fades and sets loudness. |
| 5. Play | `src/audio/SceneAudio.tsx` | Plays `public/audio/<mix>.m4a` from the first frame, or nothing when it is missing. |

**Do not edit `AUDIO/scene_cues.json` by hand.** Change `build_cue_sheet.mjs`, or the scene, and rebuild. When a prop moves in the 3D code its sound follows on the next build.

### Cue fields
`kind` is `hits` (timed one-shots), `loop` (a source with a place) or `bed` (surrounding ambience). `levelDb` is relative to a common reference loudness at `refDistM`, so levels can be compared between cues. `occlusion` is 0 (open) to 1 (behind a closed door). `sync` names the movement a hit is tied to; `ambient` means there is no visible action. `enabled: false` cues carry a `note` saying what has to appear in the scene first: the ambulance latch, hinges and ramp, the trolley and the umbrella.

## Mixes
| Mix | Composition | Stereo target |
|---|---|---|
| `a-life-in-motion` | `ALifeInMotion-Landscape` | −15 LUFS |
| `hospital` | `Stage01-Hospital-Landscape` | −19 LUFS |
| `old-age` | `Stage08-OldAge-Landscape` | −21 LUFS |
| `street`, `street-portrait` | `SuratStreet3D-Landscape`, `-Portrait` | −18 LUFS |
| `street-rain` | `SuratStreet3D-WetRain-Landscape` | −18 LUFS |

Stereo peaks stay under −1 dBTP. 7.1 mixes are set to −24 LUFS and written to `renders/audio/<mix>_71.flac` (48 kHz, 16-bit, FL FR FC LFE BL BR SL SR). The stereo file is a downmix of the 7.1 mix, not native surround. Measured levels are saved in `renders/audio/levels.json`.

**Cloud renders:** mixes are not in Git, so a GitHub runner has none unless the workflow runs `build_all.sh`. For the 20-part render, mux the finished mix once at the end instead of joining 20 pieces of AAC:
```bash
ffmpeg -i film.mp4 -i public/audio/a-life-in-motion.m4a -map 0:v -map 1:a -c copy -movflags +faststart film_with_sound.mp4
```

## Recordings and licences
`AUDIO/cc0_recordings.json` lists 14 Wikimedia Commons recordings with page, URL, author, licence, SHA-256 and the parts used. Each file page carries CC0 or an author's public-domain dedication; nothing that needs attribution, is non-commercial or is unclear was used. `scripts/audio/fetch_cc0_audio.py` downloads them to `AUDIO/00_CC0_CACHE/`, checks the hash and cuts the stems. If a file cannot be fetched, the synthetic stem of the same name is used.

To add one: read its licence on its own page, add it to the JSON with its hash, and name the clip after the stem it replaces. Still synthetic and worth replacing first: footsteps, engines, siren, crow and pigeon.

Never commit WAV, MP3, M4A or FLAC files. All audio folders are covered by `.gitignore`.

## Story rules
- The newborn is only heard from behind the closed maternity doors (occlusion 0.95 → 0.80). No childbirth on screen.
- No voiceover and no words. Crowd and classroom sounds are wordless synthesis, so people who move their mouths have no voice.
- The hospital's low drone and pulse are score, not props; they are labelled `(score)` in the cue sheet.

## Straight-line test sequences
The original manifest still works for quick engine tests:
```bash
python3 scripts/spatial_audio_71.py --sequence stage01_hospital_opening \
  --out-71 renders/audio/stage01_71.wav --downmix-stereo renders/audio/stage01_stereo.wav
```
It reads `AUDIO/spatial_manifest.json`, whose `reverbProfiles` are shared with the cue renderer.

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

