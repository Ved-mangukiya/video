#!/usr/bin/env bash
# Rebuilds every sound of the film from scratch: stems, recordings, cue sheet, mixes, beds and short sounds. Takes a few minutes.
#   bash scripts/audio/build_all.sh [--offline]     --offline uses only recordings that are already cached
# Needs node (with node_modules installed), python3 and ffmpeg. Output: public/audio/*.m4a and renders/audio/.
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ -z "$(find AUDIO/07_LOCATIONS -name '*.wav' -print -quit 2>/dev/null)" ]; then python3 scripts/build_sound_library_540.py; fi
python3 -I scripts/audio/hero_stems.py
python3 -I scripts/audio/fetch_cc0_audio.py "$@"
node scripts/audio/build_cue_sheet.mjs
python3 -I scripts/audio/render_mixes.py
python3 -I scripts/audio/render_beds.py
echo "Check with: node scripts/audio/check_audio.mjs"
