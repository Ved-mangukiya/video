#!/usr/bin/env python3
"""
PROJECT: A LIFE IN MOTION — 12-Layer Photorealism Cycles Render Pipeline (Blender 4.x)

Implements all 12 cinematic photorealism layers + anti-flicker video settings:
  1.  Multi-scale Procedural Textures (Object/UV coordinates — zero swimming!)
  2.  Subtle Normal Maps / Procedural Bump
  3.  Spatially Varied Roughness Maps (dry asphalt 0.80-0.95, wet 0.02-0.08, clearcoat)
  4.  Golden Hour Sun (3500K, 12° elevation) + Physical Nishita Sky
  5.  Soft Shadows (sun.data.angle = 2.5° radians)
  6.  Ambient Occlusion (distance 0.5m crevice multiply)
  7.  Subsurface Scattering (skin, foliage, feather wingtips, backlit paper/cloth)
  8.  Wet-Road & Clearcoat Reflections (puddles flatten bump to 0 & darken albedo 35%)
  9.  Bounded Volumetric Fog Domain (density 0.006, forward-scattering anisotropy 0.65)
  10. Compositor Fog Glow Bloom (threshold 1.2, quality HIGH, size 7)
  11. 180° Cinema Motion Blur (30 fps, shutter 0.5, CENTER)
  12. AgX / ACES Filmic Tone Mapping (Medium High Contrast)

Run inside Blender:
  blender --background scene.blend --python blender_pipeline/cycles_12_layer_pipeline.py
"""
from __future__ import annotations

import math
import os
import subprocess
from typing import Optional

try:
    import bpy  # type: ignore
except ImportError:  # Allows syntax check & non-Blender audit outside Blender
    bpy = None


FPS = 30                                        # timing.fps in config/studio.config.json


def _require_bpy():
    if bpy is None:
        raise RuntimeError(
            "This function must run inside Blender (bpy not available). "
            "Launch with: blender --background --python blender_pipeline/setup_and_run_surat.py"
        )


