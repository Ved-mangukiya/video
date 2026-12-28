"""Draft Cycles QA views: the eight diagnostic angles plus a wet lightbar frame.

    blender -b --factory-startup -P blender_pipeline/vehicles/qa_turntable_cycles.py -- \
        --vehicle ambulance --views 0,1,2,4 --size 960x540 --samples 24

Writes PNGs to ${MK_DRIVE_ROOT}/qa/vehicles/<vehicle>/. No DOF, bloom, fog,
grain or motion blur: these frames exist to expose modelling faults.
"""
from __future__ import annotations

import math
import os
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    __package__ = "blender_pipeline.vehicles"

import bpy  # type: ignore
from mathutils import Matrix, Vector  # type: ignore

from . import ambientcg_cache, get_builder, parse_build_args
from .vehicle_config import VEHICLES, VehicleSpec, output_dir

VIEW_NAMES = ("front34", "side", "rear34", "top", "wheel", "detail", "clay", "wire")

DETAIL = {
    "auto_rickshaw": ((0.62, 1.32, 0.02), (0.0, 0.88, 0.72)),
    "commuter_scooter": ((-0.48, 1.24, -0.05), (0.0, 0.88, 0.38)),
    "commuter_bike": ((0.48, 1.18, -0.18), (0.0, 0.78, 0.34)),
    "compact_sedan": ((0.02, 1.20, -0.56), (-0.22, 0.86, 0.56)),
    "ambulance": ((0.10, 1.86, 0.84), (-0.34, 1.22, 1.66)),
}


def bl(p) -> Vector:
    """Spec frame -> Blender frame."""
    return Vector((p[0], -p[2], p[1]))


def camera_for(spec: VehicleSpec, view: str):
    """(position, target, fov degrees or None, ortho scale or None) in spec space."""
    R, L, H = spec.qa_radius, spec.length, spec.height
    tr = max(spec.track_f, 0.0)
    side = max(L * 1.18, H * 1.18 * 16 / 9)      # full height must fit in 16:9
    if view in ("front34", "clay", "wire"):
        return (R * 1.95, R * 0.82, R * 2.15), (0, H * 0.44, L * 0.04), 36, None
    if view == "side":
        return (R * 3.2, H * 0.48, 0), (0, H * 0.48, 0), None, side
    if view == "rear34":
        return (-R * 1.90, R * 0.86, -R * 2.15), (0, H * 0.46, -L * 0.04), 36, None
    if view == "top":
        return (0, R * 3.6, 0.001), (0, 0, 0), None, L * 1.18
    if view == "wheel":
        x = tr * 0.5
        return (x + 0.95, spec.wheel_r * 0.72, spec.axle_f + 0.42), (x, spec.wheel_r * 0.58, spec.axle_f), 50, None
    if view == "detail":
        p, t = DETAIL[spec.key]
        return p, t, 58, None
    # extra views, not part of the eight
    if view == "front":
        return (0, H * 0.55, R * 3.2), (0, H * 0.48, 0), 36, None
    if view == "rear":
        return (0, H * 0.60, -R * 3.2), (0, H * 0.48, 0), 36, None
    if view == "side_r":
        return (-R * 3.2, H * 0.48, 0), (0, H * 0.48, 0), None, side
    if view == "front34r":
        return (-R * 1.75, R * 0.62, R * 2.0), (0, H * 0.44, L * 0.04), 36, None
    if view == "rear34l":
        return (R * 1.80, R * 0.62, -R * 2.1), (0, H * 0.46, -L * 0.04), 36, None
    raise KeyError(view)


