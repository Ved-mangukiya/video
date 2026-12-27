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


def audit_environment() -> dict:
    """Reports exact availability of Blender-grade pipeline tools without guessing."""
    report = {
        "blender_binary": shutil.which("blender"),
        "ffmpeg_binary": shutil.which("ffmpeg"),
        "uvx_binary": shutil.which("uvx"),
        "python_modules": {
            mod: importlib.util.find_spec(mod) is not None
            for mod in ("bpy", "mpfb", "mediapipe", "cv2", "smplx", "torch")
        },
        "spatial_audio_manifest_exists": os.path.exists("AUDIO/spatial_manifest.json"),
        "spatial_audio_renderer_exists": os.path.exists("scripts/spatial_audio_71.py"),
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
    from cycles_12_layer_pipeline import (
        configure_cinema_camera,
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
    configure_cycles_12_layer_pipeline(fps=24, samples=samples)
    create_pbr_wet_road_material()
    configure_cinema_camera(lens_mm=40.0, fstop=3.2, focus_object_name=hero.name)

    # Step 6: Mandatory 3-frame test strip before full sequence export
    render_three_frame_test_strip("renders/blender_qa")
    if full_render:
        import bpy  # type: ignore
        bpy.ops.render.render(animation=True)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--audit-only", action="store_true")
    p.add_argument("--stage", default="08-old-age")
    p.add_argument("--hero-glb")
    p.add_argument("--bird-glb")
    p.add_argument("--hand-json")
    p.add_argument("--samples", type=int, default=128)
    p.add_argument("--full-render", action="store_true")
    args = p.parse_args()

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
