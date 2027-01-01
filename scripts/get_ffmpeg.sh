#!/usr/bin/env bash
# Puts ffmpeg and ffprobe on the PATH of a GitHub runner. They come from npm and GitHub: the Ubuntu package server
# was so slow on 1 January 2027 that the same step took longer than five minutes.
set -euo pipefail
ff="${RUNNER_TEMP:?only for GitHub runners}/ff"
mkdir -p "$ff/bin"
for try in 1 2 3; do
  timeout 120 npm install --no-save --no-audit --no-fund --prefix "$ff" ffmpeg-static@5.3.0 @ffprobe-installer/linux-x64@5.2.0 && break
  [ "$try" = 3 ] && { echo "::error::ffmpeg could not be fetched."; exit 1; }
  sleep 10
done
ln -sf "$ff/node_modules/ffmpeg-static/ffmpeg" "$ff/bin/ffmpeg"
ln -sf "$ff/node_modules/@ffprobe-installer/linux-x64/ffprobe" "$ff/bin/ffprobe"
chmod +x "$ff/bin/ffmpeg" "$ff/bin/ffprobe"
"$ff/bin/ffmpeg" -hide_banner -version | head -1
"$ff/bin/ffprobe" -hide_banner -version | head -1
echo "$ff/bin" >> "$GITHUB_PATH"