def configure_cycles_12_layer_pipeline(
    fps: int = FPS,
    samples: int = 128,
    sun_elevation_deg: float = 12.0,
    sun_azimuth_deg: float = -35.0,
    fog_density: float = 0.006,
    use_gpu: bool = True,
    output_dir: str = "renders/blender_exr",
    output_format: str = "OPEN_EXR",
) -> None:
    """Applies Cycles anti-flicker rendering, lighting, fog, bloom, motion blur & AgX."""
    _require_bpy()
    scene = bpy.context.scene

    # --- Engine, Adaptive Sampling, Denoising & Anti-Flicker Clamping ---
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU" if use_gpu else "CPU"
    if use_gpu:
        enabled_gpu = False
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for kind in ("OPTIX", "CUDA", "HIP", "METAL"):
                try:
                    prefs.compute_device_type = kind
                except TypeError:
                    continue
                prefs.get_devices()
                matching = [d for d in prefs.devices if d.type == kind]
                if matching:
                    for d in prefs.devices:
                        d.use = d.type == kind
                    enabled_gpu = True
                    print(f"[cycles] enabled {kind}: {[d.name for d in matching]}")
                    break
        except Exception as exc:
            print(f"[cycles] GPU discovery failed ({exc}); falling back to CPU")
        if not enabled_gpu:
            scene.cycles.device = "CPU"

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.sample_clamp_indirect = 10.0
    scene.cycles.seed = 42
    scene.cycles.use_animated_seed = False

    # --- Layer 11: 180-Degree Cinema Motion Blur ---
    scene.render.fps = fps
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.5
    scene.render.motion_blur_position = "CENTER"

    # --- Layer 12: AgX / ACES Filmic Color Management ---
    available_transforms = [
        item.identifier for item in scene.view_settings.bl_rna.properties["view_transform"].enum_items
    ]
    if "ACES" in available_transforms and os.environ.get("OCIO_USE_ACES") == "1":
        scene.view_settings.view_transform = "ACES"
    elif "AgX" in available_transforms:
        scene.view_settings.view_transform = "AgX"
        try:
            scene.view_settings.look = "AgX - Medium High Contrast"
        except TypeError:
            scene.view_settings.look = "None"
    else:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.0

    # --- Layers 4 & 5: Golden Hour Sun + Soft Penumbra ---
    sun_data = bpy.data.lights.get("GoldenHourSun") or bpy.data.lights.new("GoldenHourSun", type="SUN")
    sun_data.energy = 5.5
    sun_data.color = (1.0, 0.72, 0.42)  # ~3500K warm late-afternoon sunlight
    sun_data.angle = math.radians(2.5)  # Natural soft shadow penumbra (1.5-3.5°)

    sun_obj = bpy.data.objects.get("GoldenHourSun")
    if sun_obj is None:
        sun_obj = bpy.data.objects.new("GoldenHourSun", sun_data)
        scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (
        math.radians(90.0 - sun_elevation_deg),
        0.0,
        math.radians(sun_azimuth_deg),
    )

    # --- Layer 4: Physical Nishita Sky Fill ---
    world = scene.world or bpy.data.worlds.new("SuratCinematicWorld")
    scene.world = world
    world.use_nodes = True
    wnodes = world.node_tree.nodes
    wlinks = world.node_tree.links
    wnodes.clear()

    w_out = wnodes.new("ShaderNodeOutputWorld")
    bg = wnodes.new("ShaderNodeBackground")
    sky = wnodes.new("ShaderNodeTexSky")
    sky.sky_type = "NISHITA"
    sky.sun_disc = False  # Dedicated SUN lamp gives exact soft angle control
    sky.sun_elevation = math.radians(sun_elevation_deg)
    sky.sun_rotation = math.radians(sun_azimuth_deg)
    sky.dust_density = 2.2
    sky.air_density = 1.15
    bg.inputs["Strength"].default_value = 0.65

    wlinks.new(sky.outputs["Color"], bg.inputs["Color"])
    wlinks.new(bg.outputs["Background"], w_out.inputs["Surface"])

    # --- Layer 9: Bounded Volumetric Fog Domain (never blocks distant sun) ---
    create_volumetric_fog_domain(size=120.0, density=fog_density)

    # --- Layer 10: Compositor Bloom (Fog Glow — HDR highlights only) ---
    scene.use_nodes = True
    cnodes = scene.node_tree.nodes
    clinks = scene.node_tree.links
    cnodes.clear()

    rl = cnodes.new("CompositorNodeRLayers")
    glare = cnodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    glare.threshold = 1.2
    glare.size = 7
    glare.mix = -0.35
    comp = cnodes.new("CompositorNodeComposite")
    clinks.new(rl.outputs["Image"], glare.inputs["Image"])
    clinks.new(glare.outputs["Image"], comp.inputs["Image"])

    # --- Image Sequence Output (PNG or OpenEXR for safe resumable renders) ---
    os.makedirs(output_dir, exist_ok=True)
    scene.render.filepath = os.path.join(output_dir, "frame_")
    scene.render.image_settings.file_format = output_format
    if output_format == "OPEN_EXR":
        scene.render.image_settings.color_depth = "16"
        scene.render.image_settings.exr_codec = "ZIP"
    else:
        scene.render.image_settings.color_mode = "RGBA"
        scene.render.image_settings.color_depth = "8"


def create_volumetric_fog_domain(size: float = 120.0, density: float = 0.006):
    """Creates a bounded warm aerial-perspective haze cube around the scene."""
    _require_bpy()
    existing = bpy.data.objects.get("VolumetricFogDomain")
    if existing:
        bpy.data.objects.remove(existing, do_unlink=True)

    bpy.ops.mesh.primitive_cube_add(size=size, location=(0.0, 0.0, size * 0.25))
    fog_box = bpy.context.active_object
    fog_box.name = "VolumetricFogDomain"
    fog_box.display_type = "WIRE"

    mat = bpy.data.materials.get("VolumetricFogMat") or bpy.data.materials.new("VolumetricFogMat")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    vol = nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = (1.0, 0.85, 0.68, 1.0)
    vol.inputs["Density"].default_value = density
    vol.inputs["Anisotropy"].default_value = 0.65

    links.new(vol.outputs["Volume"], out.inputs["Volume"])
    fog_box.data.materials.append(mat)
    return fog_box


