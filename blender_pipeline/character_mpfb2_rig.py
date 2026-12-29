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

MPFB2 facts used here were read in https://github.com/makehumancommunity/mpfb2 at tag v2.0.18:
  src/mpfb/__init__.py                      VERSION; services may only be imported after register()
  src/mpfb/services/humanservice.py         create_human(macro_detail_dict=...), add_builtin_rig(basemesh, "default")
  src/mpfb/services/targetservice.py        macro dictionary, reapply_macro_details, load_target, bake_targets
  src/mpfb/entities/objectproperties        HumanObjectProperties.set_value(name, value, entity_reference=...)
  src/mpfb/data/targets/macrodetails/macro.json   age 0 = baby, 0.1875 = child, 0.5 = young, 1 = old
An installed extension is imported as `bl_ext.<repository>.mpfb`, never as plain `mpfb`.
"""
from __future__ import annotations

import importlib
import importlib.util
import os
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

try:
    import bpy  # type: ignore
except ImportError:
    bpy = None

MPFB_MIN = (2, 0, 12)
FPS = 30                                        # timing.fps in config/studio.config.json

# The ages MakeHuman's own shapes stand for, against MPFB's 0..1 slider (macro.json). Same keys as
# scripts/humans/build_humans.py, so a hero and its Three.js double have the same age.
AGE_KEYS = ((1.0, 0.0), (11.0, 0.1875), (25.0, 0.5), (88.0, 1.0))
SOUTH_ASIAN = {"caucasian": 0.55, "asian": 0.20, "african": 0.25}


@dataclass(frozen=True)
class AgeMorphSpec:
    stage_id: str
    age_years: float
    height_m: float
    skin_base_rgba: Tuple[float, float, float, float]

    @property
    def mpfb_age_normalized(self) -> float:
        return mpfb_age(self.age_years)


def mpfb_age(years: float) -> float:
    """Years to MPFB's age slider. A baby is one year old there; there is nothing younger."""
    years = min(max(years, AGE_KEYS[0][0]), AGE_KEYS[-1][0])
    for (a, u), (b, v) in zip(AGE_KEYS, AGE_KEYS[1:]):
        if years <= b:
            return u + (v - u) * (years - a) / (b - a)
    return 1.0


# Continuous South Asian / Gujarati protagonist ("Arjun") age-progression specs
ARJUN_MPFB_SPECS: Dict[str, AgeMorphSpec] = {
    "01-birth-hospital":  AgeMorphSpec("01-birth-hospital",  0.02, 0.50, (0.56, 0.36, 0.26, 1.0)),
    "02-infancy-home":    AgeMorphSpec("02-infancy-home",    1.0,  0.75, (0.54, 0.34, 0.24, 1.0)),
    "03-early-childhood": AgeMorphSpec("03-early-childhood", 4.5,  1.05, (0.52, 0.32, 0.22, 1.0)),
    "04-school-years":    AgeMorphSpec("04-school-years",    11.0, 1.42, (0.50, 0.30, 0.21, 1.0)),
    "05-adolescence":     AgeMorphSpec("05-adolescence",     16.5, 1.68, (0.48, 0.29, 0.20, 1.0)),
    "06-young-adulthood": AgeMorphSpec("06-young-adulthood", 25.0, 1.75, (0.47, 0.28, 0.19, 1.0)),
    "07-family-life":     AgeMorphSpec("07-family-life",     43.0, 1.74, (0.45, 0.27, 0.18, 1.0)),
    "08-old-age":         AgeMorphSpec("08-old-age",         76.0, 1.66, (0.43, 0.26, 0.18, 1.0)),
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
    # Without caustics a glass shell throws a black shadow on the iris, so shadow rays pass straight through.
    path, clear, mix = (nodes.new("ShaderNode" + k) for k in ("LightPath", "BsdfTransparent", "MixShader"))
    links.new(path.outputs["Is Shadow Ray"], mix.inputs["Fac"])
    links.new(bsdf.outputs["BSDF"], mix.inputs[1])
    links.new(clear.outputs["BSDF"], mix.inputs[2])
    links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


class MpfbMissing(RuntimeError):
    """MPFB2 is not installed, is disabled or is too old."""


def enable_mpfb(minimum: Tuple[int, int, int] = MPFB_MIN):
    """Find, enable and return (package name, version, services module) of the installed MPFB2."""
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")
    import addon_utils  # type: ignore

    names = ["bl_ext.%s.mpfb" % r.module for r in bpy.context.preferences.extensions.repos] + ["mpfb"]
    for name in names:
        try:
            if importlib.util.find_spec(name) is None:
                continue
        except (ImportError, AttributeError, ValueError):   # no such repository folder
            continue
        # --factory-startup leaves every add-on off, and MPFB's services read its preferences on import
        if addon_utils.enable(name, default_set=True) is None:
            raise MpfbMissing("MPFB2 is installed as %s but could not be enabled" % name)
        module = importlib.import_module(name)
        version = tuple(module.VERSION)
        if version < minimum:
            raise MpfbMissing("MPFB2 %s is too old, %s or newer is needed" % (version, minimum))
        return name, version, importlib.import_module(name + ".services")
    raise MpfbMissing(
        "MPFB2 is not installed in this Blender. On Colab run notebooks/colab_cycles_hero_human.ipynb cell 3, or: "
        "blender --command extension install-file -r user_default --enable <mpfb zip>"
    )


def _key_mix(human):
    """Vertex heights of the current shape-key mix, for measuring without the depsgraph."""
    keys = human.data.shape_keys
    n = len(human.data.vertices)
    if not keys:
        return [v.co.z for v in human.data.vertices]
    import numpy as np  # bundled with Blender

    def z(block):
        a = np.empty(n * 3, "f")
        block.data.foreach_get("co", a)
        return a[2::3]
    base = z(keys.key_blocks[0])
    total = base.copy()
    for k in keys.key_blocks[1:]:
        if k.value:
            total += k.value * (z(k) - base)
    return total


def create_mpfb_human(
    years: float,
    height_m: float,
    male: float = 1.0,
    muscle: float = 0.5,
    weight: float = 0.5,
    details: Optional[Dict[str, float]] = None,
    race: Optional[Dict[str, float]] = None,
    name: str = "Human",
):
    """A rigged MPFB2 human of the asked age and height. Returns (armature, basemesh).

    Height uses MakeHuman's own height shape, so a child is never a scaled-down adult; only the small rest that
    shape cannot reach is scaled. All modelling shapes are baked, which leaves the shape-key list free for the face.
    """
    package, version, sv = enable_mpfb()
    props = importlib.import_module(package + ".entities.objectproperties").HumanObjectProperties
    TS, HS = sv.TargetService, sv.HumanService
    info = TS.get_default_macro_info_dict()
    info.update(gender=male, age=mpfb_age(years), muscle=muscle, weight=weight, height=0.5,
                proportions=0.67, race=dict(race or SOUTH_ASIAN))
    human = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                            feet_on_ground=True, scale=0.1, macro_detail_dict=info)
    human.name = name
    body = 13380                                # vertices 0..13379 are group "body" in basemesh_vertex_groups.json
    for frag, value in (details or {}).items():                    # e.g. "nose/nose-hump-incr"; "@" means both sides
        for one in ([frag.replace("@", s) for s in "lr"] if "@" in frag else [frag]):
            path = sv.LocationService.get_mpfb_data("targets/" + one + ".target.gz")
            TS.load_target(human, path, weight=value)

    def measure():
        z = _key_mix(human)[:body]
        return max(z) - min(z), min(z)
    lo, hi, tall, ground = 0.0, 1.0, 0.0, 0.0
    for _ in range(9):
        mid = (lo + hi) / 2
        props.set_value("height", mid, entity_reference=human)
        TS.reapply_macro_details(human)
        tall, ground = measure()
        lo, hi = (mid, hi) if tall < height_m else (lo, mid)
    rest = height_m / tall
    if not 0.9 < rest < 1.1:
        raise RuntimeError("%s: MakeHuman reaches %.2f m, not %.2f m, at %.1f years" % (name, tall, height_m, years))
    TS.bake_targets(human)
    for v in human.data.vertices:
        v.co = (v.co.x * rest, v.co.y * rest, (v.co.z - ground) * rest)
    human.data.update()
    # "default" is the MakeHuman rig: twist bones, metacarpals, toes, eyelids and an eight-bone tongue. The acting
    # solver drives it by bone name, and src/humans/humanData.json uses the same names.
    rig = HS.add_builtin_rig(human, "default", import_weights=True)
    if rig is None:
        raise RuntimeError("MPFB2 could not build its default rig")
    rig.name = rig.data.name = name + "_Rig"
    human["mpfb_version"] = ".".join(map(str, version))
    human["age_years"], human["height_m"] = years, height_m
    print("[mpfb] %s: MPFB2 %s, %.1f y (slider %.3f), %.2f m, leftover scale %.3f"
          % (name, human["mpfb_version"], years, mpfb_age(years), height_m, rest))
    return rig, human


