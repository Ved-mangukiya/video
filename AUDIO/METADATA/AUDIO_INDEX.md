# Index of the made-sound library

Written by `scripts/build_sound_library_540.py`. Do not edit it by hand.

- Sounds: 540, all different (540 different SHA-256 hashes).
- Automatic check (peak below -0.1 dBFS, not near silent, no duplicates): 0 failures. Nobody has listened to them yet.
- Format: 48,000 Hz, 16-bit PCM WAV, one channel, no room sound.
- Every one is made by code (`original_synthesis`). None is a field recording, and none may be described as one.

| Category | Sounds |
| --- | --- |
| `environment` | 45 |
| `foley` | 100 |
| `home` | 35 |
| `hospital` | 35 |
| `human` | 80 |
| `nature` | 45 |
| `school_office` | 30 |
| `thriller` | 60 |
| `vehicles` | 65 |
| `weather` | 45 |

## Files in this folder
| File | What it holds |
| --- | --- |
| `sound_library.json`, `sound_library.csv` | Every library sound: id, path, length, level, hash, intended scene |
| `licenses.csv` | One licence row for every made sound: the library, the designed stems of `scripts/audio/hero_stems.py`, and one row for the recipes in the 7.1 engine |
| `acquisition_plan.csv` | Sounds worth replacing with real recordings first |

Real recordings have their page, author, licence and hash in [`../cc0_recordings.json`](../cc0_recordings.json).

## Make the WAV files
They are not in Git. This writes them to `AUDIO/01_HUMAN/` ... `AUDIO/07_LOCATIONS/`, the same bytes every time:
```bash
python3 scripts/build_sound_library_540.py
```
`bash scripts/audio/build_all.sh` does it for you when files are missing. Never commit WAV, MP3, M4A or FLAC files: this repository is public. How the sounds reach the film: [`DOCUMENTATION/AUDIO_GUIDE.md`](../../DOCUMENTATION/AUDIO_GUIDE.md).