def _material(name, color, rough=0.6, emission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if emission:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emission
    return m


def _mesh(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def studio(spec: VehicleSpec) -> dict:
    """Neutral cyclorama, softboxes and a metric floor grid."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("QA_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.42, 0.45, 0.50, 1)
    bg.inputs[1].default_value = 0.95
    grey = _material("QA_Cyc", (0.19, 0.20, 0.215), 0.75)
    n = 64
    ring = [(14 * math.cos(math.tau * i / n), 14 * math.sin(math.tau * i / n)) for i in range(n)]
    prof = [(1.0, 0.0)] + [(1 + 0.18 * math.sin(a), 2.5 * (1 - math.cos(a))) for a in
                          (math.radians(d) for d in range(15, 91, 15))] + [(1.18, 9.0)]
    verts = [(x * k, y * k, z) for k, z in prof for x, y in ring]
    faces = [tuple(range(n))]
    for r in range(len(prof) - 1):
        faces += [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for i in range(n)]
    cyc = _mesh("QA_Cyclorama", verts, faces, grey)
    for p in cyc.data.polygons:
        p.use_smooth = p.index > 0
    dark, light = _material("QA_GridMajor", (0.042, 0.046, 0.054), 0.8), _material("QA_GridMinor", (0.10, 0.11, 0.12), 0.8)
    gv, gf, mv, mf = [], [], [], []

    def line(v, f, x0, y0, x1, y1, z):
        o = len(v)
        v += [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
        f.append((o, o + 1, o + 2, o + 3))
    for i in range(-16, 17):
        major = i % 4 == 0
        w, z = (0.006, 0.0010) if major else (0.0025, 0.0007)
        v, f = (gv, gf) if major else (mv, mf)
        line(v, f, i * 0.25 - w, -4, i * 0.25 + w, 4, z)
        line(v, f, -4, i * 0.25 - w, 4, i * 0.25 + w, z)
    grid = [_mesh("QA_Grid", gv, gf, dark), _mesh("QA_GridMinor", mv, mf, light)]
    # height datums behind the vehicle every 0.5 m, seen by the side view only
    hv, hf = [], []
    for i in range(0, 6):
        o = len(hv)
        w = 0.006
        hv += [(-3.0, -4, i * 0.5 - w), (-3.0, 4, i * 0.5 - w), (-3.0, 4, i * 0.5 + w), (-3.0, -4, i * 0.5 + w)]
        hf.append((o, o + 1, o + 2, o + 3))
    wall = _mesh("QA_HeightWall", hv, hf, dark)
    k = spec.qa_radius / 2.0
    for name, pos, size, power, col in (
            ("Key", (4.6, 5.6, 4.2), (3.0, 3.0), 520, (1.0, 0.95, 0.88)),
            ("Fill", (-5.2, 3.6, 3.0), (3.5, 2.5), 190, (0.86, 0.92, 1.0)),
            ("Rim", (-2.4, 4.4, -5.6), (3.5, 1.6), 330, (1, 1, 1)),
            ("Low", (3.2, 0.9, 5.2), (2.6, 1.2), 95, (1.0, 0.98, 0.95)),
            ("LowSide", (5.4, 0.8, -1.0), (3.4, 1.1), 80, (0.95, 0.97, 1.0)),
            ("LowRear", (-3.6, 0.9, -5.0), (2.6, 1.2), 90, (0.96, 0.98, 1.0)),
            ("Top", (0.0, 6.2, 0.0), (2.0, 5.5), 260, (1, 1, 1))):
        ld = bpy.data.lights.new("QA_" + name, "AREA")
        ld.shape, ld.size, ld.size_y = "RECTANGLE", size[0] * max(k, 0.6), size[1] * max(k, 0.6)
        ld.energy, ld.color = power * max(k, 0.6) ** 2, col
        ld.specular_factor = {"Rim": 0.8, "Top": 0.8, "Key": 0.45}.get(name, 0.2)
        lo = bpy.data.objects.new("QA_" + name, ld)
        p = bl(pos) * max(k, 0.6)
        lo.location = p
        lo.rotation_euler = (bl((0, spec.height * 0.4, 0)) - p).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lo)
    cam = bpy.data.objects.new("QA_Camera", bpy.data.cameras.new("QA_Camera"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    return {"grid": grid, "wall": wall, "cyc": cyc, "cam": cam}


def wet_stage(rig: dict, spec: VehicleSpec, res: str) -> None:
    """Dusk forecourt for the lightbar look-dev frame: real reflections, no decals."""
    scene = bpy.context.scene
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.05, 0.07, 0.11, 1), 1.0
    for ob in bpy.data.objects:
        if ob.type == "LIGHT" and ob.name.startswith("QA_"):
            ob.data.energy *= 0.15
    m = bpy.data.materials.new("QA_WetAsphalt")
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links.new
    b = nt.nodes["Principled BSDF"]
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    puddle = nt.nodes.new("ShaderNodeTexNoise")
    puddle.inputs["Scale"].default_value = 0.9
    puddle.inputs["Detail"].default_value = 3.0
    L(geo.outputs["Position"], puddle.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.interpolation_type = "SMOOTHSTEP"
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.46, 0.58
    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.03, 0.42
    L(puddle.outputs["Fac"], ramp.inputs["Value"])
    # puddles only lie on level ground; the backdrop sweep stays matte
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    L(geo.outputs["True Normal"], sep.inputs[0])
    wall = nt.nodes.new("ShaderNodeMapRange")
    wall.inputs["From Min"].default_value, wall.inputs["From Max"].default_value = 0.995, 0.90
    L(sep.outputs["Z"], wall.inputs["Value"])
    rough = nt.nodes.new("ShaderNodeMath")
    rough.operation = "MAXIMUM"
    L(ramp.outputs["Result"], rough.inputs[0])
    L(wall.outputs["Result"], rough.inputs[1])
    L(rough.outputs[0], b.inputs["Roughness"])
    b.inputs["Base Color"].default_value = (0.028, 0.028, 0.029, 1)
    grit = nt.nodes.new("ShaderNodeTexNoise")
    grit.inputs["Scale"].default_value = 85.0
    grit.inputs["Detail"].default_value = 6.0
    L(geo.outputs["Position"], grit.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.004
    L(grit.outputs["Fac"], bump.inputs["Height"])
    L(ramp.outputs["Result"], bump.inputs["Strength"])
    L(bump.outputs["Normal"], b.inputs["Normal"])
    maps = ambientcg_cache.find_slot("asphalt", res)
    if maps:
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (0.5, 0.5, 1)
        L(geo.outputs["Position"], mp.inputs["Vector"])
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(maps["color"], check_existing=True)
        L(mp.outputs[0], t.inputs[0])
        dark = nt.nodes.new("ShaderNodeVectorMath")
        dark.operation = "SCALE"
        dark.inputs["Scale"].default_value = 0.45
        L(t.outputs[0], dark.inputs[0])
        L(dark.outputs[0], b.inputs["Base Color"])
    rig["cyc"].data.materials[0] = m


def configure(width, height, samples, device="CPU"):
    scene = bpy.context.scene
    r, c = scene.render, scene.cycles
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
    r.use_motion_blur = False
    r.use_persistent_data = True
    c.device = device
    c.samples = samples
    c.seed = 0
    c.use_animated_seed = False
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.03
    c.max_bounces, c.transparent_max_bounces, c.transmission_bounces = 8, 12, 8
    c.diffuse_bounces, c.glossy_bounces = 3, 4
    c.blur_glossy = 1.0
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 6.0
    c.use_denoising = False
    if bpy.app.build_options.cycles:
        try:
            c.denoiser = "OPENIMAGEDENOISE"
            c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
            c.use_denoising = True
        except TypeError:
            print("[qa] OpenImageDenoise is not in this build; rendering without denoise")
    vs = scene.view_settings
    vs.view_transform = "AgX"
    vs.look = "AgX - Medium High Contrast"
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"


def place_camera(cam, pos, target, fov, ortho, aspect):
    p, t = bl(pos), bl(target)
    cam.location = p
    d = t - p
    if abs(d.normalized().z) > 0.999:           # top plan: front of vehicle to the right
        cam.rotation_euler = Matrix(((0, 1, 0), (-1, 0, 0), (0, 0, 1))).to_euler()
    else:
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    data = cam.data
    data.clip_start, data.clip_end = 0.02, 100
    data.sensor_fit = "HORIZONTAL"
    if ortho:
        data.type, data.ortho_scale = "ORTHO", ortho * (1.0 if aspect >= 1 else 1.42)
    else:
        data.type = "PERSP"
        # the brief's FOVs are vertical (Three.js convention)
        data.angle = 2 * math.atan(math.tan(math.radians(fov) / 2) * aspect)


def render_views(spec, opts, views, size, samples, out_dir, device="CPU", wet=False, tag="", zoom=1.0, cam=None):
    w, h = size
    configure(w, h, samples, device)
    rig = studio(spec)
    if wet:
        wet_stage(rig, spec, opts.texture_res)
    scene = bpy.context.scene
    vehicle = [o for o in bpy.data.objects if o.type == "MESH" and not o.name.startswith("QA_")]
    paths = []
    for view in views:
        flat = view in ("side", "top", "side_r")
        for g in rig["grid"]:
            g.hide_render = wet or view in ("front34r", "rear34l")
        rig["wall"].hide_render = view != "side"
        override = None
        saved = []
        if view in ("clay", "wire"):
            override = _material("QA_" + view, (0.33, 0.33, 0.33), 0.78)
            if view == "wire":
                nt = override.node_tree
                wn = nt.nodes.new("ShaderNodeWireframe")
                wn.use_pixel_size = True
                wn.inputs[0].default_value = 0.6
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.inputs[6].default_value, mix.inputs[7].default_value = (0.5, 0.5, 0.5, 1), (0.02, 0.05, 0.12, 1)
                nt.links.new(wn.outputs[0], mix.inputs["Factor"])
                nt.links.new(mix.outputs[2], nt.nodes["Principled BSDF"].inputs["Base Color"])
            for o in vehicle:
                for i, s in enumerate(o.material_slots):
                    saved.append((o, i, s.material))
                    s.material = override
        pos, tgt, fov, ortho = cam or camera_for(spec, view)
        if not ortho and zoom != 1.0:
            fov = 2 * math.degrees(math.atan(math.tan(math.radians(fov) / 2) / zoom))
        place_camera(rig["cam"], pos, tgt, fov, ortho, w / h)
        rig["cyc"].hide_render = False
        # meter for pale bodies the way a photographer would
        pale = -0.65 if spec.key in ("compact_sedan", "ambulance") and not opts.body_color and not wet else 0.0
        if view == "detail" and cam is None and spec.track_f > 0:
            pale = 1.4                            # meter for the closed cabin
        if wet:
            pale = 0.9                            # dusk frame, lamps and lightbar carry it
        scene.view_settings.exposure = pale if not flat else 0.1
        idx = VIEW_NAMES.index(view) if view in VIEW_NAMES else 9
        path = os.path.join(out_dir, "%s_%d_%s%s%s.png" % (spec.key, idx, view, "_wet" if wet else "", tag))
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        paths.append(path)
        print("[qa] wrote", path)
        for o, i, m in saved:
            o.material_slots[i].material = m
    return paths


def pick_device() -> str:
    """GPU when Cycles exposes one, else CPU."""
    prefs = bpy.context.preferences.addons.get("cycles")
    if not prefs:
        return "CPU"
    p = prefs.preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL"):
        try:
            p.compute_device_type = kind
        except TypeError:
            continue
        p.get_devices()
        usable = [d for d in p.devices if d.type == kind]
        if usable:
            for d in p.devices:
                d.use = d.type == kind
            print("[qa] Cycles device:", kind, [d.name for d in usable])
            return "GPU"
    return "CPU"


def main():
    def extra(ap):
        ap.add_argument("--vehicle", required=True, choices=sorted(VEHICLES))
        ap.add_argument("--views", default=",".join(VIEW_NAMES), help="names or 0-7 indices")
        ap.add_argument("--size", default="960x540")
        ap.add_argument("--samples", type=int, default=24)
        ap.add_argument("--wet", action="store_true", help="dusk wet-asphalt stage")
        ap.add_argument("--tag", default="")
        ap.add_argument("--gpu", action="store_true")
        ap.add_argument("--zoom", type=float, default=1.0, help="narrows the FOV for closer inspection")
        ap.add_argument("--cam", help="px,py,pz,tx,ty,tz,fov in the spec frame; replaces the view camera")
        ap.add_argument("--out")
    a, opts = parse_build_args(extra=extra)
    spec = VEHICLES[a.vehicle]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    device = pick_device() if a.gpu else "CPU"
    objs = get_builder(a.vehicle)(opts)
    print("[qa] %s: %d triangles" % (a.vehicle, objs["Vehicle_Root"]["triangles"]))
    views = [VIEW_NAMES[int(v)] if v.isdigit() else v for v in a.views.split(",") if v]
    size = tuple(int(x) for x in a.size.lower().split("x"))
    out = a.out or output_dir("qa", "vehicles", a.vehicle)
    cam = None
    if a.cam:
        c = [float(x) for x in a.cam.split(",")]
        cam = (tuple(c[:3]), tuple(c[3:6]), c[6], None)
    render_views(spec, opts, views, size, a.samples, out, device, a.wet, a.tag, a.zoom, cam)


if __name__ == "__main__":
    main()
