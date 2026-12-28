#!/usr/bin/env python3
"""Checkpointed, atomic per-frame Blender Cycles runner for Google Colab.

Prevents wasted Colab credits and corrupt partial files on disconnect:
  1. Checks if `frame_%04d.<ext>` already exists in Drive checkpoint dir with
     valid size and PNG/EXR magic header -> skips instantly if valid.
  2. Renders atomically into local SSD (`/content/colab_render_tmp/...`), verifies
     header + min size, then moves to Google Drive.
  3. Tracks elapsed wall-clock time and enforces `--max-minutes` / `--max-frames`
     so a session stops cleanly between frames and prints the resume command.
  4. Refuses to write checkpoints inside the git repository.

Example:
  python3 blender_pipeline/colab_render_runner.py \
      --blend /content/drive/MyDrive/MK_Advisor_3D/assets/hospital/hospital_set_hi.blend \
      --checkpoint-dir /content/drive/MyDrive/MK_Advisor_3D/renders/frames_exr/hosp_hi_portrait \
      --camera CAM_Hosp_Portrait_9x16 \
      --start 1 --end 360 --width 1080 --height 1920 \
      --samples 128 --format OPEN_EXR --gpu --max-minutes 85
"""
from __future__ import annotations

import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from typing import Optional

MAGIC_HEADERS = {
    "PNG": b"\x89PNG\r\n\x1a\n",
    "OPEN_EXR": b"\x76\x2f\x31\x01",
    "OPEN_EXR_MULTILAYER": b"\x76\x2f\x31\x01",
}
EXTENSIONS = {
    "PNG": "png",
    "OPEN_EXR": "exr",
    "OPEN_EXR_MULTILAYER": "exr",
}
MIN_BYTES = {
    "PNG": 1024,
    "OPEN_EXR": 4096,
    "OPEN_EXR_MULTILAYER": 4096,
}


def _repo_root() -> str:
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _inside_repo(path: str) -> bool:
    repo = os.path.realpath(_repo_root())
    target = os.path.realpath(path)
    try:
        return os.path.commonpath([repo, target]) == repo
    except ValueError:
        return False


def find_blender(explicit: str = "") -> str:
    for candidate in (
        explicit,
        os.environ.get("BLENDER_BIN", ""),
        shutil.which("blender") or "",
        "/usr/local/bin/blender",
        "/opt/blender/blender",
        "/content/blender/blender",
    ):
        if candidate and os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    raise SystemExit("Blender binary not found. Pass --blender or set BLENDER_BIN.")


def is_valid_frame(path: str, fmt: str) -> bool:
    if not os.path.isfile(path):
        return False
    if os.path.getsize(path) < MIN_BYTES[fmt]:
        return False
    magic = MAGIC_HEADERS[fmt]
    try:
        with open(path, "rb") as fh:
            return fh.read(len(magic)) == magic
    except OSError:
        return False


def _write_state(checkpoint_dir: str, state: dict) -> None:
    path = os.path.join(checkpoint_dir, "checkpoint_state.json")
    tmp = path + ".part"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=2, sort_keys=True)
    os.replace(tmp, path)


def _gpu_inline_snippet() -> str:
    return (
        "import bpy\n"
        "p = bpy.context.preferences.addons['cycles'].preferences\n"
        "found = False\n"
        "for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL'):\n"
        "    try:\n"
        "        p.compute_device_type = kind\n"
        "    except TypeError:\n"
        "        continue\n"
        "    p.get_devices()\n"
        "    m = [d for d in p.devices if d.type == kind]\n"
        "    if m:\n"
        "        for d in p.devices:\n"
        "            d.use = (d.type == kind)\n"
        "        print('[runner] GPU backend:', kind, [d.name for d in m])\n"
        "        found = True\n"
        "        break\n"
        "if not found:\n"
        "    raise SystemExit('No Cycles GPU device available')\n"
    )


