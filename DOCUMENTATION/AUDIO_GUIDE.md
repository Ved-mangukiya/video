# Audio guide: how the film gets its sound

Every sound follows the 3D scene: a script reads where people, vehicles and props are, writes a list of cues, and a 7.1 engine mixes them. There is **no voice-over and no spoken word** anywhere. Nobody has listened to the result yet; it has only been measured.

Which sound belongs to which object is listed in [SOUND_OBJECT_MAP.md](SOUND_OBJECT_MAP.md).

## Get the sound on a fresh clone
Sound files are not in Git. You need node, python3 and ffmpeg, and the internet for the recordings.
```bash
npm ci
bash scripts/audio/build_all.sh          # several minutes; add --offline to use only recordings already fetched
node scripts/audio/check_audio.mjs       # tests; ends with an error code when one fails
```
`build_all.sh` stops at the first step that fails. A recording that cannot be fetched is not a failure: the made sound of the same name is used. Without the sound files the films still render, but silent.

| Other commands | Use |
|---|---|
| `node scripts/audio/check_audio.mjs --stage1` | Only the hospital opening; needs no finished mixes |
| `node scripts/audio/check_audio.mjs --full` | Also renders every mix again and compares the files |
| `python3 -I scripts/audio/render_mixes.py street` | One mix again; `--report` prints the level of each cue |
| `python3 -I scripts/audio/render_beds.py street` | One bed again; `sfx` for the short paper sounds |

After a change to `build_cue_sheet.mjs` or to a scene: run `node scripts/audio/build_cue_sheet.mjs`, then the mixes, then the beds. Scenes that did not change come from a cache in `renders/audio/cache/`.

## The steps
| Step | File | What it does |
|---|---|---|
| 1. Made sounds | `scripts/build_sound_library_540.py`, `scripts/audio/hero_stems.py` | 540 library sounds in `AUDIO/01_…07_`, 143 designed stems in `AUDIO/09_ORIGINAL_SYNTHESIS`. Fixed seeds: the same files every time |
| 2. Recordings | `scripts/audio/fetch_cc0_audio.py` | 14 recordings, checked by SHA-256, cut into 25 stems in `AUDIO/10_PROCESSED` |
| 3. Look at the scene | `scripts/audio/scene_probe.mjs` | Runs the real compositions in Node and records where everything is over time |
| 4. Write the cues | `scripts/audio/build_cue_sheet.mjs` → `AUDIO/scene_cues.json` | Steps, cane taps, pen strokes, fan blades, gusts and ticks from the formulas that move them; birdsong and far sounds are placed by hand |
| 5. Mix | `scripts/audio/render_mixes.py` with `scripts/spatial_audio_71.py` | Hears each source from the moving camera: direction, distance, walls, Doppler, room. Sets the loudness |
| 6. Beds and paper sounds | `scripts/audio/render_beds.py` → `public/audio/beds/`, `public/audio/sfx/` | 24 s of each place alone, for a stage that lasts longer than its mix, and the library sounds of the paper moves |
| 7. Play | `src/audio/SceneAudio.tsx`, `src/compositions/MasterComposition.tsx` | Play `public/audio/<mix>.m4a` from the first frame, or nothing when it is missing |

For one name the recording wins, then the designed stem, then the library. **Do not edit `AUDIO/scene_cues.json` by hand**: the next build writes over it.

### Cue fields
`kind` is `hits` (timed single sounds), `loop` (a source with a place), `bed` (sound all around) or `bus` (straight to named speakers, eight gains over time). A stem called `synth:<name>` is a recipe inside the engine. `levelDb` is relative to a common loudness at `refDistM` metres. `occlusion` runs from 0 (open) to 1 (behind a closed door). `sync` names the movement a hit is tied to; `ambient` means no visible action. A cue with `enabled: false` has a `note` that says what must happen in the scene first.

## Mixes and targets
| Mix | Composition | Length | Stereo target |
|---|---|---|---|
| `a-life-in-motion` | `ALifeInMotion-Landscape` | 70 s | −15 LUFS |
| `hospital` | `Stage01-Hospital-Landscape`, `-Portrait` | 12 s | −19 LUFS |
| `old-age` | `Stage08-OldAge-Landscape` | 8 s | −21 LUFS |
| `street`, `street-portrait` | `SuratStreet3D-Landscape`, `-Portrait` | 12 s | −18 LUFS |
| `street-rain` | `SuratStreet3D-WetRain-Landscape` | 10 s | −18 LUFS |

