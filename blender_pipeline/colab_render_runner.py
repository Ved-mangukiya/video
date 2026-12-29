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
  5. Keeps one Blender process for all frames of a session, so persistent data
     (BVH, textures, kernels) is loaded once and not once per frame.
  6. Three gates, in this order, with `--gate`:
       draft-preview  half size, at most 32 samples, 4 bounces -> draft MP4 + time estimate
       qa-strip       first, hero and last frame at production quality, side by side
       full-cycles    needs `--approved` and a strip made from the same .blend and settings
     Without `--gate` it renders the range as given, as before.
  Credits are only estimated from `--credits-per-hour`, the rate that you read in
  the Colab resource panel. `--max-credits` then stops the session between frames.

Example:
  python3 blender_pipeline/colab_render_runner.py \
      --blend /content/drive/MyDrive/MK_Advisor_3D/assets/hospital/hospital_set_hi.blend \
      --checkpoint-dir /content/drive/MyDrive/MK_Advisor_3D/renders/frames_exr/hosp_hi_portrait \
      --camera CAM_Hosp_Portrait_9x16 \
      --start 0 --end 359 --width 1080 --height 1920 \
      --samples 128 --format OPEN_EXR --gpu --max-minutes 85
"""
from __future__ import annotations

import argparse
import hashlib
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


CHILD = r'''
import bpy, json, os, sys, time
job = json.loads(os.environ["MK_RENDER_JOB"])
s = bpy.context.scene
if job["gpu"]:
    p = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL"):
        try:
            p.compute_device_type = kind
        except TypeError:
            continue
        p.get_devices()
        found = [d for d in p.devices if d.type == kind]
        if found:
            for d in p.devices:
                d.use = d.type == kind
            print("[runner] GPU backend:", kind, [d.name for d in found])
            break
    else:
        raise SystemExit("No Cycles GPU device available")
s.render.engine = "CYCLES"
c, r = s.cycles, s.render
c.device = "GPU" if job["gpu"] else "CPU"
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = job["samples"], True, job["threshold"]
if job["bounces"]:
    c.max_bounces = job["bounces"]
r.use_persistent_data = True
r.resolution_x, r.resolution_y, r.resolution_percentage = job["width"], job["height"], 100
f = r.image_settings
f.file_format = job["format"]
if job["format"] == "PNG":
    f.color_mode = "RGB"
else:
    f.color_depth, f.exr_codec = "16", "ZIP"
c.use_denoising = job["denoiser"] != "NONE"
if c.use_denoising:
    try:
        c.denoiser = job["denoiser"]
    except TypeError:
        c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
if job["camera"]:
    if job["camera"] not in bpy.data.objects:
        raise SystemExit("Camera not found: " + job["camera"])
    s.camera = bpy.data.objects[job["camera"]]
if job["exposure"] is not None:
    s.view_settings.exposure = job["exposure"]
for n, path in job["frames"]:
    if time.time() >= job["deadline"]:
        print("[runner] time limit reached between frames")
        break
    t = time.time()
    s.frame_set(n)
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    print("[frame-ready] %d %.3f" % (n, time.time() - t), flush=True)
'''
GATES = ("draft-preview", "qa-strip", "full-cycles")
FINGERPRINT = ("camera", "width", "height", "samples", "format")


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def _drive_root(args) -> str:
    root = os.environ.get("MK_DRIVE_ROOT", "")
    if not root:
        raise SystemExit("--gate needs MK_DRIVE_ROOT: previews and strips go to its renders/ folder.")
    if _inside_repo(root):
        raise SystemExit(f"MK_DRIVE_ROOT is inside the git repository: {root}")
    return root


def _ffmpeg(cmd: list[str]) -> bool:
    """Run ffmpeg if it is there; frames stay usable without it."""
    exe = shutil.which("ffmpeg")
    if not exe:
        print("[runner] ffmpeg not found: no preview file made, the frames are complete.")
        return False
    subprocess.run([exe, "-y", "-loglevel", "error", *cmd], check=True)
    return True


def credits(seconds: float, rate: float) -> str:
    return f"about {seconds / 3600 * rate:.2f} credits" if rate else "credits unknown (give --credits-per-hour from the Colab resource panel)"


def _finish_draft(args, frames: list[int], root: str, avg: Optional[float]) -> None:
    ready = [os.path.join(args.checkpoint_dir, f"frame_{f:04d}.png") for f in frames]
    ready = [p for p in ready if is_valid_frame(p, "PNG")]
    out = os.path.join(root, "renders", "draft_previews", f"{args.run_id}_draft_preview.mp4")
    with tempfile.TemporaryDirectory() as tmp:       # a stepped range has gaps; ffmpeg wants none
        for i, p in enumerate(ready):
            os.symlink(os.path.abspath(p), os.path.join(tmp, f"f_{i:05d}.png"))
        part = os.path.join(tmp, "draft.mp4")
        if ready and _ffmpeg(["-framerate", f"{args.fps / args.step:g}", "-i", os.path.join(tmp, "f_%05d.png"), "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", part]):
            shutil.move(part, out)
            print(f"[draft] {out} ({len(ready)} frames)")
    if avg:
        full = args.full
        scale = full["width"] * full["height"] * full["samples"] / (args.width * args.height * args.samples)
        count = args.end - args.start + 1
        sec = avg * scale * count
        print(f"[draft] {avg:.2f} s per draft frame. All {count} frames at {full['width']}x{full['height']}, {full['samples']} samples: "
              f"at most about {sec / 60:.0f} min, {credits(sec, args.credits_per_hour)}. This scales by pixels and samples; adaptive sampling usually needs less.")


def _finish_strip(args, frames: list[int], root: str, blend_sha: str) -> None:
    pics = [os.path.join(args.checkpoint_dir, f"frame_{f:04d}.{EXTENSIONS[args.format]}") for f in frames]
    if not all(is_valid_frame(p, args.format) for p in pics):
        print("[strip] not complete yet; run the same command again.")
        return
    sheet = os.path.join(root, "renders", "qa_sheets", f"{args.run_id}_3frame_qa.png")
    inputs = [x for p in pics for x in ("-i", p)]
    if _ffmpeg([*inputs, "-filter_complex", f"hstack=inputs={len(pics)}", "-frames:v", "1", sheet]):
        print(f"[strip] {sheet}")
    record = {"blend_sha256": blend_sha, "frames": frames, "sheet": sheet, **{k: getattr(args, k) for k in FINGERPRINT}}
    _write_json(_strip_record(args, root), record)
    print("[strip] Disconnect the runtime, look at the sheet, then use --gate full-cycles --approved.")


def _strip_record(args, root: str) -> str:
    return os.path.join(root, "renders", "qa_sheets", f"{args.run_id}_3frame_qa.json")


def _write_json(path: str, data: dict) -> None:
    with open(path + ".part", "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, sort_keys=True)
    os.replace(path + ".part", path)


def _need_strip(args, root: str, blend_sha: str) -> None:
    if not args.approved:
        raise SystemExit("full-cycles needs --approved: look at the three-frame strip first.")
    path = _strip_record(args, root)
    if not os.path.isfile(path):
        raise SystemExit(f"No strip for this run id. Run --gate qa-strip first ({path}).")
    with open(path, encoding="utf-8") as fh:
        rec = json.load(fh)
    changed = [k for k in FINGERPRINT if rec.get(k) != getattr(args, k)]
    if rec.get("blend_sha256") != blend_sha:
        changed.append("blend")
    if changed:
        raise SystemExit(f"The approved strip was made with other settings ({', '.join(changed)}). Run --gate qa-strip again.")


def _strip_key(args, blend_sha: str) -> str:
    """Names the folder of the strip frames, so pictures of an older scene never pass as this one's strip."""
    return hashlib.sha256("|".join([blend_sha, *(str(getattr(args, k)) for k in FINGERPRINT)]).encode()).hexdigest()[:8]