def load_or_generate_hero_human(
    stage_id: str,
    fallback_glb_path: Optional[str] = None,
):
    """
    Creates an MPFB2 rigged human if available, otherwise imports a real high-poly
    rigged `.glb`/`.fbx` asset. Strictly refuses to fabricate primitive mannequins.
    Returns the armature when there is one: that is what the animation helpers need.
    """
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    spec = ARJUN_MPFB_SPECS[stage_id]
    if fallback_glb_path:
        if not os.path.isfile(fallback_glb_path):
            raise FileNotFoundError(fallback_glb_path)
        bpy.ops.import_scene.gltf(filepath=fallback_glb_path)
        picked = list(bpy.context.selected_objects)
        imported = next((o for o in picked if o.type == "ARMATURE"), picked[0])
        imported.name = f"Arjun_{stage_id}"
        return imported
    if spec.age_years < 1.0:
        raise RuntimeError("MakeHuman has no shape younger than one year; pass --hero-glb for the newborn stage")
    try:
        rig, human = create_mpfb_human(spec.age_years, spec.height_m, male=1.0, name=f"Arjun_{stage_id}")
    except MpfbMissing as exc:
        raise MpfbMissing(
            "STRICT ANTI-PRIMITIVE GATE: %s. Or pass a rigged character with `--hero-glb <path>`." % exc) from exc
    subsurf = human.modifiers.new(name="Subsurf_Hero", type="SUBSURF")
    subsurf.levels, subsurf.render_levels = 1, 2
    human.data.materials.clear()
    human.data.materials.append(build_realistic_skin_material(f"ArjunSkin_{stage_id}", spec.skin_base_rgba))
    return rig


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
    fps: int = FPS,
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

    # Rigify calls it "chest", MPFB2's default rig "spine02"
    bone = next((b for b in ("chest", "spine02") if armature_or_mesh_obj.type == "ARMATURE" and b in armature_or_mesh_obj.pose.bones), None)
    if bone:
        chest = armature_or_mesh_obj.pose.bones[bone]
        chest.rotation_mode = "XYZ"
        period = int(fps * 3.8)
        for f in range(start_frame, end_frame + 1, period // 2):
            chest.rotation_euler[0] = 0.025 if ((f // (period // 2)) % 2 == 1) else 0.0
            chest.keyframe_insert("rotation_euler", index=0, frame=f)
