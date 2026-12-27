#!/usr/bin/env python3
"""
PROJECT: A LIFE IN MOTION — Anti-Primitive MPFB2 Human, Skin, Eye & Hand Rig Module

Generates or loads anatomically realistic Indian characters with Rigify arm/hand/face
rigs — NEVER builds humans, faces, or hands from primitive spheres/cubes/cylinders.

Supports:
  - MPFB2 Python API (`makehumancommunity/mpfb2`) for all 8 Arjun age stages (0 -> 76 yrs)
  - Imported high-poly rigged `.glb` / `.fbx` / `.blend` hero character fallback
  - Random Walk Subsurface Scattering skin shader (red-weighted radius 1.0, 0.35, 0.2)
  - Separate glossy eye cornea (IOR 1.376, Roughness 0.01) for crisp golden-hour catchlights
  - Natural facial life (blinking 2-frame close / 4-frame open every 3-5s + chest breathing)
  - Articulated hand curl cascade (pinky > ring > middle > index, wrist lead 2-4 frames,
    Bezier easing, subtle F-Curve Noise strength=0.008, scale=18)
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

try:
    import bpy  # type: ignore
except ImportError:
    bpy = None

try:
    import mpfb  # type: ignore  # makehumancommunity/mpfb2 add-on
except ImportError:
    mpfb = None


@dataclass(frozen=True)
class AgeMorphSpec:
    stage_id: str
    age_years: float
    mpfb_age_normalized: float  # 0.0 (baby) .. 1.0 (old)
    height_m: float
    skin_base_rgba: Tuple[float, float, float, float]


# Continuous South Asian / Gujarati protagonist ("Arjun") age-progression specs
ARJUN_MPFB_SPECS: Dict[str, AgeMorphSpec] = {
    "01-birth-hospital":  AgeMorphSpec("01-birth-hospital",  0.02, 0.00, 0.50, (0.56, 0.36, 0.26, 1.0)),
    "02-infancy-home":    AgeMorphSpec("02-infancy-home",    1.0,  0.05, 0.75, (0.54, 0.34, 0.24, 1.0)),
    "03-early-childhood": AgeMorphSpec("03-early-childhood", 4.5,  0.14, 1.05, (0.52, 0.32, 0.22, 1.0)),
    "04-school-years":    AgeMorphSpec("04-school-years",    11.0, 0.28, 1.42, (0.50, 0.30, 0.21, 1.0)),
    "05-adolescence":     AgeMorphSpec("05-adolescence",     16.5, 0.42, 1.68, (0.48, 0.29, 0.20, 1.0)),
    "06-young-adulthood": AgeMorphSpec("06-young-adulthood", 25.0, 0.54, 1.75, (0.47, 0.28, 0.19, 1.0)),
    "07-family-life":     AgeMorphSpec("07-family-life",     43.0, 0.70, 1.74, (0.45, 0.27, 0.18, 1.0)),
    "08-old-age":         AgeMorphSpec("08-old-age",         76.0, 0.96, 1.66, (0.43, 0.26, 0.18, 1.0)),
}


def build_realistic_skin_material(
    name: str,
    base_rgba: Tuple[float, float, float, float] = (0.48, 0.29, 0.20, 1.0),
    pore_bump_strength: float = 0.12,
):
    """Random Walk SSS skin shader with micro-pore bump and spatially varied T-zone roughness."""
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nodes.new("ShaderNodeTexCoord")

    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Subsurface Weight"].default_value = 0.45
    bsdf.inputs["Subsurface Scale"].default_value = 0.015
    bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.35, 0.2)  # Red-weighted ear/nostril glow
    try:
        bsdf.subsurface_method = "RANDOM_WALK"
    except Exception:
        pass

    # Micro-pore normal relief (0.10 - 0.15 strength)
    pores = nodes.new("ShaderNodeTexNoise")
    pores.inputs["Scale"].default_value = 260.0
    pores.inputs["Detail"].default_value = 8.0
    pores.inputs["Roughness"].default_value = 0.58

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = pore_bump_strength
    bump.inputs["Distance"].default_value = 0.002

    # Spatially varied roughness: oily T-zone (0.28) vs drier cheeks/jaw (0.55)
    zone_noise = nodes.new("ShaderNodeTexNoise")
    zone_noise.inputs["Scale"].default_value = 6.5
    zone_noise.inputs["Detail"].default_value = 4.0

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.inputs["To Min"].default_value = 0.28
    rough_map.inputs["To Max"].default_value = 0.55

    links.new(tex_coord.outputs["Object"], pores.inputs["Vector"])
    links.new(tex_coord.outputs["Object"], zone_noise.inputs["Vector"])
    links.new(pores.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(zone_noise.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_cornea_eye_material(name: str = "HumanCornea_Glass"):
    """Separate transparent outer cornea glass shader (IOR 1.376, Roughness 0.01) for crisp catchlights."""
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.01
    bsdf.inputs["IOR"].default_value = 1.376
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = 0.01
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def load_or_generate_hero_human(
    stage_id: str,
    fallback_glb_path: Optional[str] = None,
):
    """
    Creates an MPFB2 rigged human if available, otherwise imports a real high-poly
    rigged `.glb`/`.fbx` asset. Strictly refuses to fabricate primitive mannequins.
    """
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    spec = ARJUN_MPFB_SPECS[stage_id]
    if mpfb is not None:
        from mpfb.services.humanservice import HumanService  # type: ignore
        from mpfb.services.rigservice import RigService  # type: ignore

        human = HumanService.create_human()
        subsurf = human.modifiers.new(name="Subsurf_Hero", type="SUBSURF")
        subsurf.levels = 2
        subsurf.render_levels = 2
        RigService.add_builtin_rig(human, "default")
        skin_mat = build_realistic_skin_material(f"ArjunSkin_{stage_id}", spec.skin_base_rgba)
        if human.data.materials:
            human.data.materials[0] = skin_mat
        else:
            human.data.materials.append(skin_mat)
        return human

    if fallback_glb_path:
        bpy.ops.import_scene.gltf(filepath=fallback_glb_path)
        imported = bpy.context.selected_objects[0]
        imported.name = f"Arjun_{stage_id}"
        return imported

    raise RuntimeError(
        "STRICT ANTI-PRIMITIVE GATE: MPFB2 is not installed and no hero `.glb` character path was supplied. "
        "Install `makehumancommunity/mpfb2` inside Blender 4.x or pass `--hero-glb <path>`."
    )


def apply_natural_hand_curl_cascade(
    armature_obj,
    side: str = "R",
    start_frame: int = 1,
    reach_frame: int = 24,
    noise_strength: float = 0.008,
    noise_scale: float = 18.0,
) -> None:
    """
    Animates believable hand closure onto a Rigify armature:
      - Wrist leads by 2-4 frames before fingers follow
      - Progressive curl offset: pinky > ring > middle > index
      - Bezier easing (never robotic linear keyframes)
      - Subtle F-Curve Noise modifier so hands never freeze like statues
    """
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    pose_bones = armature_obj.pose.bones
    wrist_name = f"hand_ik.{side}" if f"hand_ik.{side}" in pose_bones else f"hand.{side}"
    if wrist_name in pose_bones:
        wb = pose_bones[wrist_name]
        wb.rotation_mode = "XYZ"
        wb.rotation_euler[0] = 0.0
        wb.keyframe_insert("rotation_euler", frame=start_frame)
        wb.rotation_euler[0] = 0.18
        wb.keyframe_insert("rotation_euler", frame=reach_frame)

    # Finger curl cascade (radians) — pinky curls naturally more than index
    finger_curls: List[Tuple[str, float, int]] = [
        (f"f_index",  0.65, 2),
        (f"f_middle", 0.78, 3),
        (f"f_ring",   0.88, 3),
        (f"f_pinky",  1.02, 4),
    ]
    for prefix, max_curl, lag_frames in finger_curls:
        for seg, weight in (("01", 0.45), ("02", 0.65), ("03", 0.35)):
            bone_name = f"{prefix}.{seg}.{side}"
            if bone_name not in pose_bones:
                continue
            b = pose_bones[bone_name]
            b.rotation_mode = "XYZ"
            b.rotation_euler[0] = 0.06 * weight
            b.keyframe_insert("rotation_euler", index=0, frame=start_frame + lag_frames)
            b.rotation_euler[0] = max_curl * weight
            b.keyframe_insert("rotation_euler", index=0, frame=reach_frame + lag_frames)

    # Add Bezier interpolation + subtle idle micro-noise to eliminate stillness
    action = armature_obj.animation_data.action if armature_obj.animation_data else None
    if action:
        for fc in action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
            if any(k in fc.data_path for k in ("f_index", "f_middle", "f_ring", "f_pinky", "hand")):
                mod = fc.modifiers.new(type="NOISE")
                mod.strength = noise_strength
                mod.scale = noise_scale


def add_subtle_blink_and_breathing(
    armature_or_mesh_obj,
    start_frame: int = 1,
    end_frame: int = 240,
    fps: int = 24,
) -> None:
    """Adds natural blinking (2-frame close, 4-frame open every 3-5s) and gentle chest breathing."""
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    shape_keys = getattr(getattr(armature_or_mesh_obj, "data", None), "shape_keys", None)
    if shape_keys and "blink" in shape_keys.key_blocks:
        kb = shape_keys.key_blocks["blink"]
        f = start_frame + int(fps * 2.4)
        idx = 0
        while f + 6 < end_frame:
            kb.value = 0.0
            kb.keyframe_insert("value", frame=f)
            kb.value = 1.0
            kb.keyframe_insert("value", frame=f + 2)
            kb.value = 0.0
            kb.keyframe_insert("value", frame=f + 6)
            # Varied 3.2s..4.8s blink cadence (never metronomic!)
            f += int(fps * (3.2 + ((idx * 37) % 16) * 0.1))
            idx += 1

    if armature_or_mesh_obj.type == "ARMATURE" and "chest" in armature_or_mesh_obj.pose.bones:
        chest = armature_or_mesh_obj.pose.bones["chest"]
        chest.rotation_mode = "XYZ"
        period = int(fps * 3.8)
        for f in range(start_frame, end_frame + 1, period // 2):
            chest.rotation_euler[0] = 0.025 if ((f // (period // 2)) % 2 == 1) else 0.0
            chest.keyframe_insert("rotation_euler", index=0, frame=f)
