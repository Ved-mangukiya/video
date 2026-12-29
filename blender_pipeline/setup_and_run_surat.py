#!/usr/bin/env python3
"""
PROJECT: A LIFE IN MOTION — Master Blender Production Orchestrator

Runs the documented 6-step execution order strictly:
  1. Audit available tools (bpy, mpfb2, rokoko, mediapipe, ffmpeg, local assets).
  2. Import/generate rigged human hero, rigged birds & environment assets (NO primitives).
  3. Apply rig/mocap animation to body, fingers, face & bird wings.
  4. Apply PBR shaders (Layers 1, 2, 3, 6, 7, 8).
  5. Configure golden-hour sun, soft shadows, fog box, camera DOF, motion blur, bloom & AgX.
  6. Render 3-frame test strip (start, middle, end) before launching full sequence render.

Standalone audit mode (runs outside Blender):
  python3 blender_pipeline/setup_and_run_surat.py --audit-only
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
for _p in (HERE, REPO):                         # the sibling modules are plain scripts, not a package
    if _p not in sys.path:
        sys.path.insert(0, _p)


def mpfb_status() -> str:
    """MPFB2 is an extension, so it can only be seen from inside Blender."""
    try:
        import bpy  # type: ignore  # noqa: F401
    except ImportError:
        return "unknown (run this inside Blender)"
    from character_mpfb2_rig import MpfbMissing, enable_mpfb
    try:
        name, version, _ = enable_mpfb()
        return "%s %s" % (name, ".".join(map(str, version)))
    except MpfbMissing as exc:
        return "missing: %s" % exc


def audit_environment() -> dict:
    """Reports exact availability of Blender-grade pipeline tools without guessing."""
    report = {
        "blender_binary": shutil.which("blender"),
        "ffmpeg_binary": shutil.which("ffmpeg"),
        "uvx_binary": shutil.which("uvx"),
        "python_modules": {
            mod: importlib.util.find_spec(mod) is not None
            for mod in ("bpy", "mediapipe", "cv2", "smplx", "torch")
        },
        "mpfb2": mpfb_status(),
        "spatial_audio_manifest_exists": os.path.exists(os.path.join(REPO, "AUDIO", "spatial_manifest.json")),
        "spatial_audio_renderer_exists": os.path.exists(os.path.join(REPO, "scripts", "spatial_audio_71.py")),
    }
    return report


def run_in_blender(
    stage_id: str,
    hero_glb: str | None,
    bird_glb: str | None,
    hand_json: str | None,
    samples: int,
    full_render: bool,
) -> None:
    from blender_pipeline.vehicles.vehicle_config import output_dir   # refuses paths inside the repository
    from cycles_12_layer_pipeline import (
        configure_cinema_camera,
        FPS,
        configure_cycles_12_layer_pipeline,
        create_pbr_wet_road_material,
        render_three_frame_test_strip,
    )
    from character_mpfb2_rig import (
        add_subtle_blink_and_breathing,
        apply_natural_hand_curl_cascade,
        load_or_generate_hero_human,
    )
    from bird_flock_nla import spawn_bird_flock_along_spline
    from hand_mediapipe_retarget import apply_to_blender_rig

    # Step 2: Import/generate non-primitive hero human & bird flock
    hero = load_or_generate_hero_human(stage_id, fallback_glb_path=hero_glb)
    if bird_glb:
        spawn_bird_flock_along_spline(bird_glb, count=6)

    # Step 3: Animate body breathing, blinking, and natural hand/finger motion
    add_subtle_blink_and_breathing(hero)
    if hand_json and hero.type == "ARMATURE":
        apply_to_blender_rig(hand_json, hero.name, side="R")
    elif hero.type == "ARMATURE":
        apply_natural_hand_curl_cascade(hero, side="R")

    # Step 4 & 5: Configure full 12-layer Cycles render pipeline & wet-road shader
    configure_cycles_12_layer_pipeline(fps=FPS, samples=samples, output_dir=output_dir("renders_exr", "surat_" + stage_id))
    create_pbr_wet_road_material()
    configure_cinema_camera(lens_mm=40.0, fstop=3.2, focus_object_name=hero.name)

    # Step 6: Mandatory 3-frame test strip before full sequence export
    render_three_frame_test_strip(output_dir("renders_draft", "surat_" + stage_id))
    if full_render:
        import bpy  # type: ignore
        bpy.ops.render.render(animation=True)


def script_args() -> list:
    """Inside Blender only what follows `--` is ours; Blender leaves its own arguments in sys.argv too."""
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1:]
    inside = "bpy" in sys.modules or importlib.util.find_spec("bpy") is not None
    return [] if inside else sys.argv[1:]


def main(argv=None) -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--audit-only", action="store_true")
    p.add_argument("--stage", default="08-old-age")
    p.add_argument("--hero-glb")
    p.add_argument("--bird-glb")
    p.add_argument("--hand-json")
    p.add_argument("--samples", type=int, default=48)
    p.add_argument("--approved", action="store_true", help="needed above 64 samples and for --full-render")
    p.add_argument("--full-render", action="store_true")
    args = p.parse_args(script_args() if argv is None else argv)
    if (args.samples > 64 or args.full_render) and not args.approved:
        p.error("more than 64 samples, or --full-render, needs --approved after a person has looked at the drafts")

    audit = audit_environment()
    if args.audit_only or not audit["python_modules"]["bpy"]:
        print(json.dumps(audit, indent=2))
        if not args.audit_only:
            print(
                "\nNote: `bpy` is not available in standard Python. "
                "Run on your Blender 4.x workstation with:\n"
                "  blender --background --python blender_pipeline/setup_and_run_surat.py -- "
                "--hero-glb assets/arjun.glb --bird-glb assets/pigeon.glb"
            )
        return

    run_in_blender(
        stage_id=args.stage,
        hero_glb=args.hero_glb,
        bird_glb=args.bird_glb,
        hand_json=args.hand_json,
        samples=args.samples,
        full_render=args.full_render,
    )


if __name__ == "__main__":
    main()
