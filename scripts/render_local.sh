#!/usr/bin/env bash
# Renders part of a composition to MP4 with its sound, on machines where Remotion's own encoder does not start
# (it needs macOS 15). Frames come from Remotion, the file from the installed ffmpeg.
#   bash scripts/render_local.sh <composition> <first-last frame> [scale] [hi|gu|en] [sound mix, e.g. street]
# One mix fits one scene. A whole Master film puts its sound together itself: render it with scripts/render_chunk.mjs.
set -euo pipefail
cd "$(dirname "$0")/.."
comp=$1 range=$2 scale=${3:-0.5} locale=${4:-hi} mix=${5:-}
first=${range%-*}; name="${comp}_${locale}_${range}"; frames="renders/frames/$name"; out="renders/$name.mp4"
[[ "$comp" =~ ^[A-Za-z0-9-]+$ && "$range" =~ ^[0-9]+-[0-9]+$ && "$locale" =~ ^(hi|gu|en)$ ]] || { echo "Check the arguments: composition, 0-59, 0.5, hi, gu or en"; exit 2; }
python3 -I scripts/textures/fetch_cc0.py --check || echo "Without these the scene shows made-up surfaces and vehicles. Run: python3 -I scripts/textures/fetch_cc0.py"
[ -n "$mix" ] || echo "No sound mix was named: this film will be silent."
mkdir -p "$frames"; rm -f "$frames"/element-*.jpeg
npx remotion render "${ENTRY:-src/index.ts}" "$comp" "$frames" --sequence --image-format=jpeg --jpeg-quality=95 --frames="$range" --scale="$scale" \
  --concurrency="${JOBS:-2}" --gl=swangle --timeout=400000 --props="{\"locale\":\"$locale\"}" --muted
sound=(); map=()
if [ -n "$mix" ]; then
  [ -f "public/audio/$mix.m4a" ] || { echo "No public/audio/$mix.m4a. Run: bash scripts/audio/build_all.sh"; exit 2; }
  sound=(-ss "$(awk "BEGIN{print $first/30}")" -i "public/audio/$mix.m4a"); map=(-map 0:v -map 1:a -c:a aac -b:a 256k -af apad -shortest)   # a mix that ends early is filled with silence, it never cuts the film
fi
cat $(ls "$frames"/element-*.jpeg | sort -t- -k3 -V) | ffmpeg -v error -y -f image2pipe -framerate 30 -c:v mjpeg -i - ${sound[@]+"${sound[@]}"} ${map[@]+"${map[@]}"} \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709" \
  -c:v libx264 -crf 18 -movflags +faststart "$out"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of compact "$out"; echo "$out"