- Allowed: 0.6 LU from the target, true peak at most −1 dBTP. Measured values are in `renders/audio/levels.json`.
- `renders/audio/<mix>_71.flac` is the 7.1 version: −24 LUFS, 48 kHz, 24-bit, order FL FR FC LFE BL BR SL SR. The stereo file is a fold-down of it.
- The film joins its stages with cross-fades of 1 s.
- `check_engine.py` puts a tone in front of each of the seven speakers around the listener and fails when two are swapped. In one channel the finished mixes lose about 2 dB at most in any octave band. The hospital bed loses more, about 5 dB near 63 Hz, because its low drone differs between left and right.

**Cloud renders.** The GitHub workflow builds the sound once, in its `media` job, and gives it to all workers inside the Remotion bundle. Compositions without sound of their own skip this. Each part carries its own piece of sound, and the join puts them together. Tried here with made-up parts: the joined sound is 21 ms late from start to end and does not drift. The workflow ran on GitHub on 1 January 2027 with a silent composition; a film with sound has not been rendered there yet.

To put another mix under a finished film by hand:
```bash
ffmpeg -i film.mp4 -i public/audio/a-life-in-motion.m4a -map 0:v -map 1:a -c copy -movflags +faststart film_with_sound.mp4
```

## Licences
- **Made sounds:** one row each in `AUDIO/METADATA/licenses.csv`, written by `build_sound_library_540.py`. See the [library index](../AUDIO/METADATA/AUDIO_INDEX.md).
- **Recordings:** page, author, licence and hash in `AUDIO/cc0_recordings.json`. All are from Wikimedia Commons and carry CC0 or the author's own public-domain dedication. Nothing that needs attribution, is non-commercial or is unclear may be used.
- **To add a recording:** read the licence on its own page, add it with its hash, and name the clip after the stem it replaces. Worth replacing first: footsteps, engines, siren, crow and pigeon.
- **This repository is public. Never commit WAV, MP3, M4A or FLAC files.**

## Tense hospital opening
Its 17 sources are written once, under `stage01_hospital_opening` in `AUDIO/spatial_manifest.json`. `build_cue_sheet.mjs` puts each one on its prop for the film.

- **Footsteps** are the feet in the picture, until the silence. The 0.78 s steps in the manifest belong only to the test render below.
- **Gurney:** parked, so its rolling cue is off (`storyFlags.gurneyMoves`).
- **Monitor:** beeps come from `heartPhase` in `hospital/equipment.tsx`, which also draws the trace. It goes silent at 10.2 s on purpose.
- **Tube light:** `compute_tube_flicker` must give the same numbers as `hospitalFlicker.ts`; a test compares them. Change both together. The hum is 100 Hz, twice the Indian mains frequency.
- **Heartbeat** 64 → 74 BPM over 0–10.2 s, monitor 68 → 78 BPM over 3.2–10.2 s. Beat *n* falls where `t·b0/60 + t²·(b1−b0)/(120·D) = n`.
- **Held silence**, 10.20–11.60 s: everything drops to 0.015 with ramps of 140 and 220 ms, and the room tone rests at −42 dBFS. One faint thump at 10.85 s.
- **Newborn:** not heard for now (`storyFlags.postSilenceCue` is `false` until the story is approved). When it returns it stays behind the closed doors. No childbirth on screen.
- **Licensed recordings:** `cc0Override` uses a 48 kHz 16-bit WAV from the folder in `DRIVE_AUDIO_CACHE_DIR`, otherwise its own stem.

The manifest also renders alone, without the 3D scene (−24 LUFS in 7.1, −16 LUFS in stereo):
```bash
python3 scripts/spatial_audio_71.py --sequence stage01_hospital_opening \
  --out-71 renders/audio/stage01_71.wav --downmix-stereo renders/audio/stage01_stereo.wav
```

## Rules
- `voiceoverStatus` stays `DISABLED_AWAITING_CLIENT_SCRIPT`, and `LOC_HS_028` (a muted voice) is not used.
- Crowds and classrooms are wordless made sounds.
- The hospital drone and pulse are score, marked `(score)` in the cue sheet, not props.

## Older tools, not part of the film
`scripts/sfx_synth.py` makes one effect from the 510 presets in `libraries/audio/sfxCatalog.json` (written by `scripts/generate_sfx_catalog.py`). `scripts/audio_master.py` adds an ending reverb, a slow muffled rise, or mixes a voice track with music for later. Nothing in `build_all.sh` uses them.