def _same_settings(args, blend_sha: str) -> None:
    """Frames of two looks, or of two versions of the scene, must not end up in one sequence."""
    path = os.path.join(args.checkpoint_dir, "checkpoint_state.json")
    if not os.path.isfile(path):
        return
    try:
        with open(path, encoding="utf-8") as fh:
            old = json.load(fh)
    except ValueError:
        return
    changed = [k for k in FINGERPRINT if k in old and old[k] != getattr(args, k)]
    if blend_sha and old.get("blend_sha256") not in (None, blend_sha):
        changed.append("blend")
    if changed and not args.mix_settings:
        raise SystemExit(f"{args.checkpoint_dir} holds frames with another {', '.join(changed)}. Move that folder away, use a new one, or --mix-settings.")


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--blend", required=True, help="Path to source .blend file")
    ap.add_argument("--gate", choices=GATES, help="see above; needs MK_DRIVE_ROOT")
    ap.add_argument("--approved", action="store_true", help="the person has looked at the strip and accepts it")
    ap.add_argument("--run-id", default="", help="name of this shot, e.g. hospital_hi_portrait; default from the .blend and camera")
    ap.add_argument("--checkpoint-dir", default="", help="Drive folder for checkpointed frames; a gate has its own default")
    ap.add_argument("--camera", default="", help="Optional Blender camera object name")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, required=True)
    ap.add_argument("--step", type=int, default=1)
    ap.add_argument("--hero-frame", type=int, help="middle picture of the strip; default is the middle frame")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--adaptive-threshold", type=float, default=0.02)
    ap.add_argument("--max-bounces", type=int, default=0, help="0 = as saved in the .blend")
    ap.add_argument("--format", default="PNG", choices=sorted(MAGIC_HEADERS))
    ap.add_argument("--denoiser", default="OPENIMAGEDENOISE", choices=("OPTIX", "OPENIMAGEDENOISE", "NONE"))
    ap.add_argument("--exposure", type=float, default=None)
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--max-minutes", type=float, default=85.0)
    ap.add_argument("--max-frames", type=int, default=0, help="0 = no per-session frame cap")
    ap.add_argument("--credits-per-hour", type=float, default=0.0, help="rate shown by Colab for this GPU; never guessed here")
    ap.add_argument("--max-credits", type=float, default=0.0, help="stop when this session has used about so many credits")
    ap.add_argument("--mix-settings", action="store_true", help="allow frames with other settings in the same folder")
    ap.add_argument("--staging-dir", default="", help="Local SSD temp dir (defaults to /content/colab_render_tmp or tempdir)")
    ap.add_argument("--blender", default="")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)

    if args.end < args.start or args.step < 1:
        ap.error("Invalid frame range: start<=end and step>=1 required")
    if args.max_credits and not args.credits_per_hour:
        ap.error("--max-credits needs --credits-per-hour")
    if not args.gate and not args.checkpoint_dir:
        ap.error("--checkpoint-dir is required without --gate")
    if not args.dry_run and not os.path.isfile(args.blend):
        raise SystemExit(f".blend file not found: {args.blend}")

    args.run_id = args.run_id or "_".join(filter(None, (os.path.splitext(os.path.basename(args.blend))[0], args.camera)))
    args.full = {"width": args.width, "height": args.height, "samples": args.samples}
    root = blend_sha = ""
    frames = list(range(args.start, args.end + 1, args.step))
    if args.gate:
        root = _drive_root(args)
        for sub in ("draft_previews", "qa_sheets"):
            os.makedirs(os.path.join(root, "renders", sub), exist_ok=True)
        folder = {"draft-preview": "draft_previews", "qa-strip": "qa_sheets"}.get(args.gate, "frames_png" if args.format == "PNG" else "frames_exr")
        blend_sha = sha256_file(args.blend) if os.path.isfile(args.blend) else ""
        tail = {"draft-preview": "_draft", "qa-strip": "_strip_" + _strip_key(args, blend_sha)}.get(args.gate, "")
        args.checkpoint_dir = args.checkpoint_dir or os.path.join(root, "renders", folder, args.run_id + tail)
        if args.gate == "draft-preview":
            args.width, args.height = args.width // 4 * 2, args.height // 4 * 2
            args.samples, args.adaptive_threshold, args.max_bounces, args.format = min(args.samples, 32), 0.05, 4, "PNG"
        elif args.gate == "qa-strip":
            hero = (args.start + args.end) // 2 if args.hero_frame is None else args.hero_frame
            frames = sorted({args.start, hero, args.end})
        elif not args.dry_run:
            _need_strip(args, root, blend_sha)
    if _inside_repo(args.checkpoint_dir):
        raise SystemExit(f"Refusing to write rendered frames inside the git repository: {args.checkpoint_dir}")
    if args.gate == "full-cycles" or not args.gate:
        _same_settings(args, blend_sha)

    os.makedirs(args.checkpoint_dir, exist_ok=True)
    ext = EXTENSIONS[args.format]
    blender_bin = find_blender(args.blender) if not args.dry_run else args.blender or shutil.which("blender") or "/usr/local/bin/blender"
    staging_root = args.staging_dir or ("/content/colab_render_tmp" if os.path.isdir("/content") else tempfile.gettempdir())
    os.makedirs(staging_root, exist_ok=True)
    staging = tempfile.mkdtemp(prefix="frames_", dir=staging_root)

    t0 = time.monotonic()
    cap_sec = args.max_minutes * 60.0
    if args.max_credits:
        cap_sec = min(cap_sec, args.max_credits / args.credits_per_hour * 3600.0)
    place = lambda f: os.path.join(args.checkpoint_dir, f"frame_{f:04d}.{ext}")
    cached = [f for f in frames if is_valid_frame(place(f), args.format)]
    todo = [f for f in frames if f not in set(cached)]
    stopped_early = bool(args.max_frames and len(todo) > args.max_frames)
    session = todo[:args.max_frames] if stopped_early else todo

    print(f"[runner] blend={args.blend}  gate={args.gate or 'none'}")
    print(f"[runner] checkpoint_dir={args.checkpoint_dir}")
    print(f"[runner] frames={len(frames)} ({frames[0]}..{frames[-1]}), {args.width}x{args.height}, {args.samples} spp, {args.format}")
    print(f"[runner] [SKIP CACHED] {len(cached)} valid frame(s); {len(session)} to render now; limit {cap_sec / 60:.1f} min, {credits(cap_sec, args.credits_per_hour)}")

    times: list[float] = []
    failed: list[int] = []

    def state(final: bool) -> dict:
        avg = sum(times) / len(times) if times else None
        left = len(todo) - len(times)
        used = time.monotonic() - t0
        return {
            "blend": args.blend, "blend_sha256": blend_sha or None, "gate": args.gate, "run_id": args.run_id, **{k: getattr(args, k) for k in FINGERPRINT},
            "total_requested": len(frames), "skipped_cached": len(cached), "rendered_this_session": len(times),
            "remaining": left, "failed": failed, "avg_sec_per_frame": round(avg, 2) if avg else None, "eta_minutes": round(left * avg / 60, 2) if avg else None,
            "elapsed_minutes": round(used / 60, 2), "estimated_credits": round(used / 3600 * args.credits_per_hour, 3) if args.credits_per_hour else None,
            "finished": left == 0, "session_ended": final,
        }

    rc = 0
    if session and args.dry_run:
        print(f"[DRY RUN] would render {len(session)} frame(s): {session[:8]}{'...' if len(session) > 8 else ''}")
    elif session:
        job = {
            "gpu": args.gpu, "samples": args.samples, "threshold": args.adaptive_threshold, "bounces": args.max_bounces, "width": args.width, "height": args.height,
            "format": args.format, "denoiser": args.denoiser, "camera": args.camera, "exposure": args.exposure, "deadline": time.time() + cap_sec,
            "frames": [[f, os.path.join(staging, f"tmp_frame_{f:04d}.{ext}")] for f in session],
        }
        _write_state(args.checkpoint_dir, state(False))      # first, so a lost session still says which scene its frames show
        cmd = [blender_bin, "-b", args.blend, "--python-exit-code", "1", "--python-expr", CHILD]
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace", env={**os.environ, "MK_RENDER_JOB": json.dumps(job)})
        tail: list[str] = []
        try:
            for line in proc.stdout:
                tail = (tail + [line])[-25:]
                if line.startswith("[runner]"):
                    print(line.rstrip())
                if not line.startswith("[frame-ready]"):
                    continue
                _tag, num, sec = line.split()
                tmp = os.path.join(staging, f"tmp_frame_{int(num):04d}.{ext}")
                if not is_valid_frame(tmp, args.format):
                    print(f"[FAILED] frame {int(num):04d}: the file is not a valid {args.format}")
                    failed.append(int(num))
                    continue
                # Drive is another file system: copy under a name nobody reads, then rename
                shutil.copyfile(tmp, place(int(num)) + ".part")
                os.replace(place(int(num)) + ".part", place(int(num)))
                os.remove(tmp)
                times.append(float(sec))
                now = state(False)
                print(f"[OK] frame {int(num):04d} ({float(sec):.1f}s, avg {now['avg_sec_per_frame']:.1f}s/f, remaining {now['remaining']}, ETA {now['eta_minutes']:.1f} min) -> {place(int(num))}", flush=True)
                if len(times) % 10 == 0:
                    _write_state(args.checkpoint_dir, state(False))
            rc = proc.wait()
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait()
        if rc:
            print("".join(tail))
    shutil.rmtree(staging, ignore_errors=True)
    summary = state(True)
    if not args.dry_run:
        _write_state(args.checkpoint_dir, summary)
    print("[runner] summary:", json.dumps(summary, indent=2))
    if summary["remaining"] and not args.dry_run:
        print("[runner] Not finished. Run the same command again to resume; valid frames are skipped:")
        print("  " + shlex.join([sys.executable, os.path.abspath(__file__), *(argv if argv is not None else sys.argv[1:])]))
    if not args.dry_run and args.gate == "draft-preview":
        _finish_draft(args, frames, root, summary["avg_sec_per_frame"])
    elif not args.dry_run and args.gate == "qa-strip":
        _finish_strip(args, frames, root, blend_sha)
    return 1 if rc or failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
