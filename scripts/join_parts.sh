#!/usr/bin/env bash
# Joins chunk_00.mp4, chunk_01.mp4, ... into one film without encoding the picture again.
#   bash scripts/join_parts.sh PARTS_DIR OUT.mp4 [SOUND_FILE]
# The sound inside a part is a few milliseconds longer than its picture (AAC blocks). Joined as they are, every part would push
# the picture back a little. So picture and sound are joined separately, each part's sound cut to exactly its picture.
set -euo pipefail
parts="$1"; out="$2"; mix="${3:-}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
sound=yes
for f in $(ls -1 "$parts"/chunk_*.mp4 | sort); do
  n="$(basename "$f" .mp4)"
  ffmpeg -nostdin -v error -y -i "$f" -map 0:v:0 -an -c:v copy "$work/$n.mp4"
  echo "file '$work/$n.mp4'" >> "$work/pictures.txt"
  if [ -z "$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$f")" ]; then sound=no; fi
  if [ -z "$mix" ] && [ "$sound" = yes ]; then
    samples="$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$work/$n.mp4" | awk '{printf "%d", $1 * 48000 + 0.5}')"
    ffmpeg -nostdin -v error -y -i "$f" -map 0:a:0 -ar 48000 -af "apad,atrim=end_sample=$samples" -c:a pcm_s16le "$work/$n.wav"
    echo "file '$work/$n.wav'" >> "$work/sounds.txt"
  fi
done
mkdir -p "$(dirname "$out")"
picture=(-f concat -safe 0 -i "$work/pictures.txt")
if [ -n "$mix" ]; then
  # A mix that is too short is filled with silence, so it never cuts the film.
  ffmpeg -nostdin -v error -y "${picture[@]}" -i "$mix" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 320k -af apad -shortest -movflags +faststart "$out"
elif [ "$sound" = yes ]; then
  ffmpeg -nostdin -v error -y "${picture[@]}" -f concat -safe 0 -i "$work/sounds.txt" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 320k -movflags +faststart "$out"
else
  ffmpeg -nostdin -v error -y "${picture[@]}" -map 0:v:0 -c:v copy -movflags +faststart "$out"
fi
ls -lh "$out"