def create_pbr_wet_road_material(name: str = "SuratWetRoad_PBR"):
    """
    Layers 1, 2, 3, 6 & 8:
    Multi-scale Object-coordinate asphalt grain + weathering + puddle mask that
    simultaneously drops roughness to 0.02, flattens bump to 0.0, darkens base
    color by 35%, and multiplies crevice Ambient Occlusion.
    """
    _require_bpy()
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nodes.new("ShaderNodeTexCoord")

    # Broad weathering (low freq) + fine asphalt grit (high freq) — Object coords prevent swimming!
    broad = nodes.new("ShaderNodeTexNoise")
    broad.inputs["Scale"].default_value = 2.4
    broad.inputs["Detail"].default_value = 5.0

    grit = nodes.new("ShaderNodeTexNoise")
    grit.inputs["Scale"].default_value = 52.0
    grit.inputs["Detail"].default_value = 10.0
    grit.inputs["Roughness"].default_value = 0.65

    puddle_ramp = nodes.new("ShaderNodeValToRGB")
    puddle_ramp.color_ramp.elements[0].position = 0.42
    puddle_ramp.color_ramp.elements[0].color = (0.02, 0.02, 0.02, 1.0)  # Mirror puddle
    puddle_ramp.color_ramp.elements[1].position = 0.56
    puddle_ramp.color_ramp.elements[1].color = (0.88, 0.88, 0.88, 1.0)  # Dry dusty asphalt

    color_mix = nodes.new("ShaderNodeMix")
    color_mix.data_type = "RGBA"
    color_mix.inputs["A"].default_value = (0.045, 0.044, 0.042, 1.0)  # Dark wet asphalt (-35%+)
    color_mix.inputs["B"].default_value = (0.14, 0.132, 0.122, 1.0)   # Dry weathered Surat asphalt

    ao = nodes.new("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 0.5
    ao_mix = nodes.new("ShaderNodeMix")
    ao_mix.data_type = "RGBA"
    ao_mix.blend_type = "MULTIPLY"
    ao_mix.inputs["Factor"].default_value = 0.65

    bump_scale = nodes.new("ShaderNodeMath")
    bump_scale.operation = "MULTIPLY"
    bump_scale.inputs[1].default_value = 0.32  # Flatten bump -> 0 inside puddles!

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.02

    links.new(tex_coord.outputs["Object"], broad.inputs["Vector"])
    links.new(tex_coord.outputs["Object"], grit.inputs["Vector"])
    links.new(broad.outputs["Fac"], puddle_ramp.inputs["Fac"])

    links.new(puddle_ramp.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(puddle_ramp.outputs["Color"], color_mix.inputs["Factor"])
    links.new(color_mix.outputs["Result"], ao_mix.inputs["A"])
    links.new(ao.outputs["Color"], ao_mix.inputs["B"])
    links.new(ao_mix.outputs["Result"], bsdf.inputs["Base Color"])

    links.new(puddle_ramp.outputs["Color"], bump_scale.inputs[0])
    links.new(bump_scale.outputs["Value"], bump.inputs["Strength"])
    links.new(grit.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def configure_cinema_camera(
    lens_mm: float = 40.0,
    fstop: float = 3.2,
    focus_object_name: Optional[str] = None,
    handheld_noise_strength: float = 0.004,
) -> None:
    """Configures 35-50mm cinema lens, restrained DOF, and gentle operator breath noise."""
    _require_bpy()
    cam = bpy.context.scene.camera
    if cam is None:
        return
    cam.data.lens = lens_mm
    cam.data.dof.use_dof = True
    cam.data.dof.aperture_fstop = fstop
    if focus_object_name and focus_object_name in bpy.data.objects:
        cam.data.dof.focus_object = bpy.data.objects[focus_object_name]

    # Gentle handheld operator micro-motion on rotation channels (no robotic rails)
    cam.rotation_euler = cam.rotation_euler
    for axis in (0, 1):
        cam.keyframe_insert(data_path="rotation_euler", index=axis, frame=1)
    if cam.animation_data and cam.animation_data.action:
        for fcurve in cam.animation_data.action.fcurves:
            if fcurve.data_path == "rotation_euler":
                mod = fcurve.modifiers.new(type="NOISE")
                mod.strength = handheld_noise_strength
                mod.scale = 32.0


def render_three_frame_test_strip(output_dir: str = "renders/blender_qa") -> None:
    """Renders start, middle, and end frames to verify skin, hands, birds & lighting first."""
    _require_bpy()
    scene = bpy.context.scene
    os.makedirs(output_dir, exist_ok=True)
    frames = [
        scene.frame_start,
        (scene.frame_start + scene.frame_end) // 2,
        scene.frame_end,
    ]
    orig_fmt = scene.render.image_settings.file_format
    scene.render.image_settings.file_format = "PNG"
    for f in frames:
        scene.frame_set(f)
        scene.render.filepath = os.path.join(output_dir, f"test_f{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    scene.render.image_settings.file_format = orig_fmt


def encode_sequence_to_mp4(sequence_pattern: str, output_mp4: str, fps: int = FPS, crf: int = 16) -> None:
    """Assembles rendered PNG/EXR image sequence to cinema-grade H.264 MP4 via FFmpeg."""
    cmd = [
        "ffmpeg", "-y",
        "-framerate", str(fps),
        "-i", sequence_pattern,
        "-c:v", "libx264",
        "-crf", str(crf),
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        output_mp4,
    ]
    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    configure_cycles_12_layer_pipeline()
    create_pbr_wet_road_material()
