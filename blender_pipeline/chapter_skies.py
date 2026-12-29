"""Skies of the film's chapters after the night hospital: monsoon overcast, late afternoon, golden dusk. Cycles.

    from . import chapter_skies
    chapter_skies.sky("monsoon", hdri="auto")          # sets the scene world, returns {"sun": lamp, "source": ...}
    chapter_skies.aerial(material, "dusk")             # far things fade into that sky's haze

    blender -b --factory-startup -P blender_pipeline/chapter_skies.py -- --check
    blender -b --factory-startup -P blender_pipeline/chapter_skies.py -- --still [--sky dusk] [--size 480x270] [--samples 16]

The hospital script takes the same names with `--sky`. `hdri`: "auto" uses a cached CC0 panorama where the preset wants
one (afternoon and dusk), "generated" never, or give a file. The sun of a panorama is found in the picture and the
whole sky is turned, so its light always comes from the preset's direction. The sun lamp then gives clean shadows.
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import os
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "blender_pipeline"

import bpy  # type: ignore
from mathutils import Vector as Vec  # type: ignore

from . import hospital_set_build as H
from .hospital_night import _scaled, _sum
from .vehicles import script_args
from .vehicles.qa_turntable_cycles import configure
from .vehicles.vehicle_config import cc0_dir, output_dir

# sun: elevation, azimuth in degrees (0 = +Y, away from a camera that looks along +Y; clockwise), W/m2, disc in degrees
# level: mean light of the upper sky; haze: colour and metres until it covers about two thirds
PRESETS = {
    "monsoon": dict(sun=(48, 150), kelvin=6900, watts=0.22, disc=50, level=(0.05, 0.40), panorama="", haze=((0.21, 0.23, 0.25), 210)),
    "afternoon": dict(sun=(30, 118), kelvin=5000, watts=3.0, disc=0.6, level=(0.12, 1.1), panorama="DaySkyHDRI066A", haze=((0.42, 0.50, 0.60), 900)),
    "dusk": dict(sun=(5, 24), kelvin=3100, watts=1.3, disc=1.2, level=(0.04, 0.60), panorama="EveningSkyHDRI046A", haze=((0.62, 0.30, 0.15), 420)),
}


def direction(elevation, azimuth):
    e, a = math.radians(elevation), math.radians(azimuth)
    return Vec((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))


def panorama_file(name):
    found = [f for r in ("8K", "4K", "2K", "1K") for f in sorted(glob.glob(os.path.join(cc0_dir(), "%s_%s" % (name, r), "*_HDR.exr")))]
    return found[0] if found else ""


def measure(path):
    """(image, mean luminance of the upper half, azimuth of the brightest place in radians)."""
    im = bpy.data.images.load(path, check_existing=True)
    w, h = 64, 32
    small = im.copy()
    small.scale(w, h)
    px = list(small.pixels)
    bpy.data.images.remove(small)
    lum = [0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2] for i in range(0, w * h * 4, 4)]
    top = lum[w * h // 2:]
    k = max(range(len(top)), key=top.__getitem__) % w
    turn = (0.5 - (k + 0.5) / w) * math.tau           # Blender's lat-long: the middle column looks along +X
    return im, sum(min(v, 8.0) for v in top) / len(top), math.pi / 2 - turn


def _turned(n, ray, angle):
    r = n.new("ShaderNodeVectorRotate", rotation_type="Z_AXIS")
    n.put(ray, r.inputs["Vector"])
    r.inputs["Angle"].default_value = angle
    return r.outputs[0]


def _cloud(n, plane, scale, detail, shift, a, b, towards):
    """(cover, how much the sun side is lit) of one deck; the lit side is where the cloud thins towards the sun."""
    at = lambda d: n.noise(_sum(n, plane, _scaled(n, (1.0, 1.0, 1.0), shift), _scaled(n, d, 1.0)), scale, detail)
    here, there = at((0, 0, 0)), at(towards)
    lit = n.op("ADD", 0.5, n.op("MULTIPLY", n.op("SUBTRACT", here, there), 7.0), clamp=True)
    return n.ramp(here, a, b), lit


def sky(name, hdri="auto", scene=None):
    p = PRESETS[name]
    scene = scene or bpy.context.scene
    sun = direction(*p["sun"])
    w = bpy.data.worlds.new("Sky_" + name)
    scene.world = w
    w.use_nodes = True
    n = H.Nodes(w.node_tree)
    bg = w.node_tree.nodes["Background"]
    ray = n.new("ShaderNodeTexCoord").outputs["Generated"]
    x, y, z = n.xyz(ray)
    up = n.op("MAXIMUM", z, 0.0)
    haze = lambda k: n.op("EXPONENT", n.op("MULTIPLY", up, -k))
    dot = n.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    n.put(ray, dot.inputs[0])
    dot.inputs[1].default_value = sun
    m = n.op("MAXIMUM", dot.outputs["Value"], 0.0)
    near = lambda k: n.op("POWER", m, k)
    plane = n.new("ShaderNodeCombineXYZ")
    for i, a in enumerate((x, y)):
        n.put(n.op("DIVIDE", a, n.op("ADD", up, 0.14)), plane.inputs[i])
    plane = plane.outputs[0]
    to = Vec((sun.x, sun.y, 0)).normalized() * 0.16

    path = {"generated": "", "auto": panorama_file(p["panorama"]) if p["panorama"] else ""}.get(hdri, hdri)
    if name == "monsoon":
        air = n.mix(haze(2.4), (0.070, 0.082, 0.100, 1), (0.300, 0.318, 0.330, 1))
        big, big_lit = _cloud(n, plane, 0.55, 9.0, 2.3, 0.36, 0.66, to)
        rag, rag_lit = _cloud(n, plane, 1.7, 8.0, 9.1, 0.44, 0.70, to)
        dark = n.mix(big_lit, (0.022, 0.028, 0.038, 1), (0.215, 0.228, 0.240, 1))
        total = n.mix(n.op("MULTIPLY", big, 0.92), air, dark)
        total = n.mix(n.op("MULTIPLY", rag, 0.62), total, n.mix(rag_lit, (0.062, 0.070, 0.084, 1), (0.155, 0.165, 0.176, 1)))
        rim = n.op("MULTIPLY", n.op("MULTIPLY", big, n.op("SUBTRACT", 1.0, big)), n.op("ADD", 0.25, near(5.0)))
        total = _sum(n, total, _scaled(n, (0.85, 0.90, 0.95), rim))
        streak = n.new("ShaderNodeCombineXYZ")          # rain hangs from the cloud in long pale curtains
        for i, a in enumerate((n.op("MULTIPLY", x, 11.0), n.op("MULTIPLY", y, 11.0), n.op("MULTIPLY", z, 0.8))):
            n.put(a, streak.inputs[i])
        veil = n.op("MULTIPLY", n.op("MULTIPLY", haze(7.0), n.ramp(n.noise(streak.outputs[0], 1.0, 4.0), 0.36, 0.68)), 0.75)
        total = n.mix(veil, total, (0.235, 0.250, 0.262, 1))
    elif name == "afternoon":
        t = n.new("ShaderNodeTexSky")                    # Rayleigh and Mie scattering
        if "NISHITA" in [i.identifier for i in t.bl_rna.properties["sky_type"].enum_items]:
            t.sky_type = "NISHITA"
            t.sun_disc, t.sun_elevation, t.sun_rotation = False, math.radians(p["sun"][0]), math.radians(p["sun"][1])
            t.air_density, t.dust_density, t.ozone_density = 1.15, 1.9, 1.3
        air = _scaled3(n, t.outputs[0], 0.085)
        if path:
            total = _sum(n, _panorama(n, path, ray, sun, 0.36, (1.0, 1.0, 1.0)), _scaled3(n, air, 0.22))
        else:
            cover, lit = _cloud(n, plane, 0.95, 9.0, 6.4, 0.50, 0.64, to)
            total = n.mix(n.op("MULTIPLY", cover, n.ramp(up, 0.0, 0.10, 0.35, 0.96)), air, n.mix(lit, (0.300, 0.330, 0.390, 1), (1.060, 0.985, 0.880, 1)))
        total = _sum(n, total, _scaled(n, (0.50, 0.42, 0.30), n.op("MULTIPLY", near(9.0), haze(2.0))))
    else:
        warm = n.op("ADD", 0.30, n.op("MULTIPLY", near(2.2), 0.95))
        amber = _sum(n, _scaled(n, (1.02, 0.395, 0.105), n.op("MULTIPLY", haze(4.6), warm)), _scaled(n, (0.300, 0.150, 0.150), n.op("MULTIPLY", haze(3.0), warm)))
        air = _sum(n, n.mix(haze(2.6), (0.026, 0.044, 0.125, 1), (0.090, 0.092, 0.150, 1)), amber)
        cover, lit = _cloud(n, plane, 1.05, 9.0, 14.2, 0.47, 0.68, to)
        fire = n.op("MULTIPLY", n.op("ADD", 0.12, near(3.0)), n.op("ADD", 0.35, lit))
        total = n.mix(n.op("MULTIPLY", cover, 0.86), air, _sum(n, _scaled(n, (1.05, 0.400, 0.150), fire), _scaled(n, (0.060, 0.052, 0.095), 1.0)))
        if path:                                         # the photograph brings the cloud shapes, the grade stays ours
            total = _sum(n, _scaled3(n, total, 0.80), _panorama(n, path, ray, sun, 0.075, (1.10, 0.92, 0.95)))
        total = _sum(n, total, _scaled(n, (2.6, 1.25, 0.42), near(260.0)))
    n.put(total, bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.0
    data = bpy.data.lights.new("SUN_" + name, "SUN")
    data.energy, data.color, data.angle = p["watts"], H.kelvin(p["kelvin"], 5600), math.radians(p["disc"])
    ob = bpy.data.objects.new(data.name, data)
    ob.rotation_euler = (-sun).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    w["sky"] = "%s, %s" % (name, os.path.basename(path) if path else "generated")
    return {"sun": ob, "world": w, "source": w["sky"], "direction": sun}


def _scaled3(n, vector, k):
    v = n.new("ShaderNodeVectorMath", operation="SCALE")
    n.put(vector, v.inputs[0])
    v.inputs["Scale"].default_value = k
    return v.outputs[0]


def _panorama(n, path, ray, sun, level, tint):
    im, mean, azimuth = measure(path)
    tex = n.new("ShaderNodeTexEnvironment")
    tex.image = im
    # both angles run clockwise from +Y; turning the ray by their difference brings the picture's sun to ours
    n.put(_turned(n, ray, math.atan2(sun.x, sun.y) - azimuth), tex.inputs["Vector"])
    v = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
    n.put(tex.outputs["Color"], v.inputs[0])
    v.inputs[1].default_value = [level / max(mean, 1e-6) * k for k in tint]
    low = n.new("ShaderNodeVectorMath", operation="MINIMUM")     # its own sun would double the lamp and make fireflies
    n.put(v.outputs[0], low.inputs[0])
    low.inputs[1].default_value = (6.0, 6.0, 6.0)
    return low.outputs[0]


def aerial(mat, name):
    """Air between the camera and far things: near, middle and far skylines separate."""
    colour, reach = PRESETS[name]["haze"]
    nt = mat.node_tree
    n = H.Nodes(nt)
    out = next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL")
    surface = out.inputs["Surface"].links[0].from_socket
    air, mix = n.new("ShaderNodeEmission"), n.new("ShaderNodeMixShader")
    air.inputs["Color"].default_value = (*colour, 1)
    seen = n.new("ShaderNodeLightPath").outputs["Is Camera Ray"]
    n.put(n.op("MULTIPLY", seen, n.op("SUBTRACT", 1.0, n.op("EXPONENT", n.op("DIVIDE", n.new("ShaderNodeCameraData").outputs["View Distance"], -reach)))), mix.inputs[0])
    n.put(surface, mix.inputs[1])
    n.put(air.outputs[0], mix.inputs[2])
    n.put(mix.outputs[0], out.inputs["Surface"])


# --------------------------------------------------------------------------
# Test yard, check and command line
# --------------------------------------------------------------------------
def yard(name):
    """Wet ground, three rows of houses and a water tank: enough to judge light, haze and reflection."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    res = sky(name, ARGS.hdri)
    walls = []
    for i, c in enumerate(("#B9AE98", "#A8745A", "#7F8F8C", "#C9C0AE")):
        mat = bpy.data.materials.new("wall%d" % i)
        mat.use_nodes = True
        b, n = mat.node_tree.nodes["Principled BSDF"], H.Nodes(mat.node_tree)
        x, y, z = n.xyz(n.pos())
        hole = lambda a, pitch, lo: n.op("GREATER_THAN", n.op("FRACT", n.op("DIVIDE", a, pitch)), lo)
        glass = n.op("MULTIPLY", n.op("MULTIPLY", hole(n.op("ADD", x, y), 2.4, 0.55), hole(z, 3.1, 0.52)), n.op("LESS_THAN", n.op("ABSOLUTE", n.xyz(n.new("ShaderNodeNewGeometry").outputs["Normal"])[2]), 0.5))
        n.put(n.mix(glass, H.srgb(c), (0.02, 0.025, 0.03, 1)), b.inputs["Base Color"])
        n.put(n.ramp(glass, 0.0, 1.0, 0.85, 0.08), b.inputs["Roughness"])
        aerial(mat, name)
        walls.append(mat)
    r = H.hash_float01
    for i in range(46):
        row = i % 3
        w, d, h = 7 + 7 * r(i, 1), 8.0, (6 + 7 * r(i, 2)) * (1, 1.25, 1.7)[row]
        cx, cy = (r(i, 3) - 0.5) * (60, 150, 330)[row], (34, 95, 230)[row] + 14 * r(i, 4)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, h / 2), scale=(w, d, h))
        bpy.context.object.data.materials.append(walls[int(r(i, 5) * 4) % 4])
    bpy.ops.mesh.primitive_plane_add(size=900)
    ground = bpy.context.object
    mat = bpy.data.materials.new("ground")
    mat.use_nodes = True
    b, n = mat.node_tree.nodes["Principled BSDF"], H.Nodes(mat.node_tree)
    wet = n.ramp(n.noise(n.pos(), 0.16, 5.0), 0.46, 0.53) if name != "afternoon" else n.ramp(n.noise(n.pos(), 0.16, 5.0), 0.62, 0.66)
    n.put(n.mix(wet, (0.10, 0.095, 0.09, 1), (0.030, 0.030, 0.032, 1)), b.inputs["Base Color"])
    n.put(n.ramp(wet, 0.0, 1.0, 0.90, 0.06), b.inputs["Roughness"])
    b.inputs["IOR"].default_value = 1.333
    ground.data.materials.append(mat)
    aerial(mat, name)
    bpy.ops.mesh.primitive_cylinder_add(radius=1.1, depth=1.6, location=(-4.2, 15, 5.4))
    bpy.context.object.data.materials.append(walls[2])
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-4.2 + 0.7 * sx, 15, 2.3), scale=(0.18, 0.18, 4.6))
        bpy.context.object.data.materials.append(walls[1])
    cam = bpy.data.objects.new("CAM_Sky", bpy.data.cameras.new("CAM_Sky"))
    bpy.context.scene.collection.objects.link(cam)
    cam.location, cam.data.lens = (0, 0, 1.7), 24
    cam.data.clip_end = 2000
    cam.rotation_euler = (math.radians(101), 0, 0)
    bpy.context.scene.camera = cam
    return res


