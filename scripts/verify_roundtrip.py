"""Writes a small calibration scene in every format Blender knows, reads it back and measures what came through.

    blender -b --factory-startup -noaudio -P scripts/verify_roundtrip.py -- --out <folder> [--only glb,fbx]

Normally started by scripts/verify_export_roundtrip.mjs, which adds the film rows and writes the final report.
The scene: a 1 m cube with four texture maps, a skinned figure with a two second walk and two shape keys, a 35 mm
camera that moves, and a leaf cut out by its alpha. Nothing is downloaded and nothing depends on chance.
"""
import json
import math
import os
import struct
import sys
import traceback

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def option(name, fallback=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else fallback


OUT = os.path.abspath(option("--out", "renders/roundtrip"))
ONLY = [x for x in (option("--only") or "").split(",") if x]
FRAMES = (0, 15, 30, 60)
LIMIT = {"scale": 0.002, "pivot": 0.002, "bone": 0.005, "shape": 0.003, "fov": 0.15, "camera": 0.005, "deform": 0.005}
BONES = ("Hips", "Spine", "Head", "LegL", "ShinL", "LegR", "ShinR")


# ---- The calibration scene -------------------------------------------------------------------------
def picture(name, colour, pixel, alpha=False, size=64):
    img = bpy.data.images.new(name, size, size, alpha=alpha)
    img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    px = []
    for y in range(size):
        for x in range(size):
            px.extend(pixel(x / size, y / size))
    img.pixels[:] = px
    img.filepath_raw = os.path.join(OUT, "textures", name + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def material(name, maps, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes["Principled BSDF"]
    for slot, img in maps.items():
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = img
        if slot == "Normal":
            bump = nodes.new("ShaderNodeNormalMap")
            links.new(tex.outputs["Color"], bump.inputs["Color"])
            links.new(bump.outputs["Normal"], shader.inputs["Normal"])
        else:
            links.new(tex.outputs["Color"], shader.inputs[slot])
            if alpha and slot == "Base Color":
                links.new(tex.outputs["Alpha"], shader.inputs["Alpha"])
    if alpha:
        mat.surface_render_method = "DITHERED"
    return mat


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps, scene.render.fps_base = 30, 1.0
    scene.frame_start, scene.frame_end = 0, 60
    scene.unit_settings.system, scene.unit_settings.scale_length = "METRIC", 1.0
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    os.makedirs(os.path.join(OUT, "textures"), exist_ok=True)
    check = lambda u, v: (int(u * 8) + int(v * 8)) % 2
    maps = {
        "Base Color": picture("cal_color", True, lambda u, v: (0.8, 0.35, 0.1, 1) if check(u, v) else (0.1, 0.3, 0.6, 1)),
        "Roughness": picture("cal_rough", False, lambda u, v: (0.25 + 0.5 * u,) * 3 + (1,)),
        "Metallic": picture("cal_metal", False, lambda u, v: (float(v > 0.5),) * 3 + (1,)),
        "Normal": picture("cal_normal", False, lambda u, v: (0.5 + 0.2 * math.sin(u * 25), 0.5, 0.95, 1)),
    }
    leaf_map = picture("cal_leaf", True, lambda u, v: (0.2, 0.5, 0.15, float((u - 0.5) ** 2 + ((v - 0.5) * 0.7) ** 2 < 0.1)), alpha=True)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    cube = bpy.context.object
    cube.name = cube.data.name = "CalCube"
    cube.data.transform(cube.matrix_world)
    cube.matrix_world.identity()
    cube.data.materials.append(material("CalPBR", maps))

    bpy.ops.mesh.primitive_plane_add(size=0.4, location=(-1.2, 0, 0.8), rotation=(math.radians(70), 0, 0.3))
    leaf = bpy.context.object
    leaf.name = leaf.data.name = "CalLeaf"
    leaf.data.materials.append(material("CalLeafAlpha", {"Base Color": leaf_map}, alpha=True))

    # Bones: hips, spine, head and two legs with knees. The figure is 1.7 m tall and stands on the floor.
    bpy.ops.object.armature_add(enter_editmode=True, location=(1.5, 0, 0))
    rig = bpy.context.object
    rig.name = rig.data.name = "CalRig"
    edit = rig.data.edit_bones
    edit.remove(edit[0])
    spots = {"Hips": ((0, 0, 0.9), (0, 0, 1.05), None), "Spine": ((0, 0, 1.05), (0, 0, 1.4), "Hips"), "Head": ((0, 0, 1.4), (0, 0, 1.7), "Spine"),
             "LegL": ((0.1, 0, 0.9), (0.1, -0.01, 0.48), "Hips"), "ShinL": ((0.1, -0.01, 0.48), (0.1, 0, 0.05), "LegL"),
             "LegR": ((-0.1, 0, 0.9), (-0.1, -0.01, 0.48), "Hips"), "ShinR": ((-0.1, -0.01, 0.48), (-0.1, 0, 0.05), "LegR")}
    for name, (head, tail, parent) in spots.items():
        b = edit.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = edit[parent]
    bpy.ops.object.mode_set(mode="OBJECT")

    verts, faces, groups = [], [], {n: [] for n in BONES}
    parts = [("Hips", 0, 0.85, 1.05, 0.15), ("Spine", 0, 1.05, 1.42, 0.17), ("Head", 0, 1.42, 1.7, 0.1), ("LegL", 0.1, 0.48, 0.88, 0.075), ("ShinL", 0.1, 0.0, 0.48, 0.055), ("LegR", -0.1, 0.48, 0.88, 0.075), ("ShinR", -0.1, 0.0, 0.48, 0.055)]
    for bone, x, z0, z1, r in parts:
        first = len(verts)
        for ring in range(5):
            for k in range(8):
                a = k * math.pi / 4
                verts.append((x + r * math.cos(a), r * 0.75 * math.sin(a), z0 + (z1 - z0) * ring / 4))
        for ring in range(4):
            for k in range(8):
                a, b = first + ring * 8 + k, first + ring * 8 + (k + 1) % 8
                faces.append((a, b, b + 8, a + 8))
        # The ends are quads as well: tangents cannot be worked out for larger faces.
        faces += [tuple(first + end + k for k in ring) for end, rings in ((0, ((3, 2, 1, 0), (7, 4, 3, 0), (7, 6, 5, 4))), (32, ((0, 1, 2, 3), (0, 3, 4, 7), (4, 5, 6, 7)))) for ring in rings]
        groups[bone] = list(range(first, first + 40))
    mesh = bpy.data.meshes.new("CalFigure")
    mesh.from_pydata(verts, [], faces)
    mesh.uv_layers.new(name="UVMap")
    for loop in mesh.loops:
        x, y, z = mesh.vertices[loop.vertex_index].co
        mesh.uv_layers[0].data[loop.index].uv = (0.5 + math.atan2(y, x) / 6.2832, z / 1.7)
    body = bpy.data.objects.new("CalFigure", mesh)
    bpy.context.collection.objects.link(body)
    body.parent = rig
    skin = bpy.data.materials.new("CalSkin")
    skin.use_nodes = True
    skin.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.5, 0.3, 0.2, 1)
    body.data.materials.append(skin)
    for bone, idx in groups.items():
        body.vertex_groups.new(name=bone).add(idx, 1.0, "REPLACE")
    body.modifiers.new("Armature", "ARMATURE").object = rig
    body.shape_key_add(name="Basis")
    smile, breathe = body.shape_key_add(name="Smile"), body.shape_key_add(name="Breathe")
    for i in groups["Head"]:
        smile.data[i].co.x *= 1.3
    for i in groups["Spine"]:
        breathe.data[i].co.y *= 1.25
    for f in range(0, 61, 5):
        smile.value = 0.5 - 0.5 * math.cos(f / 60 * math.tau)
        breathe.value = 0.5 - 0.5 * math.cos(f / 30 * math.tau)
        smile.keyframe_insert("value", frame=f)
        breathe.keyframe_insert("value", frame=f)

    # Two seconds of walking on the spot's path: legs swing, knees bend, the whole figure moves forward.
    for f in range(0, 61, 3):
        s = math.sin(f / 30 * math.tau)
        for name, angle in (("LegL", 0.45 * s), ("LegR", -0.45 * s), ("ShinL", -0.35 * max(0, -s)), ("ShinR", -0.35 * max(0, s)), ("Spine", 0.04 * s)):
            p = rig.pose.bones[name]
            p.rotation_mode = "XYZ"
            p.rotation_euler = (angle, 0, 0)
            p.keyframe_insert("rotation_euler", frame=f)
        hips = rig.pose.bones["Hips"]
        hips.location = (0, 0.02 * abs(s), 0.6 * f / 60)
        hips.keyframe_insert("location", frame=f)

    cam_data = bpy.data.cameras.new("CalCamera")
    cam_data.lens, cam_data.sensor_width, cam_data.sensor_fit = 35, 36, "HORIZONTAL"
    cam_data.clip_start, cam_data.clip_end = 0.1, 320
    cam = bpy.data.objects.new("CalCamera", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    cam.rotation_mode = "XYZ"
    for f in range(0, 61, 5):
        cam.location = (0.2 * f / 60, -6 + 2 * f / 60, 1.5)
        cam.rotation_euler = (math.radians(86), 0, 0.05 * f / 60)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
    for action in bpy.data.actions:
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "LINEAR"
    sun = bpy.data.objects.new("CalSun", bpy.data.lights.new("CalSun", "SUN"))
    sun.data.energy, sun.rotation_euler = 3, (0.7, 0.2, 0)
    bpy.context.collection.objects.link(sun)
    scene.frame_set(0)


# ---- Measuring -------------------------------------------------------------------------------------
def named(kind, word):
    """Importers rename and nest; the object is recognised by its type and by the name in the calibration scene."""
    found = [o for o in bpy.data.objects if o.type == kind and (word in o.name or word in o.data.name)]
    return found[0] if found else None


def corners(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    pts = [ev.matrix_world @ v.co for v in me.vertices]
    tris = len(me.loop_triangles)
    uv, n = bool(me.uv_layers), len(pts)
    ev.to_mesh_clear()
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    return {"min": lo, "max": hi, "tris": tris, "uv": uv, "verts": n}


def measure():
    scene = bpy.context.scene
    m = {"tris": {}, "uv": {}}
    scene.frame_set(0)
    bpy.context.view_layer.update()
    meshes = {w: named("MESH", w) for w in ("CalCube", "CalLeaf", "CalFigure")}
    for w, o in meshes.items():
        if o:
            c = corners(o)
            m["tris"][w], m["uv"][w] = c["tris"], c["uv"]
            if w == "CalCube":
                m["cubeSize"], m["cubeMinZ"] = [c["max"][i] - c["min"][i] for i in range(3)], c["min"][2]
    rig = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if rig:
        m["joints"] = len([b for b in rig.data.bones if b.name in BONES])
        m["extraBones"] = len(rig.data.bones) - m["joints"]
    cam = next((o for o in bpy.data.objects if o.type == "CAMERA"), None)
    m["bones"], m["camera"], m["figure"] = {}, {}, {}
    for f in FRAMES:
        scene.frame_set(f)
        bpy.context.view_layer.update()
        if rig:
            m["bones"][f] = {b.name: list(rig.matrix_world @ b.head) for b in rig.pose.bones if b.name in BONES}
        if cam:
            m["camera"][f] = {"at": list(cam.matrix_world.translation), "ahead": list(cam.matrix_world.to_quaternion() @ Vector((0, 0, -1)))}
        if meshes["CalFigure"]:
            c = corners(meshes["CalFigure"])
            m["figure"][f] = c["min"] + c["max"]
    if cam:
        d = cam.data
        wide = d.sensor_width if d.sensor_fit != "VERTICAL" else d.sensor_height * 16 / 9
        m["vFovDeg"] = math.degrees(2 * math.atan(wide * 9 / 16 / (2 * d.lens)))
    keys = meshes["CalFigure"] and meshes["CalFigure"].data.shape_keys
    if keys:
        base = keys.key_blocks[0]
        # The object's own scale is part of the size: some importers keep centimetres there.
        size = meshes["CalFigure"].matrix_world.to_scale()[0]
        m["shapes"] = {k.name: size * max((a.co - b.co).length for a, b in zip(k.data, base.data)) for k in keys.key_blocks[1:]}
    m["maps"] = maps()
    scene.frame_set(0)
    return m


def maps():
    """Every texture of a material: which input it feeds, how its colours are read and whether its pixels are there."""
    out = {}
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        shader = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not shader:
            continue
        for slot in ("Base Color", "Roughness", "Metallic", "Normal", "Alpha"):
            todo, seen = [l.from_node for l in shader.inputs[slot].links], set()
            while todo:
                node = todo.pop()
                if node in seen:
                    continue
                seen.add(node)
                if node.type == "TEX_IMAGE" and node.image:
                    out.setdefault(mat.name.split(".")[0], {})[slot] = {"space": node.image.colorspace_settings.name, "there": bool(node.image.has_data or len(node.image.pixels))}
                    continue
                todo += [l.from_node for i in node.inputs for l in i.links]
    return out


# ---- Comparing -------------------------------------------------------------------------------------
def far(a, b):
    return math.dist(a, b)


def compare(ref, got, can):
    """`can` names what the format is able to hold. The rest is listed as not carried instead of being judged."""
    rows, lost = [], []

    def row(name, value, limit, ok=None):
        rows.append({"check": name, "value": round(value, 5) if isinstance(value, float) else value, "limit": limit, "ok": bool(value <= limit if ok is None else ok)})

    if got.get("cubeSize"):
        row("largest error of the 1 m cube (m)", max(abs(v - 1) for v in got["cubeSize"]), LIMIT["scale"])
        row("cube above the floor (m)", abs(got["cubeMinZ"]), LIMIT["pivot"])
    else:
        row("cube found", "missing", "present", False)
    row("triangles", got["tris"], ref["tris"], got["tris"] == ref["tris"])
    row("UVs", got["uv"], ref["uv"], got["uv"] == ref["uv"])

    if "skeleton" in can:
        row("joints", got.get("joints", 0), ref["joints"], got.get("joints") == ref["joints"])
        worst = max((far(got["bones"][f].get(n, (9, 9, 9)), p) for f in FRAMES for n, p in ref["bones"][f].items()), default=9.0) if got["bones"] else 9.0
        row("largest joint error at frames 0, 15, 30, 60 (m)", worst, LIMIT["bone"])
    else:
        lost.append("skeleton")
    if "motion" in can:
        worst = max(max(abs(a - b) for a, b in zip(got["figure"][f], ref["figure"][f])) for f in FRAMES) if got["figure"] else 9.0
        row("largest error of the moving figure's outline (m)", worst, LIMIT["deform"])
    else:
        lost.append("animation")
    if "shapes" in can:
        have = got.get("shapes", {})
        worst = max(abs(have.get(n, 9.0) - v) for n, v in ref["shapes"].items())
        row("largest shape key error (m)", worst, LIMIT["shape"])
    else:
        lost.append("shape keys as controls")
    if "camera" in can:
        row("vertical field of view error (degrees)", abs(got.get("vFovDeg", 999) - ref["vFovDeg"]), LIMIT["fov"])
        worst = max((far(got["camera"][f]["at"], ref["camera"][f]["at"]) for f in FRAMES), default=9.0) if got["camera"] else 9.0
        row("largest camera position error (m)", worst, LIMIT["camera"])
        turn = max((math.degrees(Vector(got["camera"][f]["ahead"]).angle(Vector(ref["camera"][f]["ahead"]))) for f in FRAMES), default=180.0) if got["camera"] else 180.0
        row("largest camera direction error (degrees)", turn, LIMIT["fov"])
    else:
        lost.append("camera")
    wanted = {(m, s): v["space"] for m, slots in ref["maps"].items() for s, v in slots.items()}
    if "materials" in can:
        slots = can["materials"]
        have = {(m, s): v for m, x in got["maps"].items() for s, v in x.items()}
        need = {k: v for k, v in wanted.items() if k[1] in slots}
        missing = [f"{m}: {s}" for m, s in need if (m, s) not in have or not have[(m, s)]["there"]]
        # An alpha channel is never gamma encoded, so the setting does not touch it.
        wrong = [f"{m}: {s} read as {have[(m, s)]['space']}" for (m, s), space in need.items() if s != "Alpha" and (m, s) in have and (have[(m, s)]["space"] == "sRGB") != (space == "sRGB")]
        row("texture maps", "all there" if not missing else "missing " + ", ".join(missing), f"{len(need)} maps", not missing)
        row("colour maps sRGB, data maps linear", "right" if not wrong else ", ".join(wrong), "right", not wrong)
        lost += [f"{s} map" for s in sorted({k[1] for k in wanted} - set(slots))]
    else:
        lost.append("materials")
    return rows, lost


# ---- Formats ---------------------------------------------------------------------------------------
EVERYTHING = ("Base Color", "Roughness", "Metallic", "Normal", "Alpha")
FULL = {"skeleton": 1, "motion": 1, "shapes": 1, "camera": 1, "materials": EVERYTHING}


def where(name):
    return os.path.join(OUT, name)


def gltf(path, kind):
    # One animation for the whole scene. Separate ones for body, face and camera come back as three clips, of which a
    # viewer plays only the first.
    bpy.ops.export_scene.gltf(filepath=path, export_format=kind, export_yup=True, export_cameras=True, export_animations=True, export_animation_mode="SCENE", export_anim_scene_split_object=False, export_frame_range=True, export_force_sampling=True, export_morph=True, export_morph_animation=True, export_skins=True, export_tangents=True, export_texture_dir="textures_gltf" if kind == "GLTF_SEPARATE" else "")


def usd(path):
    bpy.ops.wm.usd_export(filepath=path, export_animation=True, export_armatures=True, export_shapekeys=True, export_cameras=True, export_materials=True, generate_preview_surface=True, export_textures_mode="NEW", overwrite_textures=True, relative_paths=True, convert_orientation=True, export_global_forward_selection="NEGATIVE_Z", export_global_up_selection="Y", evaluation_mode="RENDER")


def open_gltf(path):
    # Blender keeps the bones where the file puts them; guessing new tails would not move the joints either way.
    bpy.ops.import_scene.gltf(filepath=path)


FORMATS = {
    "blend": (lambda p: bpy.ops.wm.save_as_mainfile(filepath=p, copy=True), lambda p: bpy.ops.wm.open_mainfile(filepath=p), FULL),
    "fbx": (lambda p: bpy.ops.export_scene.fbx(filepath=p, global_scale=1.0, apply_unit_scale=True, apply_scale_options="FBX_SCALE_ALL", axis_forward="-Z", axis_up="Y", use_space_transform=True, mesh_smooth_type="FACE", use_tspace=True, add_leaf_bones=False, bake_anim=True, bake_anim_step=1.0, bake_anim_simplify_factor=0.0, bake_anim_use_nla_strips=False, bake_anim_use_all_actions=False, path_mode="COPY", embed_textures=True), lambda p: bpy.ops.import_scene.fbx(filepath=p, anim_offset=0.0, use_custom_normals=True), FULL),
    "glb": (lambda p: gltf(p, "GLB"), open_gltf, FULL),
    "gltf": (lambda p: gltf(p, "GLTF_SEPARATE"), open_gltf, FULL),
    "obj": (lambda p: bpy.ops.wm.obj_export(filepath=p, export_animation=False, forward_axis="NEGATIVE_Z", up_axis="Y", export_uv=True, export_normals=True, export_materials=True, export_pbr_extensions=False, path_mode="COPY"), lambda p: bpy.ops.wm.obj_import(filepath=p, forward_axis="NEGATIVE_Z", up_axis="Y"), {"materials": ("Base Color", "Alpha")}),
    "usdc": (usd, lambda p: bpy.ops.wm.usd_import(filepath=p, set_frame_range=True, import_cameras=True), FULL),
    "usda": (usd, lambda p: bpy.ops.wm.usd_import(filepath=p, set_frame_range=True, import_cameras=True), FULL),
    "abc": (lambda p: bpy.ops.wm.alembic_export(filepath=p, start=0, end=60, uvs=True, normals=True, face_sets=True, global_scale=1.0, evaluation_mode="RENDER", as_background_job=False), lambda p: bpy.ops.wm.alembic_import(filepath=p, set_frame_range=True, as_background_job=False), {"motion": 1, "camera": 1}),
}


def extra(kind, path):
    """What only the file itself can tell."""
    rows = []

    def row(name, value, limit, ok):
        rows.append({"check": name, "value": value, "limit": limit, "ok": bool(ok)})

    if kind == "usda":
        head = open(path, encoding="utf8").read(4000)
        row("upAxis and metersPerUnit in the file", [x.strip() for x in head.splitlines() if "upAxis" in x or "metersPerUnit" in x], 'Y, 1', 'upAxis = "Y"' in head and "metersPerUnit = 1\n" in head)
    if kind in ("glb", "gltf"):
        raw = open(path, "rb").read()
        doc = json.loads(raw[20:20 + struct.unpack("<I", raw[12:16])[0]] if kind == "glb" else raw)
        links = [x["uri"] for x in doc.get("images", []) + doc.get("buffers", []) if "uri" in x]
        if kind == "gltf":
            row("links stay beside the file and exist", links, "no .. and no missing file", links and all(".." not in u and not os.path.isabs(u) and os.path.exists(os.path.join(os.path.dirname(path), u)) for u in links))
        else:
            row("pictures packed inside", len(doc.get("images", [])), "at least 3, no links", len(doc.get("images", [])) >= 3 and not links)
        cam = doc["cameras"][0]["perspective"]
        # What Three.js will use: a PerspectiveCamera takes yfov as it stands.
        row("vertical field of view in the file (degrees)", round(math.degrees(cam["yfov"]), 3), "32.27 +- 0.15", abs(math.degrees(cam["yfov"]) - 32.269) < 0.15)
        cube = next(m for m in doc["meshes"] if "CalCube" in m["name"])
        box = doc["accessors"][cube["primitives"][0]["attributes"]["POSITION"]]
        row("cube in the file stands on y = 0 and is 1 m high", [box["min"][1], box["max"][1]], [0, 1], abs(box["min"][1]) < 0.002 and abs(box["max"][1] - 1) < 0.002)
        row("skin joints and morph targets in the file", [len(doc["skins"][0]["joints"]), max(len(p.get("targets", [])) for m in doc["meshes"] for p in m["primitives"])], [7, 2], len(doc["skins"][0]["joints"]) == 7 and max(len(p.get("targets", [])) for m in doc["meshes"] for p in m["primitives"]) == 2)
    if kind == "blend":
        gone = [i.name for i in bpy.data.images if i.source == "FILE" and not i.packed_file and not os.path.exists(bpy.path.abspath(i.filepath))]
        row("missing files", len(gone), 0, not gone)
    return rows


def verdict(rows, lost):
    return "FAIL" if any(not r["ok"] for r in rows) else "PARTIAL" if lost else "PASS"


# ---- Pictures --------------------------------------------------------------------------------------
def exr_channels(path):
    """Channel names and sample types from the header of an OpenEXR file: 0 whole number, 1 half, 2 float."""
    raw = open(path, "rb").read()
    if raw[:4] != b"\x76\x2f\x31\x01":
        return None, {}
    multipart, at, channels = raw[5] & 0x10, 8, {}
    text = lambda p: (raw[p:raw.index(b"\0", p)].decode(), raw.index(b"\0", p) + 1)
    while raw[at]:
        while raw[at]:
            name, at = text(at)
            _, at = text(at)
            size = struct.unpack("<i", raw[at:at + 4])[0]
            at += 4
            if name == "channels":
                p = at
                while raw[p]:
                    n, p = text(p)
                    channels[n] = struct.unpack("<i", raw[p:p + 4])[0]
                    p += 16
            at += size
        at += 1
        if not multipart:
            break
    return "0x762f3101", channels


def still(kind):
    """Known values, one of them five times brighter than white, saved and read again."""
    scene, size, path = bpy.context.scene, 32, where("still." + kind)
    img = bpy.data.images.new("still_" + kind, size, size, alpha=True, float_buffer=True)
    want = []
    for y in range(size):
        for x in range(size):
            want += [x / 31 * (5 if kind == "exr" else 1), y / 31, 0.25, 1.0 if x > 4 else 0.0]
    if kind == "png":  # A picture with alpha loses the colour under fully clear pixels in some programs; here it stays.
        img.alpha_mode = "STRAIGHT"
    img.colorspace_settings.name = "Linear Rec.709" if kind == "exr" else "Non-Color"
    img.pixels[:] = want
    s = scene.render.image_settings
    s.file_format, s.color_mode = ("OPEN_EXR", "RGBA") if kind == "exr" else ("PNG", "RGBA")
    s.color_depth = "16"
    if kind == "exr":
        s.exr_codec = "ZIP"
        img.file_format = "OPEN_EXR"
        img.save(filepath=path)
    else:
        img.file_format = "PNG"
        img.save(filepath=path)
    back = bpy.data.images.load(path)
    back.colorspace_settings.name = img.colorspace_settings.name
    back.alpha_mode = "STRAIGHT" if kind == "png" else "PREMUL"
    got = list(back.pixels)
    rows = [{"check": "size", "value": list(back.size), "limit": [size, size], "ok": list(back.size) == [size, size]}]
    seen = [i for i in range(len(want)) if want[i - i % 4 + 3] > 0]
    worst = max(abs(got[i] - want[i]) for i in seen)
    rows.append({"check": "largest error of a value", "value": round(worst, 5), "limit": 0.004, "ok": worst <= 0.004})
    alpha = max(abs(got[i] - want[i]) for i in range(3, len(want), 4))
    rows.append({"check": "alpha error", "value": round(alpha, 5), "limit": 0.004, "ok": alpha <= 0.004})
    if kind == "exr":
        magic, ch = exr_channels(path)
        rows.append({"check": "header and channels", "value": [magic, ch], "limit": "0x762f3101, R G B A", "ok": magic is not None and {"R", "G", "B", "A"} <= set(ch)})
        rows.append({"check": "brightest value kept", "value": round(max(got[0::4]), 3), "limit": 5, "ok": abs(max(got[0::4]) - 5) < 0.02})
    else:
        head = open(path, "rb").read(33)
        rows.append({"check": "bit depth and colour type in the file", "value": [head[24], head[25]], "limit": "8 or 16 bit, type 6 (RGBA)", "ok": head[24] in (8, 16) and head[25] == 6})
    return rows


def multilayer():
    """A small Cycles picture of the calibration scene with every pass in one file."""
    scene, view = bpy.context.scene, bpy.context.view_layer
    scene.render.engine = "CYCLES"
    scene.cycles.device, scene.cycles.samples, scene.cycles.seed = "CPU", 4, 7
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 96, 54, 100
    for p in ("z", "normal", "ambient_occlusion", "diffuse_direct", "diffuse_indirect", "glossy_direct", "glossy_indirect", "emit", "shadow", "cryptomatte_object"):
        name = "use_pass_" + p
        if hasattr(view, name):
            setattr(view, name, True)
    s = scene.render.image_settings
    s.file_format, s.color_depth, s.exr_codec = "OPEN_EXR_MULTILAYER", "32", "ZIP"
    scene.world = scene.world or bpy.data.worlds.new("World")
    path = where("layers.exr")
    scene.render.filepath = path
    scene.render.use_file_extension = False
    scene.frame_set(0)
    bpy.ops.render.render(write_still=True)
    magic, ch = exr_channels(path)
    layers = sorted({n.rsplit(".", 1)[0].split(".", 1)[-1] for n in ch})
    want = {"Combined": "Combined", "DiffDir": "DiffDir", "DiffInd": "DiffInd", "GlossDir": "GlossDir", "GlossInd": "GlossInd", "Emit": "Emit", "Depth": "Depth", "Normal": "Normal", "AO": "AO", "CryptoObject": "CryptoObject00"}
    missing = [n for n, x in want.items() if not any(l.endswith(x) for l in layers)]
    rows = [{"check": "header", "value": magic, "limit": "0x762f3101", "ok": magic is not None},
            {"check": "layers", "value": layers, "limit": list(want), "ok": not missing},
            {"check": "depth and object masks stored as 32-bit float", "value": sorted({ch[n] for n in ch if "Depth" in n or "Crypto" in n}), "limit": [2], "ok": all(ch[n] == 2 for n in ch if "Depth" in n or "Crypto" in n)}]
    img = bpy.data.images.load(path)
    img.size[0]  # Blender only finds out what the file is when it is first asked for something.
    rows.append({"check": "opens again as a layered picture", "value": img.type, "limit": "MULTILAYER", "ok": img.type == "MULTILAYER"})
    return rows, [] if any("Shadow" in l for l in layers) else ["shadow pass (Cycles in Blender 4 no longer writes one)"]


# ---- The run ---------------------------------------------------------------------------------------
def main():
    os.makedirs(OUT, exist_ok=True)
    build()
    source = where("fixture.blend")
    bpy.ops.wm.save_as_mainfile(filepath=source)
    ref = measure()
    results = {}
    for kind, (save, load, can) in FORMATS.items():
        if ONLY and kind not in ONLY:
            continue
        path = where("roundtrip." + kind)
        try:
            bpy.ops.wm.open_mainfile(filepath=source)
            save(path)
            if kind != "blend":
                bpy.ops.wm.read_factory_settings(use_empty=True)
                bpy.context.scene.render.fps = 30
            load(path)
            got = measure()
            rows, lost = compare(ref, got, can)
            rows += extra(kind, path)
            results[kind] = {"result": verdict(rows, lost), "bytes": os.path.getsize(path), "notCarried": lost, "checks": rows}
        except Exception as error:  # A format that cannot be written or read is a result too.
            traceback.print_exc()
            results[kind] = {"result": "FAIL", "error": str(error).strip().splitlines()[-1], "checks": []}
        print("ROUNDTRIP", kind, results[kind]["result"], flush=True)
    for kind in ("exr", "png", "exr-multilayer"):
        if ONLY and kind not in ONLY:
            continue
        try:
            bpy.ops.wm.open_mainfile(filepath=source)
            rows, lost = multilayer() if kind == "exr-multilayer" else (still(kind), [])
            results[kind] = {"result": verdict(rows, lost), "notCarried": lost, "checks": rows}
        except Exception as error:
            traceback.print_exc()
            results[kind] = {"result": "FAIL", "error": str(error).strip().splitlines()[-1], "checks": []}
        print("ROUNDTRIP", kind, results[kind]["result"], flush=True)
    with open(where("blender_results.json"), "w", encoding="utf8") as f:
        json.dump({"blender": bpy.app.version_string, "fixture": {"frames": FRAMES, "triangles": ref["tris"], "joints": ref["joints"], "vFovDeg": ref["vFovDeg"], "shapes": ref["shapes"]}, "formats": results}, f, indent=1)


main()
