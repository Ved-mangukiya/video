#!/usr/bin/env python3
"""Colab driver for the hero vehicles: checks, textures, turntable drafts, GLB export.

    export MK_DRIVE_ROOT=/content/drive/MyDrive/MK_Advisor_3D
    python3 blender_pipeline/vehicles/colab_vehicles_driver.py --vehicle all --mode draft --export-glb
    python3 blender_pipeline/vehicles/colab_vehicles_driver.py --vehicle ambulance --mode hero --locale hi \
        --samples 128 --export-glb --verify-roundtrip --approved

Runs under plain Python 3 and starts Blender as a subprocess, one process at a
time. `hero` needs --approved, because drafts must be looked at before GPU
credits are spent. Every output goes below MK_DRIVE_ROOT. The Drive folder id
is read from DRIVE_FOLDER_ID when set and only echoed back as a reminder; this
script never handles credentials or tokens.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
    __package__ = "blender_pipeline.vehicles"

from . import VEHICLE_MODULES
from .vehicle_config import drive_root, output_dir

# size, samples, minimum free VRAM (MiB), rough seconds per frame on a large GPU used only for the budget check
MODES = {
    "draft": dict(size="960x540", samples=32, vram=4000, sec=20.0, views="0,1,2,4", res="2K"),
    "hero": dict(size="1920x1080", samples=128, vram=12000, sec=90.0, views="0,1,2,3,4,5,6", res="4K"),
}


def find_blender(explicit: str = "") -> str:
    for c in (explicit, os.environ.get("BLENDER_BIN", ""), shutil.which("blender") or "", "/content/blender/blender"):
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    raise SystemExit("Blender not found. Pass --blender /path/to/blender or set BLENDER_BIN (4.2 LTS or newer).")


def blender_version(binary: str) -> str:
    out = subprocess.run([binary, "--version"], capture_output=True, text=True, timeout=120).stdout
    line = next((x for x in out.splitlines() if x.startswith("Blender ")), "")
    parts = line.split()[1].split(".") if line else ["0", "0"]
    if (int(parts[0]), int(parts[1])) < (4, 2):
        raise SystemExit("Blender 4.2 or newer is required, found %r" % line)
    return line


def gpu_status():
    """[(name, total MiB, free MiB)] from nvidia-smi; empty without an NVIDIA GPU."""
    exe = shutil.which("nvidia-smi")
    if not exe:
        return []
    try:
        out = subprocess.run([exe, "--query-gpu=name,memory.total,memory.free", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=30, check=True).stdout
    except (subprocess.SubprocessError, OSError):
        return []
    rows = []
    for line in out.strip().splitlines():
        name, total, free = [x.strip() for x in line.rsplit(",", 2)]
        rows.append((name, int(total), int(free)))
    return rows


class Budget:
    """Stops launching new jobs before the notebook's runtime cap."""

    def __init__(self, minutes: float):
        self.t0, self.cap = time.monotonic(), minutes * 60.0

    def left(self) -> float:
        return self.cap - (time.monotonic() - self.t0)

    def allow(self, seconds: float, what: str) -> bool:
        if seconds > self.left():
            print("[driver] SKIP %s: needs about %.0f s, %.0f s left of the runtime cap" % (what, seconds, max(0.0, self.left())))
            return False
        return True