def _render_frame_expr(
    frame: int,
    tmp_path: str,
    fmt: str,
    width: int,
    height: int,
    samples: int,
    adaptive_threshold: float,
    camera: Optional[str],
    use_gpu: bool,
    exposure: Optional[float],
    denoiser: str,
) -> str:
    lines = ["import bpy"]
    if use_gpu:
        lines.append(_gpu_inline_snippet())
    lines += [
        "s = bpy.context.scene",
        "s.render.engine = 'CYCLES'",
        f"s.cycles.device = {'GPU' if use_gpu else 'CPU'!r}",
        f"s.cycles.samples = {int(samples)}",
        "s.cycles.use_adaptive_sampling = True",
        f"s.cycles.adaptive_threshold = {float(adaptive_threshold)}",
        "s.render.use_persistent_data = True",
        f"s.render.resolution_x = {int(width)}",
        f"s.render.resolution_y = {int(height)}",
        "s.render.resolution_percentage = 100",
        f"s.render.image_settings.file_format = {fmt!r}",
        f"s.render.filepath = {tmp_path!r}",
        f"s.frame_set({int(frame)})",
    ]
    if fmt == "PNG":
        lines.append("s.render.image_settings.color_mode = 'RGB'")
    elif fmt == "OPEN_EXR":
        lines += [
            "s.render.image_settings.color_depth = '16'",
            "s.render.image_settings.exr_codec = 'ZIP'",
        ]
    if denoiser != "NONE":
        lines += [
            "s.cycles.use_denoising = True",
            f"try:",
            f"    s.cycles.denoiser = {denoiser!r}",
            "except TypeError:",
            "    s.cycles.denoiser = 'OPENIMAGEDENOISE'",
            "s.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'",
        ]
    else:
        lines.append("s.cycles.use_denoising = False")
    if camera:
        lines += [
            f"if {camera!r} not in bpy.data.objects:",
            f"    raise SystemExit('Camera not found: ' + {camera!r})",
            f"s.camera = bpy.data.objects[{camera!r}]",
        ]
    if exposure is not None:
        lines.append(f"s.view_settings.exposure = {float(exposure)}")
    lines.append("bpy.ops.render.render(write_still=True)")
    return "\n".join(lines)


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--blend", required=True, help="Path to source .blend file")
    ap.add_argument("--checkpoint-dir", required=True, help="Drive folder for checkpointed frames")
    ap.add_argument("--camera", default="", help="Optional Blender camera object name")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, required=True)
    ap.add_argument("--step", type=int, default=1)
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--adaptive-threshold", type=float, default=0.02)
    ap.add_argument("--format", default="PNG", choices=sorted(MAGIC_HEADERS))
    ap.add_argument("--denoiser", default="OPENIMAGEDENOISE", choices=("OPTIX", "OPENIMAGEDENOISE", "NONE"))
    ap.add_argument("--exposure", type=float, default=None)
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--max-minutes", type=float, default=85.0)
    ap.add_argument("--max-frames", type=int, default=0, help="0 = no per-session frame cap")
    ap.add_argument("--staging-dir", default="", help="Local SSD temp dir (defaults to /content/colab_render_tmp or tempdir)")
    ap.add_argument("--blender", default="")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)

    if args.end < args.start or args.step < 1:
        ap.error("Invalid frame range: start<=end and step>=1 required")
    if _inside_repo(args.checkpoint_dir):
        raise SystemExit(f"Refusing to write rendered frames inside the git repository: {args.checkpoint_dir}")
    if not args.dry_run and not os.path.isfile(args.blend):
        raise SystemExit(f".blend file not found: {args.blend}")

    os.makedirs(args.checkpoint_dir, exist_ok=True)
    ext = EXTENSIONS[args.format]
    frames = list(range(args.start, args.end + 1, args.step))
    if not args.dry_run:
        blender_bin = find_blender(args.blender)
    else:
        blender_bin = args.blender or shutil.which("blender") or "/usr/local/bin/blender"

    staging_root = args.staging_dir or ("/content/colab_render_tmp" if os.path.isdir("/content") else tempfile.gettempdir())
    os.makedirs(staging_root, exist_ok=True)

    t0 = time.monotonic()
    cap_sec = args.max_minutes * 60.0
    rendered = skipped = failed = 0
    frame_times: list[float] = []
    stopped_early = False

    print(f"[runner] blend={args.blend}")
    print(f"[runner] checkpoint_dir={args.checkpoint_dir}")
    print(f"[runner] frames={len(frames)} ({args.start}..{args.end} step {args.step}), {args.width}x{args.height}, {args.samples} spp, {args.format}")

    for frame in frames:
        dest = os.path.join(args.checkpoint_dir, f"frame_{frame:04d}.{ext}")
        if is_valid_frame(dest, args.format):
            skipped += 1
            print(f"[SKIP CACHED] frame {frame:04d} ({os.path.getsize(dest)} bytes)")
            continue

        elapsed = time.monotonic() - t0
        if elapsed >= cap_sec:
            print(f"[runner] stopping at --max-minutes={args.max_minutes:.1f} cap")
            stopped_early = True
            break
        if args.max_frames and rendered >= args.max_frames:
            print(f"[runner] stopping at --max-frames={args.max_frames} cap")
            stopped_early = True
            break

        tmp_out = os.path.join(staging_root, f"tmp_frame_{frame:04d}.{ext}")
        expr = _render_frame_expr(
            frame=frame,
            tmp_path=tmp_out,
            fmt=args.format,
            width=args.width,
            height=args.height,
            samples=args.samples,
            adaptive_threshold=args.adaptive_threshold,
            camera=args.camera or None,
            use_gpu=args.gpu,
            exposure=args.exposure,
            denoiser=args.denoiser,
        )
        cmd = [blender_bin, "-b", args.blend, "--python-exit-code", "1", "--python-expr", expr]
        if args.dry_run:
            print(f"[DRY RUN] frame {frame:04d} -> {dest}")
            if rendered == 0:
                print(f"[DRY RUN] cmd[0..4]={shlex.join(cmd[:5])} --python-expr <{len(expr)} chars>")
            rendered += 1
            continue

        f_t0 = time.monotonic()
        if os.path.exists(tmp_out):
            os.remove(tmp_out)
        rc = subprocess.run(cmd, check=False).returncode
        f_dt = time.monotonic() - f_t0
        if rc != 0 or not is_valid_frame(tmp_out, args.format):
            failed += 1
            print(f"[FAILED] frame {frame:04d} (rc={rc}, dt={f_dt:.1f}s)")
            if os.path.exists(tmp_out):
                os.remove(tmp_out)
            continue

        shutil.move(tmp_out, dest)
        rendered += 1
        frame_times.append(f_dt)
        avg = sum(frame_times) / len(frame_times)
        remaining = len(frames) - (skipped + rendered + failed)
        eta_min = (remaining * avg) / 60.0
        print(f"[OK] frame {frame:04d} ({f_dt:.1f}s, avg {avg:.1f}s/f, remaining {remaining}, ETA {eta_min:.1f} min) -> {dest}")

        if rendered % 10 == 0 or remaining == 0:
            _write_state(
                args.checkpoint_dir,
                {
                    "blend": args.blend,
                    "format": args.format,
                    "width": args.width,
                    "height": args.height,
                    "samples": args.samples,
                    "total_requested": len(frames),
                    "skipped_cached": skipped,
                    "rendered_this_session": rendered,
                    "failed": failed,
                    "avg_sec_per_frame": round(avg, 2),
                    "eta_minutes": round(eta_min, 2),
                    "elapsed_minutes": round((time.monotonic() - t0) / 60.0, 2),
                    "stopped_early": stopped_early,
                },
            )

    state = {
        "blend": args.blend,
        "format": args.format,
        "width": args.width,
        "height": args.height,
        "samples": args.samples,
        "total_requested": len(frames),
        "skipped_cached": skipped,
        "rendered_this_session": rendered,
        "failed": failed,
        "avg_sec_per_frame": round(sum(frame_times) / len(frame_times), 2) if frame_times else None,
        "elapsed_minutes": round((time.monotonic() - t0) / 60.0, 2),
        "stopped_early": stopped_early,
        "dry_run": args.dry_run,
    }
    if not args.dry_run:
        _write_state(args.checkpoint_dir, state)
    print("[runner] summary:", json.dumps(state, indent=2))
    if stopped_early:
        print("[runner] Re-run the exact same command to resume — cached valid frames will be skipped.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
