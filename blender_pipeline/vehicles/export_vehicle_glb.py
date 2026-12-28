"""Export hero vehicles to GLB and prove the file survives a round trip (section 20.5).

    blender -b --factory-startup -P blender_pipeline/vehicles/export_vehicle_glb.py -- \
        --vehicle all [--detail hero|web] [--bake 0|1024|2048] [build options]

For each vehicle: build, measure, save the .blend, flatten or bake materials,
export, clear Blender, re-import the GLB and re-measure it. Two-wheelers are
exported upright with the stand folded; the parked lean angle travels as the
custom property `side_stand_lean_rad`. Exit code 1 when any assertion fails.
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    __package__ = "blender_pipeline.vehicles"

import bpy  # type: ignore
from mathutils import Matrix, Quaternion, Vector  # type: ignore

from . import VEHICLE_MODULES, get_builder, parse_build_args
from .vehicle_config import VEHICLES, assets_dir, output_dir
from .vehicle_geometry import world_bounds

DIM_TOL = 0.03
CONTACT_TOL = 0.0015
TWO_WHEELERS = ("commuter_scooter", "commuter_bike")


# --------------------------------------------------------------------------
# Measuring (spec frame: +Y up, +Z forward)
# --------------------------------------------------------------------------
def spec_verts(ob):
    mw = ob.matrix_world
    for v in ob.data.vertices:
        w = mw @ v.co
        yield Vector((w.x, w.z, -w.y))


def measure(spec, objs) -> dict:
    """Envelope, wheelbase, track and tyre contact against section 4.2."""
    lo, hi = world_bounds(objs.values(), spec.exclude_all)
    wlo, whi = world_bounds(objs.values(), spec.exclude_all + spec.exclude_width)
    full_lo, full_hi = world_bounds(objs.values())
    axle = {w: objs[w].matrix_world.translation for w in spec.wheels}
    axle = {k: Vector((p.x, p.z, -p.y)) for k, p in axle.items()}
    front = [p for k, p in axle.items() if k.endswith(("Front", "FL", "FR"))]
    rear = [p for k, p in axle.items() if k.endswith(("Rear", "RL", "RR"))]
    zf, zr = sum(p.z for p in front) / len(front), sum(p.z for p in rear) / len(rear)
    got = {"length": hi.z - lo.z, "width": whi.x - wlo.x, "height": hi.y - lo.y, "wheelbase": zf - zr}
    want = {k: getattr(spec, k) for k in got}
    for key, ps, target in (("track_f", front, spec.track_f), ("track_r", rear, spec.track_r)):
        if len(ps) == 2:
            got[key], want[key] = abs(ps[0].x - ps[1].x), target
    contact = {w: min(p.y for p in spec_verts(objs[w])) for w in spec.wheels}
    ok = all(abs(got[k] / want[k] - 1) <= DIM_TOL for k in got) and all(abs(c) <= CONTACT_TOL for c in contact.values())
    return {
        "measured": {k: round(v, 4) for k, v in got.items()}, "target": want,
        "error_pct": {k: round((got[k] / want[k] - 1) * 100, 2) for k in got},
        "tyre_min_y_mm": {k: round(v * 1000, 3) for k, v in contact.items()},
        "full_box": [[round(c, 4) for c in full_lo], [round(c, 4) for c in full_hi]], "ok": ok,
    }


# --------------------------------------------------------------------------
# Texture atlas
# --------------------------------------------------------------------------
def _is_cabin(ob) -> bool:
    return ob.name.startswith(("Wheel_", "Caliper_", "Interior_", "Seats_", "Steering_"))


def bake_atlases(objs, res: int, samples: int = 4) -> dict:
    """Bake base colour and ORM for two groups; returns {material: atlas}.

    Group 0 (body, trim, chassis) gets res x res, group 1 (wheels, cabin)
    half that. Both maps are emission bakes, with AO from the shader AO node,
    so metals keep their true base colour.
    """
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.device = "CPU"
    meshes = [o for o in objs.values() if o.type == "MESH"]
    result = {}
    for gi, (name, group, size) in enumerate((("body", [o for o in meshes if not _is_cabin(o)], res),
                                              ("cabin", [o for o in meshes if _is_cabin(o)], res // 2))):
        if not group:
            continue
        mats = {}
        for o in group:                        # a material shared by both groups needs its own copy
            for slot in o.material_slots:
                m = slot.material
                if gi:
                    if m not in mats:
                        mats[m] = m.copy()
                        mats[m].name = m.name + "_cabin"
                    slot.material = mats[m]
                else:
                    mats[m] = m
        bpy.ops.object.select_all(action="DESELECT")
        for o in group:
            lay = o.data.uv_layers.new(name="AtlasUV")
            o.data.uv_layers.active = lay
            lay.active_render = True
            o.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=1.5 / size, area_weight=0.0)
        bpy.ops.object.mode_set(mode="OBJECT")
        atlas = {}
        for kind in ("base", "orm"):
            img = bpy.data.images.new("%s_%s" % (name, kind), size, size, alpha=False)
            img.colorspace_settings.name = "sRGB" if kind == "base" else "Non-Color"
            atlas[kind] = img
            undo = []
            for m in mats.values():
                nt = m.node_tree
                b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
                out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
                tex, em = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeEmission")
                tex.image = img
                nt.nodes.active = tex
                extra = [tex, em]

                def feed(sock, dst):
                    if sock.is_linked:
                        nt.links.new(sock.links[0].from_socket, dst)
                    else:
                        dst.default_value = sock.default_value
                if kind == "base":
                    feed(b.inputs["Base Color"], em.inputs["Color"])
                else:
                    ao, comb = nt.nodes.new("ShaderNodeAmbientOcclusion"), nt.nodes.new("ShaderNodeCombineColor")
                    ao.inputs["Distance"].default_value = 0.18
                    ao.samples = 8
                    nt.links.new(ao.outputs["AO"], comb.inputs[0])
                    feed(b.inputs["Roughness"], comb.inputs[1])
                    feed(b.inputs["Metallic"], comb.inputs[2])
                    nt.links.new(comb.outputs[0], em.inputs["Color"])
                    extra += [ao, comb]
                nt.links.new(em.outputs[0], out.inputs["Surface"])
                undo.append((nt, b, out, extra))
            bpy.ops.object.bake(type="EMIT", margin=3, use_clear=True)
            for nt, b, out, extra in undo:
                nt.links.new(b.outputs[0], out.inputs["Surface"])
                for n in extra:
                    nt.nodes.remove(n)
            img.pack()
        for m in mats.values():
            result[m.name] = atlas
    return result


# --------------------------------------------------------------------------
# GLB container checks (independent of Blender's importer)
# --------------------------------------------------------------------------
def read_glb(path: str) -> dict:
    with open(path, "rb") as fh:
        magic, version, total = struct.unpack("<4sII", fh.read(12))
        if magic != b"glTF" or version != 2 or total != os.path.getsize(path):
            raise ValueError("Not a valid GLB 2.0 container")
        size, kind = struct.unpack("<I4s", fh.read(8))
        if kind != b"JSON":
            raise ValueError("First chunk is not JSON")
        return json.loads(fh.read(size))


def _node_worlds(doc: dict) -> dict:
    out = {}

    def walk(i, parent):
        n = doc["nodes"][i]
        if "matrix" in n:
            m = Matrix([n["matrix"][k::4] for k in range(4)])
        else:
            t, r, s = n.get("translation", (0, 0, 0)), n.get("rotation", (0, 0, 0, 1)), n.get("scale", (1, 1, 1))
            m = Matrix.LocRotScale(Vector(t), Quaternion((r[3], r[0], r[1], r[2])), Vector(s))
        out[i] = parent @ m
        for c in n.get("children", ()):
            walk(c, out[i])
    for i in doc["scenes"][doc.get("scene", 0)]["nodes"]:
        walk(i, Matrix.Identity(4))
    return out


def container_report(path: str, spec) -> dict:
    doc = read_glb(path)
    acc = doc["accessors"]
    tris = 0
    for n in doc["nodes"]:
        if "mesh" in n:
            for p in doc["meshes"][n["mesh"]]["primitives"]:
                tris += acc[p["indices"] if "indices" in p else p["attributes"]["POSITION"]]["count"] // 3
    external = [x["uri"] for x in doc.get("images", []) + doc.get("buffers", []) if "uri" in x and not x["uri"].startswith("data:")]
    worlds = _node_worlds(doc)
    contact = {}
    for i, n in enumerate(doc["nodes"]):       # raw +Y in the file, no importer involved
        if n.get("name") in spec.wheels:
            lows = []
            for p in doc["meshes"][n["mesh"]]["primitives"]:
                a = acc[p["attributes"]["POSITION"]]
                lows.append(min((worlds[i] @ Vector((x, y, z))).y for x in (a["min"][0], a["max"][0]) for y in (a["min"][1], a["max"][1])
                                for z in (a["min"][2], a["max"][2])))
            contact[n["name"]] = round(min(lows) * 1000, 3)
    return {
        "triangles": tris, "draw_calls": sum(len(doc["meshes"][n["mesh"]]["primitives"]) for n in doc["nodes"] if "mesh" in n),
        "materials": len(doc.get("materials", [])), "images": len(doc.get("images", [])), "external_files": external,
        "extensions": sorted(doc.get("extensionsUsed", [])), "raw_tyre_min_y_mm": contact,
    }


# --------------------------------------------------------------------------
# Pivot tests
# --------------------------------------------------------------------------
def _rotated(ob, axis: str, angle: float):
    """Spec-frame vertices of `ob` and its children after a local rotation."""
    keep = ob.matrix_basis.copy()
    bl_axis = {"x": "X", "y": "Z"}[axis]        # spec Y is Blender Z
    ob.matrix_basis = keep @ Matrix.Rotation(angle, 4, bl_axis)
    bpy.context.view_layer.update()
    pts = {o.name: list(spec_verts(o)) for o in [ob] + list(ob.children_recursive) if o.type == "MESH"}
    org = ob.matrix_world.translation.copy()
    ob.matrix_basis = keep
    bpy.context.view_layer.update()
    return pts, Vector((org.x, org.z, -org.y))


def _rigid(a, b) -> float:
    """Largest change of distance between sampled vertex pairs (shear check)."""
    n = len(a)
    step = max(1, n // 97)
    idx = list(range(0, n, step))
    return max(abs((a[i] - a[j]).length - (b[i] - b[j]).length) for i, j in zip(idx, idx[1:] + idx[:1]))


def pivot_tests(spec, objs) -> dict:
    out, ok = {}, True

    def note(name, passed, **info):
        nonlocal ok
        ok = ok and passed
        out[name] = dict(info, ok=passed)

    for w in spec.wheels:
        ob = objs[w]
        rest = list(spec_verts(ob))
        c = ob.matrix_world.translation
        c = Vector((c.x, c.z, -c.y))
        zt = spec.axle_f if w.endswith(("Front", "FL", "FR")) else spec.axle_r
        off = math.hypot(c.y - spec.wheel_r, c.z - zt)
        worst, shear = 0.0, 0.0
        for a in (0.35, 1.1, 2.4):
            pts, _ = _rotated(ob, "x", a)
            p = pts[w]
            worst = max(worst, abs(min(q.y for q in p)), abs(min(q.x for q in p) - min(q.x for q in rest)))
            shear = max(shear, _rigid(rest, p))
        # facets of an n-gon tyre rise by R(1 - cos(pi/n)) between vertices
        note(w, off < 5e-4 and worst < 0.0035 and shear < 1e-5, pivot_error_mm=round(off * 1000, 3), wobble_mm=round(worst * 1000, 3),
             shear_mm=round(shear * 1000, 5))
    for name in ("Steer_Front", "Steer_FL", "Steer_FR"):
        if name in objs:
            kids = [o for o in objs[name].children_recursive if o.type == "MESH"]
            rest = {o.name: list(spec_verts(o)) for o in kids}
            pts, _ = _rotated(objs[name], "y", 0.3)
            shear = max(_rigid(rest[k], pts[k]) for k in rest)
            note(name, bool(kids) and shear < 1e-5, moves=sorted(rest), shear_mm=round(shear * 1000, 5))
    for name, s in (("Door_Rear_L", 1), ("Door_Rear_R", -1)):
        if name in objs:
            rest = list(spec_verts(objs[name]))
            pts, org = _rotated(objs[name], "y", -s * math.radians(105))
            p = pts[name]
            swung = min(q.z for q in p) < spec.z_min - 0.55 and max(s * q.x for q in p) < 1.35
            note(name, swung and _rigid(rest, p) < 1e-5 and abs(org.x - s * 0.890) < 1e-3, open_min_z=round(min(q.z for q in p), 3),
                 shear_mm=round(_rigid(rest, p) * 1000, 5))
    if "Stretcher_Ramp" in objs:
        ob = objs["Stretcher_Ramp"]
        rest = list(spec_verts(ob))
        pts, org = _rotated(ob, "x", -(math.pi / 2 + math.asin(0.465 / 1.62)))
        p = pts["Stretcher_Ramp"]
        tip = min(q.y for q in p)
        note("Stretcher_Ramp", abs(tip) < CONTACT_TOL and abs(org.y - 0.465) < 1e-4 and abs(org.z + 2.365) < 1e-4 and _rigid(rest, p) < 1e-5,
             deployed_tip_y_mm=round(tip * 1000, 3), deployed_tip_z=round(min(q.z for q in p), 4))
    return {"ok": ok, "tests": out}


# --------------------------------------------------------------------------
# Pipeline
# --------------------------------------------------------------------------
def _clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _addon():
    if not hasattr(bpy.types, "EXPORT_SCENE_OT_gltf"):
        import addon_utils  # type: ignore
        addon_utils.enable("io_scene_gltf2", default_set=False)


def export_one(key: str, opts, bake: int = 0, save_blend: bool = True, web_glass: bool = True) -> dict:
    from .vehicle_materials import flatten_for_export

    spec = VEHICLES[key]
    if key in TWO_WHEELERS:
        opts = opts.with_(kickstand=False)
    _clear()
    _addon()
    objs = get_builder(key)(opts)
    before = measure(spec, objs)
    rep = {"vehicle": key, "detail": opts.detail, "locale": opts.locale, "build": before}
    if save_blend and opts.detail == "hero":
        path = os.path.join(assets_dir(), key + "_hero.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        rep["blend"] = path
    atlases = bake_atlases(objs, bake) if bake else {}
    for m in list(bpy.data.materials):
        flatten_for_export(m, atlases.get(m.name), web_glass=web_glass)
    glb = os.path.join(assets_dir(), "%s_%s.glb" % (key, opts.detail))
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True, export_apply=False, export_extras=True, export_normals=True,
                              export_animations=False, export_cameras=False, export_lights=False)
    rep["glb"] = glb
    rep["size_mb"] = round(os.path.getsize(glb) / 1e6, 3)
    rep["container"] = container_report(glb, spec)

    _clear()
    _addon()
    bpy.ops.import_scene.gltf(filepath=glb)
    bpy.context.view_layer.update()
    back = {o.name: o for o in bpy.data.objects}
    missing = [n for n in spec.required_nodes if n not in back]
    if not opts.saree_guard:
        missing = [n for n in missing if n != "SareeGuard_L"]
    scaled = [o.name for o in back.values() if max(abs(c - 1) for c in o.matrix_world.to_scale()) > 1e-5]
    after = measure(spec, back) if not missing else {"ok": False}
    drift = max(abs(after["measured"][k] - before["measured"][k]) for k in before["measured"]) if after["ok"] else None
    loose = [i.name for i in bpy.data.images if i.type == "IMAGE" and i.packed_file is None and i.size[0] == 0]
    piv = pivot_tests(spec, back) if not missing else {"ok": False}
    raw_ok = all(abs(v) <= CONTACT_TOL * 1000 for v in rep["container"]["raw_tyre_min_y_mm"].values()) and \
        len(rep["container"]["raw_tyre_min_y_mm"]) == len(spec.wheels)
    rep["roundtrip"] = {
        "missing_nodes": missing, "non_unit_scale": scaled, "after": after, "max_drift_m": drift, "unpacked_images": loose, "pivots": piv, "raw_contact_ok": raw_ok,
        "ok": not missing and not scaled and after["ok"] and before["ok"] and not loose and not rep["container"]["external_files"] and piv["ok"] and raw_ok,
    }
    rep["status"] = "Verified" if rep["roundtrip"]["ok"] else "FAILED"
    return rep


def main() -> int:
    def extra(ap):
        ap.add_argument("--vehicle", default="all", choices=["all"] + sorted(VEHICLE_MODULES))
        ap.add_argument("--bake", type=int, default=0, help="body atlas size in pixels; 0 exports flat material factors")
        ap.add_argument("--no-blend", action="store_true")
        ap.add_argument("--transmission", action="store_true", help="keep KHR_materials_transmission glass")
    a, opts = parse_build_args(extra=extra)
    bad = 0
    for key in (list(VEHICLE_MODULES) if a.vehicle == "all" else [a.vehicle]):
        rep = export_one(key, opts, a.bake, not a.no_blend, not a.transmission)
        path = os.path.join(output_dir("qa", "vehicles", key), "%s_%s_roundtrip.json" % (key, opts.detail))
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(rep, fh, indent=1, ensure_ascii=False)
        b, c = rep["build"], rep["container"]
        print("[export] %s %s: %s  %.2f MB  %d tris  %d draw calls  %d images" % (key, opts.detail, rep["status"], rep["size_mb"], c["triangles"], c["draw_calls"], c["images"]))
        print("[export]   measured %s  error%% %s" % (b["measured"], b["error_pct"]))
        print("[export]   tyre min y (mm) %s  raw file %s" % (b["tyre_min_y_mm"], c["raw_tyre_min_y_mm"]))
        if rep["status"] != "Verified":
            bad += 1
            r = rep["roundtrip"]
            print("[export]   missing=%s scaled=%s unpacked=%s after=%s" % (r["missing_nodes"], r["non_unit_scale"], r["unpacked_images"], r["after"]))
            print("[export]   failed pivots: %s" % {k: v for k, v in r["pivots"].get("tests", {}).items() if not v["ok"]})
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