def run_blender(binary: str, script: str, args, budget: Budget, threads: int, dry: bool) -> int:
    cmd = [binary, "-b", "--factory-startup", "--python-exit-code", "1"]
    if threads:
        cmd += ["-t", str(threads)]
    cmd += ["-P", os.path.join(HERE, script), "--"] + [str(a) for a in args]
    print("[driver] " + " ".join(cmd), flush=True)
    if dry:
        return 0
    try:
        return subprocess.run(cmd, timeout=max(60.0, budget.left())).returncode
    except subprocess.TimeoutExpired:
        print("[driver] stopped at the runtime cap")
        return 124


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--vehicle", default="all", choices=["all"] + list(VEHICLE_MODULES))
    ap.add_argument("--mode", default="draft", choices=sorted(MODES))
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--script", default="devanagari", choices=("devanagari", "gujarati"))
    ap.add_argument("--signage", help="JSON file with primaryText / secondaryText")
    ap.add_argument("--samples", type=int, help="override the mode's sample count")
    ap.add_argument("--size", help="override the mode's resolution, e.g. 1280x720")
    ap.add_argument("--views", help="view indices or names; default depends on the mode")
    ap.add_argument("--texture-res", choices=("1K", "2K", "4K", "8K"))
    ap.add_argument("--skip-textures", action="store_true", help="use the procedural fallbacks")
    ap.add_argument("--skip-render", action="store_true")
    ap.add_argument("--export-glb", action="store_true")
    ap.add_argument("--glb-detail", default="hero", choices=("hero", "web"))
    ap.add_argument("--bake", type=int, default=0, help="atlas size for the GLB (0 = flat factors, 2048 on Colab)")
    ap.add_argument("--verify-roundtrip", action="store_true", help="fail unless every exported GLB re-imports as Verified")
    ap.add_argument("--approved", action="store_true", help="required for --mode hero after the drafts were reviewed")
    ap.add_argument("--allow-cpu", action="store_true", help="render without a GPU (slow; for tests)")
    ap.add_argument("--max-minutes", type=float, default=90.0, help="runtime cap for the whole call")
    ap.add_argument("--date-tag", default="", help="optional YYYY-MM-DD suffix appended to rendered QA PNGs")
    ap.add_argument("--threads", type=int, default=0)
    ap.add_argument("--blender", default="")
    ap.add_argument("--dry-run", action="store_true", help="print the commands only")
    a = ap.parse_args()

    if a.mode == "hero" and not a.approved and not a.skip_render:
        ap.error("--mode hero needs --approved: render and review drafts first")
    mode = MODES[a.mode]
    keys = list(VEHICLE_MODULES) if a.vehicle == "all" else [a.vehicle]
    budget = Budget(a.max_minutes)
    root = drive_root()
    if root.startswith("/content/drive") and not os.path.isdir("/content/drive/MyDrive"):
        raise SystemExit("Google Drive is not mounted. Mount it, or point MK_DRIVE_ROOT at a writable folder.")
    output_dir("qa", "vehicles")
    print("[driver] output root: %s" % root)
    if os.environ.get("DRIVE_FOLDER_ID"):
        print("[driver] DRIVE_FOLDER_ID is set; make sure MK_DRIVE_ROOT is that folder")
    binary = find_blender(a.blender)
    print("[driver] %s" % blender_version(binary))

    gpus = gpu_status()
    for name, total, free in gpus:
        print("[driver] GPU %s: %d MiB free of %d MiB" % (name, free, total))
    use_gpu = bool(gpus) and max(g[2] for g in gpus) >= mode["vram"]
    if not a.skip_render and not use_gpu and not a.allow_cpu:
        raise SystemExit("No GPU with %d MiB free for --mode %s. Use --allow-cpu to render on the CPU." % (mode["vram"], a.mode))

    if not a.skip_textures:
        cmd = [sys.executable, os.path.join(HERE, "ambientcg_cache.py"), "--fetch", "all", "--res", a.texture_res or mode["res"]]
        print("[driver] " + " ".join(cmd), flush=True)
        if not a.dry_run and subprocess.run(cmd).returncode:
            print("[driver] texture fetch incomplete: missing slots fall back to procedural materials")

    common = ["--locale", a.locale, "--script", a.script, "--texture-res", a.texture_res or mode["res"]]
    if a.signage:
        common += ["--signage", os.path.abspath(a.signage)]
    views = a.views or mode["views"]
    samples = a.samples or mode["samples"]
    render_tag = "_%s_%s_%s" % (a.mode, a.locale, a.date_tag) if a.date_tag else "_" + a.mode
    results, failed = [], 0
    for key in keys:
        row = {"vehicle": key, "render": "skipped", "glb": "skipped"}
        need = mode["sec"] * len(views.split(",")) * samples / mode["samples"] + 60
        if not a.skip_render and (a.dry_run or budget.allow(need, "%s renders" % key)):
            args = ["--vehicle", key, "--views", views, "--size", a.size or mode["size"], "--samples", samples, "--tag", render_tag] + common
            if use_gpu:
                args.append("--gpu")
            rc = run_blender(binary, "qa_turntable_cycles.py", args, budget, a.threads, a.dry_run)
            row["render"] = "dry run" if a.dry_run else "ok" if rc == 0 else "failed (%d)" % rc
            failed += rc != 0
        if a.export_glb and (a.dry_run or budget.allow(180 if a.bake == 0 else 900, "%s export" % key)):
            rc = run_blender(binary, "export_vehicle_glb.py", ["--vehicle", key, "--detail", a.glb_detail, "--bake", a.bake] + common, budget,
                             a.threads, a.dry_run)
            path = os.path.join(root, "qa", "vehicles", key, "%s_%s_roundtrip.json" % (key, a.glb_detail))
            row["glb"] = "failed (%d)" % rc if rc else "dry run" if a.dry_run else "Unverified"
            if not a.dry_run and rc == 0 and os.path.isfile(path):
                with open(path, encoding="utf-8") as fh:
                    rep = json.load(fh)
                row.update(glb=rep["status"], file=os.path.basename(rep["glb"]), size_mb=rep["size_mb"], triangles=rep["container"]["triangles"])
            if a.verify_roundtrip and not a.dry_run and row["glb"] != "Verified":
                failed += 1
        results.append(row)
    print("[driver] summary")
    for r in results:
        print("[driver]   " + json.dumps(r, ensure_ascii=False))
    print("[driver] %.1f min used of %.0f" % ((budget.cap - budget.left()) / 60, a.max_minutes))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
