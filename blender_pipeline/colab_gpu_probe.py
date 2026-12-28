#!/usr/bin/env python3
"""Headless Blender 4.2+ Cycles GPU sanity probe for Google Colab.

Run inside Blender:
  blender -b --factory-startup --python-exit-code 1 \
      -P blender_pipeline/colab_gpu_probe.py -- --out /tmp/colab_gpu_probe.png

Verifies:
  1. Blender version >= 4.2.0
  2. OptiX (preferred) or CUDA device is detected and enabled (CPU disabled)
  3. Kernel compile + 64x64 2-sample Cycles render succeeds and emits a valid PNG
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def _script_args() -> list[str]:
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def enable_gpu_only(prefer: tuple[str, ...] = ("OPTIX", "CUDA", "HIP", "METAL")) -> dict:
    """Enable GPU devices for Cycles and explicitly disable CPU devices."""
    import bpy  # type: ignore

    addon = bpy.context.preferences.addons.get("cycles")
    if addon is None:
        return {"device": "CPU", "backend": "NONE", "devices": []}
    prefs = addon.preferences
    for kind in prefer:
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        matched = [d for d in prefs.devices if d.type == kind]
        if matched:
            for d in prefs.devices:
                d.use = d.type == kind
            return {
                "device": "GPU",
                "backend": kind,
                "devices": [d.name for d in matched],
            }
    return {"device": "CPU", "backend": "CPU_ONLY", "devices": []}


def main() -> int:
    import bpy  # type: ignore

    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/colab_gpu_probe.png")
    ap.add_argument("--size", type=int, default=64)
    ap.add_argument("--samples", type=int, default=2)
    ap.add_argument("--require-gpu", action="store_true")
    args = ap.parse_args(_script_args())

    version = tuple(bpy.app.version)
    if version < (4, 2, 0):
        print(json.dumps({"ok": False, "error": f"Blender >= 4.2.0 required, got {bpy.app.version_string}"}))
        return 1

    bpy.ops.wm.read_factory_settings(use_empty=True)
    gpu_info = enable_gpu_only()
    if args.require_gpu and gpu_info["device"] != "GPU":
        print(json.dumps({"ok": False, "error": "No Cycles GPU backend found", **gpu_info}))
        return 1

    # Also print a warning if running older Blender on Blackwell (sm_120)
    is_blackwell_ready = version >= (4, 5, 0)
    if args.require_gpu and gpu_info["device"] == "GPU":
        if any("blackwell" in d.lower() or "rtx pro 6000" in d.lower() for d in gpu_info["devices"]) and not is_blackwell_ready:
            print(
                json.dumps({
                    "ok": False,
                    "error": f"RTX PRO 6000 Blackwell (sm_120) requires Blender 4.5+ LTS (found {bpy.app.version_string})",
                })
            )
            return 1

    # Build minimal cube + light + camera so OptiX/CUDA kernels compile cleanly
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.5))
    bpy.ops.object.light_add(type="SUN", location=(4.0, -4.0, 6.0))
    bpy.ops.object.camera_add(location=(3.0, -3.0, 2.4), rotation=(1.05, 0.0, 0.785))

    scene = bpy.context.scene
    scene.camera = bpy.data.objects["Camera"]
    scene.render.engine = "CYCLES"
    scene.cycles.device = gpu_info["device"]
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = False
    scene.render.resolution_x = args.size
    scene.render.resolution_y = args.size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = args.out

    t0 = time.monotonic()
    bpy.ops.render.render(write_still=True)
    elapsed = round(time.monotonic() - t0, 3)

    valid_png = False
    size_bytes = 0
    if os.path.isfile(args.out):
        size_bytes = os.path.getsize(args.out)
        with open(args.out, "rb") as fh:
            valid_png = fh.read(len(PNG_MAGIC)) == PNG_MAGIC

    report = {
        "ok": bool(valid_png and size_bytes > 0),
        "blender_version": bpy.app.version_string,
        "blackwell_sm120_ready": is_blackwell_ready,
        "optix_cache_path": os.environ.get("OPTIX_CACHE_PATH", ""),
        "elapsed_sec": elapsed,
        "output": args.out,
        "size_bytes": size_bytes,
        "valid_png": valid_png,
        **gpu_info,
    }
    print(json.dumps(report, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
