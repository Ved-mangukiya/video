#!/usr/bin/env python3
"""Assemble checkpointed PNG/EXR frames + optional SFX WAV into a Drive-only master MP4.

Safety guarantees:
  - Refuses to write inside the git repository (all heavy MP4s go to Google Drive).
  - Verifies contiguous frame numbering (`frame_%04d.<ext>`) with zero missing gaps.
  - Encodes H.264 High Profile (`yuv420p`, `bt709`, CFR, `-movflags +faststart`).
  - Current phase: muxes SFX/ambience only (no voiceover required).
  - Writes `ffprobe` JSON and `SHA256SUMS.txt` next to the output MP4.

Example:
  python3 scripts/assemble_drive_master.py \
      --frames-dir /content/drive/MyDrive/MK_Advisor_3D/renders/frames_png/hosp_hi_portrait \
      --out /content/drive/MyDrive/MK_Advisor_3D/renders/masters_mp4/hospital_hi_portrait.mp4 \
      --fps 30 --crf 17 --audio /content/drive/MyDrive/MK_Advisor_3D/audio_masters/sfx_stereo/stage01_stereo.wav
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from typing import Optional

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
FRAME_RE = re.compile(r"^frame_(\d+)\.(png|exr)$", re.IGNORECASE)


def _repo_root() -> str:
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _inside_repo(path: str) -> bool:
    repo = os.path.realpath(_repo_root())
    target = os.path.realpath(path)
    try:
        return os.path.commonpath([repo, target]) == repo
    except ValueError:
        return False


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def discover_frames(frames_dir: str) -> tuple[str, int, int, int]:
    """Return (ext, start_num, end_num, count); raise on missing frames or mixed formats."""
    if not os.path.isdir(frames_dir):
        raise SystemExit(f"Frames directory not found: {frames_dir}")
    nums: list[int] = []
    exts: set[str] = set()
    for name in os.listdir(frames_dir):
        m = FRAME_RE.match(name)
        if not m:
            continue
        nums.append(int(m.group(1)))
        exts.add(m.group(2).lower())
    if not nums:
        raise SystemExit(f"No frame_XXXX.(png|exr) files found in {frames_dir}")
    if len(exts) > 1:
        raise SystemExit(f"Mixed frame formats found in {frames_dir}: {sorted(exts)}")
    nums.sort()
    start, end = nums[0], nums[-1]
    expected = end - start + 1
    if len(nums) != expected:
        missing = sorted(set(range(start, end + 1)) - set(nums))
        preview = ", ".join(f"{n:04d}" for n in missing[:10])
        raise SystemExit(f"Missing {len(missing)} frame(s) in sequence ({preview}...)")
    return next(iter(exts)), start, end, len(nums)


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--frames-dir", required=True)
    ap.add_argument("--out", required=True, help="Output MP4 path on Google Drive (never in repo)")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--crf", type=int, default=17, help="16-18 cinema master (~500-600 MB per 4 min at 1080p)")
    ap.add_argument("--preset", default="slow", choices=("ultrafast", "veryfast", "fast", "medium", "slow", "slower"))
    ap.add_argument("--audio", default="", help="Optional SFX/ambience WAV or M4A (stereo or 7.1)")
    ap.add_argument("--audio-bitrate", default="320k")
    ap.add_argument("--auto-date", action="store_true", help="Append IST YYYY-MM-DD to output filename if missing")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)

    if args.auto_date:
        stem, ext = os.path.splitext(args.out)
        if not DATE_RE.search(os.path.basename(stem)):
            args.out = f"{stem}_{datetime.datetime.now(IST).strftime('%Y-%m-%d')}{ext or '.mp4'}"

    if _inside_repo(args.out):
        raise SystemExit(f"Refusing to write rendered MP4 inside the git repository: {args.out}")
    if args.audio and not os.path.isfile(args.audio):
        raise SystemExit(f"Audio file not found: {args.audio}")

    ext, start, end, count = discover_frames(args.frames_dir)
    pattern = os.path.join(args.frames_dir, f"frame_%04d.{ext}")
    print(f"[assemble] found {count} contiguous .{ext} frames ({start:04d}..{end:04d}) -> {count / args.fps:.2f}s @ {args.fps} fps")

    ffmpeg = shutil.which("ffmpeg")
    ffprobe = shutil.which("ffprobe")
    if not args.dry_run and not ffmpeg:
        raise SystemExit("ffmpeg not found. Install ffmpeg before assembling master MP4.")

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    cmd = [
        ffmpeg or "ffmpeg",
        "-y",
        "-framerate", str(args.fps),
        "-start_number", str(start),
        "-i", pattern,
    ]
    if args.audio:
        cmd += ["-i", args.audio, "-shortest"]
    cmd += [
        "-c:v", "libx264",
        "-profile:v", "high",
        "-level:v", "4.1",
        "-preset", args.preset,
        "-crf", str(args.crf),
        "-pix_fmt", "yuv420p",
        "-colorspace", "bt709",
        "-color_primaries", "bt709",
        "-color_trc", "bt709",
        "-g", str(args.fps),
        "-keyint_min", str(args.fps),
        "-sc_threshold", "0",
        "-movflags", "+faststart",
    ]
    if args.audio:
        cmd += ["-c:a", "aac", "-b:a", args.audio_bitrate, "-ar", "48000"]
    cmd.append(args.out)

    print("[assemble] " + " ".join(cmd))
    if args.dry_run:
        return 0

    subprocess.run(cmd, check=True)
    size_mb = os.path.getsize(args.out) / 1e6
    digest = sha256_file(args.out)

    sums_path = os.path.join(os.path.dirname(os.path.abspath(args.out)), "SHA256SUMS.txt")
    with open(sums_path, "a", encoding="utf-8") as fh:
        fh.write(f"{digest}  {os.path.basename(args.out)}\n")

    report: dict = {
        "output": args.out,
        "size_mb": round(size_mb, 2),
        "frames": count,
        "fps": args.fps,
        "duration_sec": round(count / args.fps, 3),
        "audio": args.audio or None,
        "sha256": digest,
    }
    if ffprobe:
        probe = subprocess.run(
            [ffprobe, "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", args.out],
            capture_output=True, text=True, check=False,
        )
        if probe.returncode == 0 and probe.stdout.strip():
            report["ffprobe"] = json.loads(probe.stdout)
    probe_path = args.out + ".qa.json"
    with open(probe_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)

    print(f"[assemble] DONE: {args.out} ({size_mb:.2f} MB, sha256={digest[:16]}...)")
    print(f"[assemble] QA report: {probe_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
