#!/usr/bin/env python3
"""
PROJECT: A LIFE IN MOTION — Lifelike Feathered Bird NLA Wingbeat & Flock Pipeline

Strict Anti-Primitive Rule:
  Never models birds from spheres/cones. Imports a real rigged, feathered `.glb`/`.fbx`
  bird asset (e.g., pigeon, crow, or eagle sourced via Blender-MCP Sketchfab search),
  applies SSS/Sheen translucent wingtip feather shading, builds an asymmetric 14-frame
  wing-flap NLA cycle (fast downstroke, slower cupped upstroke, opposite Z-body bob),
  and distributes flock copies along curved Bezier flight splines with randomized frame
  offsets so birds never flap in robotic unison.
"""
from __future__ import annotations

import math
import os
import random
from typing import List, Optional, Tuple

try:
    import bpy  # type: ignore
except ImportError:
    bpy = None


def apply_feather_sss_material(mat, base_tint: Optional[Tuple[float, float, float, float]] = None) -> None:
    """Enables alpha-clipped feather cards with SSS 0.3 + subtle sheen for backlit wingtips."""
    if bpy is None or not mat or not mat.use_nodes:
        return
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        return
    if base_tint is not None and not bsdf.inputs["Base Color"].is_linked:
        bsdf.inputs["Base Color"].default_value = base_tint
    bsdf.inputs["Subsurface Weight"].default_value = 0.3
    bsdf.inputs["Subsurface Scale"].default_value = 0.008
    bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.55, 0.3)
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.35
    bsdf.inputs["Roughness"].default_value = 0.72
    if hasattr(mat, "blend_method"):
        mat.blend_method = "CLIP"


def build_asymmetric_wingbeat_nla(
    armature_obj,
    cycle_frames: int = 14,
    downstroke_frames: int = 5,
    repeat_count: int = 12,
    frame_offset: int = 0,
) -> None:
    """
    Creates an organic cyclic NLA wingbeat strip:
      - Fast power downstroke (frames 1 -> 5)
      - Slower cupped upstroke (frames 5 -> 14)
      - Opposite subtle Z-axis body bob for aerodynamic weight
    """
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    pb = armature_obj.pose.bones
    action = bpy.data.actions.new(name=f"WingbeatCycle_{armature_obj.name}")
    armature_obj.animation_data_create()
    armature_obj.animation_data.action = action

    wing_l = next((pb[n] for n in ("wing.L", "Wing_L", "wing_upper.L") if n in pb), None)
    wing_r = next((pb[n] for n in ("wing.R", "Wing_R", "wing_upper.R") if n in pb), None)

    for frame, flap_rad, bob_z in (
        (1, 0.65, -0.02),
        (1 + downstroke_frames, -0.82, 0.055),
        (1 + cycle_frames, 0.65, -0.02),
    ):
        armature_obj.location[2] = bob_z
        armature_obj.keyframe_insert("location", index=2, frame=frame)
        if wing_l:
            wing_l.rotation_mode = "XYZ"
            wing_l.rotation_euler[1] = flap_rad
            wing_l.keyframe_insert("rotation_euler", index=1, frame=frame)
        if wing_r:
            wing_r.rotation_mode = "XYZ"
            wing_r.rotation_euler[1] = -flap_rad
            wing_r.keyframe_insert("rotation_euler", index=1, frame=frame)

    for fc in action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"

    # Push action into NLA Editor with offset so flock mates never sync robotically
    track = armature_obj.animation_data.nla_tracks.new()
    strip = track.strips.new(name=action.name, start=1 + frame_offset, action=action)
    strip.repeat = repeat_count
    armature_obj.animation_data.action = None


def spawn_bird_flock_along_spline(
    asset_path: str,
    count: int = 6,
    spline_points: Optional[List[Tuple[float, float, float]]] = None,
    seed: int = 42,
):
    """Imports a rigged feathered bird asset and spawns offset flock mates along a Bezier spline."""
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")
    if not os.path.exists(asset_path):
        raise FileNotFoundError(
            f"Bird asset not found: {asset_path}. "
            "Import a rigged feathered bird via Blender-MCP Sketchfab search or place a .glb file here."
        )

    pts = spline_points or [
        (-12.0, -28.0, 9.5),
        (-3.5, -14.0, 11.2),
        (6.0, -2.0, 10.4),
        (16.0, 12.0, 13.0),
    ]
    curve_data = bpy.data.curves.new("BirdFlightSpline", type="CURVE")
    curve_data.dimensions = "3D"
    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(len(pts) - 1)
    for i, co in enumerate(pts):
        bp = spline.bezier_points[i]
        bp.co = co
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    curve_obj = bpy.data.objects.new("BirdFlightSpline", curve_data)
    bpy.context.scene.collection.objects.link(curve_obj)

    rng = random.Random(seed)
    created = []
    for idx in range(count):
        ext = os.path.splitext(asset_path)[1].lower()
        if ext in (".glb", ".gltf"):
            bpy.ops.import_scene.gltf(filepath=asset_path)
        elif ext == ".fbx":
            bpy.ops.import_scene.fbx(filepath=asset_path)
        else:
            raise ValueError(f"Unsupported bird asset format: {ext}")

        arm = next((o for o in bpy.context.selected_objects if o.type == "ARMATURE"), None)
        root_obj = arm or bpy.context.selected_objects[0]
        root_obj.name = f"SuratBird_{idx:02d}"

        for obj in bpy.context.selected_objects:
            if obj.type == "MESH":
                for mat in obj.data.materials:
                    apply_feather_sss_material(mat)

        if arm:
            offset_frames = rng.randint(0, 13)
            build_asymmetric_wingbeat_nla(arm, cycle_frames=14, downstroke_frames=5, frame_offset=offset_frames)

        # Follow curved flight path with staggered lateral offsets
        con = root_obj.constraints.new(type="FOLLOW_PATH")
        con.target = curve_obj
        con.use_curve_follow = True
        con.offset = idx * -14.0
        root_obj.location = (
            rng.uniform(-1.2, 1.2),
            rng.uniform(-0.8, 0.8),
            rng.uniform(-0.6, 0.8),
        )
        created.append(root_obj)

    return created
