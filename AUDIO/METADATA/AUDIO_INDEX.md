# Cinematic Sound Library Index — 540 Verified Assets

- **Total Unique Assets Generated**: `540`
- **Unique SHA-256 Audio Hashes**: `540`
- **Automated QC Failures**: `0`
- **Format**: `48000 Hz`, `16-bit PCM`, mono dry spatial stems (ready for 7.1 panning!)
- **Source Honesty**: All `540` generated WAVs are `original_synthesis` deterministic stems — NOT disguised as field recordings. See `acquisition_plan.csv` for upgrading priority hero sounds with licensed recordings.

## Category Breakdown
| Category | Count |
| --- | --- |
| `environment` | **45** |
| `foley` | **100** |
| `home` | **35** |
| `hospital` | **35** |
| `human` | **80** |
| `nature` | **45** |
| `school_office` | **30** |
| `thriller` | **60** |
| `vehicles` | **65** |
| `weather` | **45** |

## Rebuild All 540 WAVs Locally (Bit-Identical)
```bash
python3 scripts/build_sound_library_540.py
```

> Generated `.wav` files under `AUDIO/01_HUMAN/..AUDIO/07_LOCATIONS/` are gitignored by default when `git-lfs` is unavailable on headless CI/devbox hosts. Install `git lfs install` locally if you wish to commit binary `.wav` stems directly.