def upper_light():
    """Mean colour of the upper sky, and of the sky low towards and away from the sun, from a 64 x 32 panorama picture."""
    s = bpy.context.scene
    cam = bpy.data.objects.new("probe", bpy.data.cameras.new("probe"))
    s.collection.objects.link(cam)
    cam.data.type = "PANO"
    cam.data.panorama_type = "EQUIRECTANGULAR"
    cam.rotation_euler, s.camera = (math.pi / 2, 0, 0), cam          # the middle looks along +Y
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = "CYCLES", 4, False
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 64, 32, 100
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.filepath = os.path.join(output_dir("qa", "skies"), "probe.exr")
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(s.render.filepath)
    px = list(im.pixels)
    bpy.data.images.remove(im)
    os.remove(s.render.filepath)
    pick = lambda rows, cols: [px[(r * 64 + c % 64) * 4 + k] for k in range(3) for r in rows for c in cols]
    mean = lambda v: [sum(v[i * len(v) // 3:(i + 1) * len(v) // 3]) * 3 / len(v) for i in range(3)]
    return mean, pick


def check(name, hdri):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    res = sky(name, hdri)
    p = PRESETS[name]
    mean, pick = upper_light()
    lum = lambda c: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    col = round(32 + p["sun"][1] / 360 * 64)             # clockwise from +Y is to the right
    dome, zenith = mean(pick(range(17, 32), range(64))), mean(pick(range(28, 32), range(64)))
    glow, away = mean(pick(range(17, 20), range(col - 3, col + 4))), mean(pick(range(17, 20), range(col + 29, col + 36)))
    rep = {"source": res["source"], "dome": [round(v, 3) for v in dome], "zenith": [round(v, 3) for v in zenith], "low_at_sun": [round(v, 3) for v in glow], "low_away": [round(v, 3) for v in away]}
    lo, hi = p["level"]
    if not lo < lum(dome) < hi:
        raise AssertionError("%s: sky light %.3f is outside %.2f to %.2f" % (name, lum(dome), lo, hi))
    if (res["sun"].matrix_basis.to_quaternion() @ Vec((0, 0, 1))).dot(res["direction"]) < 0.9999:
        raise AssertionError("%s: the sun lamp does not come from the sky's sun" % name)
    if name == "monsoon" and max(dome) / min(dome) > 1.45:
        raise AssertionError("monsoon: the cloud must stay grey, got %s" % rep["dome"])
    if name == "afternoon" and zenith[2] <= zenith[0]:
        raise AssertionError("afternoon: the zenith must be blue, got %s" % rep["zenith"])
    if name == "dusk" and not (glow[0] > 1.8 * glow[2] and zenith[2] > 1.2 * zenith[0] and lum(glow) > 1.5 * lum(away)):
        raise AssertionError("dusk: needs an amber horizon at the sun and an indigo zenith, got %s" % rep)
    return rep


def main():
    global ARGS
    ap = argparse.ArgumentParser(description="Chapter skies")
    ap.add_argument("--sky", action="append", choices=sorted(PRESETS), help="repeatable; default all")
    ap.add_argument("--hdri", default="auto", help="auto, generated or a file")
    ap.add_argument("--still", action="store_true")
    ap.add_argument("--check", action="store_true", help="light level, colours and sun direction of every sky, with and without panorama")
    ap.add_argument("--size", default="480x270")
    ap.add_argument("--samples", type=int, default=16)
    ap.add_argument("--tag", default="")
    ARGS = ap.parse_args(script_args())
    for name in ARGS.sky or PRESETS:
        if ARGS.check:
            for source in dict.fromkeys((ARGS.hdri, "generated")):
                print("[sky] check %s %s" % (name, json.dumps(check(name, source))))
        if ARGS.still:
            res = yard(name)
            w, h = (int(v) for v in ARGS.size.split("x"))
            configure(w, h, ARGS.samples, "CPU")
            bpy.context.scene.render.filepath = os.path.join(output_dir("qa", "skies"), "sky_%s%s.png" % (name, ARGS.tag))
            bpy.ops.render.render(write_still=True)
            print("[sky] %s (%s)" % (bpy.context.scene.render.filepath, res["source"]))


if __name__ == "__main__":
    main()
