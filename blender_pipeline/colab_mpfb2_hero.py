"""Hero humans for Blender 4.5.18 LTS Cycles: MPFB2 body, optical eyes, 12-zone skin, strand hair, layered cloth.

    blender -b --factory-startup --python-exit-code 1 -P blender_pipeline/colab_mpfb2_hero.py -- \
        --char father [--views turnaround,headshot,eye,hand,clip] [--tier 1] [--bake-cloth] [--save-blend]

    --check                 assertions only, nothing is rendered
    --standins              use the bodies of people_standins.py instead of MPFB2 (tests on a machine without it)

Drafts come first. Tiers 0 to 2 stay at or below 64 samples; they end with a list of pictures in
`renders_draft/<char>/REVIEW.json` and STOP there, for a person to look at. A final tier (3 or 4) needs --approved,
the review file of the same build, and a GPU with enough memory. Everything is written under MK_DRIVE_ROOT.

Units are metres. A figure stands on z = 0, faces -Y, and its left side is +X, as MPFB2 makes it. The mesh is
MakeHuman's hm08 in both modes, so one set of UV-space face landmarks fits every person and every age.
The MPFB2 calls live in character_mpfb2_rig.py, with the source files they were read from.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import subprocess
import sys
import time
from dataclasses import asdict, dataclass
from types import SimpleNamespace
from typing import Dict, Tuple

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "blender_pipeline"

import bpy  # type: ignore
import numpy as np
from mathutils import Matrix, Vector  # type: ignore
from mathutils.bvhtree import BVHTree  # type: ignore

from . import people_standins as people
from .character_mpfb2_rig import FPS, MpfbMissing, create_mpfb_human, enable_mpfb
from .colab_gpu_probe import enable_gpu_only
from .hospital_set_build import Nodes, kelvin
from .vehicles import script_args
from .vehicles.qa_turntable_cycles import configure
from .vehicles.vehicle_config import drive_root, output_dir
from .vehicles.vehicle_materials import srgb

BLENDER = (4, 5, 18)
V = Vector
MM = 0.001


# --------------------------------------------------------------------------
# Cast
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class Spec:
    key: str
    who: str                       # same person in src/humans/humanData.json
    male: float
    years: float
    height: float
    muscle: float
    weight: float
    face: Dict[str, float]         # MakeHuman detail shapes, as in scripts/humans/build_humans.py
    skin: str                      # sRGB midtone of an unlit cheek
    hair: Tuple[str, str]          # preset in HAIR, style
    beard: float                   # 0 none, 0.4 stubble shadow, 1 moustache
    wear: Tuple[Tuple[str, str, str], ...]   # garment, fabric, sRGB
    deep: bool = False             # Fitzpatrick V-VI scatter colour
    sweat: float = 0.0             # stress_sweat_factor at rest; the acting keys it
    props: Tuple[str, ...] = ()


_ARJUN = {"nose/nose-width1-decr": 0.2, "nose/nose-hump-incr": 0.25, "chin/chin-width-incr": 0.2, "head/head-oval": 0.45,
          "eyebrows/eyebrows-trans-down": 0.25, "mouth/mouth-lowerlip-volume-incr": 0.25}
_SHIRT = (("shirt", "cotton", "#8C9AA6"), ("trousers", "twill", "#33363B"), ("shoes", "leather", "#33261E"))
CAST: Dict[str, Spec] = {s.key: s for s in (
    Spec("father", "father", 1, 33, 1.76, 0.48, 0.55, {"head/head-square": 0.45, "nose/nose-hump-incr": 0.45, "chin/chin-prominent-incr": 0.3},
         "#A0704F", ("mature", "short"), 0.4, _SHIRT, sweat=0.35, props=("watch",)),
    Spec("nurse", "nurse", 0, 34, 1.62, 0.5, 0.56, {"head/head-round": 0.5, "chin/chin-width-decr": 0.2, "eyebrows/eyebrows-angle-up": 0.2},
         "#A97854", ("dark", "bun"), 0, (("tunic", "scrub", "#4F7F80"), ("trousers", "scrub", "#C9CFCC"), ("shoes", "leather", "#C9CAC5")), props=("badge", "clipboard")),
    Spec("doctor", "man_broad", 1, 47, 1.70, 0.5, 0.78, {"head/head-round": 0.6, "nose/nose-width1-incr": 0.5, "neck/neck-double-incr": 0.3},
         "#97684A", ("mature", "short"), 1, (("shirt", "cotton", "#C4CCD2"), ("trousers", "twill", "#2C3036"), ("shoes", "leather", "#241C18"), ("coat", "twill", "#DEDFDA")),
         props=("stethoscope", "pen")),
    Spec("mother", "mother", 0, 29, 1.60, 0.45, 0.52, {"head/head-oval": 0.7, "nose/nose-width1-decr": 0.35, "mouth/mouth-lowerlip-volume-incr": 0.3},
         "#AE7D59", ("dark", "loose"), 0, (("kurta", "cotton", "#C9BCA8"), ("trousers", "cotton", "#C9BCA8"), ("shawl", "wool", "#A9B09A")), sweat=0.05),
    Spec("bench_elder", "man_elder", 1, 66, 1.64, 0.42, 0.55, {"head/head-diamond": 0.5, "nose/nose-hump-incr": 0.5, "ears/@-ear-scale-incr": 0.4},
         "#8E6146", ("salt", "short"), 1, (("kurta", "khadi", "#B9AE98"), ("trousers", "cotton", "#C8C3B6"), ("shoes", "leather", "#4A3426"), ("shawl", "wool", "#6B5648")),
         deep=True, sweat=0.2, props=("spectacles",)),
    Spec("bench_aunt", "woman_mid", 0, 45, 1.57, 0.45, 0.66, {"head/head-round": 0.6, "nose/nose-width1-incr": 0.2},
         "#9C6D4D", ("salt", "bun"), 0, (("blouse", "cotton", "#6E3F42"), ("saree", "silk", "#7B5560"), ("shoes", "leather", "#4A3426"), ("pallu", "silk", "#7B5560")), sweat=0.2),
    Spec("arjun_02", "arjun_infant", 1, 1.0, 0.76, 0.5, 0.55, _ARJUN, "#B98A68", ("youth", "baby"), 0, (("kurta", "cotton", "#D3C9B4"), ("trousers", "cotton", "#D3C9B4"))),
    Spec("arjun_03", "arjun_child", 1, 4.5, 1.06, 0.5, 0.5, _ARJUN, "#B08160", ("youth", "short"), 0, (("shirt", "cotton", "#B7C3B0"), ("trousers", "cotton", "#5C5348"), ("shoes", "leather", "#3A2C22"))),
    Spec("arjun_04", "arjun_school", 1, 10.0, 1.40, 0.5, 0.45, _ARJUN, "#AB7B59", ("youth", "short"), 0, (("shirt", "cotton", "#D9DAD6"), ("trousers", "twill", "#2B3448"), ("shoes", "leather", "#1E1B19"))),
    Spec("arjun_05", "arjun_teen", 1, 16.0, 1.67, 0.38, 0.42, _ARJUN, "#A77654", ("youth", "short"), 0, _SHIRT),
    Spec("arjun_06", "arjun_young", 1, 26.0, 1.75, 0.46, 0.46, _ARJUN, "#A47351", ("youth", "short"), 0.25, _SHIRT),
    Spec("arjun_07", "arjun_family", 1, 41.0, 1.74, 0.44, 0.62, _ARJUN, "#9E6E4D", ("family", "short"), 0.4, _SHIRT),
    Spec("arjun_08", "arjun_old", 1, 76.0, 1.66, 0.38, 0.5, _ARJUN, "#96684A", ("old", "short"), 1,
         (("kurta", "khadi", "#CFC6B2"), ("trousers", "cotton", "#D4CFC3"), ("shoes", "leather", "#4A3426"), ("shawl", "wool", "#7A6A58")), deep=True, props=("spectacles",)),
)}

# The skin table of prompt 8.5. roughness low/high, specular, coat, SSS weight, SSS scale, pores, sheen, takes sweat,
# tint, then where it is: (u, distance from the midline, radius u, radius v) in hm08 UV space, u running crown to chin.
ZONES = (
    ("forehead",   0.28, 0.36, 0.56, 0.18, 0.42, 0.015, 0.80, 0.10, 1.0, (1.03, 1.00, 0.94), ((0.785, 0.0, 0.028, 0.050), (0.790, 0.045, 0.022, 0.028))),
    ("glabella",   0.30, 0.38, 0.54, 0.16, 0.44, 0.015, 0.70, 0.12, 0.5, (1.02, 0.98, 0.96), ((0.823, 0.0, 0.010, 0.014), (0.8225, 0.03, 0.006, 0.020))),
    ("temples",    0.42, 0.50, 0.46, 0.06, 0.44, 0.014, 0.50, 0.25, 1.0, (0.97, 1.00, 1.02), ((0.815, 0.085, 0.020, 0.020),)),
    ("eyelids",    0.30, 0.40, 0.52, 0.14, 0.54, 0.011, 0.25, 0.02, 0.0, (0.86, 0.82, 0.82), ((0.834, 0.031, 0.007, 0.018),)),
    ("under_eye",  0.36, 0.46, 0.48, 0.08, 0.50, 0.012, 0.25, 0.08, 0.0, (0.87, 0.84, 0.88), ((0.853, 0.030, 0.006, 0.017),)),
    ("cheeks",     0.46, 0.56, 0.45, 0.05, 0.50, 0.018, 0.85, 0.42, 0.0, (1.07, 0.97, 0.96), ((0.876, 0.056, 0.020, 0.024),)),
    ("nose",       0.24, 0.33, 0.60, 0.24, 0.52, 0.017, 1.40, 0.05, 0.8, (1.06, 0.97, 0.95), ((0.852, 0.0, 0.014, 0.007), (0.873, 0.0, 0.009, 0.009))),
    ("alae",       0.26, 0.36, 0.58, 0.20, 0.64, 0.019, 1.40, 0.02, 0.0, (1.06, 0.94, 0.92), ((0.880, 0.012, 0.006, 0.005),)),
    ("philtrum",   0.34, 0.44, 0.50, 0.10, 0.46, 0.014, 0.50, 0.18, 1.0, (0.97, 0.96, 0.96), ((0.892, 0.0, 0.006, 0.018),)),
    ("lips",       0.32, 0.46, 0.52, 0.12, 0.58, 0.010, 0.20, 0.00, 0.0, (1.00, 0.96, 0.98), ((0.9075, 0.0, 0.010, 0.018),)),
    ("chin_jaw",   0.38, 0.50, 0.48, 0.08, 0.42, 0.016, 0.80, 0.30, 0.0, (0.99, 0.98, 0.98), ((0.945, 0.0, 0.018, 0.030), (0.930, 0.070, 0.020, 0.035))),
    ("ears_hands_neck", 0.44, 0.56, 0.46, 0.05, 0.66, 0.020, 0.35, 0.32, 0.0, (1.0, 1.0, 1.0), ()),
)
THICK_SKIN = (0.46, 0.016)                      # neck and forearms: the 0.66 / 0.020 of the last row is for ears and fingers only
SWEAT = dict(rough=0.22, coat=0.36, coat_rough=0.16)
SCATTER = {False: (1.0, 0.35, 0.20), True: (1.0, 0.28, 0.16)}

# Principled Hair, prompt 12.2: melanin, redness, roughness, radial roughness, coat, cuticle degrees, share of grey strands
HAIR = {
    "youth":  (0.88, 0.14, 0.28, 0.34, 0.15, 2.5, 0.00), "dark": (0.90, 0.12, 0.24, 0.30, 0.25, 2.2, 0.00),
    "mature": (0.84, 0.12, 0.29, 0.35, 0.12, 2.7, 0.08), "family": (0.82, 0.12, 0.30, 0.36, 0.10, 2.8, 0.15),
    "old":    (0.14, 0.04, 0.36, 0.42, 0.05, 3.2, 0.80), "salt": (0.80, 0.08, 0.34, 0.38, 0.08, 3.0, 0.45),
}
HAIR_IOR = 1.55

# Cloth, prompt 13.3 mid values: gsm, tension, shear, bending, damping, friction, roughness, sheen, weave threads per metre
FABRIC = {
    "cotton":  (130, 23, 18, 0.8, 8, 6, 0.90, 0.25, 1900), "scrub": (162, 26, 20, 1.3, 9, 7, 0.88, 0.20, 1700),
    "khadi":   (200, 28, 23, 2.1, 10, 10, 0.93, 0.18, 900), "twill": (235, 36, 28, 3.5, 11, 10, 0.86, 0.22, 1300),
    "leather": (750, 95, 68, 27, 15, 16, 0.50, 0.05, 0), "silk": (75, 16, 11, 0.2, 5, 4, 0.41, 0.60, 2600),
    "wool":    (350, 36, 28, 4.5, 12, 15, 0.95, 0.75, 700),
}
# Prompt 21.2, the zero-clip contract
CLOTH = dict(quality=12, collision_quality=6, distance_min=0.004, self_distance_min=0.0025)
COLLIDER = dict(thickness_outer=0.004, thickness_inner=0.005, cloth_friction=0.5)
THICKNESS = 0.002
GAP = {"inner": 0.012, "lower": 0.014, "outer": 0.027}
LAYER = {"shirt": "inner", "blouse": "inner", "tunic": "inner", "kurta": "inner", "trousers": "lower", "saree": "outer",
         "coat": "outer", "shawl": "outer", "pallu": "outer", "shoes": "inner"}
SIMULATED = ("kurta", "coat", "shawl", "pallu")
PREROLL = 36                                    # settling frames before the first frame of a shot

ARKIT = ("browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekPuff cheekSquintLeft cheekSquintRight "
         "eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight "
         "eyeLookUpLeft eyeLookUpRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight "
         "mouthClose mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft "
         "mouthLowerDownRight mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower "
         "mouthShrugUpper mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight "
         "noseSneerLeft noseSneerRight tongueOut").split()
# Dormant speech slots for Hindi, Gujarati and English, under the names of MPFB2's visemes02 pack. They stay at 0:
# there is no voice yet. Each is a mix of the face keys above until that pack is installed.
VISEMES = {
    "viseme_sil": {}, "viseme_PP": {"mouthPressLeft": 0.7, "mouthPressRight": 0.7, "mouthClose": 0.4},
    "viseme_FF": {"mouthRollLower": 0.6, "mouthUpperUpLeft": 0.25, "mouthUpperUpRight": 0.25, "jawOpen": 0.08},
    "viseme_TH": {"jawOpen": 0.15, "tongueOut": 0.35}, "viseme_DD": {"jawOpen": 0.14, "mouthLowerDownLeft": 0.2, "mouthLowerDownRight": 0.2},
    "viseme_kk": {"jawOpen": 0.22}, "viseme_CH": {"mouthFunnel": 0.45, "jawOpen": 0.10},
    "viseme_SS": {"mouthStretchLeft": 0.3, "mouthStretchRight": 0.3, "jawOpen": 0.06}, "viseme_nn": {"jawOpen": 0.12},
    "viseme_RR": {"mouthPucker": 0.2, "jawOpen": 0.14}, "viseme_aa": {"jawOpen": 0.60},
    "viseme_E": {"jawOpen": 0.30, "mouthSmileLeft": 0.25, "mouthSmileRight": 0.25},
    "viseme_I": {"jawOpen": 0.16, "mouthStretchLeft": 0.35, "mouthStretchRight": 0.35},
    "viseme_O": {"jawOpen": 0.35, "mouthFunnel": 0.55}, "viseme_U": {"jawOpen": 0.14, "mouthPucker": 0.70},
}

# Prompt 18.5: width, height, samples, noise threshold, least GPU memory in GiB
TIERS = {0: (960, 540, 32, 0.040, 0), 1: (1280, 720, 64, 0.025, 0), 2: (1280, 720, 48, 0.030, 0),
         3: (1080, 1920, 192, 0.015, 20), 4: (2160, 3840, 384, 0.012, 40)}
BOUNCES = dict(max_bounces=8, diffuse_bounces=4, glossy_bounces=4, transmission_bounces=8, volume_bounces=2, transparent_max_bounces=12)


# --------------------------------------------------------------------------
# Body: one description for an MPFB2 human and for a stand-in
# --------------------------------------------------------------------------
FROM_BL = people.TO_BL.transposed()
FACE_V = 0.4818                                 # midline of the face in hm08 UV space


def kind(bone):
    b = bone.split(".")[0]
    if b.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal")):
        return "arm"
    if b.startswith(("foot", "toe")):
        return "foot"
    if b.startswith(("upperleg", "lowerleg")):
        return "leg"
    if b.startswith(("spine", "clavicle", "shoulder", "root", "pelvis", "breast")):
        return "torso"
    return "head"


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normals(co, faces):
    n = np.zeros_like(co)
    d = np.cross(co[faces[:, 2]] - co[faces[:, 0]], co[faces[:, 3]] - co[faces[:, 1]])
    for k in range(4):
        np.add.at(n, faces[:, k], d)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


class Body:
    """Rest-pose numbers of one person in Blender axes, plus the armature and the skin object."""

    def __init__(self, spec, arm, skin, co, faces, uv, w, hull, hull_faces, hull_w, eyes, bones, mode):
        self.spec, self.arm, self.skin, self.mode = spec, arm, skin, mode
        self.co, self.faces, self.uv = co, faces, uv
        self.hull, self.hull_faces, self.eyes = hull, hull_faces, eyes
        d = people._data()
        self.names = d["bones"]                 # the 67 bones the pose solver knows; others ride on their nearest parent
        self.at = {b: i for i, b in enumerate(self.names)}
        fold = np.zeros((len(bones), len(self.names)), "f")
        for i, b in enumerate(bones):
            q = arm.data.bones[b]
            while q.name not in self.at:
                q = q.parent
            fold[i, self.at[q.name]] = 1
        self.w, self.hull_w = w @ fold, hull_w @ fold
        self.kinds = np.array([kind(b) for b in self.names])
        self.region = self.kinds[self.w.argmax(1)]
        self.hull_region = self.kinds[self.hull_w.argmax(1)]
        self.nor, self.hull_nor = normals(co, faces), normals(hull, hull_faces)
        heads = [FROM_BL @ arm.data.bones[b].head_local for b in self.names]
        self.p = SimpleNamespace(name=spec.key, height=spec.height, heads=heads, tails=[FROM_BL @ arm.data.bones[b].tail_local for b in self.names],
                                 head=lambda b: heads[self.at[b]])
        self.k = spec.height / 1.75
        self.objects, self.garments, self.proxies = {}, {}, {}
        chin = co[(self.region == "head") & (np.abs(uv[:, 1] - FACE_V) < 0.01) & (np.abs(uv[:, 0] - 0.945) < 0.01)]
        self.face = float(self.bone("eye.L").z - chin[:, 2].mean()) / 0.107      # 1 for an adult face

    def bone(self, name):
        return self.arm.data.bones[name].head_local

    def skinned(self, pose, co, w):
        """Linear blend skinning in numpy, for contact and clearance checks. Returns figure-space Blender axes."""
        rot, joint = pose
        F = np.array(FROM_BL)
        q = co @ F.T
        R = np.array([r.to_matrix() for r in rot])
        t = np.array(joint) - np.einsum("bij,bj->bi", R, np.array(self.p.heads))
        out = np.einsum("vb,bij,vj->vi", w, R, q, optimize=True) + w @ t
        return out @ F


def dense(count, rows, bones):
    w = np.zeros((count, len(bones)), "f")
    for v, b, x in rows:
        w[v, b] += x
    s = w.sum(1)
    w[s == 0, bones.index("root")] = 1
    return w / np.maximum(w.sum(1), 1e-9)[:, None]


def quads(flat):
    return np.array(flat, dtype=np.int64).reshape(-1, 4)


def add_groups(ob, names, w):
    for j, b in enumerate(names):
        ids = np.nonzero(w[:, j] > 0.002)[0]
        if len(ids):
            g = ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)
            for v in ids:
                g.add([int(v)], float(w[v, j]), "REPLACE")


def mesh_object(name, co, faces, col, mats=(), face_mat=None, smooth_faces=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, c)) for c in co], [], [tuple(int(i) for i in f) for f in faces])
    for m in mats:
        me.materials.append(m)
    if face_mat is not None:
        me.polygons.foreach_set("material_index", np.asarray(face_mat, "i"))
    me.polygons.foreach_set("use_smooth", [smooth_faces] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def bind(ob, body, w=None, bone=None):
    """Follow the armature, by weights or as a whole with one bone. Preserve Volume keeps twisted forearms round."""
    if bone:
        ob.vertex_groups.new(name=bone).add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
    else:
        add_groups(ob, body.names, w)
    m = ob.modifiers.new("Armature", "ARMATURE")
    m.object, m.use_deform_preserve_volume = body.arm, True
    ob.parent = body.arm
    ob["mk_character"] = body.spec.key
    if body.mode == "standin":
        ob["mk_standin"] = True
    return ob


def body_from_standin(spec, col):
    """The CC0 MakeHuman body that src/humans uses. Torso skin is missing in that file, so clothes stay on."""
    d, p = people._data(), people.Person(spec.who)
    raw = d["raw"]["groups"]
    data = bpy.data.armatures.new(spec.key + "_Rig")
    arm = bpy.data.objects.new(spec.key + "_Rig", data)
    col.objects.link(arm)
    arm["mk_standin"] = True
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for i, b in enumerate(d["bones"]):
        e = data.edit_bones.new(b)
        e.head, e.tail = people.TO_BL @ p.heads[i], people.TO_BL @ p.tails[i]
        if e.length < 0.004:
            e.tail = e.head + V((0, 0, 0.02))
        if d["parents"][i] >= 0:
            e.parent = data.edit_bones[d["parents"][i]]
    bpy.ops.object.mode_set(mode="OBJECT")
    rest = np.array([tuple(v) for v in p.rest]) @ np.array(people.TO_BL).T
    allw = np.zeros((len(rest), len(d["bones"])), "f")
    ix, iw = np.array(d["index"]).reshape(-1, 4), np.array(d["weight"]).reshape(-1, 4) / 255
    for j in range(4):
        np.add.at(allw, (np.arange(len(rest)), ix[:, j]), iw[:, j])
    allw /= np.maximum(allw.sum(1), 1e-9)[:, None]

    def part(flat):
        ids, inv = np.unique(np.asarray(flat), return_inverse=True)
        return ids, inv.reshape(-1, 4)
    ids, faces = part(d["body"])
    eye_pts = rest[np.unique(d["eyes"])]
    head = np.array([kind(b) == "head" for b in d["bones"]])[allw.argmax(1)]
    lids = {s: allw[:, d["bones"].index("orbicularis03." + s)].astype(float) for s in "LR"}
    seat = seat_eyes(arm, rest, eye_pts, head, lids, spec.years)
    corner = np.array(people._ints(raw["body"]["cornerVert"], "H"))
    uv_all = np.array(people._ints(raw["body"]["cornerUv"], "H")).reshape(-1, 2) / 65535
    loops = np.array(people._ints(raw["body"]["quads"], "H"))
    uv = np.zeros((len(rest), 2))
    uv[corner[::-1]] = uv_all[::-1]
    hid, hfaces = part(d["tights"])
    skin = mesh_object(spec.key + "_Skin", rest[ids], faces, col)
    skin.data.uv_layers.new(name="UVMap").data.foreach_set("uv", uv_all[loops].astype("f").ravel())
    b = Body(spec, arm, skin, rest[ids], faces, uv[ids], allw[ids], rest[hid], hfaces, allw[hid], eye_pts, d["bones"], "standin")
    b.seat = seat
    bind(skin, b, b.w)
    return b


def body_from_mpfb(spec, col):
    arm, human = create_mpfb_human(spec.years, spec.height, spec.male, spec.muscle, spec.weight, spec.face, name=spec.key)
    human.name = human.data.name = spec.key + "_Skin"
    for ob in (arm, human):
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        col.objects.link(ob)
        ob["mk_character"] = spec.key
    me, n = human.data, len(human.data.vertices)
    co = np.empty(n * 3, "f")
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(float)
    bones = [b.name for b in arm.data.bones]
    order, names = {b: i for i, b in enumerate(bones)}, [g.name for g in human.vertex_groups]
    member = {g: np.zeros(n, bool) for g in ("body", "helper-tights", "helper-l-eye", "helper-r-eye")}
    rows = []
    for v in me.vertices:
        for g in v.groups:
            name = names[g.group]
            if name in order and g.weight:
                rows.append((v.index, order[name], g.weight))
            elif name in member:
                member[name][v.index] = True
    w = dense(n, rows, bones)
    polys = [tuple(p.vertices) for p in me.polygons]
    if any(len(p) != 4 for p in polys):
        raise AssertionError("hm08 should be all quads")
    polys = np.array(polys)

    def part(name):
        f = polys[member[name][polys].all(1)]
        ids, inv = np.unique(f, return_inverse=True)
        return ids, inv.reshape(-1, 4), f
    uv = np.zeros((n, 2))
    layer = me.uv_layers[0]
    layer.name = "UVMap"
    for lp, d in zip(reversed(me.loops), reversed(layer.data)):
        uv[lp.vertex_index] = d.uv
    faces = part("body")[2]
    eye_pts = co[member["helper-l-eye"] | member["helper-r-eye"]]
    head = np.array([kind(b) == "head" for b in bones])[w.argmax(1)] & member["body"]
    lids = {s: w[:, bones.index("orbicularis03." + s)].astype(float) for s in "LR"}
    seat = seat_eyes(arm, co, eye_pts, head, lids, spec.years)
    me.vertices.foreach_set("co", co.astype("f").ravel())
    hid, hfaces, _ = part("helper-tights")
    b = Body(spec, arm, human, co, faces, uv, w, co[hid], hfaces, w[hid], eye_pts, bones, "mpfb2")
    b.seat = seat
    for m in human.modifiers:
        if m.type == "ARMATURE":
            m.use_deform_preserve_volume = True
    human.data.materials.clear()
    return b


# --------------------------------------------------------------------------
# Skin
# --------------------------------------------------------------------------
def attribute(me, name, data):
    a = me.attributes.get(name) or me.attributes.new(name, "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.asarray(data, "f").ravel())


def curve_at(pts):
    x, y = zip(*pts)
    return lambda u: np.interp(u, x, y)


# Feature lines in hm08 UV space, from src/humans/hair.ts
HAIRLINE = curve_at(((0, 0.764), (0.03, 0.766), (0.052, 0.776), (0.066, 0.792), (0.08, 0.801), (0.094, 0.816), (0.104, 0.85), (0.116, 0.852), (0.124, 0.826), (0.166, 0.83), (0.174, 0.884), (0.2, 0.906), (0.3, 0.914)))
RECEDED = curve_at(((0, 0.752), (0.02, 0.748), (0.045, 0.735), (0.066, 0.752), (0.082, 0.792), (0.094, 0.816), (0.104, 0.846), (0.116, 0.846), (0.124, 0.826), (0.166, 0.83), (0.174, 0.884), (0.2, 0.906), (0.3, 0.914)))


def scalp_field(u, v, receding=False):
    o = np.abs(v - FACE_V)
    f = (RECEDED if receding else HAIRLINE)(o) - u
    return np.where((u < 0.6) | (u > 0.93) | (v < 0.145) | (v > 0.822), -1, f)


def brow_field(u, v):
    o = np.abs(v - FACE_V)
    t = np.clip((o - 0.0125) / 0.0385, 0, 1)
    mid = 0.8225 - 0.0062 * np.sin(np.minimum(1, t * 1.25) * np.pi * 0.62) + 0.0085 * np.maximum(0, t - 0.62) / 0.38
    half = 0.0036 * (1 - 0.7 * t ** 1.4) * np.minimum(1, 0.55 + t * 4)
    return np.where((o < 0.0125) | (o > 0.051), -1, 1 - np.abs(u - mid) / half)


def moustache_field(u, v):
    o = np.abs(v - FACE_V) / 0.0275
    return np.where(o > 1, -1, (1 - np.abs(u - (0.8895 + 0.0095 * o * o)) / (0.0062 * np.maximum(0.1, 1 - 0.6 * o ** 2))) * np.minimum(1, (1 - o) * 2))


def beard_field(u, v):
    o = np.abs(v - FACE_V)
    upper = np.where(o < 0.028, 0.884, 0.905 - 0.55 * (o - 0.028))
    return np.where((o > 0.108) | (u < 0.85) | (u > 0.985), -1, np.minimum(1, (u - upper) / 0.02) * np.minimum(1, (0.112 - o) / 0.012))


def zone_weights(body):
    """Share of every skin zone per vertex, rows adding up to 1."""
    u, o = body.uv[:, 0], np.abs(body.uv[:, 1] - FACE_V)
    face = (body.region == "head") & (o < 0.125) & (u > 0.74)
    w = np.zeros((len(u), len(ZONES)))
    for i, z in enumerate(ZONES):
        for cu, co_, ru, ro in z[11]:
            w[:, i] = np.maximum(w[:, i], np.exp(-((u - cu) / ru) ** 2 - ((o - co_) / ro) ** 2) * face)
    w **= 1.6                                   # tighter borders between neighbours
    w[:, -1] = 0.06 + 0.94 * ~face
    return w / w.sum(1)[:, None]


def hand_frame(body, s):
    """Rest directions of a hand: along the fingers, and out of the palm."""
    a, b, c = (np.array(body.bone(n + "." + s)) for n in ("finger3-1", "finger3-2", "finger2-1"))
    d = np.array(body.bone("finger5-1." + s))
    along = b - a
    palm = np.cross(c - d, along) * (1 if s == "L" else -1)
    # the thumb lies on the palm side
    if np.dot(palm, np.array(body.bone("finger1-3." + s)) - a) < 0:
        palm = -palm
    return along / np.linalg.norm(along), palm / np.linalg.norm(palm)


def paint_skin(body):
    """Zone numbers, tints, nails and thin parts as point attributes. The shader only reads them."""
    w = zone_weights(body)
    tab = np.array([[(z[1] + z[2]) / 2, z[3], z[4], z[5], z[6], z[7], z[8], z[9]] for z in ZONES])
    val = w @ tab
    tint = w @ np.array([z[10] for z in ZONES])
    u, v = body.uv[:, 0], body.uv[:, 1]
    o, head = np.abs(v - FACE_V), body.region == "head"
    ear = head * smooth(0.128, 0.142, o) * smooth(0.79, 0.81, u) * (1 - smooth(0.90, 0.92, u))
    bones = np.array(body.names)[body.w.argmax(1)]
    finger, nail = np.array([b.startswith("finger") for b in bones]).astype(float), np.zeros(len(u))
    lighter = np.zeros(len(u))
    for s in "LR":
        along, palm = hand_frame(body, s)
        hand = np.array([b.endswith("." + s) and b.startswith(("finger", "wrist")) for b in bones])
        lighter += hand * smooth(0.0, 0.6, body.nor @ palm)
        for f in range(1, 6):
            tip = np.array(body.arm.data.bones["finger%d-3.%s" % (f, s)].tail_local)
            base = np.array(body.bone("finger%d-3.%s" % (f, s)))
            ax = (tip - base) / np.linalg.norm(tip - base)
            back = -palm if f > 1 else -(palm - ax * (palm @ ax))
            if f == 1:                          # a thumb nail faces away from the index finger, half turned to the back
                back = -np.cross(ax, np.cross(np.array(body.bone("finger2-1." + s)) - base, ax))
                back = back / np.linalg.norm(back) - 0.6 * palm
            back = back / np.linalg.norm(back)
            on = np.array([b == "finger%d-3.%s" % (f, s) for b in bones])
            x = (body.co - base) @ ax / np.linalg.norm(tip - base)
            nail = np.maximum(nail, on * smooth(0.55, 0.78, body.nor @ back) * smooth(0.38, 0.50, x))
        for f in range(2, 6):                   # darker knuckles
            for j in (1, 2):
                c = np.array(body.bone("finger%d-%d.%s" % (f, j, s)))
                r = np.exp(-(np.linalg.norm(body.co - c, axis=1) / (0.010 * body.k)) ** 2) * hand * (body.nor @ palm < 0)
                tint *= (1 - np.outer(r, (0.10, 0.15, 0.16)))
    thin = np.maximum(ear, finger * 0.8)
    val[:, 3] += (THICK_SKIN[0] - val[:, 3]) * w[:, -1] * (1 - thin)
    val[:, 4] += (THICK_SKIN[1] - val[:, 4]) * w[:, -1] * (1 - thin)
    tint *= 1 + np.outer(lighter, (0.24, 0.26, 0.28))
    tint *= 1 + np.outer(ear, (0.06, -0.02, -0.03))
    spec = body.spec
    if spec.beard:                              # follicle shadow under the stubble
        b = np.maximum(np.clip(beard_field(u, v), 0, 1), np.clip(moustache_field(u, v), 0, 1)) * head
        tint *= 1 - np.outer(b * 0.42 * min(1, spec.beard + 0.3), (0.95, 0.85, 0.72))
    roots = smooth(-0.003, 0.012, scalp_field(u, v, spec.years > 60)) * head
    if spec.hair[1] == "baby":
        roots *= 0.4
    tint *= 1 - np.outer(roots * (0.74 if HAIR[spec.hair[0]][6] < 0.5 else 0.30), (1, 1, 1))       # scalp under the hair never glows
    val[:, 6] *= 1 - roots
    crease = np.exp(-((u - 0.822) / 0.010) ** 2 - (o / 0.012) ** 2) * head                     # frown lines
    lines = np.exp(-((u - 0.790) / 0.020) ** 2 - (o / 0.055) ** 2) * head * (1 - roots)        # forehead lines
    me = body.skin.data
    attribute(me, "skin_a", val[:, :4])
    attribute(me, "skin_b", np.stack([val[:, 4] * 20, val[:, 5] / 2, val[:, 6], val[:, 7]], 1))
    attribute(me, "skin_c", np.concatenate([tint / 1.6, head[:, None] * 1.0], 1))
    attribute(me, "skin_d", np.stack([nail, thin, crease, lines], 1))
    zone = me.attributes.get("skin_zone") or me.attributes.new("skin_zone", "INT", "POINT")
    zone.data.foreach_set("value", w.argmax(1).astype("i"))
    return w


def put(node, name, value, nt=None):
    """Set or link a socket by its 4.2+ name; an unknown name is an error, never a silent miss."""
    if name not in node.inputs:
        raise KeyError("%s has no socket %r in Blender %s" % (node.bl_idname, name, bpy.app.version_string))
    if hasattr(value, "is_linked"):
        (nt or node.id_data).links.new(value, node.inputs[name])
    else:
        node.inputs[name].default_value = value


def new_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    return mat, Nodes(mat.node_tree), mat.node_tree.nodes["Principled BSDF"]


def skin_material(spec):
    """Random Walk skin driven by the painted zones. Two named values are keyed by the acting:
    `stress_sweat_factor` (0 calm .. 0.55 waiting) and `wrinkle_tension` (0 .. 1)."""
    mat, n, b = new_material("Skin_" + spec.key)
    b.subsurface_method = "RANDOM_WALK"

    def attr(name):
        a = n.new("ShaderNodeAttribute", attribute_name=name)
        c = n.new("ShaderNodeSeparateColor")
        n.put(a.outputs["Color"], c.inputs[0])
        return (*c.outputs, a.outputs["Alpha"])
    rough, spec_l, coat, sss = attr("skin_a")
    scale, pore, sheen, sweat_zone = attr("skin_b")
    tint = n.new("ShaderNodeAttribute", attribute_name="skin_c")
    nail, thin, crease, lines = attr("skin_d")

    def value(name, x):
        v = n.new("ShaderNodeValue", name=name, label=name)
        v.outputs[0].default_value = x
        return v.outputs[0]
    stress, tension = value("stress_sweat_factor", spec.sweat), value("wrinkle_tension", 0.0)
    uv = n.new("ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]     # UVs, so nothing swims when the face moves
    x, y, _ = n.xyz(uv)
    size = 0.9 * spec.height / 1.75                                 # metres per UV unit on the face, near enough
    mottle, broad = n.noise(uv, 260 * size, 4), n.noise(uv, 45 * size, 3)

    # colour: tone x zone tint x blood and melanin mottling, then lips and nails
    tone = np.array(srgb(spec.skin)[:3])
    tone = tuple(float(c) for c in tone + ((tone @ (0.21, 0.72, 0.07)) - tone) * 0.30) + (1.0,)     # scattering adds the red back
    col = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
    n.put(tint.outputs["Color"], col.inputs[0])
    col.inputs[1].default_value = [1.6 * c for c in tone[:3]]
    vary = n.new("ShaderNodeCombineXYZ")
    m = n.op("ADD", n.op("MULTIPLY", n.op("SUBTRACT", mottle, 0.5), 0.30), n.op("MULTIPLY", n.op("SUBTRACT", broad, 0.5), 0.22))
    for i, k in enumerate((0.55, 1.0, 1.05)):
        n.put(n.op("MULTIPLY_ADD", m, k, 1.0), vary.inputs[i])
    mul = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
    n.put(col.outputs[0], mul.inputs[0])
    n.put(vary.outputs[0], mul.inputs[1])
    if spec.years > 55:                                             # sun spots
        spots = n.op("MULTIPLY", n.ramp(n.noise(uv, 150, 2), 0.64, 0.74), 0.30)
        base = n.mix(spots, mul.outputs[0], tuple(0.45 * c for c in tone[:3]) + (1,))
    else:
        base = mul.outputs[0]
    o = n.op("DIVIDE", n.op("ABSOLUTE", n.op("SUBTRACT", y, FACE_V)), 0.0212)
    s = n.op("SQRT", n.op("MAXIMUM", 0.0, n.op("SUBTRACT", 1.0, n.op("MULTIPLY", o, o))))
    top = n.op("SUBTRACT", x, n.op("SUBTRACT", 0.9065, n.op("MULTIPLY", s, 0.0105)))
    low = n.op("SUBTRACT", n.op("MULTIPLY_ADD", s, 0.0195, 0.9075), x)
    edge = n.op("ADD", n.op("DIVIDE", n.op("MINIMUM", top, low), 0.004), n.op("MULTIPLY", n.op("SUBTRACT", mottle, 0.5), 0.5))
    lip = n.op("MULTIPLY", n.ramp(edge, -0.25, 0.9), n.op("MULTIPLY", n.ramp(s, 0.02, 0.35), tint.outputs["Alpha"]))
    upper = n.ramp(x, 0.904, 0.910, 0.82, 1.0)                      # the upper lip is a little darker
    lip_col = n.new("ShaderNodeVectorMath", operation="SCALE")
    lip_col.inputs[0].default_value = (tone[0] * 0.86, tone[1] * 0.52, tone[2] * 0.60)
    n.put(upper, lip_col.inputs["Scale"])
    base = n.mix(n.op("MULTIPLY", lip, 0.78), base, lip_col.outputs[0])
    base = n.mix(n.op("MULTIPLY", nail, 0.65), base, (min(1, tone[0] * 1.55), min(1, tone[1] * 1.62), min(1, tone[2] * 1.70), 1))
    put(b, "Base Color", base)

    # oil and sweat: prompt 8.5, only where the zone takes it
    wet = n.op("MULTIPLY", sweat_zone, n.op("MULTIPLY", stress, 1.35), clamp=True)
    patch = n.op("MULTIPLY", wet, n.ramp(n.op("ADD", n.op("MULTIPLY", broad, 0.6), n.op("MULTIPLY", mottle, 0.4)), 0.40, 0.60, 0.10, 1.0))
    r = n.op("ADD", rough, n.op("MULTIPLY", n.op("SUBTRACT", mottle, 0.5), 0.26))
    if spec.years > 55:
        r = n.op("ADD", r, 0.08)

    def lerp(a, to, f):
        return n.op("ADD", a, n.op("MULTIPLY", n.op("SUBTRACT", to, a), f))
    r = lerp(lerp(r, SWEAT["rough"], patch), 0.18, nail)
    put(b, "Roughness", r)
    put(b, "Coat Weight", lerp(lerp(coat, SWEAT["coat"], patch), 0.75, nail))
    put(b, "Coat Roughness", SWEAT["coat_rough"])
    put(b, "Specular IOR Level", spec_l)
    put(b, "IOR", 1.40)
    put(b, "Sheen Weight", sheen)
    put(b, "Sheen Roughness", 0.65)
    put(b, "Subsurface Weight", n.op("MULTIPLY", sss, n.op("SUBTRACT", 1.0, n.op("MULTIPLY", nail, 0.5))))
    put(b, "Subsurface Scale", n.op("MULTIPLY", scale, 0.05 * min(1.0, spec.height / 1.6)))
    # +4 % haemoglobin: keeps cheeks warm under 4600 K tubes
    put(b, "Subsurface Radius", tuple(c * k for c, k in zip(SCATTER[spec.deep], (1.04, 1.0, 1.01))))

    # relief: pores, lip fissures, age lines, tension lines, sweat beads
    cell, _ = n.cells(uv, 1500 * size)
    h = n.op("MULTIPLY", n.op("ADD", n.ramp(cell, 0.0, 0.45, -1.0, 0.0), n.op("MULTIPLY", mottle, 0.8)), n.op("MULTIPLY", pore, 2.0))
    nor = n.bump(h, 0.00009, 0.55)
    fissure = n.new("ShaderNodeTexNoise")
    stretch = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
    n.put(uv, stretch.inputs[0])
    stretch.inputs[1].default_value = (120, 1400, 1)
    n.put(stretch.outputs[0], fissure.inputs["Vector"])
    nor = n.bump(n.op("MULTIPLY", fissure.outputs["Fac"], lip), 0.00035, 0.45, nor)
    age = max(0.0, min(1.0, (spec.years - 28) / 50))
    wave = n.op("ADD", n.op("MULTIPLY", x, 420.0), n.op("MULTIPLY", broad, 2.4))
    fold = n.op("MULTIPLY", n.op("POWER", n.op("ABSOLUTE", n.op("SINE", wave)), 0.6), n.op("MULTIPLY", lines, n.op("MULTIPLY_ADD", tension, 0.55, 0.75 * age)))
    side = n.op("ABSOLUTE", n.op("SUBTRACT", n.op("ABSOLUTE", n.op("SUBTRACT", y, FACE_V)), 0.0055))
    frown = n.op("MULTIPLY", n.ramp(side, 0.0, 0.0024, 0.0, 1.0), 1.0)
    fold = n.op("ADD", fold, n.op("MULTIPLY", n.op("MULTIPLY", frown, crease), n.op("MULTIPLY_ADD", tension, 0.9, 0.6 * age)))
    nor = n.bump(fold, 0.0009, 0.45, nor)
    if age > 0.3:
        web, _ = n.cells(uv, 420 * size)
        nor = n.bump(web, 0.00016 * age, 0.6, nor)
    bead, pick = n.cells(uv, 620 * size)
    drops = n.op("MULTIPLY", n.ramp(bead, 0.30, 0.12), n.ramp(pick[0], 0.72, 0.80))        # one cell in four holds a bead
    nor = n.bump(n.op("MULTIPLY", drops, patch), 0.00028, 0.8, nor)
    put(b, "Normal", nor)
    return mat


# --------------------------------------------------------------------------
# Face keys
# --------------------------------------------------------------------------
# u, distance from midline, radius u, radius v, then millimetres outward, up, forward on an adult face
FACE_KEYS = {
    "browInnerUp": ((0.823, 0.013, 0.013, 0.015, 0, 4.6, 0.3),), "browDown": ((0.8225, 0.024, 0.011, 0.022, -1.2, -3.2, 0.5),),
    "browOuterUp": ((0.819, 0.045, 0.013, 0.017, 0, 4.0, 0),), "cheekPuff": ((0.905, 0.052, 0.020, 0.024, 2.0, 0, 5.0),),
    "cheekSquint": ((0.864, 0.045, 0.011, 0.020, 0, 2.4, 1.0),),
    "eyeBlink": ((0.828, 0.031, 0.004, 0.015, 0, -0.5, 0),),          # the lid itself turns on its bone, along an arc
    "eyeLookDown": ((0.828, 0.031, 0.005, 0.015, 0, -0.5, 0),), "eyeLookUp": ((0.828, 0.031, 0.005, 0.015, 0, 0.6, 0),),
    "eyeLookIn": ((0.838, 0.031, 0.006, 0.012, -0.25, 0, 0),), "eyeLookOut": ((0.838, 0.031, 0.006, 0.012, 0.25, 0, 0),),
    "eyeSquint": ((0.848, 0.030, 0.006, 0.016, 0, 1.3, 0.3),), "eyeWide": ((0.829, 0.031, 0.005, 0.016, 0, 1.0, 0),),
    "jawForward": ((0.935, 0, 0.030, 0.080, 0, 0, 4.0),), "jawOpen": ((0.945, 0, 0.030, 0.070, 0, -13, -4),),
    "mouthClose": ((0.913, 0, 0.007, 0.018, 0, 1.2, 0),), "mouthDimple": ((0.907, 0.024, 0.008, 0.008, 0.6, 0.4, -2.0),),
    "mouthFrown": ((0.908, 0.021, 0.010, 0.010, 0.4, -3.4, -0.3),), "mouthFunnel": ((0.9075, 0, 0.012, 0.020, -1.5, 0, 4.0),),
    "mouthLowerDown": ((0.917, 0.010, 0.007, 0.011, 0, -3.0, 0),), "mouthPress": ((0.9075, 0.010, 0.008, 0.014, 0, 0, -1.4),),
    "mouthPucker": ((0.9075, 0.012, 0.011, 0.014, -4.0, 0, 4.0),), "mouthRollLower": ((0.916, 0, 0.006, 0.018, 0, 1.0, -2.2),),
    "mouthRollUpper": ((0.899, 0, 0.005, 0.018, 0, -1.0, -2.2),), "mouthShrugLower": ((0.920, 0, 0.012, 0.022, 0, 2.4, 0.8),),
    "mouthShrugUpper": ((0.897, 0, 0.007, 0.020, 0, 1.8, 0.8),), "mouthSmile": ((0.906, 0.022, 0.012, 0.012, 3.4, 3.8, -1.2), (0.876, 0.05, 0.016, 0.02, 0.3, 1.4, 1.3)),
    "mouthStretch": ((0.909, 0.022, 0.010, 0.010, 3.8, -0.8, -0.8),), "mouthUpperUp": ((0.898, 0.010, 0.007, 0.011, 0, 2.4, 0.2),),
    "noseSneer": ((0.878, 0.012, 0.012, 0.009, 0.5, 1.8, 0.3),), "tongueOut": (),
}


def face_delta(body, name):
    u, v = body.uv[:, 0], body.uv[:, 1] - FACE_V
    head = body.region == "head"
    side = 1 if name.endswith("Left") else -1 if name.endswith("Right") else 0
    d = np.zeros_like(body.co)
    if name in ("jawLeft", "jawRight", "mouthLeft", "mouthRight"):   # these move the middle, they are not halves
        cu, ru, rv, mm = (0.935, 0.030, 0.075, 5.0) if name[0] == "j" else (0.9075, 0.012, 0.026, 4.0)
        d[:, 0] = side * mm * np.exp(-((u - cu) / ru) ** 2 - (v / rv) ** 2) * head
        return d * MM * body.face
    for cu, co_, ru, rv, out, up, fwd in FACE_KEYS[name[:-4] if side > 0 else name[:-5] if side else name]:
        for s in ((side,) if side else (1, -1)):
            g = np.exp(-((u - cu) / ru) ** 2 - ((v * s - co_) / rv) ** 2) * head
            g = g * (smooth(-0.004, 0.004, v * s) if co_ else 0.5)
            d += np.outer(g, (s * out, -fwd, up))
    return d * MM * body.face


def face_shapes(body):
    """All 52 ARKit names and 15 dormant viseme slots on the skin. MPFB2's optional packs win where installed."""
    me, ob, real = body.skin.data, body.skin, []
    if body.mode == "mpfb2":
        TS = enable_mpfb()[2].TargetService     # FaceService.load_targets is this call with fixed lists
        wanted = [k for k in list(ARKIT) + list(VISEMES) if not k.startswith("eyeBlink")]       # straight-line blinks cut the cornea
        have = [k for k in wanted if TS.target_full_path(k)]
        if have:
            TS.bulk_load_targets(ob, [{"target": k, "value": 0.0} for k in have])
        real = have
    if not me.shape_keys:
        ob.shape_key_add(name="Basis", from_mix=False)
    keys = me.shape_keys.key_blocks
    base = np.empty(len(me.vertices) * 3, "f")
    keys[0].data.foreach_get("co", base)
    base = base.reshape(-1, 3)
    delta = {}
    for name in ARKIT:
        if name in keys:
            a = np.empty(base.size, "f")
            keys[name].data.foreach_get("co", a)
            delta[name] = a.reshape(-1, 3) - base
        else:
            delta[name] = blink_shape(body, name[8]) if name.startswith("eyeBlink") else face_delta(body, name)
            ob.shape_key_add(name=name, from_mix=False).data.foreach_set("co", (base + delta[name]).astype("f").ravel())
    for name, mix in VISEMES.items():
        if name not in keys:
            d = sum((k * delta[f] for f, k in mix.items()), np.zeros_like(base))
            ob.shape_key_add(name=name, from_mix=False).data.foreach_set("co", (base + d).astype("f").ravel())
    me.shape_keys.name = body.spec.key + "_Face"
    ob["face_targets_from_pack"] = len(real)
    # Asymmetry, prompt 6.3: a fraction of a millimetre on each side, never mirrored
    rnd = np.random.default_rng(int(hashlib.sha256(body.spec.key.encode()).hexdigest()[:8], 16))
    # Larynx: 5 mm up for a silent swallow
    larynx = np.array(body.bone("neck01")) * 0.45 + np.array(body.bone("neck03")) * 0.55
    front = body.co[(np.abs(body.co[:, 2] - larynx[2]) < 0.012) & (np.abs(body.co[:, 0]) < 0.012)]
    if len(front):
        larynx[1] = front[:, 1].min()
        g = np.exp(-(np.linalg.norm((body.co - larynx) / (0.016, 0.03, 0.020), axis=1)) ** 2)
        ob.shape_key_add(name="swallow", from_mix=False).data.foreach_set("co", (base + np.outer(g, (0, -0.0012, 0.005)) * body.face).astype("f").ravel())
    k = ob.shape_key_add(name="asymmetry", from_mix=False)
    d = np.zeros_like(base)
    u, v, head = body.uv[:, 0], body.uv[:, 1] - FACE_V, body.region == "head"
    for cu, co_, ru, rv, mm in ((0.8225, 0.03, 0.012, 0.022, 0.9), (0.875, 0.055, 0.02, 0.025, 0.8), (0.907, 0.021, 0.010, 0.011, 0.8),
                                (0.86, 0.0, 0.02, 0.012, 0.7), (0.88, 0.012, 0.007, 0.007, 0.4), (0.945, 0.0, 0.02, 0.03, 0.9), (0.85, 0.15, 0.04, 0.03, 1.4)):
        for s in (1, -1) if co_ else (1,):
            d += np.outer(np.exp(-((u - cu) / ru) ** 2 - ((v * s - co_) / rv) ** 2) * head, rnd.uniform(-1, 1, 3) * (1, 0.6, 1)) * mm * MM * body.face
    k.data.foreach_set("co", (base + d).astype("f").ravel())
    k.value = 1.0
    drive_lids(body)


def drive_lids(body):
    """eyeBlink turns the upper-lid bone, so the lid slides over the cornea in an arc; it also follows the gaze."""
    keys = body.skin.data.shape_keys
    for s, side in (("L", "Left"), ("R", "Right")):
        for bone, terms in (("orbicularis03." + s, (("eyeBlink", 1.0), ("eyeLookDown", 0.20), ("eyeLookUp", -0.14), ("eyeWide", -0.10))),
                            ("orbicularis04." + s, (("eyeBlink", -0.10), ("eyeLookDown", 0.10), ("eyeLookUp", -0.05)))):
            pb = body.arm.pose.bones.get(bone)
            if pb is None:
                continue                        # stand-ins have no lower-lid bone
            pb.rotation_mode = "AXIS_ANGLE"
            # turn about the head's left-right axis, written in the bone's own rest frame
            axis = body.arm.data.bones[bone].matrix_local.to_3x3().transposed() @ V((1, 0, 0))
            for i in range(3):
                pb.rotation_axis_angle[i + 1] = axis[i]
            fc = pb.driver_add("rotation_axis_angle", 0)
            fc.driver.type = "SCRIPTED"
            parts = []
            for i, (key, k) in enumerate(terms):
                var = fc.driver.variables.new()
                var.name = "k%d" % i
                var.targets[0].id_type, var.targets[0].id = "KEY", keys
                var.targets[0].data_path = 'key_blocks["%s%s"].value' % (key, side)
                parts.append("%.4f*k%d" % (k * body.lid[s], i))
            fc.driver.expression = "+".join(parts)


# --------------------------------------------------------------------------
# Eyes: prompt 7.1
# --------------------------------------------------------------------------
R_SHELL, R_SCLERA, R_LIMBUS, R_DOME = 12.05, 12.0, 5.75, 7.8        # mm
Z_LIMBUS = math.sqrt(R_SHELL ** 2 - R_LIMBUS ** 2)
Z_DOME = Z_LIMBUS - math.sqrt(R_DOME ** 2 - R_LIMBUS ** 2)
APEX = Z_DOME + R_DOME                          # 13.12 mm in front of the centre
IRIS_Z = APEX - 2.9                             # 2.6 to 3.2 mm behind the apex
LID_GAP = 0.38


def shell_depth(r):
    """Front surface of the eyeball at `r` mm from its axis, with a soft limbus."""
    r = np.asarray(r, float)
    dome = Z_DOME + np.sqrt(np.maximum(0, R_DOME ** 2 - np.minimum(r, R_DOME) ** 2))
    ball = np.sqrt(np.maximum(0, R_SHELL ** 2 - np.minimum(r, R_SHELL) ** 2))
    k = 0.10                                    # smooth maximum: fills the crease where dome and ball meet
    return np.where(r < R_LIMBUS + 1.4, k * np.logaddexp(dome / k, ball / k), ball)


def eye_mm(years):
    """Millimetres per 'eye millimetre': 24 mm across in an adult, about 20 mm at one year."""
    return MM * (1.0 if years >= 13 else 0.84 + 0.16 * (years / 13) ** 0.5)


def lathe(rings, n=96):
    """Rings of (radius, depth) round the -Y axis; a radius of 0 closes it. Returns verts, quads."""
    a = np.arange(n) * 2 * np.pi / n
    vs = np.concatenate([np.stack([r * np.cos(a), np.full(n, -z), r * np.sin(a)], 1) for r, z in rings])
    i, j = np.meshgrid(np.arange(len(rings) - 1), np.arange(n), indexing="ij")
    k = (j + 1) % n
    return vs, np.stack([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j], -1).reshape(-1, 4)


def seat_eyes(arm, co, eyes, head, lids, years):
    """Put life-size eyeballs behind MakeHuman's lids, which are cut for a 30 mm ball. The ball comes forward until
    both surfaces agree 6 mm from the axis; the lids move the last millimetre or two onto it, so there is neither a
    dark slot under the lower lid nor skin inside the cornea. Upper lids are first lifted to rest just over the iris
    edge: some MakeHuman faces look asleep. `lids` holds the vertex weights of the two lid bones; eye bones move too.
    Returns {side: (centre, metres per eye millimetre)} and changes `co`."""
    out, mm = {}, eye_mm(years)
    for s, m in (("L", 1), ("R", -1)):
        c = np.array(arm.data.bones["eye." + s].head_local)
        ball = (eyes[eyes[:, 0] * m > 0] - c) / mm
        front, big = -ball[:, 1].min(), (np.ptp(ball[:, 0]) / 2 + np.ptp(ball[:, 2]) / 2) / 2
        old = lambda r: np.sqrt(np.maximum(big ** 2 - np.minimum(r, big) ** 2, 0)) + front - big
        shift = float(old(6.0) - shell_depth(6.0))
        centre = c - (0, shift * mm, 0)
        edge = co[(lids[s] > 0.6) & (np.abs(co[:, 0] - c[0]) < 4.5 * mm)] - c
        edge = edge[-edge[:, 1] > 11 * mm]
        want = (4.6 if years < 13 else 4.0 if years < 60 else 3.3) * mm
        a = float(np.clip((want - edge[:, 2].min()) / (front * mm), 0, 0.22))
        R = np.array(Matrix.Rotation(-a, 3, "X"))
        co += lids[s][:, None] * ((co - c) @ R.T + c - co)
        q = (co - centre) / mm
        r, depth = np.hypot(q[:, 0], q[:, 2]), -q[:, 1]
        lid = head & (co[:, 0] * m > 0) & (r < 24) & (depth > -9)
        rc = np.minimum(r, 11.5)
        move = np.clip(shell_depth(rc) + LID_GAP - (old(rc) - shift), -4.2, 2.4)
        above = depth - (old(rc) - shift)
        move = move * (1 - smooth(13.5, 23, r)) * (1 - smooth(4, 13, above)) * lid
        depth = depth + move
        inside = lid & (r < 11.6)               # the back wall of each lid is folded forward, out of the clear cornea
        depth = np.where(inside, np.maximum(depth, shell_depth(r) + LID_GAP), depth)
        co[:, 1] = np.where(lid, centre[1] - depth * mm, co[:, 1])
        out[s] = centre, mm
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for s in "LR":
        e = arm.data.edit_bones["eye." + s]
        e.use_connect = False
        d = V(out[s][0]) - e.head
        e.head, e.tail = e.head + d, e.tail + d
    bpy.ops.object.mode_set(mode="OBJECT")
    return out


def lid_turn(body, s):
    """Angle in radians that brings the upper lid edge just onto the lower one."""
    c, e = np.array(body.bone("orbicularis03." + s)), body.eye[s]
    mid = slice(len(e["upper"]) // 3, -(len(e["upper"]) // 3))
    ang = lambda p: np.arctan2(p[mid, 2] - c[2], c[1] - p[mid, 1])
    return float((ang(e["upper"]) - ang(e["lower"])).max()) + 0.012


def blink_shape(body, s):
    """The lid swings about its bone, but a cornea is not part of that circle. This shape bulges the lid just
    enough to pass over it, solved at full closure."""
    b, (c, mm) = "orbicularis03." + s, body.seat[s]
    pivot, w = np.array(body.bone(b)), body.w[:, body.at[b]].astype(float)
    ids = np.nonzero(w > 0.02)[0]
    R = np.array(Matrix.Rotation(body.lid[s], 3, "X"))
    q = body.co[ids] - pivot
    T = (1 - w[ids])[:, None, None] * np.eye(3) + w[ids][:, None, None] * R
    p = (np.einsum("vij,vj->vi", T, q) + pivot - c) / mm
    r = np.hypot(p[:, 0], p[:, 2])
    short = np.where(r < 11.6, np.maximum(shell_depth(r) + LID_GAP + 0.25 + p[:, 1], 0), 0)
    push = np.zeros_like(q)
    push[:, 1] = -np.minimum(short, 6) * mm
    d = np.zeros_like(body.co)
    d[ids] = np.linalg.solve(T, push[:, :, None])[:, :, 0]
    return d


def lid_margins(body, centre, mm, tree):
    """Upper and lower lid edges of one eye: for each heading, the last clear pitch and where the lid starts."""
    out = []
    for yaw in np.radians(np.arange(-62, 62.1, 3.1)):
        def hit(p):
            d = V((math.sin(yaw) * math.cos(p), -math.cos(yaw) * math.cos(p), math.sin(p)))
            q = tree.ray_cast(V(centre), d)
            return (None if q[0] is None else q[0]), d
        pitches = np.radians(np.arange(-40, 40.1, 2.0))
        clear = [p for p in pitches if hit(p)[0] is None or (hit(p)[0] - V(centre)).length > 24 * mm]
        if len(clear) < 2:
            continue
        ends = []
        for inside, step in ((max(clear), 1), (min(clear), -1)):
            a, b = inside, inside + step * math.radians(2.0)
            for _ in range(10):
                m = (a + b) / 2
                q = hit(m)[0]
                a, b = (m, b) if q is None or (q - V(centre)).length > 24 * mm else (a, m)
            q, d = hit(b)
            if q is None:
                break
            ends.append((np.array(q), np.array(d)))
        if len(ends) == 2:
            out.append(ends)
    return out


def find_lids(body):
    tree = BVHTree.FromPolygons([V(c) for c in body.co], [tuple(map(int, f)) for f in body.faces])
    body.eye, body.lid = {}, {}
    for s in "LR":
        c, mm = body.seat[s]
        rim = []
        for u, l in lid_margins(body, c, mm, tree):          # skip headings that already look past the corners of the eye
            q = (np.array([u[0], l[0]]) - c) / mm
            if (np.hypot(q[:, 0], q[:, 2]) < 13.5).all() and -q[:, 1].min() > 0 and u[0][2] - l[0][2] > 0.6 * mm:
                rim.append((u, l))
        if len(rim) < 8:
            raise AssertionError("Could not find the lid opening of eye %s" % s)
        edge = []
        for i in (0, 1):                        # a ray now and then finds the fold behind the lid: median, then a light blur
            p = np.pad(np.array([e[i][0] for e in rim]), ((2, 2), (0, 0)), "edge")
            p = np.median([p[j:len(p) - 4 + j] for j in range(5)], 0)
            p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
            edge.append(p)
        body.eye[s] = dict(centre=c, mm=mm, upper=edge[0], lower=edge[1],
                           dirs=(np.array([e[0][1] for e in rim]), np.array([e[1][1] for e in rim])))
        body.lid[s] = lid_turn(body, s)


def glass(name, ior, rough, coat=0.0):
    """Clear wet shell. Shadow rays pass, or the iris under it would render black."""
    mat, n, b = new_material(name)
    for k, v in (("Base Color", (1, 1, 1, 1)), ("Transmission Weight", 1.0), ("IOR", ior), ("Roughness", rough), ("Specular IOR Level", 0.52),
                 ("Coat Weight", coat), ("Coat Roughness", 0.005)):
        put(b, k, v)
    path, clear, mix = n.new("ShaderNodeLightPath"), n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeMixShader")
    out = mat.node_tree.nodes["Material Output"]
    n.put(path.outputs["Is Shadow Ray"], mix.inputs["Fac"])
    n.put(b.outputs["BSDF"], mix.inputs[1])
    n.put(clear.outputs["BSDF"], mix.inputs[2])
    n.put(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def wet_flesh(name, hexc, rough, sss, bump=0.0):
    mat, n, b = new_material(name)
    for k, v in (("Base Color", srgb(hexc)), ("Roughness", rough), ("Subsurface Weight", sss), ("Subsurface Scale", 0.004), ("Subsurface Radius", (1.0, 0.35, 0.2)), ("Coat Weight", 0.6), ("Coat Roughness", 0.06)):
        put(b, k, v)
    b.subsurface_method = "RANDOM_WALK"
    if bump:
        put(b, "Normal", n.bump(n.noise(n.new("ShaderNodeTexCoord").outputs["Generated"], 24, 3), 0.0004, bump))
    return mat


def sclera_material(spec):
    mat, n, b = new_material("Sclera_" + spec.key)
    b.subsurface_method = "RANDOM_WALK"
    white = "#E3E6E8" if spec.years < 3 else "#DDD1C2" if spec.years > 60 else "#E8DFD6"
    uv = n.new("ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]      # flat front view of the ball, millimetres
    x, y, _ = n.xyz(uv)
    rad = n.op("SQRT", n.op("ADD", n.op("MULTIPLY", x, x), n.op("MULTIPLY", y, y)))
    warp = n.new("ShaderNodeVectorMath", operation="ADD")
    wob = n.new("ShaderNodeTexNoise")
    n.put(uv, wob.inputs["Vector"])
    wob.inputs["Scale"].default_value = 0.45
    n.put(uv, warp.inputs[0])
    n.put(wob.outputs["Color"], warp.inputs[1])
    vein = n.new("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
    n.put(warp.outputs[0], vein.inputs["Vector"])
    vein.inputs["Scale"].default_value = 0.34
    line = n.op("MULTIPLY", n.ramp(vein.outputs["Distance"], 0.045, 0.0), n.ramp(n.op("ABSOLUTE", x), 6.0, 10.5))    # toward the corners
    tired = 0.22 + 0.5 * spec.sweat
    base = n.mix(n.op("MULTIPLY", line, tired), srgb(white), srgb("#A8483F"))
    base = n.mix(n.ramp(rad, 7.4, 5.4, 0.0, 0.55), base, srgb("#8A7A70"))           # soft grey run into the iris
    put(b, "Base Color", base)
    for k, v in (("Subsurface Weight", 0.25), ("Subsurface Scale", 0.008), ("Subsurface Radius", (1.0, 0.45, 0.30)), ("Roughness", 0.18)):
        put(b, k, v)
    return mat


def iris_material(spec):
    """Procedural iris: limbal ring, ciliary fibres, scalloped collarette; the pupil hole is geometry."""
    mat, n, b = new_material("Iris_" + spec.key)
    uv = n.new("ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]
    x, y, _ = n.xyz(uv)
    rad = n.op("SQRT", n.op("ADD", n.op("MULTIPLY", x, x), n.op("MULTIPLY", y, y)))
    ray = n.new("ShaderNodeVectorMath", operation="NORMALIZE")
    n.put(uv, ray.inputs[0])
    dx, dy, _ = n.xyz(ray.outputs[0])

    def fibres(turns, along):
        c = n.new("ShaderNodeCombineXYZ")
        for v, i in ((n.op("MULTIPLY", dx, turns), 0), (n.op("MULTIPLY", dy, turns), 1), (n.op("MULTIPLY", rad, along), 2)):
            n.put(v, c.inputs[i])
        return n.noise(c.outputs[0], 1.0, 5)
    fine, coarse = fibres(17.0, 0.35), fibres(5.0, 0.6)
    fibre = n.op("ADD", n.op("MULTIPLY", n.ramp(fine, 0.36, 0.66), 0.65), n.op("MULTIPLY", n.ramp(coarse, 0.35, 0.65), 0.35))
    col = n.mix(fibre, srgb("#261810"), srgb("#4B2F1D"))
    ring = n.op("ADD", 3.05, n.op("MULTIPLY", n.op("SUBTRACT", fibres(3.4, 0.0), 0.5), 1.1))    # collarette
    near = n.ramp(n.op("ABSOLUTE", n.op("SUBTRACT", rad, ring)), 0.55, 0.0)
    col = n.mix(n.op("MULTIPLY", near, 0.45), col, srgb("#7A5230"))
    col = n.mix(n.ramp(rad, 4.4, 5.7, 0.0, 0.88), col, srgb("#120B08"))                       # limbal ring
    if spec.years > 65:
        col = n.mix(n.ramp(rad, 5.2, 5.8, 0.0, 0.5), col, srgb("#8E918F"))                    # arcus senilis
    put(b, "Base Color", col)
    put(b, "Roughness", 0.42)
    put(b, "Subsurface Weight", 0.08)
    put(b, "Subsurface Scale", 0.001)
    put(b, "Normal", n.bump(fibre, 0.00012, 0.8))
    return mat


def planar_uv(ob, centre, mm):
    """UV = millimetres in front view. Eyes turn, so shaders must not read positions."""
    me = ob.data
    layer = me.uv_layers.new(name="UVMap")
    co = np.empty(len(me.vertices) * 3, "f")
    me.vertices.foreach_get("co", co)
    q = (co.reshape(-1, 3) - centre) / mm
    idx = np.empty(len(me.loops), "i")
    me.loops.foreach_get("vertex_index", idx)
    layer.data.foreach_set("uv", q[idx][:, (0, 2)].astype("f").ravel())


def ribbon(a, b, c):
    """Quads across three matching polylines."""
    n = len(a)
    vs = np.concatenate([a, b, c])
    f = [(i + k * n, i + 1 + k * n, i + 1 + (k + 1) * n, i + (k + 1) * n) for k in (0, 1) for i in range(n - 1)]
    return vs, f


def eyes(body, col):
    spec = body.spec
    cornea, tear = glass("Cornea_" + spec.key, 1.376, 0.010, 1.0), glass("Tear_" + spec.key, 1.336, 0.004)
    sclera, iris = sclera_material(spec), iris_material(spec)
    hole, nh, bh = new_material("Pupil_" + spec.key)
    for k, v in (("Base Color", (0.0006, 0.0006, 0.0006, 1)), ("Roughness", 0.9), ("Specular IOR Level", 0.0)):
        put(bh, k, v)
    flesh, plica = wet_flesh("Caruncle_" + spec.key, "#B96B64", 0.14, 0.7, 0.6), wet_flesh("Plica_" + spec.key, "#C9827A", 0.12, 0.6)
    lining = wet_flesh("Conjunctiva_" + spec.key, "#8F6458", 0.22, 0.5)
    for s in "LR":
        c, mm = body.seat[s]
        r = np.concatenate([np.linspace(0.001, 7.6, 34), 12.05 * np.sin(np.linspace(math.asin(7.6 / 12.05), np.pi / 2, 14)[1:])])
        front = [(x, float(shell_depth(x))) for x in r]
        back = [(12.05 * math.cos(t), -12.05 * math.sin(t)) for t in np.linspace(0.12, np.pi / 2 - 0.001, 14)]
        vs, fs = lathe(front + back)
        ob = mesh_object("Cornea_Outer_" + s, vs * mm + c, fs, col, [cornea])
        ring = [(12.0 * math.sin(t), 12.0 * math.cos(t)) for t in np.linspace(math.asin(5.70 / 12), np.pi - 0.001, 48)]
        vs, fs = lathe([(5.62, IRIS_Z - 0.10), (5.66, IRIS_Z + 0.12)] + ring)
        sc = mesh_object("Sclera_Inner_" + s, vs * mm + c, fs, col, [sclera])
        rr = np.linspace(5.80, 2.10, 22)       # 4.2 mm pupil: a cool corridor
        prof = [(x, IRIS_Z - 0.42 * float(smooth(5.8, 2.6, x)) + 0.05 * math.sin(x * 2.4)) for x in rr]
        vs, fs = lathe(prof + [(2.12, IRIS_Z - 0.72), (3.2, IRIS_Z - 1.6), (0.001, IRIS_Z - 2.2)])
        mat = [0] * (len(prof) - 1) * 96 + [1] * 3 * 96
        ir = mesh_object("Iris_Inner_" + s, vs * mm + c, fs, col, [iris, hole], mat)
        for q in (ob, sc, ir):
            planar_uv(q, c, mm)
        # pupil_dilate: -1 is 2.4 mm across, +1 is 6.6 mm
        ir.shape_key_add(name="Basis")
        k = ir.shape_key_add(name="pupil_dilate", from_mix=False)
        rest = vs.copy()
        rad = np.hypot(rest[:, 0], rest[:, 2])
        to = np.where(rad > 2.05, 5.8 - (5.8 - rad) * (5.8 - 3.3) / (5.8 - 2.1), rad * 3.3 / 2.1)
        to[len(prof) * 96:] = rad[len(prof) * 96:] + 1.2 * (rad[len(prof) * 96:] > 1)
        to = np.minimum(to, 5.8)
        rest[:, 0] *= to / np.maximum(rad, 1e-6)
        rest[:, 2] *= to / np.maximum(rad, 1e-6)
        k.data.foreach_set("co", (rest * mm + c).astype("f").ravel())
        k.slider_min, k.slider_max = -0.75, 1.0
        made = {"cornea": ob, "sclera": sc, "iris": ir}
        for q in made.values():
            bind(q, body, bone="eye." + s)
        # wet parts between ball and lids
        low, up = body.eye[s]["lower"], body.eye[s]["upper"]

        def on_ball(p, lift, out):
            q = (p - c) / mm + (0, 0, lift)
            r = np.hypot(q[:, 0], q[:, 2])
            q[:, 1] = -(shell_depth(np.minimum(r, 11.9)) + out)
            return q * mm + c
        inner = slice(2, -2)
        a, b_, d = low[inner] + (0, 0.0003, 0), on_ball(low[inner], 0.25, 0.16), on_ball(low[inner], 0.75, 0.02)
        vs, fs = ribbon(a, b_, d)
        made["tear"] = bind(mesh_object("TearLine_" + s, vs, fs, col, [tear]), body, bone="head")
        made["tear"].modifiers.new("Round", "SUBSURF").render_levels = 2
        # Pink lining behind both corners: a life-size ball is narrower than the opening between the lids.
        prof = [(9.6, float(shell_depth(9.6)) - 0.9), (10.8, float(shell_depth(10.8)) - 0.1), (12.4, 3.4), (15.5, 2.0), (19, -3)]
        vs, fs = lathe(prof, 48)
        made["conjunctiva"] = bind(mesh_object("Conjunctiva_" + s, vs * mm + c, fs, col, [lining]), body, bone="head")
        nose = 0 if s == "L" else -1            # the medial corner is toward x = 0
        corner = (low[nose] + up[nose]) / 2
        mid = on_ball(corner[None] + ((0.0015 if s == "L" else -0.0015), 0, 0), 0, 0.0)[0]
        u, v_ = np.meshgrid(np.linspace(0, np.pi, 11), np.arange(16) * 2 * np.pi / 16, indexing="ij")
        ball = np.stack([np.sin(u) * np.cos(v_), np.cos(u), np.sin(u) * np.sin(v_)], -1).reshape(-1, 3)
        bf = [(i * 16 + j, i * 16 + (j + 1) % 16, (i + 1) * 16 + (j + 1) % 16, (i + 1) * 16 + j) for i in range(10) for j in range(16)]
        for key, name, size, move, m in (("caruncle", "Caruncle_", (1.4, 1.0, 1.1), 0.0, flesh), ("plica", "Plica_", (0.6, 0.7, 1.9), 1.4, plica)):
            at = mid + (np.array((move if s == "L" else -move, 0.9, 0)) * mm)
            made[key] = bind(mesh_object(name + s, ball * np.array(size) * mm + at, bf, col, [m]), body, bone="head")
        body.objects.update({"%s_%s" % (k, s): o for k, o in made.items()})


# --------------------------------------------------------------------------
# Teeth, gums, tongue: closed behind the lips until there is a voice
# --------------------------------------------------------------------------
def mouth(body, col):
    u, o = body.uv[:, 0], np.abs(body.uv[:, 1] - FACE_V)
    lips = body.co[(body.region == "head") & (o < 0.004) & (np.abs(u - 0.907) < 0.012)]
    if not len(lips) or body.spec.years < 2:
        return
    k, z0, y0 = body.face * MM, float(np.median(lips[:, 2])), float(lips[:, 1].min()) + 0.0115 * body.face
    old = body.spec.years > 60
    enamel, n, b = new_material("Enamel_" + body.spec.key)
    for name, v in (("Base Color", srgb("#CFC1A3" if old else "#DDD5C4")), ("IOR", 1.54), ("Roughness", 0.13), ("Subsurface Weight", 0.35), ("Subsurface Scale", 0.004), ("Coat Weight", 0.8), ("Coat Roughness", 0.05)):
        put(b, name, v)
    gum, tongue = wet_flesh("Gum_" + body.spec.key, "#8E5650", 0.16, 0.65, 0.5), wet_flesh("Tongue_" + body.spec.key, "#A65E58", 0.16, 0.6, 0.9)
    rnd = np.random.default_rng(5)
    a, e = np.meshgrid(np.arange(12) * 2 * np.pi / 12, np.linspace(-np.pi / 2, np.pi / 2, 9), indexing="ij")
    sup = lambda c: np.sign(c) * np.abs(c) ** 0.55                 # rounded box, not a ball
    crown = np.stack([sup(np.cos(e)) * sup(np.cos(a)), sup(np.cos(e)) * sup(np.sin(a)), sup(np.sin(e))], -1).reshape(-1, 3) / 2
    cf = [(i * 9 + j, i * 9 + j + 1, ((i + 1) % 12) * 9 + j + 1, ((i + 1) % 12) * 9 + j) for i in range(12) for j in range(8)]
    for jaw, sign, sizes, bone in (("Upper", 1, (8.5, 6.6, 7.6, 7.0, 6.8, 10.0, 9.6), "head"), ("Lower", -1, (5.3, 5.9, 6.8, 7.0, 7.1, 11.0, 10.5), "jaw")):
        vs, fs, s_ = [], [], 0.2
        depth = 0.0 if sign > 0 else 1.8        # lower incisors close behind the upper ones
        for i, w in enumerate(sizes):
            s_ += w / 2
            th = s_ / 27.0                      # position along a parabolic arch
            for m in (1, -1):
                h = (10.0 if i < 3 else 7.6) if sign > 0 else (8.6 if i < 3 else 7.2)
                q = crown * (w * 0.96, 6.0 if i < 3 else 9.0, h)
                q[:, 1] *= np.where(sign * q[:, 2] < 0, 0.62, 1.0) if i < 3 else 1
                yaw = -m * th * 1.02 + rnd.normal(0, 0.02)
                R = np.array(Matrix.Rotation(yaw, 3, "Z"))
                pos = (m * 25 * math.sin(th * 1.02), 30 * (1 - math.cos(th * 1.18)) + depth + rnd.uniform(0, 0.3), sign * (h / 2 - 0.9) + rnd.uniform(-0.15, 0.15))
                fs += [tuple(x + len(vs) * len(crown) for x in f) for f in cf]
                vs.append(q @ R.T + pos)
            s_ += w / 2 + 0.05
        ob = bind(mesh_object("Teeth_" + jaw, np.concatenate(vs) * k + (0, y0, z0), fs, col, [enamel]), body, bone=bone)
        body.objects["teeth_" + jaw.lower()] = ob
        t = np.linspace(-2.05, 2.05, 64)
        ring = np.arange(10) * 2 * np.pi / 10
        scallop = 0.7 * np.cos(t * 27 / 7 * np.pi * 2)
        g = [[(25 * math.sin(x) + 4.0 * math.cos(r) * math.sin(x), 30 * (1 - math.cos(x * 1.15)) + depth + 0.4 - 3.9 * math.cos(r) * math.cos(x), sign * (9.2 + scallop[i] * 0.4) + 3.0 * math.sin(r)) for r in ring] for i, x in enumerate(t)]
        gf = [(i * 10 + j, (i + 1) * 10 + j, (i + 1) * 10 + (j + 1) % 10, i * 10 + (j + 1) % 10) for i in range(63) for j in range(10)]
        body.objects["gum_" + jaw.lower()] = bind(mesh_object("Gums_" + jaw, np.array(g).reshape(-1, 3) * k + (0, y0, z0), gf, col, [gum]), body, bone=bone)
    t, r = np.meshgrid(np.linspace(0, 1, 16), np.arange(16) * 2 * np.pi / 16, indexing="ij")
    wide, tall = 17 * np.sin(np.pi * (0.10 + 0.72 * t) ** 0.7) ** 0.6, 6.5 * np.sin(np.pi * (0.08 + 0.8 * t)) ** 0.5
    top = np.sin(r) * tall - 1.6 * np.exp(-(np.cos(r) * 4) ** 2) * (np.sin(r) > 0)          # groove along the middle
    q = np.stack([np.cos(r) * wide, 7 + 42 * t, top - 5], -1).reshape(-1, 3) * k + (0, y0, z0)
    tf = [(i * 16 + j, (i + 1) * 16 + j, (i + 1) * 16 + (j + 1) % 16, i * 16 + (j + 1) % 16) for i in range(15) for j in range(16)]
    body.objects["tongue"] = bind(mesh_object("Tongue", q, tf, col, [tongue]), body, bone="jaw")


# --------------------------------------------------------------------------
# Hair: Curves strands with the Principled Hair BSDF
# --------------------------------------------------------------------------
def hair_material(spec, name="Hair"):
    melanin, red, rough, radial, coat, cuticle, _ = HAIR[spec.hair[0]]
    mat, n, b = new_material("%s_%s" % (name, spec.key))
    mat.node_tree.nodes.remove(b)
    h = n.new("ShaderNodeBsdfHairPrincipled", model="CHIANG", parametrization="MELANIN")
    info = n.new("ShaderNodeHairInfo")
    grey = n.new("ShaderNodeAttribute", attribute_name="grey").outputs["Fac"]                 # 0 or 1 per strand
    dark = n.op("ADD", 1.0, n.op("MULTIPLY", n.ramp(info.outputs["Intercept"], 0.30, 0.0), 0.10))   # denser root
    m = n.op("MULTIPLY", max(melanin, 0.80), dark, clamp=True)
    m = n.op("ADD", n.op("MULTIPLY", m, n.op("SUBTRACT", 1.0, grey)), n.op("MULTIPLY", grey, 0.055))
    for k, v in (("Melanin", m), ("Melanin Redness", red), ("Roughness", rough), ("Radial Roughness", radial), ("Coat", coat), ("IOR", HAIR_IOR),
                 ("Offset", math.radians(cuticle)), ("Random Color", 0.06), ("Random Roughness", 0.10), ("Random", info.outputs["Random"])):
        put(h, k, v)
    n.put(h.outputs["BSDF"], mat.node_tree.nodes["Material Output"].inputs["Surface"])
    return mat


def curves_object(name, pts, radius, col, mat, grey=None, uv=None):
    """(strands, points, 3) to a Curves object. `radius` broadcasts over strands and points."""
    n, m = pts.shape[:2]
    data = bpy.data.hair_curves.new(name)
    data.add_curves([m] * n)
    data.points.foreach_set("position", pts.astype("f").ravel())
    rad = data.attributes.get("radius") or data.attributes.new("radius", "FLOAT", "POINT")
    rad.data.foreach_set("value", np.broadcast_to(radius, (n, m)).astype("f").ravel())
    g = data.attributes.new("grey", "FLOAT", "CURVE")
    g.data.foreach_set("value", (np.zeros(n) if grey is None else grey).astype("f"))
    if uv is not None:
        a = data.attributes.new("surface_uv_coordinate", "FLOAT2", "CURVE")
        a.data.foreach_set("vector", uv.astype("f").ravel())
    data.materials.append(mat)
    ob = bpy.data.objects.new(name, data)
    col.objects.link(ob)
    return ob


def ride_bone(ob, body, bone):
    """Rigid parenting that keeps the object where it was modelled."""
    ob.parent, ob.parent_type, ob.parent_bone = body.arm, "BONE", bone
    b = body.arm.data.bones[bone]
    ob.matrix_parent_inverse = (b.matrix_local @ Matrix.Translation((0, b.length, 0))).inverted()
    ob["mk_character"] = body.spec.key


def surface_group():
    """Geometry node that carries strands along with a deforming skin: brows must follow a frown."""
    g = bpy.data.node_groups.get("Follow_Skin")
    if g:
        return g
    g = bpy.data.node_groups.new("Follow_Skin", "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    a, d, z = (g.nodes.new(k) for k in ("NodeGroupInput", "GeometryNodeDeformCurvesOnSurface", "NodeGroupOutput"))
    g.links.new(a.outputs[0], d.inputs[0])
    g.links.new(d.outputs[0], z.inputs[0])
    return g


def follow_skin(ob, body):
    body.skin.add_rest_position_attribute = True
    ob.data.surface, ob.data.surface_uv_map = body.skin, "UVMap"
    ob.modifiers.new("Follow_Skin", "NODES").node_group = surface_group()
    ob.parent = body.arm
    ob["mk_character"] = body.spec.key


class Roots:
    """Random points on the head, with their UV, normal and field value."""

    def __init__(self, body, seed):
        head = body.region == "head"
        self.f = body.faces[head[body.faces].all(1)]
        span = np.ptp(body.uv[self.f][:, :, 1], axis=1)
        self.f = self.f[span < 0.08]            # a face on the UV seam has corners on both sides of the map
        c = body.co[self.f]
        self.area = np.linalg.norm(np.cross(c[:, 2] - c[:, 0], c[:, 3] - c[:, 1]), axis=1)
        self.body, self.rnd = body, np.random.default_rng(seed)

    def take(self, count, field, feather=0.0):
        """`count` roots where field(u, v) > 0; `feather` thins them out near the edge."""
        b, got = self.body, []
        have = 0
        guess = np.zeros(len(self.f), bool)     # faces the field touches: a brow is a few of 11,000
        c = b.uv[self.f]
        for x, y in np.ndindex(7, 7):
            x, y = x / 6, y / 6
            guess |= field(*((c[:, 0] * (1 - x) + c[:, 1] * x) * (1 - y) + (c[:, 3] * (1 - x) + c[:, 2] * x) * y).T) > 0
        f, area = self.f[guess], self.area[guess]
        for _ in range(60):
            i = self.rnd.choice(len(f), count * 2, p=area / area.sum())
            s, t = self.rnd.random((2, count * 2, 1))
            mix = lambda a: (a[f[i, 0]] * (1 - s) + a[f[i, 1]] * s) * (1 - t) + (a[f[i, 3]] * (1 - s) + a[f[i, 2]] * s) * t
            uv = mix(b.uv)
            x = field(uv[:, 0], uv[:, 1])
            ok = x > (self.rnd.random(len(x)) ** 2 * feather if feather else 0)
            got.append(np.concatenate([mix(b.co), mix(b.nor), uv, x[:, None]], 1)[ok])
            have += ok.sum()
            if have >= count:
                break
        else:
            raise AssertionError("No hair roots found")
        q = np.concatenate(got)[:count]
        nor = q[:, 3:6] / np.linalg.norm(q[:, 3:6], axis=1)[:, None]
        return q[:, :3], nor, q[:, 6:8], q[:, 8]


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def grow(roots, nor, direction, length, lift, tree, steps, rnd, spread=0.12):
    """March strands along direction(p) while keeping them `lift` above the scalp."""
    n = len(roots)
    p = roots - nor * 0.0006
    out, seg = [p], (length / steps)[:, None]
    nn = nor
    jitter = rnd.normal(0, spread, (n, 3))
    for i in range(steps):
        d = direction(p, (i + 0.5) / steps) + jitter
        d = unit(d - nn * (d * nn).sum(1)[:, None])
        q = p + d * seg
        t = min(1.0, (i + 1) / steps * 2.2)
        want = lift * math.sin(t * math.pi / 2)
        near = [tree.find_nearest(V(x)) for x in q]
        base, nn = np.array([a[0] for a in near]), np.array([a[1] for a in near])
        h = ((q - base) * nn).sum(1)
        q = q + nn * (want - h)[:, None] * 0.85
        out.append(q)
        p = q
    return np.stack(out, 1)


def clump(pts, rnd, count, strength):
    """Pull strands toward their nearest guide, more toward the tip."""
    n, m = pts.shape[:2]
    g = rnd.choice(n, min(count, n), replace=False)
    near = np.empty(n, int)
    for a in range(0, n, 4000):
        near[a:a + 4000] = ((pts[a:a + 4000, None, 0] - pts[None, g, 0]) ** 2).sum(-1).argmin(1)
    gp = pts[g][near]
    t = np.linspace(0, 1, m)[None, :, None]
    s = strength * rnd.uniform(0.5, 1.15, n)[:, None, None]
    s[rnd.random(n) < 0.08] *= 0.1              # loose flyaways
    return pts + (gp + (pts[:, :1] - gp[:, :1]) * 0.45 - pts) * s * t ** 1.4


def taper(m, root, tip=0.2):
    t = np.linspace(0, 1, m)
    return root * (1 - (1 - tip) * t ** 1.8)


def groom(body, col, density=1.0):
    """Scalp, brows, lashes, moustache and stubble. `density` below 1 keeps coverage by thickening the strands."""
    spec = body.spec
    rnd = np.random.default_rng(int(hashlib.sha256((spec.key + "hair").encode()).hexdigest()[:8], 16))
    mat, k = hair_material(spec), body.face
    preset, style = spec.hair
    grey_share = HAIR[preset][6]
    tree = BVHTree.FromPolygons([V(c) for c in body.co], [tuple(map(int, f)) for f in body.faces])
    R = Roots(body, 11)
    fat = min(3.2, density ** -0.5)
    eye, crown = np.array(body.bone("eye.L")), float(body.co[:, 2].max())
    old = spec.years > 60
    scalp = lambda u, v: scalp_field(u, v, old)
    count = int({"baby": 22000, "short": 90000, "bun": 100000, "loose": 100000}[style] * (0.55 if old else 1) * density)
    root, nor, uv, fv = R.take(count, scalp, 0.016)
    back = float(body.co[body.region == "head"][:, 1].max())
    top = smooth(eye[2] + 0.02 * k, crown - 0.02 * k, root[:, 2])
    r = 0.000040 * fat
    knot = None
    if style in ("short", "baby"):
        whorl = np.array((0.012 * k, back - 0.052 * k, crown))

        def flow(p, t):
            d = unit(p - whorl)                 # away from the crown whorl
            up = smooth(eye[2] + 0.02 * k, crown - 0.02 * k, p[:, 2])[:, None]
            side = np.tanh((p[:, :1] + 0.020 * k) / (0.022 * k))                # a soft side parting
            return d * 0.8 + up * np.concatenate([side * 0.55, -0.55 * np.ones_like(side), 0 * side], 1) + (1 - up) * np.array((0, 0.15, -1.0))
        length = (0.014 + 0.034 * top) * k * rnd.uniform(0.7, 1.15, count) * (0.6 if style == "baby" else 1)
        lift = (0.0015 + 0.0075 * top * rnd.random(count) + 0.002 * rnd.random(count)) * k
        pts = grow(root, nor, flow, length, lift, tree, 6, rnd, 0.16)
        pts = clump(pts, rnd, int(420), 0.42)
    else:
        knot = np.array((0.0, back + 0.010 * k, eye[2] + (0.012 if style == "bun" else -0.040) * k))
        part = 0.0 if style == "loose" else 0.004

        def flow(p, t):
            d = unit(knot - p)
            side = np.where(p[:, :1] < part, -1.0, 1.0)
            over = smooth(crown - 0.055 * k, crown, p[:, 2])[:, None] * (1 - t)
            return d + over * np.concatenate([side * 1.6, 0 * side, 0 * side], 1)
        # The way round the head is longer than the straight line, and each strand ends in the knot.
        length = np.linalg.norm(root - knot, axis=1) * 1.32
        lift = (0.002 + (0.0045 if style == "bun" else 0.008) * rnd.random(count)) * k
        pts = grow(root, nor, flow, length, lift, tree, 12, rnd, 0.075)
        t = np.linspace(0, 1, 13)[None, :, None] ** 5
        pts = pts * (1 - t) + (knot + rnd.normal(0, 0.007 * k, (count, 3)))[:, None] * t
        pts = clump(pts, rnd, 520, 0.30)
    temple = np.exp(-((np.abs(uv[:, 1] - FACE_V) - 0.095) / 0.03) ** 2)
    grey = rnd.random(count) < np.clip(grey_share * (0.55 + 1.6 * temple), 0, 0.97)
    m = pts.shape[1]
    frizz = np.cumsum(rnd.normal(0, 0.00028 * k, pts.shape), 1) * np.linspace(0, 1, m)[None, :, None]
    ob = curves_object("Hair_Scalp_Primary", pts + frizz, taper(m, r) * rnd.uniform(0.8, 1.2, (count, 1)), col, mat, grey)
    ride_bone(ob, body, "head")
    body.objects["hair"] = ob
    # flyaways catch the tubes; baby hairs soften the hairline
    n2 = max(60, int(1500 * density))
    pick = rnd.choice(count, n2)
    wild = pts[pick] + np.outer(np.ones(n2), (0, 0, 0))[:, None] + (rnd.normal(0, 1, (n2, 1, 3)) * 0.006 + nor[pick][:, None] * 0.006) * k * np.linspace(0, 1, m)[None, :, None] ** 1.5
    ob = curves_object("Hair_Scalp_Flyaways", wild, taper(m, r * 0.7), col, mat, grey[pick])
    ride_bone(ob, body, "head")
    body.objects["hair_fly"] = ob
    edge = lambda u, v: np.where((scalp(u, v) > -0.004) & (scalp(u, v) < 0.005) & (np.abs(v - FACE_V) < 0.11), 1.0, -1.0)
    n3 = max(60, int(2200 * density))
    q, nq, _, _ = R.take(n3, edge)
    base = grow(q, nq, flow, 0.013 * k * rnd.uniform(0.5, 1.2, n3), np.full(n3, 0.0015 * k), tree, 4, rnd, 0.25)
    ob = curves_object("Hair_Scalp_BabyHairs", base, taper(5, r * 0.55), col, mat, rnd.random(n3) < grey_share)
    ride_bone(ob, body, "head")
    body.objects["hair_baby"] = ob
    if knot is not None:
        n4 = max(400, int(9000 * density))
        a, tilt = rnd.uniform(0, 2 * np.pi, n4), rnd.uniform(-0.9, 0.9, n4)
        size = (0.036 if style == "bun" else 0.026) * k
        turn = np.linspace(0, 2.6, 16)
        rad = size * np.cos(tilt)[:, None] * (1 - 0.10 * turn / 2.6)
        ph = a[:, None] + turn
        depth = 0.55 * size * np.sin(tilt)[:, None] + 0.10 * size * np.sin(ph * 2)
        coil = np.stack([rad * np.cos(ph), depth, rad * np.sin(ph) * 0.92], -1) * rnd.uniform(0.90, 1.0, (n4, 1, 1)) + knot + (0, size * 0.42, 0)
        ob = curves_object("Hair_Bun", coil, taper(16, r * 1.1, 0.7), col, mat, rnd.random(n4) < grey_share)
        ride_bone(ob, body, "head")
        body.objects["hair_bun"] = ob
        core, cf = lathe([(size * 0.80 * math.sin(t), size * 0.42 * math.cos(t)) for t in np.linspace(0.001, np.pi - 0.001, 14)], 28)   # keeps the knot opaque
        under, _, ub = new_material("HairCore_" + spec.key)
        put(ub, "Base Color", (0.012, 0.008, 0.006, 1) if grey_share < 0.3 else (0.05, 0.045, 0.042, 1))
        put(ub, "Roughness", 0.8)
        body.objects["bun_core"] = bind(mesh_object("Hair_Bun_Core", core + knot + (0, size * 0.42, 0), cf, col, [under]), body, bone="head")

    # brows: up at the nose, then along the arch
    nb = max(160, int(1500 * density ** 0.5))
    q, nq, qu, _ = R.take(nb, brow_field, 0.0)
    t = np.clip((np.abs(qu[:, 1] - FACE_V) - 0.0125) / 0.0385, 0, 1)
    side = np.where(q[:, :1] > 0, 1.0, -1.0)
    way = np.concatenate([side * (0.35 + 0.9 * t[:, None]), 0 * side, (1.0 - 1.25 * t)[:, None]], 1)
    pts = grow(q, nq, lambda p, _t: way, 0.0085 * k * (1 - 0.35 * t) * rnd.uniform(0.7, 1.15, nb), np.full(nb, 0.0007 * k), tree, 4, rnd, 0.10)
    ob = curves_object("Hair_Brows", pts, taper(5, 0.000045 * min(2.0, fat)), col, mat, rnd.random(nb) < grey_share * 0.8, qu)
    follow_skin(ob, body)
    body.objects["brows"] = ob
    if spec.beard:
        full = spec.beard >= 1
        nm = max(200, int((3400 if full else 2600) * density ** 0.5))
        q, nq, qu, _ = R.take(nm, moustache_field)
        side = np.where(q[:, :1] > 0, 1.0, -1.0)
        way = np.concatenate([side * np.clip(np.abs(q[:, :1]) / (0.012 * k), 0.15, 1), 0 * side, -np.ones_like(side)], 1)
        size = 0.0075 * k if full else 0.0016 * k
        pts = grow(q, nq, lambda p, _t: way, size * rnd.uniform(0.6, 1.1, nm), np.full(nm, size * 0.16 + 0.0002), tree, 3, rnd, 0.12)
        ob = curves_object("Hair_Mustache", pts, taper(4, 0.000055 * min(2.0, fat)), col, mat, rnd.random(nm) < grey_share, qu)
        follow_skin(ob, body)
        body.objects["moustache"] = ob
        ns = max(300, int(9000 * density ** 0.5))
        q, nq, qu, _ = R.take(ns, beard_field, 0.5)
        end = q + (nq * 0.55 + np.array((0, 0, -0.8))) * (0.0012 * k * rnd.uniform(0.5, 1.3, (ns, 1)))
        pts = np.stack([q - nq * 0.0005, (q + end) / 2, end], 1)
        ob = curves_object("Hair_Jawline_Stubble", pts, taper(3, 0.000048 * min(2.0, fat), 0.7), col, mat, rnd.random(ns) < min(0.9, grey_share * 1.4), qu)
        follow_skin(ob, body)
        body.objects["stubble"] = ob
    # lashes: rooted on the lid edge, riding on the lid bone, so they never cross the eyeball
    for s in "LR":
        e, mm = body.eye[s], body.eye[s]["mm"]
        for name, line, dirs, many, size, up, bone in (("Upper", e["upper"], e["dirs"][0], 130, 9.0, 1, "orbicularis03." + s), ("Lower", e["lower"], e["dirs"][1], 66, 5.0, -1, "orbicularis04." + s)):
            line, dirs = line[1:-1], dirs[1:-1]
            f = np.sort(rnd.uniform(0, len(line) - 1.001, many))
            i, x = f.astype(int), (f % 1)[:, None]
            p, d = line[i] * (1 - x) + line[i + 1] * x, unit(dirs[i] * (1 - x) + dirs[i + 1] * x)
            tuft = np.round(f * 2.2) / 2.2 - f                                 # tips lean together in threes to fives
            fan = np.stack([(f / (len(line) - 1) - 0.5) * 0.9 + tuft * 0.55, np.zeros(many), np.zeros(many)], 1)
            size_ = size * mm * rnd.uniform(0.75, 1.1, many) * (0.65 + 0.35 * np.sin(np.pi * f / len(line)))
            t = np.linspace(0, 1, 6)[None, :, None]
            fwd = unit(d * (1.0, 1.0, 0.25) + fan)
            pts = p[:, None] + d[:, None] * 0.0002 + size_[:, None, None] * (fwd[:, None] * (t * 0.85) + np.array((0, 0, up))[None, None] * (0.10 * t + 0.62 * t ** 2.2))
            ob = curves_object("Hair_Lashes_%s_%s" % (name, s), pts, taper(6, 0.000050), col, mat)
            ride_bone(ob, body, bone if bone in body.arm.data.bones else "head")
            body.objects["lashes_%s_%s" % (name, s)] = ob
    return count


# --------------------------------------------------------------------------
# Clothes: cut from the body-hugging hull, relaxed, layered, then simulated where they hang free
# --------------------------------------------------------------------------
def fabric_material(kind_, hexc, name):
    gsm, *_, rough, sheen, threads = FABRIC[kind_]
    mat, n, b = new_material("Cloth_%s" % name)
    uv = n.new("ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]     # metres along the cloth
    base = srgb(hexc)
    x, y, _ = n.xyz(uv)
    slub = n.noise(uv, 34, 4)
    if threads:
        wx, wy = (n.op("SINE", n.op("MULTIPLY", c, threads * math.pi)) for c in ((n.op("ADD", x, y), n.op("SUBTRACT", x, y)) if kind_ == "twill" else (x, y)))
        weave = n.op("MULTIPLY", wx, wy)
        height = n.op("ADD", n.op("MULTIPLY", weave, 0.5), n.op("MULTIPLY", slub, 1.6 if kind_ in ("khadi", "wool") else 0.6))
        put(b, "Normal", n.bump(height, 0.00030 if kind_ in ("khadi", "wool") else 0.00012, 0.45))
    else:
        put(b, "Normal", n.bump(n.noise(uv, 420, 4), 0.00025, 0.4))
        put(b, "Coat Weight", 0.15)
    if threads:                                 # soft creases; stiff cloth breaks into wider ones
        size = 5.0 if kind_ in ("twill", "wool", "khadi") else 7.5
        crease = n.new("ShaderNodeTexNoise")
        lean = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
        n.put(uv, lean.inputs[0])
        lean.inputs[1].default_value = (size, size * 2.1, 1)
        n.put(lean.outputs[0], crease.inputs["Vector"])
        for k, v in (("Scale", 1.0), ("Detail", 2.0), ("Roughness", 0.45), ("Distortion", 0.35)):
            crease.inputs[k].default_value = v
        link = b.inputs["Normal"].links[0].from_node
        fold = n.bump(crease.outputs["Fac"], 0.016, 0.5)
        n.put(fold, link.inputs["Normal"])
    put(b, "Base Color", n.mix(n.ramp(slub, 0.3, 0.7), tuple(c * 0.90 for c in base[:3]) + (1,), tuple(min(1, c * 1.07) for c in base[:3]) + (1,)))
    put(b, "Roughness", n.ramp(slub, 0.25, 0.75, rough - 0.04, rough + 0.04))
    put(b, "Sheen Weight", sheen)
    put(b, "Sheen Roughness", 0.5)
    put(b, "Specular IOR Level", 0.30 if threads else 0.5)
    put(b, "IOR", 1.53 if kind_ == "silk" else 1.50)
    if kind_ == "silk":
        put(b, "Anisotropic", 0.45)
    mat["gsm"] = gsm
    return mat


def relax(co, faces, passes, w=None, keep=0.1, hold=None):
    """Laplacian smoothing, of positions and optionally of a weight table. `hold` is 0..1 per vertex."""
    e = np.concatenate([faces[:, (0, 1)], faces[:, (1, 2)], faces[:, (2, 3)], faces[:, (3, 0)]])
    e = np.unique(np.sort(e, 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(co))[:, None]
    f = 0.5 * (1 - keep) * (1 if hold is None else (1 - np.asarray(hold))[:, None])

    def once(a, k):
        s = np.zeros_like(a)
        np.add.at(s, e[:, 0], a[e[:, 1]])
        np.add.at(s, e[:, 1], a[e[:, 0]])
        return a + (s / np.maximum(deg, 1) - a) * k
    for _ in range(passes):
        co = once(co, f)
        if w is not None:
            w = once(w, 0.4)
    return co if w is None else (co, w / w.sum(1)[:, None])


def used(faces, *arrays):
    ids, inv = np.unique(faces, return_inverse=True)
    return (inv.reshape(-1, 4), *(a[ids] for a in arrays))


def border(faces):
    """Closed loops of open edges, as ordered vertex lists."""
    e = np.concatenate([faces[:, (0, 1)], faces[:, (1, 2)], faces[:, (2, 3)], faces[:, (3, 0)]])
    seen = {(int(a), int(b)) for a, b in e}
    nxt = {}
    for a, b in seen:
        if (b, a) not in seen:
            nxt[a] = b
    loops = []
    while nxt:
        a, loop = next(iter(sorted(nxt))), []
        while a in nxt:
            loop.append(a)
            a = nxt.pop(a)
        loops.append(loop)
    return loops


def arm_t(body, co):
    """0..1 along the upper arm, 1..2 along the forearm."""
    out = np.zeros(len(co))
    for s in "LR":
        a, b, c = (np.array(body.bone(n + s)) for n in ("upperarm01.", "lowerarm01.", "wrist."))
        lo, hi = (co - b) @ (c - b) / ((c - b) @ (c - b)), (co - a) @ (b - a) / ((b - a) @ (b - a))
        t = np.where(lo > 0, 1 + lo, hi)
        out = np.where((co[:, 0] > 0) == (s == "L"), t, out)
    return out


def envelope(body, z, angles, axis_y):
    """Radius of the tight convex wrap round both legs (or the hips) at height z."""
    h = body.hull[body.hull_region != "arm"]
    near = h[np.abs(h[:, 2] - z) < 0.022 * body.k]
    d = np.stack([np.sin(angles), -np.cos(angles)], 1)
    q = near[:, :2] - (0, axis_y)
    support = (q @ d.T).max(0)
    c = np.cos(angles[:, None] - angles[None])
    return np.where(c > 0.15, support[None] / np.maximum(c, 0.15), 9).min(1)


def torso_shell(body, sleeve, hem, neck_drop=0.0, open_front=0.0):
    """Hull faces of a top: torso, plus arms up to `sleeve`, down to the height `hem`."""
    co, f, r = body.hull, body.hull_faces, body.hull_region
    c, neck, k = co[f].mean(1), body.bone("neck01").z, body.k
    arm = (r[f] == "arm").any(1)
    t = arm_t(body, c)
    # the neckline dips toward the front
    dip = neck + (0.014 - neck_drop * smooth(0.03, -0.10, c[:, 1] - body.bone("neck01").y) * np.exp(-(c[:, 0] / (0.05 * k)) ** 2)) * k
    keep = np.where(arm, t < sleeve, (c[:, 2] > hem) & (c[:, 2] < dip) & ~(r[f] == "head").all(1) & ~(r[f] == "foot").any(1))
    if open_front:
        keep &= ~((np.abs(c[:, 0]) < open_front * k) & (c[:, 1] < body.bone("spine03").y) & ~arm)
    return used(f[keep], co, body.hull_nor, body.hull_w)


def drop_skirt(body, co, faces, w, hem, flare, rings, pleats=None, slits=0.0, gap=0.014, open_front=0.0):
    """Hang a skirt from the lower edge of a top. It clears both legs at every height."""
    loops = [l for l in border(faces) if abs(co[l][:, 0].mean()) < 0.05 * body.k]
    loop = min(loops, key=lambda l: co[l][:, 2].mean())
    if open_front:                              # an open coat: only the part of the edge that is the hem
        low = co[loop][:, 2] < np.percentile(co[loop][:, 2], 45)
        i = next(j for j in range(len(loop)) if low[j] and not low[j - 1])
        loop = [loop[(i + j) % len(loop)] for j in range(len(loop)) if low[(i + j) % len(loop)]]
    n, start = len(loop), co[loop]
    ay = float(body.bone("upperleg01.L").y)
    ang = np.arctan2(start[:, 0], -(start[:, 1] - ay))
    rad0, z0 = np.hypot(start[:, 0], start[:, 1] - ay), start[:, 2]
    even = np.linspace(-np.pi, np.pi, 73)[:-1]
    new, neww = [], []
    ul, ur, ll, lr, root = (body.at[b] for b in ("upperleg01.L", "upperleg01.R", "lowerleg01.L", "lowerleg01.R", "root"))
    knee, hip = body.bone("lowerleg01.L").z, body.bone("upperleg01.L").z
    for i in range(1, rings + 1):
        t = i / rings
        z = z0 + (hem - z0) * t
        env = np.interp(ang, even, envelope(body, float(z.mean()), even, ay), period=2 * np.pi) + gap
        r = np.maximum(env, rad0 + (np.maximum(env, rad0) - rad0) * t) + flare * t
        if pleats:
            r = r + pleats(ang) * smooth(0, 0.35, t)
        new.append(np.stack([r * np.sin(ang), ay - r * np.cos(ang), z], 1))
        ww = np.zeros((n, w.shape[1]))
        left = smooth(-0.09, 0.09, new[-1][:, 0] / body.k)
        leg = smooth(0, 1, (hip + 0.10 * body.k - z) / (0.24 * body.k))
        calf = smooth(knee + 0.05 * body.k, knee - 0.10 * body.k, z)
        for b, x in ((root, 1 - leg), (ul, leg * left * (1 - calf)), (ur, leg * (1 - left) * (1 - calf)), (ll, leg * left * calf), (lr, leg * (1 - left) * calf)):
            ww[:, b] += x
        neww.append(ww * smooth(0, 0.25, t) + w[loop] * (1 - smooth(0, 0.25, t)))
    base = len(co)
    idx = np.array([loop] + [[base + i * n + j for j in range(n)] for i in range(rings)])
    fs = []
    for i in range(rings):
        for j in range(n if not open_front else n - 1):
            m = (j + 1) % n
            a = (ang[j] + np.angle(np.exp(1j * (ang[m] - ang[j]))) / 2)
            if slits and i / rings > slits and abs(abs(np.angle(np.exp(1j * a))) - np.pi / 2) < 0.09:
                continue                        # one column left out: a real side slit
            fs.append((idx[i, m], idx[i, j], idx[i + 1, j], idx[i + 1, m]))
    return np.concatenate([co] + new), np.concatenate([faces, np.array(fs)]), np.concatenate([w] + neww)


def split_edge(co, faces, w, cut):
    """Open a slit where two neighbouring columns share vertices (cut is a face mask of one side)."""
    a, b = np.unique(faces[cut]), np.unique(faces[~cut])
    both = np.intersect1d(a, b)
    ren = {int(v): len(co) + i for i, v in enumerate(both)}
    f = faces.copy()
    f[cut] = np.vectorize(lambda v: ren.get(int(v), int(v)))(f[cut])
    return np.concatenate([co, co[both]]), f, np.concatenate([w, w[both]])


def drape(body, rays, offset, over=None):
    """Lay a grid of cloth on the figure: rays[i][j] = (from, to); the first thing hit carries the cloth."""
    co, f = over if over else (body.hull, body.hull_faces)
    tree = BVHTree.FromPolygons([V(c) for c in co], [tuple(map(int, q)) for q in f])
    ni, nj = len(rays), len(rays[0])
    pts, miss = np.zeros((ni, nj, 3)), np.zeros((ni, nj), bool)
    for i, row in enumerate(rays):
        for j, (a, b) in enumerate(row):
            a, b = V(a), V(b)
            hit = tree.ray_cast(a, (b - a).normalized(), (b - a).length)
            if hit[0] is None:
                miss[i, j] = True
                pts[i, j] = b
            else:
                pts[i, j] = hit[0] - (b - a).normalized() * offset
    faces = np.array([(i * nj + j, i * nj + j + 1, (i + 1) * nj + j + 1, (i + 1) * nj + j) for i in range(ni - 1) for j in range(nj - 1)])
    return pts.reshape(-1, 3), faces, miss.ravel()


def nearest_weights(body, co, source=None):
    """Weights of the nearest cloth (co, faces, weights) or, without a source, of the body hull."""
    at, faces, weights = source or (body.hull, body.hull_faces, body.hull_w)
    tree = BVHTree.FromPolygons([V(c) for c in at], [tuple(map(int, q)) for q in faces])
    w = np.zeros((len(co), len(body.names)))
    for i, c in enumerate(co):
        f = faces[tree.find_nearest(V(c))[2]]
        d = 1 / (np.linalg.norm(at[f] - c, axis=1) + 1e-5)
        w[i] = (weights[f] * (d / d.sum())[:, None]).sum(0)
    return w


def hang_free(body, co, faces, arm, slope):
    """Below the chest and the shoulder blades cloth falls; it does not follow the body back in. Every point sits
    at least as far out as the widest point above it, less `slope` metres per metre of drop."""
    axis = np.array((0, body.bone("spine03").y))
    d = co[:, :2] - axis
    r, a = np.linalg.norm(d, axis=1), np.arctan2(d[:, 0], -d[:, 1])
    top = body.bone("spine01").z + 0.02 * body.k
    ids = np.nonzero(~arm & (co[:, 2] < top) & (np.abs(co[:, 0]) < abs(body.bone("upperarm01.L").x) * 1.02))[0]
    dz = co[ids, 2][None] - co[ids, 2][:, None]
    near = np.abs(np.angle(np.exp(1j * (a[ids][None] - a[ids][:, None])))) < 0.16
    want = np.where(near & (dz > 0), r[ids][None] - slope * dz, 0).max(1)
    out = co.copy()
    out[ids, :2] = axis + d[ids] * (np.maximum(want, r[ids]) / np.maximum(r[ids], 1e-6))[:, None]
    hold = np.ones(len(co))
    hold[ids] = 0
    return relax(out, faces, 5, hold=hold)


def trim(co, loops, passes=14):
    """Turn the stair-stepped edge of a cut-out into a clean seam. Runs of nearly straight edges stay put."""
    for loop in loops:
        p = co[loop]
        for _ in range(passes):
            p = p + 0.5 * ((np.roll(p, 1, 0) + np.roll(p, -1, 0)) / 2 - p)
        co[loop] = p
    return co


def push_out(co, tree, gap, reach=0.09, ring=None):
    """Move points that sit closer than `gap` to a surface out to it; the zero-clip rule at rest. `ring` marks the
    faces on an open edge, past which "outside" has no meaning."""
    out = co.copy()
    for i, c in enumerate(co):
        p, n, face, dist = tree.find_nearest(V(c))
        d = (V(c) - p).dot(n)
        if dist < reach and d < gap and not (ring and ring[face]):
            out[i] = np.array(V(c) + n * (gap - d))
    return out


def collar(body, co, faces, w, style):
    """Sew a collar on the neck edge. `band` stands up; `shirt` stands and folds over; `lapel` lies flat and long."""
    k, neck = body.k, np.array(body.bone("neck01"))
    if style == "lapel":                        # the coat's edge runs hem, front, neck, front: keep the part round the neck
        loop = max(border(faces), key=len)
        high = co[loop][:, 2] > neck[2] - 0.17 * k
        i = next(j for j in range(len(loop)) if high[j] and not high[j - 1])
        loop = [loop[(i + j) % len(loop)] for j in range(len(loop)) if high[(i + j) % len(loop)]]
    else:
        loop = max(border(faces), key=lambda l: co[l][:, 2].mean())
        i = int(np.argmin(co[loop][:, 1]))      # start and end at the throat, where it is open
        loop = loop[i:] + loop[:i + 1]
    base = co[loop]
    t = np.linspace(0, 1, len(loop))
    front = np.minimum(t, 1 - t) * 2            # 0 at the open ends, 1 at the nape
    out = unit((base - neck) * (1, 1, 0))
    up = np.array((0, 0.10, 1.0))
    if style == "lapel":
        wide = 0.012 + 0.040 * np.sin(np.pi * np.clip(front, 0.02, 1) ** 0.75) + 0.018 * smooth(0.6, 1, front)
        rows = [out * (0.004 * a)[:, None] * k + (0, 0, 0.004 * k) - np.outer(a * wide * smooth(0.45, 0.9, front), (0, 0, k * 0.8)) + np.outer(a * wide * k, (1, 0, 0)) * np.sign(out[:, :1]) for a in
                (np.full(len(t), x) for x in (0.0, 0.35, 0.7, 1.0))]
    else:
        stand = (0.030 if style == "shirt" else 0.028) * k
        rows = [up * stand * h - out * 0.0025 * h * k for h in (0.35, 0.7, 1.0)]
        if style == "shirt":
            point = 1 + 0.55 * np.exp(-(front / 0.10) ** 2)
            swing = np.outer(np.exp(-(front / 0.12) ** 2), (1, 0, 0)) * np.sign(0.5 - t)[:, None] * np.sign(base[2, 0] - base[0, 0])
            top = rows[-1]
            rows += [top + out * 0.004 * k + up * 0.001] + [top + out * (0.005 + 0.012 * h) * k - np.outer(point, up) * 0.040 * k * h + swing * 0.016 * k * h for h in (0.33, 0.66, 1.0)]
    n, v0 = len(loop), len(co)
    idx = np.array([loop] + [[v0 + i * n + j for j in range(n)] for i in range(len(rows))])
    fs = [(idx[i, j], idx[i, j + 1], idx[i + 1, j + 1], idx[i + 1, j]) for i in range(len(rows)) for j in range(n - 1)]
    return np.concatenate([co] + [base + r for r in rows]), np.concatenate([faces, np.array(fs)]), np.concatenate([w] + [w[loop]] * len(rows))


def placket(body, name, cloth, w, col, mats, low, spacing=0.085):
    """Button strip down the front, with real buttons. It borrows the weights of the cloth under it."""
    k = body.k
    co, faces = cloth
    tree = BVHTree.FromPolygons([V(c) for c in co], [tuple(map(int, q)) for q in faces])
    neck = body.bone("neck01").z
    rows = []
    for z in np.arange(neck - 0.012 * k, low, -0.012 * k):
        row = [tree.ray_cast(V((x * k, -1, z)), V((0, 1, 0)))[0] for x in (-0.016, -0.0145, 0, 0.0145, 0.016)]
        if all(q is not None and q.y < 0.02 for q in row):
            rows.append([np.array(q) + (0, -(0.0002 if i in (0, 4) else 0.0017), 0) for i, q in enumerate(row)])
    if len(rows) < 4:
        return
    g = np.array(rows)
    m = len(rows)
    f = np.array([(i * 5 + j, (i + 1) * 5 + j, (i + 1) * 5 + j + 1, i * 5 + j + 1) for i in range(m - 1) for j in range(4)])
    strip = g.reshape(-1, 3)
    ob = bind(mesh_object("%s_%s_Placket" % (body.spec.key, name), strip, f, col, mats), body, nearest_weights(body, strip, (co, faces, w)))
    cloth_uv(ob, body)
    body.objects[name + "_placket"] = ob
    disc, df = lathe([(0.001, 0.6), (3.6, 0.6), (4.4, 1.3), (5.3, 1.2), (5.6, 0.3), (5.5, -0.8)], 24)
    vs, fs, ww = [], [], []
    for i in range(2, m, max(1, round(spacing / 0.012))):
        c = g[i, 2]
        fs.append(df + len(vs) * len(disc))
        vs.append(disc * MM * k ** 0.5 + c - (0, 0.0006, 0))
        ww.append(np.repeat(nearest_weights(body, c[None], (co, faces, w)), len(disc), 0))
    body.objects[name + "_buttons"] = bind(mesh_object("%s_%s_Buttons" % (body.spec.key, name), np.concatenate(vs), np.concatenate(fs), col, [plain("Button_Horn", "#B8AE9C", 0.32, 0, 0.3)]),
                                           body, np.concatenate(ww))


def over_inner(body, co, cage):
    """Every layer clears the skin and everything already worn under it."""
    inner = [_tree(g) for name, g in body.garments.items() if name != "shoes"]
    for _ in range(3):
        for t in inner:
            co = push_out(co, t, 0.0045, 0.045)
        co = push_out(co, cage, 0.0008)
    return co


def lies_over(ob, inner):
    """Vertex group of the points that cover the middle of `inner`. Past its open edges "outside" has no meaning."""
    me, name = inner.data, "Over_" + inner.name
    faces = np.array([tuple(p.vertices) for p in me.polygons])
    rim = np.zeros(len(me.vertices), bool)
    for loop in border(faces):
        rim[loop] = True
    ring = rim[faces].any(1)
    tree = _tree(inner)
    ids = []
    for v in ob.data.vertices:
        p, _, i, d = tree.find_nearest(v.co)
        if d < 0.05 and not ring[i]:
            ids.append(v.index)
    ob.vertex_groups.new(name=name).add(ids, 1.0, "REPLACE")
    return name


def cloth_uv(ob, body):
    """UVs in metres: round and along the sleeve, or round and down the torso."""
    me = ob.data
    co = np.empty(len(me.vertices) * 3, "f")
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    idx = np.empty(len(me.loops), "i")
    me.loops.foreach_get("vertex_index", idx)
    idx = idx.reshape(-1, 4)                    # one unwrapping per face, or creases smear across the armhole
    on_arm = (np.abs(co[idx][:, :, 0]).mean(1) > abs(body.bone("upperarm01.L").x))[:, None]
    q, t = co[idx], arm_t(body, co)[idx]
    uu = np.where(on_arm, np.arctan2(q[:, :, 1], q[:, :, 2] - body.bone("upperarm01.L").z) * 0.05, np.arctan2(q[:, :, 0], -q[:, :, 1]) * 0.17)
    vv = np.where(on_arm, t * 0.28, q[:, :, 2])
    period = np.where(on_arm, 0.05, 0.17) * 2 * np.pi
    uu = np.where(uu.max(1, keepdims=True) - uu > period / 2, uu + period, uu)      # faces that cross the seam
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.stack([uu.ravel(), vv.ravel()], 1).astype("f").ravel())


def garment(body, name, fabric, hexc, col, colliders):
    """One finished garment object. Returns (object, free share per vertex)."""
    k, spec = body.k, body.spec
    cage = BVHTree.FromPolygons([V(q) for q in body.hull + body.hull_nor * 0.003], [tuple(map(int, q)) for q in body.hull_faces])
    gap = GAP[LAYER[name]] * min(1, 0.6 + 0.4 * k)
    neck, hip, knee, ankle = (body.bone(b).z for b in ("neck01", "upperleg01.L", "lowerleg01.L", "foot.L"))
    cut = hip + 0.030 * k                       # just above the crotch: one closed edge to hang a skirt from
    free = None
    mats = [fabric_material(fabric, hexc, "%s_%s" % (spec.key, name))]
    if name == "shoes":
        r = body.region
        z = body.co[body.faces].mean(1)[:, 2]
        f, co, nor, w = used(body.faces[(r[body.faces] == "foot").all(1) & (z < ankle + 0.012 * k)], body.co, body.nor, body.w)
        co = relax(co + nor * 0.0075 * k, f, 26, keep=0.0)
        co = co + normals(co, f) * 0.0055 * k
        co[:, 2] = np.where(co[:, 2] < 0.016 * k, np.maximum(0.0, (co[:, 2] - 0.006 * k) * 0.5), co[:, 2])
        fm = (co[f][:, :, 2].max(1) < 0.012 * k).astype(int)
        sole, _, sb = new_material("Sole_" + spec.key)
        put(sb, "Base Color", srgb("#1C1917"))
        put(sb, "Roughness", 0.8)
        mats.append(sole)
        ob = mesh_object("%s_Shoes" % spec.key, co, f, col, mats, fm)
    elif name in ("shirt", "blouse", "tunic", "kurta", "coat"):
        sleeve = {"shirt": 1.46 if spec.years > 14 else 0.72, "blouse": 0.62, "tunic": 0.66, "kurta": 1.86, "coat": 1.88}[name]
        skirted = name in ("kurta", "coat", "tunic")
        hem = cut if skirted else hip + (0.075 * k if name == "blouse" else -0.035 * k)
        front = 0.020 if name == "coat" else 0.0
        f, co, nor, w = torso_shell(body, sleeve, max(hem, cut) if name != "shirt" else cut, 0.075 if name in ("tunic", "coat") else 0.02, front)
        arm = body.kinds[w.argmax(1)] == "arm"
        loose = {"shirt": 0.006, "blouse": 0.0, "tunic": 0.010, "kurta": 0.010, "coat": 0.006}[name] * k
        rest = co
        snug = 1 - 0.55 * smooth(neck - 0.045 * k, neck - 0.005 * k, co[:, 2]) * ~arm
        co = co + nor * ((gap + np.where(arm, 0.002 * k, loose)) * snug)[:, None]
        hold = np.zeros(len(co))                # cloth edges keep their place; only the middle is smoothed
        hold[np.concatenate(border(f))] = 0.85
        fine, soft_ = relax(co, f, 6, hold=hold), relax(co, f, 16 if spec.male < 0.5 else 44, hold=hold)      # a shirt spans the chest, it does not wrap it
        co = np.where(arm[:, None], fine, soft_)
        edges = [] if front else border(f)
        co = trim(co, edges)
        if edges:
            hold[np.concatenate(edges)] = 1
            co = relax(co, f, 3, hold=hold)
        _, w = relax(rest, f, 5, w)
        short = 0.8 * gap * snug - ((co - rest) * nor).sum(1)
        co = co + nor * np.maximum(short, 0)[:, None]
        if name != "blouse":
            co = hang_free(body, co, f, arm, 0.22 if spec.male > 0.5 else 0.42)
        if skirted or name == "shirt":
            low = {"kurta": knee + 0.02 * k, "coat": knee + 0.07 * k, "tunic": hip - 0.17 * k, "shirt": hip - 0.075 * k}[name]
            rings = {"kurta": 16, "coat": 15, "tunic": 6, "shirt": 3}[name]
            co, f, w = drop_skirt(body, co, f, w, low, {"kurta": 0.050, "coat": 0.045, "tunic": 0.014, "shirt": 0.002}[name] * k, rings,
                                  slits=0.24 if name == "kurta" else 0.0, gap=gap, open_front=front)
        co = over_inner(body, co, cage)
        style = {"shirt": "shirt", "kurta": "band", "coat": "lapel"}.get(name)
        if style and spec.years > 2:
            if name != "coat":
                placket(body, name, (co, f), w, col, mats, neck - 0.27 * k if name == "kurta" else low + 0.02 * k)
            co, f, w = collar(body, co, f, w, style)
            co = push_out(co, cage, 0.0015)
        co = over_inner(body, co, cage)
        for _ in range(3):
            co = push_out(co, cage, 0.0012)
        free = smooth(hip + 0.09 * k, hip - 0.12 * k, co[:, 2]) * (np.abs(co[:, 0]) < 0.36 * k) if name in SIMULATED else None
        ob = mesh_object("%s_%s" % (spec.key, name.capitalize()), co, f, col, mats)
    elif name == "trousers":
        co, f, r = body.hull, body.hull_faces, body.hull_region
        c = co[f].mean(1)
        keep = (c[:, 2] < hip + 0.13 * k) & (c[:, 2] > ankle + 0.004 * k) & ~(r[f] == "arm").any(1) & ~(r[f] == "foot").all(1)
        f, co, nor, w = used(f[keep], co, body.hull_nor, body.hull_w)
        rest = co
        wide = gap + 0.016 * k * smooth(hip, ankle, co[:, 2])
        co = relax(co + nor * wide[:, None], f, 9)
        co = co + nor * np.maximum(0.75 * gap - ((co - rest) * nor).sum(1), 0)[:, None]
        # inner legs must not cross into each other
        inner = (np.sign(rest[:, 0]) * co[:, 0] < 0.0015) & (co[:, 2] < hip - 0.10 * k)
        co[inner, 0] = np.sign(rest[inner, 0]) * 0.0015
        ob = mesh_object("%s_Trousers" % spec.key, push_out(co, cage, 0.0008), f, col, mats)
    elif name == "saree":
        f, co, nor, w = torso_shell(body, -9, cut, 0.02)
        belt = co[f].mean(1)[:, 2] < hip + 0.115 * k
        f, co, nor, w = used(f[belt], co, nor, w)
        co = relax(co + nor * 0.020 * k, f, 6)

        def pleats(a):                          # six deep folds in front, soft ripples elsewhere
            return (0.013 * np.sin(a * 21) * np.exp(-(a / 0.42) ** 2) + 0.004 * np.sin(a * 9 + 1) + 0.010 * np.exp(-(a / 0.5) ** 2)) * k
        co, f, w = drop_skirt(body, co, f, w, ankle - 0.035 * k, 0.050 * k, 26, pleats, gap=0.022 * k)
        ob = mesh_object("%s_Saree" % spec.key, over_inner(body, co, cage), f, col, mats)
    else:                                       # shawl or pallu, laid over everything already worn
        top = body.garments.get("kurta") or body.garments.get("blouse") or body.garments.get("shirt")
        me = top.data
        over = (np.array([v.co for v in me.vertices]), [tuple(p.vertices) for p in me.polygons])
        c = np.array((0, body.bone("spine01").y, neck - 0.13 * k))
        rays = []
        if name == "pallu":                     # up across the chest from the right hip, over the left shoulder, down the back
            for i, a in enumerate(np.radians(np.linspace(-68, 238, 58))):
                x0 = float(np.interp(math.degrees(a), (-68, 60, 238), (-0.06, 0.105, 0.115))) * k
                half = float(np.interp(math.degrees(a), (-68, 40, 110, 238), (0.115, 0.075, 0.050, 0.110))) * k
                d = np.array((0, -math.cos(a), math.sin(a)))
                rays.append([(c + (x, 0, 0) + d * 0.9, c + (x, 0, 0) + d * 0.045) for x in np.linspace(x0 - half, x0 + half, 15)])
        else:                                   # round the neck and down both sides of the chest
            for a in np.radians(np.linspace(-158, 158, 74)):
                row = []
                for e in np.radians(np.linspace(50, -66, 19)):
                    d = np.array((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
                    row.append((c + d * 1.1, c + d * 0.05))
                rays.append(row)
        co, f, miss = drape(body, rays, 0.012, over)
        co = relax(co, f, 5)
        tree = BVHTree.FromPolygons([V(q) for q in over[0]], over[1])
        for _ in range(5):
            co = push_out(push_out(co, tree, 0.010), cage, 0.004)
        keep = ~miss[f].any(1)
        f, co = used(f[keep], co)
        w = nearest_weights(body, co)
        _, w = relax(co, f, 10, w)
        z = co[:, 2]
        free = smooth(neck - 0.10 * k, neck - 0.30 * k, z)
        ob = mesh_object("%s_%s" % (spec.key, name.capitalize()), co, f, col, mats)
    if name != "shoes":
        cloth_uv(ob, body)
    bind(ob, body, w)
    ob["fabric"], ob["layer"] = fabric, LAYER[name]
    if name != "shoes":                         # where a pose folds the cloth into the body or an inner layer, it is pushed out
        for inner, room in [(body.objects["cage"], 0.0010)] + [(g, 0.0045) for g in body.proxies.values()]:
            c = ob.modifiers.new("Clear_" + inner.name, "SHRINKWRAP")
            c.target, c.wrap_method, c.wrap_mode, c.offset = inner, "NEAREST_SURFACEPOINT", "OUTSIDE", room
            c.vertex_group = lies_over(ob, inner)
    if free is not None:
        simulate(ob, fabric, free, colliders)
    s = ob.modifiers.new("Thickness", "SOLIDIFY")
    s.thickness, s.offset, s.use_rim = THICKNESS, -1.0, True
    if name != "shoes":                         # single-sided twin for the layers above: a thick shell also has faces that point inward
        twin = ob.copy()
        twin.name = ob.name + "_Twin"
        for m in list(twin.modifiers):
            if m.type in ("SOLIDIFY", "CLOTH", "CORRECTIVE_SMOOTH"):
                twin.modifiers.remove(m)
        col.objects.link(twin)
        twin.hide_render, twin.display_type = True, "WIRE"
        if name not in SIMULATED:
            twin.modifiers.new("Collision", "COLLISION")
            collider(twin)
            colliders.objects.link(twin)
        body.proxies[name] = twin
    s = ob.modifiers.new("Subdivision", "SUBSURF")
    s.levels, s.render_levels = 0, 1 if name != "shoes" else 2
    body.garments[name] = body.objects[name] = ob
    return ob


def simulate(ob, fabric, free, colliders):
    """Prompt 21.2. The pin group is 1 where the garment is worn and falls to 0 where it hangs."""
    gsm, tension, shear, bend, damp, friction, *_ = FABRIC[fabric]
    pin = ob.vertex_groups.new(name="Pin")
    for i, x in enumerate(np.clip(1 - free, 0, 1)):
        if x > 0.01:
            pin.add([i], float(x), "REPLACE")
    m = ob.modifiers.new("Cloth", "CLOTH")
    m.show_viewport = m.show_render = False     # out-of-order frames cannot simulate; bake_cloth switches it on
    s, c = m.settings, m.collision_settings
    s.quality, s.mass, s.air_damping = CLOTH["quality"], max(0.12, min(0.8, gsm / 1000)), 1.5
    s.bending_model = "ANGULAR"
    s.tension_stiffness = s.compression_stiffness = tension
    s.shear_stiffness, s.bending_stiffness = shear, bend
    s.tension_damping = s.compression_damping = damp
    s.shear_damping, s.bending_damping = damp, min(4.0, damp * 0.1)
    s.vertex_group_mass, s.pin_stiffness = "Pin", 1.0
    c.use_collision, c.collision_quality, c.distance_min, c.friction = True, CLOTH["collision_quality"], CLOTH["distance_min"], friction
    c.use_self_collision, c.self_distance_min, c.self_friction = True, CLOTH["self_distance_min"], friction
    c.collection = colliders
    fix = ob.modifiers.new("Settle", "CORRECTIVE_SMOOTH")
    fix.iterations, fix.factor, fix.show_viewport, fix.show_render = 4, 0.3, False, False    # switched on after a bake if needed


def collider(ob):
    c = ob.collision
    c.thickness_outer, c.thickness_inner, c.cloth_friction, c.friction_factor = COLLIDER["thickness_outer"], COLLIDER["thickness_inner"], COLLIDER["cloth_friction"], 0.5


def dress(body, col):
    """Inside out: skin cage, inner garments, trousers, then coat, shawl or pallu."""
    name = body.spec.key + "_Colliders"
    colliders = bpy.data.collections.new(name)
    col.children.link(colliders)
    cage = mesh_object(body.spec.key + "_BodyCage", body.hull + body.hull_nor * 0.003, body.hull_faces, colliders)
    bind(cage, body, body.hull_w)
    cage.modifiers.new("Collision", "COLLISION")
    collider(cage)
    cage.hide_render, cage.display_type = True, "WIRE"
    body.objects["cage"] = cage
    skin = body.skin
    skin.modifiers.new("Collision", "COLLISION")
    collider(skin)
    colliders.objects.link(skin)
    for g, fabric, hexc in sorted(body.spec.wear, key=lambda x: x[0] != "trousers"):       # shirts hang outside the waistband
        garment(body, g, fabric, hexc, col, colliders)
    hide_covered_skin(body)
    body.colliders = colliders


def hide_covered_skin(body):
    """Skin well inside a garment is masked, so it can never poke through (prompt 21.2, point 3)."""
    k, r, z = body.k, body.region, body.co[:, 2]
    wear = {g[0] for g in body.spec.wear}
    t = arm_t(body, body.co)
    neck, ankle = body.bone("neck01").z, body.bone("foot.L").z
    reach = max([{"shirt": 1.46 if body.spec.years > 14 else 0.72, "blouse": 0.62, "tunic": 0.66, "kurta": 1.86, "coat": 1.88}.get(g, 0) for g in wear])
    deep = 0.105 if wear & {"tunic", "coat"} else 0.075
    hide = ((r == "arm") & (t < reach - 0.30)) | ((r == "torso") & (z < neck - deep * k))
    if "saree" in wear:
        hide |= (r == "torso") & (z < neck - 0.09 * k)
    hide |= (r == "leg") & (z > ankle + 0.05 * k)
    if "shoes" in wear:
        hide |= (r == "foot") & (z < ankle - 0.012 * k)
    g = body.skin.vertex_groups.new(name="Under_Clothes")
    g.add([int(i) for i in np.nonzero(hide)[0]], 1.0, "REPLACE")
    m = body.skin.modifiers.new("Under_Clothes", "MASK")
    m.vertex_group, m.invert_vertex_group = g.name, True
    body.hidden = hide


# --------------------------------------------------------------------------
# Small things people wear
# --------------------------------------------------------------------------
def tube(points, radius, n=10):
    """Round tube along a polyline, with parallel-transported rings."""
    p = np.asarray(points, float)
    t = unit(np.gradient(p, axis=0))
    side = unit(np.cross(t[0], (0.3, 0.2, 1)))
    vs = []
    for i in range(len(p)):
        side = unit(side - t[i] * (side @ t[i]))
        up = np.cross(t[i], side)
        r = radius[i] if hasattr(radius, "__len__") else radius
        vs += [p[i] + (side * math.cos(a) + up * math.sin(a)) * r for a in np.arange(n) * 2 * np.pi / n]
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(p) - 1) for j in range(n)]
    return np.array(vs), f


def spline(pts, n):
    """Catmull-Rom through the points."""
    p = np.asarray(pts, float)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for s in np.linspace(0, len(p) - 1.0001, n):
        i, t = int(s), s % 1
        a, b, c, d = q[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def plain(name, hexc, rough, metal=0.0, coat=0.0, trans=0.0, ior=1.5):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat, _, b = new_material(name)
    for k, v in (("Base Color", srgb(hexc)), ("Roughness", rough), ("Metallic", metal), ("Coat Weight", coat), ("Transmission Weight", trans), ("IOR", ior)):
        put(b, k, v)
    return mat


def box_mesh(w, h, d):
    x, y, z = w / 2, d / 2, h / 2
    vs = np.array([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)])
    return vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def solid(name, w, h, d, col, mat, bevel=0.0008):
    vs, f = box_mesh(w, h, d)
    ob = mesh_object(name, vs, f, col, [mat])
    m = ob.modifiers.new("Bevel", "BEVEL")
    m.width, m.segments = bevel, 2
    return ob


def sign_mesh(text, size, max_width, name, col, mat):
    """Letters through the set's own text helper: shaped Devanagari and Gujarati, OFL fonts, audited words."""
    from .hospital_set_build import line_of_text
    g = line_of_text(text, size, "ink", max_width)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v.x, 0, v.y) for v in g.v], [], [tuple(f) for f in g.f])
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def chest_path(body, xz, over, lift):
    """Points on the front of a garment under the given (x, z) pairs."""
    me = over.data
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    out = []
    for x, z in xz:
        h = tree.ray_cast(V((x, -1, z)), V((0, 1, 0)))
        if h[0] is None:
            h = tree.find_nearest(V((x, -0.2, z)))
        out.append(np.array(h[0]) + (0, -lift, 0))
    return np.array(out)


def accessories(body, col, locale):
    from .hospital_set_build import SIGNS
    spec, k = body.spec, body.k
    neck, chest = np.array(body.bone("neck01")), body.bone("spine01").z
    steel, dark, paper = plain("Steel_Brushed", "#B9BEC0", 0.27, 1.0), plain("Rubber_Black", "#17181A", 0.55), plain("Paper", "#E4E0D4", 0.85)
    ink = plain("Ink", "#23282E", 0.7)

    def keep(name, ob, bone=None, w=None):
        bind(ob, body, w, bone)
        body.objects[name] = ob
        return ob
    top = body.garments.get("coat") or body.garments.get("tunic") or body.garments.get("shirt")
    if "watch" in spec.props:                   # over the forearm just above the left wrist
        a, b = np.array(body.bone("lowerarm01.L")), np.array(body.bone("wrist.L"))
        ax = unit(b - a)
        c = b - ax * 0.020 * k
        ring = body.co[(np.abs((body.co - c) @ ax) < 0.010 * k) & (body.region == "arm") & (body.co[:, 0] > 0)]
        mid = ring.mean(0)
        _, palm = hand_frame(body, "L")
        e1 = unit(-palm + ax * (palm @ ax))
        e2 = np.cross(ax, e1)
        q = ring - mid
        th = np.linspace(0, 2 * np.pi, 49)
        rad = np.array([max(q @ (e1 * math.cos(t) + e2 * math.sin(t))) for t in th]) + 0.0022
        vs, fs = [], []
        for t, r in zip(th[:-1], rad[:-1]):
            d = e1 * math.cos(t) + e2 * math.sin(t)
            vs += [mid + d * (r + h) + ax * x for h, x in ((0, -0.009), (0.0018, -0.009), (0.0018, 0.009), (0, 0.009))]
        n = len(th) - 1
        fs = [(i * 4 + j, i * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + j) for i in range(n) for j in range(4)]
        keep("watch_strap", mesh_object("Watch_Strap", np.array(vs), fs, col, [plain("Watch_Leather", "#3B2A20", 0.55)]), "lowerarm02.L")
        M = np.stack([ax, -e1, e2], 1)          # lathe axis (-Y) out of the back of the wrist
        for nm, prof, m in (("Watch_Case", [(17.5, 0), (18, 3), (17.2, 6.5), (15.6, 7.0), (15.4, 6.2)], steel), ("Watch_Dial", [(15.4, 6.1), (0.001, 6.1)], plain("Dial", "#D9D4C6", 0.4)),
                            ("Watch_Glass", [(15.5, 6.7), (10, 7.2), (0.001, 7.4)], glass("Watch_Crystal", 1.5, 0.01))):
            v, f = lathe(prof, 48)
            keep(nm.lower(), mesh_object(nm, v * MM @ M.T + mid + e1 * rad[0], f, col, [m]), "lowerarm02.L")
    if "spectacles" in spec.props:
        rim, lens = plain("Spectacle_Rim", "#5A4632", 0.30, 0.6), glass("Spectacle_Lens", 1.5, 0.008)
        head = body.co[body.region == "head"]
        front = {s: body.eye[s]["centre"] + (0, -(APEX + 13) * MM * body.face, -2 * MM) for s in "LR"}
        for s, m in (("L", 1), ("R", -1)):
            a = np.linspace(0, 2 * np.pi, 41)
            loop = front[s] + np.stack([m * 1.5 + 23 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.85, 0.9 * np.abs(np.cos(a)) * 1.5, 18 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.85], 1) * MM * body.face
            keep("rim_" + s, mesh_object("Spectacle_Rim_" + s, *tube(loop, 0.0011), col, [rim]), "head")
            v = np.concatenate([loop[:-1], loop[:-1] + (0, 0.0016, 0)])
            n = len(loop) - 1
            me = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
            keep("lens_" + s, mesh_object("Spectacle_Lens_" + s, v, me, col, [lens], smooth_faces=False), "head")
            out = loop[0 if m > 0 else 20]
            side = head[(np.abs(head[:, 2] - out[2]) < 0.012) & (head[:, 0] * m > 0)]
            ear = side[np.argmax(side[:, 0] * m)]
            wide = max(abs(out[0]) + 0.004, np.percentile(side[:, 0] * m, 88) + 0.003)
            arm_ = spline([out, (m * wide, out[1] + 0.008, out[2] + 0.002), (m * wide, ear[1] - 0.010, out[2] + 0.004), (m * (wide - 0.002), ear[1] + 0.012, out[2] - 0.016)], 26)
            keep("temple_" + s, mesh_object("Spectacle_Temple_" + s, *tube(arm_, 0.0013), col, [rim]), "head")
        c = (front["L"] + front["R"]) / 2
        half = front["L"][0] - 21.5 * MM * body.face
        keep("bridge", mesh_object("Spectacle_Bridge", *tube(spline([(-half, c[1], c[2] + 0.003), (0, c[1] - 0.001, c[2] + 0.0065), (half, c[1], c[2] + 0.003)], 12), 0.0012), col, [rim]), "head")
    if "badge" in spec.props:                   # lanyard on the chest, card with the ward name in the picture's language
        zc = chest - 0.10 * k
        # Both cords start behind the neck and run on the cloth to the card.
        line = chest_path(body, [(0.062 * k, neck[2] - 0.012), (0.055 * k, neck[2] - 0.05 * k), (0.035 * k, chest - 0.02 * k), (0.006 * k, zc)], top, 0.004)
        for s, m in (("L", 1), ("R", -1)):
            back = np.array((0.045 * k, neck[1] + 0.045 * k, neck[2] + 0.022 * k))
            pts = np.concatenate([[back * (0.2, 1, 1), back], line]) * (m, 1, 1)
            q = push_out(spline(pts, 46), _tree(top), 0.0035)
            keep("lanyard_" + s, mesh_object("Lanyard_" + s, *tube(q, 0.0018, 8), col, [plain("Lanyard", "#2F5E63", 0.8)]), None, _spread(nearest_weights(body, q), 8))
        card = solid("Badge_Card", 0.056, 0.082, 0.0012, col, paper)
        at = chest_path(body, [(0, zc - 0.045 * k)], top, 0.010)[0]
        rot = Matrix.Rotation(math.radians(-6), 4, "X")
        parts = [card, sign_mesh(SIGNS[locale]["ward"][0], 0.010, 0.048, "Badge_Text", col, ink)]
        parts[1].data.transform(Matrix.Translation((0, -0.0012, 0.028)))
        for i in range(3):                      # rules where a name would go: no invented people
            r = solid("Badge_Line_%d" % i, 0.040 - 0.008 * i, 0.0016, 0.0003, col, ink, 0.0001)
            r.data.transform(Matrix.Translation((0, -0.0009, -0.012 - 0.008 * i)))
            parts.append(r)
        for q in parts:
            q.data.transform(Matrix.Translation(at) @ rot)
            keep(q.name.lower(), q, "spine01")
    if "pen" in spec.props:
        at = chest_path(body, [(0.085 * k, chest - 0.03 * k)], top, 0.007)[0]
        keep("pen", mesh_object("Pocket_Pen", *tube([at + (0, 0, z) for z in np.linspace(-0.05, 0.022, 6)], 0.0038), col, [plain("Pen", "#1F3A5C", 0.3)]), "spine01")
    if "stethoscope" in spec.props:             # round the neck on top of the coat, chest piece on the right breast
        z = neck[2]
        left = chest_path(body, [(0.070 * k, z - 0.035 * k), (0.082 * k, chest - 0.005 * k), (0.078 * k, chest - 0.10 * k), (0.060 * k, chest - 0.17 * k)], top, 0.011)
        right = chest_path(body, [(-0.070 * k, z - 0.035 * k), (-0.084 * k, chest - 0.005 * k), (-0.082 * k, chest - 0.09 * k)], top, 0.011)
        nape = [np.array((x * k, neck[1] + y * k, z + h * k)) for x, y, h in ((0.066, 0.020, 0.026), (0.036, 0.062, 0.040), (0.0, 0.072, 0.043), (-0.036, 0.062, 0.040), (-0.066, 0.020, 0.026))]
        q = push_out(spline(np.concatenate([left[::-1], nape, right]), 130), _tree(top), 0.0065)
        w = _spread(nearest_weights(body, q), 10)
        keep("stetho_tube", mesh_object("Stethoscope_Tube", *tube(q, 0.0044, 12), col, [dark]), None, w)
        end = q[-1]
        v, f = lathe([(4, -3), (22, -2), (22.5, 3), (20, 6), (9, 8), (8, 14), (0.001, 14)], 48)
        keep("stetho_chestpiece", mesh_object("Stethoscope_ChestPiece", v * MM + end + (0, -0.002, -0.018), f, col, [steel]), "spine01")
        for m in (1, -1):                       # ear tubes hang from the left end
            p = spline([q[0], q[0] + (m * 0.012, -0.006, -0.05), q[0] + (m * 0.034, -0.012, -0.12), q[0] + (m * 0.020, -0.014, -0.165)], 20)
            p = push_out(p, _tree(top), 0.006)
            keep("stetho_ear_%d" % (m > 0), mesh_object("Stethoscope_EarTube_%s" % ("L" if m > 0 else "R"), *tube(p, 0.0026, 10), col, [steel]), "spine02")
    if "clipboard" in spec.props:
        body.clipboard = clipboard(body, col, locale, SIGNS, steel, paper, ink)


def _tree(ob):
    me = ob.data
    return BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def _spread(w, n):
    """Weights of a centre line, repeated round a tube and softened along it."""
    for _ in range(12):
        w[1:-1] = (w[:-2] + 2 * w[1:-1] + w[2:]) / 4
    return np.repeat(w, n, 0)


def clipboard(body, col, locale, signs, steel, paper, ink):
    """Board, clip and chart on PropSocket_L. The chart shows ruled lines and the ward name, nothing else."""
    socket = bpy.data.objects.new("PropSocket_L_" + body.spec.key, None)
    socket.empty_display_size = 0.05
    col.objects.link(socket)
    socket.parent = body.arm
    parts = [solid("Clipboard_Board", 0.225, 0.315, 0.004, col, plain("Hardboard", "#6A4C33", 0.55), 0.002),
             solid("Clipboard_Paper", 0.210, 0.292, 0.0014, col, paper, 0.0002), solid("Clipboard_Clip", 0.105, 0.022, 0.010, col, steel, 0.003)]
    parts[1].data.transform(Matrix.Translation((0, -0.0028, -0.006)))
    parts[2].data.transform(Matrix.Translation((0, -0.006, 0.146)))
    text = sign_mesh(signs[locale]["ward"][0], 0.013, 0.15, "Clipboard_Header", col, ink)
    text.data.transform(Matrix.Translation((0, -0.0038, 0.108)))
    parts.append(text)
    for i in range(9):
        r = solid("Clipboard_Rule_%d" % i, 0.17, 0.0007, 0.0002, col, ink, 0.00005)
        r.data.transform(Matrix.Translation((0, -0.0036, 0.080 - i * 0.022)))
        parts.append(r)
    for p in parts:
        p.parent = socket
        p["mk_character"] = body.spec.key
    body.objects["clipboard"] = parts[0]
    return socket


# --------------------------------------------------------------------------
# One finished person
# --------------------------------------------------------------------------
def build_character(key, standins=False, locale="hi", density=1.0, parent=None):
    spec = CAST[key]
    col = bpy.data.collections.new("CHAR_" + key)
    (parent or bpy.context.scene.collection).children.link(col)
    t0 = time.monotonic()
    body = (body_from_standin if standins else body_from_mpfb)(spec, col)
    body.objects["skin"] = body.skin
    body.zones = paint_skin(body)
    body.skin.data.materials.append(skin_material(spec))
    find_lids(body)
    face_shapes(body)
    eyes(body, col)
    mouth(body, col)
    dress(body, col)
    body.strands = groom(body, col, density)
    accessories(body, col, locale)
    s = body.skin.modifiers.new("Subdivision", "SUBSURF")
    s.levels, s.render_levels = 0, 2
    s.uv_smooth = "NONE"                        # strands find their roots by UV
    body.col = col
    controls(body)
    print("[hero] built %s (%s) in %.1f s, %d scalp strands" % (key, body.mode, time.monotonic() - t0, body.strands))
    return body


def controls(body):
    """Bone collections DEF / MCH / CTL, and numbers a person can key without opening the shader."""
    data = body.arm.data
    sets = {n: data.collections.get(n) or data.collections.new(n) for n in ("DEF", "MCH", "CTL")}
    for b in data.bones:
        sets["MCH" if b.name.startswith("orbicularis") else "DEF"].assign(b)
        if b.name in ("root", "head", "eye.L", "eye.R", "jaw") or b.name.startswith(("wrist", "foot")):
            sets["CTL"].assign(b)
    data.display_type = "STICK"


def channels(owner):
    """F-curves of this data-block only. A mesh object and its shape keys share one action in Blender 4.5, with a slot
    each, and `action.fcurves` shows just the first slot."""
    ad = owner.animation_data
    if not (ad and ad.action and ad.action_slot):
        return []
    bag = ad.action.layers[0].strips[0].channelbag(ad.action_slot)
    return bag.fcurves if bag else []


def key_node(body, name, value, frame=None):
    """Set (and key) `stress_sweat_factor` or `wrinkle_tension` of a skin."""
    s = body.skin.data.materials[0].node_tree.nodes[name].outputs[0]
    s.default_value = value
    if frame is not None:
        s.keyframe_insert("default_value", frame=frame)


def key_face(body, frame=None, **values):
    blocks = body.skin.data.shape_keys.key_blocks
    for name, v in values.items():
        for k in ((name,) if name in blocks else (name + "Left", name + "Right")):
            if k.startswith("viseme"):
                raise ValueError("Visemes stay dormant until there is an approved voice")
            blocks[k].value = v
            if frame is not None:
                blocks[k].keyframe_insert("value", frame=frame)


def key_pupil(body, value, frame=None):
    for s in "LR":
        k = body.objects["iris_" + s].data.shape_keys.key_blocks["pupil_dilate"]
        k.value = value
        if frame is not None:
            k.keyframe_insert("value", frame=frame)


def check_character(body):
    """Assertions on a built person; returns numbers for the report."""
    spec, me = body.spec, body.skin.data
    keys = me.shape_keys.key_blocks
    rep = {"mode": body.mode, "strands": body.strands}
    assert len(ARKIT) == 52 and all(k in keys for k in ARKIT), "ARKit names"
    assert all(k in keys and keys[k].value == 0 for k in VISEMES), "visemes must exist and sleep"
    assert not any("viseme" in f.data_path for f in channels(me.shape_keys)), "a viseme is animated"
    assert np.allclose(body.zones.sum(1), 1) and set(range(len(ZONES))) == set(body.zones.argmax(1)), "all 12 zones must be on the skin"
    b = me.materials[0].node_tree.nodes["Principled BSDF"]
    assert b.subsurface_method == "RANDOM_WALK" and len(ZONES) == 12
    for s in "LR":
        g = body.objects["cornea_" + s].data.materials[0].node_tree.nodes
        assert abs(g["Principled BSDF"].inputs["IOR"].default_value - 1.376) < 1e-6
        assert any(n.bl_idname == "ShaderNodeLightPath" for n in g), "cornea needs the shadow bypass"
        e = body.eye[s]
        lid = np.concatenate([e["upper"], e["lower"]])
        q = (lid - e["centre"]) / e["mm"]
        clear = -q[:, 1] - shell_depth(np.hypot(q[:, 0], q[:, 2]))
        rep["lid_gap_mm_" + s] = [round(float(x), 2) for x in (clear.min(), np.median(clear))]
        assert clear.min() > 0.0, "a lid cuts the eyeball"
        assert "pupil_dilate" in body.objects["iris_" + s].data.shape_keys.key_blocks
    rep["eyeball_mm"] = round(2 * R_SCLERA * body.eye["L"]["mm"] / MM, 1)
    for name in ("hair", "brows", "hair_fly", "hair_baby", "lashes_Upper_L"):
        ob = body.objects[name]
        assert ob.type == "CURVES" and any(n.bl_idname == "ShaderNodeBsdfHairPrincipled" for n in ob.data.materials[0].node_tree.nodes), name
    for g, ob in body.garments.items():
        order = [m.type for m in ob.modifiers]
        assert "SOLIDIFY" in order and 0.0015 <= ob.modifiers["Thickness"].thickness <= 0.0025, g
        if g in SIMULATED:
            m = ob.modifiers["Cloth"]
            c = m.collision_settings
            assert 8 <= m.settings.quality <= 12 and c.collision_quality >= 5 and c.use_collision and c.use_self_collision
            assert 0.003 <= c.distance_min <= 0.005 and 0.002 <= c.self_distance_min <= 0.003 and m.settings.vertex_group_mass == "Pin"
            assert order.index("ARMATURE") < order.index("CLOTH") < order.index("SOLIDIFY")
    for ob in (body.skin, body.objects["cage"]):
        assert 0.003 <= ob.collision.thickness_outer <= 0.005 and abs(ob.collision.cloth_friction - 0.5) < 1e-6
    if "clipboard" in spec.props:
        assert body.clipboard.name.startswith("PropSocket_L")
    rep["rest_clip_percent"] = audit_clipping(body)
    assert all(v < 0.1 for v in rep["rest_clip_percent"].values()), "clothes cut the body at rest: %s" % rep["rest_clip_percent"]
    return rep


def evaluated(ob, stop=("SOLIDIFY", "SUBSURF")):
    """World positions, as posed and simulated but without thickness and subdivision."""
    off = [m for m in ob.modifiers if m.type in stop and m.show_viewport]
    for m in off:
        m.show_viewport = False
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    co = np.empty(len(me.vertices) * 3, "f")
    me.vertices.foreach_get("co", co)
    faces = [tuple(p.vertices) for p in me.polygons]
    e.to_mesh_clear()
    for m in off:
        m.show_viewport = True
    M = np.array(ob.matrix_world)
    return co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], faces


def audit_clipping(body):
    """Share of garment vertices that are inside what they cover, in percent (prompt 13.4: below 0.1)."""
    out = {}
    cage = evaluated(body.objects["cage"])
    trees = {"cage": BVHTree.FromPolygons([V(c) for c in cage[0]], cage[1])}
    worn = [g for g in body.garments if g != "shoes"]
    for g, ob in body.garments.items():
        if g == "shoes":
            continue
        co, _ = evaluated(ob)
        near = np.mean([trees["cage"].find_nearest(V(c))[3] < 0.15 for c in co[::7]])
        if near < 0.5:                          # cloth that is somewhere else would count as clean
            raise RuntimeError("%s %s is not on the body: only %d%% of it is near" % (body.spec.key, g, near * 100))
        bad = 0
        layers = ["cage"] + worn[:worn.index(g)]
        for name in layers:
            if name not in trees:
                q = evaluated(body.garments[name])
                trees[name] = BVHTree.FromPolygons([V(c) for c in q[0]], q[1])
            deep = -0.0025 if name == "cage" else -0.0005       # the cage already stands 3 mm off the skin
            for c in co:
                p, n, _, dist = trees[name].find_nearest(V(c))
                bad += dist < 0.03 and (V(c) - p).dot(n) < deep
        out[g] = round(100 * bad / (len(co) * len(layers)), 3)
    return out


# --------------------------------------------------------------------------
# Cloth bake to Alembic on Drive
# --------------------------------------------------------------------------
def calm(x):
    """Symmetric seven-frame filter along the first axis."""
    n = len(x)
    for _ in range(3):
        x = 0.5 * x + 0.25 * (x[np.maximum(np.arange(n) - 1, 0)] + x[np.minimum(np.arange(n) + 1, n - 1)])
    return x


def steady(posed, bare, solved, faces):
    """Frames of one garment, (frame, vertex, 3), without flicker. `bare` is plain skinning, which moves smoothly; what
    the clearance and the solver add to it is filtered over seven frames. Cloth that still shakes, such as a skirt
    folded over seated thighs, or that fell through the body, goes back to its posed shape. The filter is symmetric,
    so nothing lags. Returns the frames and the share of the free cloth that kept its simulation."""
    base = calm(posed - bare)
    if solved is None:
        return bare + base, None
    off = calm(solved - posed)
    size = np.linalg.norm(off, axis=2).max(0)
    shake = np.percentile(np.linalg.norm(np.diff(off, 2, axis=0), axis=2), 95, axis=0) if len(off) > 2 else np.zeros(len(size))
    bad = np.maximum(smooth(0.0010, 0.0030, shake), smooth(0.10, 0.18, size))
    f = np.array([(*q, q[-1])[:4] for q in faces])
    e = np.concatenate([f[:, (0, 1)], f[:, (1, 2)], f[:, (2, 3)], f[:, (3, 0)]])
    for _ in range(2):                          # the neighbours of bad cloth follow it
        wide = bad.copy()
        np.maximum.at(wide, e[:, 0], bad[e[:, 1]])
        np.maximum.at(wide, e[:, 1], bad[e[:, 0]])
        bad = wide
    keep = np.clip(relax(1 - bad[:, None], f, 8), 0, 1)
    free = size > 0.002
    return bare + base + off * keep, float(keep[free].mean()) if free.any() else 1.0


def write_abc(ob, frames, start, path):
    """One garment as Alembic, in the object's own space: numpy frames through a temporary Mesh Cache file."""
    import struct
    import tempfile
    me = bpy.data.meshes.new_from_object(ob, preserve_all_data_layers=False, depsgraph=None)
    me.vertices.foreach_set("co", frames[0].astype("f").ravel())
    tmp = bpy.data.objects.new(ob.name + "_Bake", me)
    bpy.context.scene.collection.objects.link(tmp)
    fd, pc2 = tempfile.mkstemp(suffix=".pc2")
    with os.fdopen(fd, "wb") as fh:
        fh.write(struct.pack("<12siiffi", b"POINTCACHE2", 1, frames.shape[1], float(start), 1.0, len(frames)))
        fh.write(frames.astype("<f4").tobytes())
    m = tmp.modifiers.new("Frames", "MESH_CACHE")
    m.cache_format, m.filepath, m.frame_start, m.interpolation = "PC2", pc2, start, "NONE"
    m.forward_axis, m.up_axis = "POS_Y", "POS_Z"
    try:
        with bpy.context.temp_override(selected_objects=[tmp], active_object=tmp, object=tmp):
            for o in bpy.context.view_layer.objects:
                o.select_set(False)
            tmp.select_set(True)
            bpy.ops.wm.alembic_export(filepath=path, check_existing=False, start=start, end=start + len(frames) - 1, selected=True, flatten=True, uvs=False,
                                      normals=False, export_hair=False, export_particles=False, apply_subdiv=False, evaluation_mode="VIEWPORT", as_background_job=False)
    finally:
        bpy.data.objects.remove(tmp, do_unlink=True)
        bpy.data.meshes.remove(me)
        os.remove(pc2)
    if not os.path.getsize(path) > 1000:
        raise RuntimeError("Alembic export is empty: %s" % path)


def bake_cloth(body, shot, start, end, preroll=PREROLL, stamp=""):
    """Simulate in frame order, clean the result, write one .abc per garment and play the files back from then on.
    Frames can then be rendered in any order, on any machine. A finished bake of the same build is used again.

    The solver is stepped once and read here, not through Blender's point cache: that cache is dropped by any later
    change to the object and has no frame 0. Shirts and trousers do not simulate but take the same road, because the
    clearance modifiers alone flicker by some millimetres."""
    scene, folder = bpy.context.scene, output_dir("caches_abc", shot)
    worn = [(g, ob) for g, ob in body.garments.items() if g != "shoes"]
    note = os.path.join(folder, body.spec.key + ".json")
    files = {g: os.path.join(folder, "%s_%s.abc" % (body.spec.key, g)) for g, _ in worn}
    want = {"build": stamp, "start": start, "end": end}
    if stamp and os.path.isfile(note) and all(os.path.isfile(p) for p in files.values()):
        with open(note, encoding="utf-8") as fh:
            if json.load(fh) == want:
                for g, ob in worn:
                    use_cache(ob, files[g])
                    use_cache(body.proxies[g], files[g])
                print("[cloth] %s: using the finished bake in %s" % (body.spec.key, folder))
                return files
    first, lead = start - preroll, 3            # a few frames before the shot let the filter start clean
    keep = scene.frame_start, scene.frame_end, scene.frame_current
    scene.frame_start, scene.frame_end = first, end
    t0, kept, done = time.monotonic(), {}, []
    cage = body.objects["cage"]
    # the set, the hair and the other people do not touch this cloth, so they need not be evaluated on every step
    need = {body.arm, cage, *body.colliders.objects, *(ob for _, ob in worn), *body.proxies.values()}
    aside = [o for o in scene.objects if o not in need and not o.hide_viewport]
    for o in aside:
        o.hide_viewport = True
    for g, ob in worn:                          # inside out: a finished layer becomes the collider of the next one
        cloth, twin = ob.modifiers.get("Cloth"), body.proxies[g]
        plain = twin.copy()                     # the same garment with skinning only
        for m in [m for m in plain.modifiers if m.type != "ARMATURE"]:
            plain.modifiers.remove(m)
        scene.collection.objects.link(plain)
        for m in ob.modifiers:
            if m.type in ("SOLIDIFY", "SUBSURF"):
                m.show_viewport = False
        if cloth:
            cloth.show_viewport = cloth.show_render = True
            cloth.point_cache.frame_start, cloth.point_cache.frame_end = first, end
        posed, bare, solved, skin, space = [], [], [], [], []
        for f in range(first if cloth else start - lead, end + 1):
            scene.frame_set(f)
            now = evaluated(ob)[0] if cloth else None
            if f >= start - lead:
                q, faces = evaluated(twin)
                posed.append(q)
                bare.append(evaluated(plain)[0])
                skin.append(evaluated(cage))
                space.append(np.array(ob.matrix_world))
                if cloth:
                    solved.append(now)
        out, kept[g] = steady(np.array(posed), np.array(bare), np.array(solved) if cloth else None, faces)
        for under, room in [(skin, 0.0006)] + [(layer, 0.0025) for layer in done]:
            fc = under[0][1]                    # last word: out of the body and out of every finished layer
            rim = {i for loop in border(np.array([(*q, q[-1])[:4] for q in fc])) for i in loop}
            ring = [any(i in rim for i in q) for q in fc]
            push = np.array([push_out(out[i], BVHTree.FromPolygons([V(c) for c in co], fc), room, 0.035, ring) - out[i] for i, (co, _) in enumerate(under)])
            out = out + calm(push)              # filtered too: between two thighs the nearest surface flips from frame to frame
        done.append([(co, faces) for co in out])
        local = np.array([(q - M[:3, 3]) @ np.linalg.inv(M[:3, :3]).T for q, M in zip(out, space)])[lead:]
        bpy.data.objects.remove(plain, do_unlink=True)
        write_abc(ob, local, start, files[g])
        use_cache(ob, files[g])
        use_cache(twin, files[g])               # the layers above now clear and hit the baked shape
        for m in ob.modifiers:
            if m.type in ("SOLIDIFY", "SUBSURF"):
                m.show_viewport = True
        if not twin.modifiers.get("Collision"):
            twin.modifiers.new("Collision", "COLLISION")
            collider(twin)
            body.colliders.objects.link(twin)
        for f in sorted({start, (start + end) // 2, end}):      # the file must play back what was computed
            scene.frame_set(f)
            drift = np.abs(evaluated(ob)[0] - out[f - start + lead]).max()
            if drift > 2e-4:
                raise RuntimeError("%s, frame %d plays back %.2f mm away from the bake" % (files[g], f, drift * 1000))
    with open(note, "w", encoding="utf-8") as fh:
        json.dump(want, fh)
    for o in aside:
        o.hide_viewport = False
    scene.frame_start, scene.frame_end = keep[:2]
    scene.frame_set(keep[2])
    print("[cloth] %s: %d frames in %.1f s, free cloth that kept its simulation %s -> %s" % (
        body.spec.key, end - first + 1, time.monotonic() - t0, {g: "%d%%" % (100 * k) for g, k in kept.items() if k is not None}, folder))
    return files


def use_cache(ob, path):
    """Play the baked file. It holds vertices in the object's own space, so the parent has to stay."""
    known = set(bpy.data.cache_files)
    bpy.ops.cachefile.open(filepath=path)
    cache = next((c for c in bpy.data.cache_files if c not in known), None) or next(c for c in bpy.data.cache_files if bpy.path.abspath(c.filepath) == path)
    cache.name = os.path.basename(path)
    for m in [m for m in ob.modifiers if m.type in ("ARMATURE", "CLOTH", "SHRINKWRAP", "CORRECTIVE_SMOOTH")]:
        ob.modifiers.remove(m)                  # all of it is in the baked shape
    m = ob.modifiers.new("Baked", "MESH_SEQUENCE_CACHE")
    m.cache_file = cache
    ob.modifiers.move(len(ob.modifiers) - 1, 0)
    bpy.context.view_layer.update()
    paths = [p.path for p in cache.object_paths]
    m.object_path = next((p for p in paths if p.count("/") > 1), paths[0] if paths else "")
    m.read_data = {"VERT"}
    ob["abc"] = path


def export_glb(body, path, strands=2600):
    """Web derivative, reopened to prove it survived. glTF has no curves, no masks and no Cycles shaders, so hair turns
    into cards and hidden skin is really removed. The .blend stays the master."""
    import bmesh  # type: ignore
    tmp = bpy.data.collections.new("GLB_" + body.spec.key)
    bpy.context.scene.collection.children.link(tmp)
    picked = [body.arm]

    def flat(name, colour, rough=0.6, alpha=1.0):
        mat, _, b = new_material("GLB_" + name)
        put(b, "Base Color", (*colour[:3], 1))
        put(b, "Roughness", rough)
        if alpha < 1:
            put(b, "Alpha", alpha)
            mat.surface_render_method = "BLENDED"
        return mat
    seen = {}
    for ob in [o for o in bpy.data.objects if o.get("mk_character") == body.spec.key and o.type == "MESH" and not o.hide_render]:
        cp = ob.copy()
        cp.data = ob.data.copy()
        tmp.objects.link(cp)
        if ob is body.skin:
            bm = bmesh.new()
            bm.from_mesh(cp.data)
            bm.verts.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(body.hidden[v.index] for v in f.verts)], context="FACES")
            bm.to_mesh(cp.data)
            bm.free()
        for m in list(cp.modifiers):
            if m.type != "ARMATURE":
                cp.modifiers.remove(m)
        for i, slot in enumerate(cp.data.materials):
            key = slot.name
            if key not in seen:
                p = slot.node_tree.nodes.get("Principled BSDF")
                c = p.inputs["Base Color"]
                rgb = srgb(body.spec.skin) if ob is body.skin else c.default_value if not c.is_linked else srgb("#EFE8DF") if "Sclera" in key else srgb("#2A1810") if "Iris" in key \
                    else srgb(next((h for g, _, h in body.spec.wear if key.startswith("Cloth_%s_%s" % (body.spec.key, g))), "#9A7B6B"))
                seen[key] = flat(key, rgb, 0.05 if "Cornea" in key else 0.6, 0.12 if ("Cornea" in key or "Tear" in key or "Lens" in key or "Crystal" in key) else 1.0)
            cp.data.materials[i] = seen[key]
        picked.append(cp)
    rnd = np.random.default_rng(3)
    vs, fs, dark = [], [], flat("Hair", srgb("#17120F") if HAIR[body.spec.hair[0]][6] < 0.3 else srgb("#6A6560"), 0.45)
    for name in ("hair", "hair_bun", "brows", "moustache"):
        ob = body.objects.get(name)
        if ob is None:
            continue
        n = len(ob.data.curves)
        pts = np.empty(len(ob.data.points) * 3, "f")
        ob.data.points.foreach_get("position", pts)
        pts = pts.reshape(n, -1, 3)
        take = rnd.choice(n, min(n, strands if name.startswith("hair") else 260), replace=False)
        half = 0.0024 if name.startswith("hair") else 0.0005
        centre = np.array(body.bone("head")) + (0, 0, 0.06 * body.face)
        for p in pts[take]:
            side = unit(np.cross(p[-1] - p[0], p[0] - centre)) * half
            base = len(vs)
            for i, c in enumerate(p):
                w = side * (1 - 0.7 * i / (len(p) - 1))
                vs += [c - w, c + w]
            fs += [(base + 2 * i, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2) for i in range(len(p) - 1)]
    cards = mesh_object("GLB_Hair_Cards", vs, fs, tmp, [dark])
    bind(cards, body, bone="head")
    picked.append(cards)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in picked:
        o.select_set(True)
    if hasattr(body, "clipboard"):
        picked.append(body.clipboard)           # the board hangs on this socket
        body.clipboard.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=False, export_morph=True, export_skins=True, export_yup=True, export_animations=False)
    want = {"meshes": sum(o.type == "MESH" for o in picked), "bones": len(body.arm.data.bones), "keys": len(body.skin.data.shape_keys.key_blocks)}
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    back = [o for o in bpy.data.objects if o not in before]
    got = {"meshes": sum(o.type == "MESH" and not o.name.startswith("Icosphere") for o in back), "bones": max([len(o.data.bones) for o in back if o.type == "ARMATURE"] or [0]),
           "keys": max([len(o.data.shape_keys.key_blocks) for o in back if o.type == "MESH" and o.data.shape_keys] or [0])}
    for o in back + [o for o in picked[1:] if o.type == "MESH"]:
        bpy.data.objects.remove(o, do_unlink=True)
    if got["meshes"] < want["meshes"] or got["bones"] < want["bones"] or got["keys"] < want["keys"]:
        raise RuntimeError("The GLB lost data on the way: wrote %s, read %s" % (want, got))
    print("[hero] GLB checked after reopening %s: %s, %.1f MB" % (path, got, os.path.getsize(path) / 1e6))


# --------------------------------------------------------------------------
# Light, camera, render gate
# --------------------------------------------------------------------------
def light(name, kind_, loc, at, energy, color, col, **props):
    data = bpy.data.lights.new(name, kind_)
    data.energy, data.color = energy, color
    for k, v in props.items():
        setattr(data, k, v)
    ob = bpy.data.objects.new(name, data)
    ob.location = loc
    ob.rotation_euler = (V(at) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    ob.visible_camera = False
    col.objects.link(ob)
    return ob


def world_light(color, strength, sky=None):
    w = bpy.data.worlds.new("Hero_World")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value, bg.inputs["Strength"].default_value = (*color, 1), strength
    if sky:
        n = w.node_tree.nodes.new("ShaderNodeTexSky")
        n.sky_type, n.sun_disc = "NISHITA", False
        n.sun_elevation, n.sun_rotation = sky
        w.node_tree.links.new(n.outputs[0], bg.inputs["Color"])


def rig(kind_, h, col):
    """The three test lights of prompt 19.3: studio 5500 K, Surat sun 3500 K, ward tubes 4600 K."""
    at = (0, 0, h - 0.12)
    if kind_ == "studio":
        world_light((0.55, 0.56, 0.58), 0.35)
        light("Studio_Key", "AREA", (-1.6, -2.0, h + 0.6), at, 70, kelvin(5500), col, shape="RECTANGLE", size=1.4, size_y=1.4)
        light("Studio_Fill", "AREA", (2.2, -1.4, h), at, 22, kelvin(5500), col, shape="RECTANGLE", size=1.8, size_y=1.8)
        light("Studio_Back", "AREA", (0.8, 2.2, h + 0.5), at, 36, kelvin(5500), col, shape="RECTANGLE", size=0.8, size_y=1.6)
    elif kind_ == "sun":
        world_light((0.4, 0.5, 0.7), 0.055, (math.radians(12), math.radians(205)))
        light("Sun_Golden", "SUN", (2.4, 1.0, h + 0.55), at, 5.5, kelvin(3500), col, angle=math.radians(2.5))
        light("Bounce_Street", "AREA", (-1.8, -1.6, 0.9), at, 9, kelvin(4300), col, shape="RECTANGLE", size=2.2, size_y=1.6)
    else:
        world_light((0.5, 0.5, 0.48), 0.05)
        for i, y in enumerate((-1.5, 1.6)):     # long tubes: the strip that has to bend across the cornea
            light("Tube_%d" % i, "AREA", (-0.35, y, 3.04), (-0.35, y, 0), 90 if i == 0 else 66, kelvin(4600), col, shape="RECTANGLE", size=0.10, size_y=1.25)
        light("Terrazzo_Bounce", "AREA", (0.2, -1.2, 0.25), (0, 0, h - 0.1), 7, srgb("#C8B9A6")[:3], col, shape="RECTANGLE", size=2.0, size_y=2.0)


def floor(col, hexc="#8D8B86"):
    mat = plain("QA_Floor", hexc, 0.6)
    return mesh_object("QA_Floor", np.array([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)]), [(0, 1, 2, 3)], col, [mat])


def shoot(name, eye, at, lens, col, fstop=None):
    data = bpy.data.cameras.new(name)
    data.lens, data.clip_start = lens, 0.01
    ob = bpy.data.objects.new(name, data)
    ob.location = eye
    ob.rotation_euler = (V(at) - V(eye)).to_track_quat("-Z", "Y").to_euler()
    if fstop:
        data.dof.use_dof, data.dof.aperture_fstop, data.dof.focus_distance = True, fstop, (V(at) - V(eye)).length
    col.objects.link(ob)
    return ob


def gpu_report():
    """Devices Cycles can use, and the memory of the largest one in GiB (0 when unknown)."""
    info = enable_gpu_only(("OPTIX", "CUDA"))
    info["vram_gib"] = 0.0
    if info["device"] == "GPU":
        try:
            out = subprocess.run(["nvidia-smi", "--query-gpu=memory.total", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=30, check=True).stdout
            info["vram_gib"] = round(max(float(x) for x in out.split()) / 1024, 1)
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            print("[gate] nvidia-smi did not answer:", exc)
    print("[gate] Cycles device: %s %s %s, %.1f GiB" % (info["device"], info["backend"], info["devices"], info["vram_gib"]))
    return info


def fingerprint(*parts):
    """Changes when the code that builds the picture or its settings change, so an old review cannot approve a new look."""
    h = hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode())
    here = os.path.dirname(os.path.abspath(__file__))
    for f in ("colab_mpfb2_hero.py", "hospital_cast_acting.py", "character_mpfb2_rig.py", "people_standins.py", "hospital_set_build.py",
              "../src/lifeInMotion/stages/hospital/layout.ts"):         # the layout moves the marks, so it moves the cloth too
        with open(os.path.join(here, f), "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()[:16]


def gate(tier, samples, approved, review, build, info):
    """Raise SystemExit unless this render is allowed. Drafts always are."""
    if samples > 64 and not approved:
        raise SystemExit("[gate] %d samples needs --approved" % samples)
    if tier < 3:
        return
    if not approved:
        raise SystemExit("[gate] tier %d is a final: look at the drafts, then pass --approved" % tier)
    if not os.path.isfile(review):
        raise SystemExit("[gate] no draft review at %s: render tier 1 first" % review)
    with open(review, encoding="utf-8") as fh:
        rec = json.load(fh)
    if rec.get("build") != build:
        raise SystemExit("[gate] the drafts in %s show an older build; render them again" % review)
    gone = [p for p in rec.get("pictures", []) if not os.path.isfile(os.path.join(os.path.dirname(review), p))]
    if gone or not rec.get("pictures"):
        raise SystemExit("[gate] reviewed drafts are missing: %s" % gone)
    if info["device"] != "GPU":
        raise SystemExit("[gate] a final tier needs an NVIDIA GPU; this machine has none")
    need = TIERS[tier][4]
    if info["vram_gib"] < need:
        raise SystemExit("[gate] tier %d needs %d GiB of GPU memory, found %.1f" % (tier, need, info["vram_gib"]))


def write_review(folder, build, pictures, log):
    """The pause: list what a person has to look at before any final render."""
    path = os.path.join(folder, "REVIEW.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({"build": build, "status": "PENDING_HUMAN_REVIEW", "pictures": pictures, "log": log,
                   "look_for": ["dead or cut eyes", "waxy, green or wet-plastic skin", "helmet hair", "skin or fingers through cloth",
                                "floating props", "zero birth imagery and zero blood", "same face as the approved one"]}, fh, indent=2)
    print("[gate] %d draft pictures are ready. STOPPED for human review: %s" % (len(pictures), path))
    print("[gate] After looking at them, run the final tier with --approved.")
    return path


def cycles(width, height, samples, threshold, info, transparent=False):
    configure(width, height, samples, info["device"])
    scene = bpy.context.scene
    c = scene.cycles
    for k, v in BOUNCES.items():
        setattr(c, k, v)
    c.adaptive_threshold, c.use_light_tree, c.sample_clamp_indirect = threshold, True, 6.0
    c.denoising_prefilter, c.denoising_quality = "ACCURATE", "HIGH"
    c.denoising_use_gpu = info["device"] == "GPU"
    scene.render.film_transparent = transparent
    scene.render.fps = FPS
    scene.cycles_curves.shape = "RIBBONS"
    scene.render.use_motion_blur, scene.render.motion_blur_shutter = False, 0.5


def picture(path, cam, log, name):
    scene = bpy.context.scene
    scene.camera, scene.render.filepath = cam, path
    t0 = time.monotonic()
    bpy.ops.render.render(write_still=True)
    if not os.path.isfile(path):
        raise RuntimeError("No picture was written: %s" % path)
    log[name] = {"seconds": round(time.monotonic() - t0, 1), "file": os.path.basename(path)}
    print("[hero] wrote %s (%.0f s)" % (path, log[name]["seconds"]))
    return os.path.basename(path)


VIEWS = ("turnaround", "headshot", "eye", "hand", "clip")


def world_of(body, p):
    return np.array(body.arm.matrix_world @ V(p))


def frames_for(view, body):
    """Camera, light rig, clay or not, for every still of a view."""
    h = body.spec.height
    eye = {s: world_of(body, body.arm.pose.bones["eye." + s].head) for s in "LR"}
    mid = (eye["L"] + eye["R"]) / 2
    f = body.face
    if view == "turnaround":
        out = []
        for name, a in (("front", 0), ("three_quarter", 40), ("side", 90), ("back", 180)):
            d = V((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
            c = V((0, 0, h * 0.52))
            out.append(("clay_" + name, c + d * h * 3.6 + V((0, 0, 0.12 * h)), c, 70, "studio", True, True))
        return out
    if view == "headshot":
        at = V(mid) + V((0, 0.02, -0.055 * f))
        e = at + V((0.36, -1.05, 0.05)) * f * 1.05
        return [("headshot_sun", e, at, 85, "sun", False, True), ("headshot_ward", e, at, 85, "ward", False, True)]
    if view == "eye":
        at = V(eye["L"]) + V((-0.012 * f, -0.012, -0.002))
        return [("eye_ward", at + V((0.05, -0.33, 0.012)), at, 100, "ward", False, False)]
    if view == "hand":
        at = (world_of(body, body.arm.pose.bones["finger3-1.L"].head) + world_of(body, body.arm.pose.bones["finger3-1.R"].head)) / 2
        return [("hands_ward", V(at) + V((0.16, -0.50, 0.24)), V(at), 90, "ward", False, True)]
    raise KeyError(view)


def main():
    a = parse(script_args())
    require_blender()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    from . import hospital_cast_acting as acting   # after the reset: it only defines functions
    info = gpu_report()
    folder = output_dir("renders_draft", a.char) if a.tier < 3 else output_dir("renders_exr", "hero_" + a.char)
    build = fingerprint(asdict(CAST[a.char]), a.locale, a.density, a.standins)
    review = os.path.join(drive_root(), "renders_draft", a.char, "REVIEW.json")
    if not a.check:
        gate(a.tier, a.samples, a.approved, review, build, info)
    body = build_character(a.char, a.standins, a.locale, a.density)
    print("[hero] checks", json.dumps(check_character(body), ensure_ascii=False))
    clip = 48 if "clip" in a.views else 1
    report = acting.hero_idle(body, clip)
    print("[hero] pose", json.dumps(report))
    if a.bake_cloth:
        bake_cloth(body, "hero_" + a.char, 1, clip, stamp=build)
        print("[hero] clip after sim, percent", audit_clipping(body))
    if a.save_blend:
        path = a.out or os.path.join(output_dir("characters", "arjun" if a.char.startswith("arjun") else "hospital_cast"), a.char + ".blend")
        check_out(path)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        print("[hero] saved", path)
    if a.check:
        print("[hero] check passed: %s (%s)" % (a.char, body.mode))
        return
    if a.export_glb:
        export_glb(body, os.path.join(output_dir("glb_exports_optional"), a.char + ".glb"))
    if not a.views:
        return
    scene, log, pictures = bpy.context.scene, {"gpu": info, "tier": a.tier, "samples": a.samples, "body": body.mode}, []
    stage = bpy.data.collections.new("QA_Stage")
    scene.collection.children.link(stage)
    clay, _, cb = new_material("Clay")
    put(cb, "Base Color", (0.42, 0.40, 0.38, 1))
    put(cb, "Roughness", 0.62)
    w, h, _, threshold, _ = TIERS[a.tier]
    if a.size:
        w, h = (int(x) for x in a.size.split("x"))
    scene.frame_set(1)
    for view in a.views:
        if view == "clip":
            continue
        for name, eye, at, lens, lamps, is_clay, wide in frames_for(view, body):
            for ob in list(stage.objects):
                bpy.data.objects.remove(ob, do_unlink=True)
            floor(stage)
            rig(lamps, body.spec.height if view != "hand" else at[2] + 0.4, stage)
            cam = shoot("CAM_" + name, eye, at, lens, stage, None if is_clay else 5.6 if wide else 11)
            ww, hh = (min(w, h), max(w, h)) if view == "turnaround" else (max(w, h), min(w, h))
            cycles(ww, hh, a.samples, threshold, info)
            for layer in scene.view_layers:
                layer.material_override = clay if is_clay else None
            pictures.append(picture(os.path.join(folder, "%s_%s.png" % (a.char, name)), cam, log, name))
    for layer in scene.view_layers:
        layer.material_override = None
    if "clip" in a.views:
        for ob in list(stage.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        floor(stage)
        rig("ward", body.spec.height, stage)
        _, eye, at, lens, *_ = frames_for("headshot", body)[1]
        cam = shoot("CAM_clip", eye, at - V((0, 0, 0.09)), 62, stage, 4.0)
        cycles(max(w, h), min(w, h), min(a.samples, 48), 0.030, info)
        os.makedirs(os.path.join(folder, "clip"), exist_ok=True)
        t0 = time.monotonic()
        for f in range(1, clip + 1):
            path = os.path.join(folder, "clip", "frame_%04d.png" % f)
            if not os.path.isfile(path):
                scene.frame_set(f)
                picture(path, cam, {}, "f")
        log["clip"] = {"frames": clip, "sec_per_frame": round((time.monotonic() - t0) / clip, 2)}
        pictures += ["clip/frame_%04d.png" % f for f in (1, clip // 2, clip)]
    if a.tier < 3:
        write_review(folder, build, pictures, log)


def require_blender():
    if tuple(bpy.app.version) != BLENDER:
        raise SystemExit("[hero] Blender %s LTS is pinned for this pipeline; this is %s" % (".".join(map(str, BLENDER)), bpy.app.version_string))


def check_out(path):
    """An explicit --out may be Colab's scratch disk or Drive, never the repository."""
    folder = os.path.dirname(os.path.abspath(path))
    root = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
    if os.path.commonpath([root, os.path.realpath(folder)]) == root:
        raise SystemExit("[hero] refusing to write inside the git repository: %s" % path)
    os.makedirs(folder, exist_ok=True)


def parse(argv):
    ap = argparse.ArgumentParser(prog="colab_mpfb2_hero", description="Hero human: build, check, draft, final")
    ap.add_argument("--char", default="father", choices=sorted(CAST))
    ap.add_argument("--views", default="turnaround,headshot,eye,hand", help="comma separated, empty for none: " + ", ".join(VIEWS))
    ap.add_argument("--tier", type=int, default=1, choices=sorted(TIERS), help="0-2 drafts, 3-4 finals (prompt 18.5)")
    ap.add_argument("--samples", type=int, help="default is the tier's; above 64 needs --approved")
    ap.add_argument("--size", help="WxH, default is the tier's")
    ap.add_argument("--approved", action="store_true", help="a person has looked at the drafts of this build")
    ap.add_argument("--density", type=float, default=1.0, help="share of hair strands, for quick tests")
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--standins", action="store_true", help="people_standins bodies instead of MPFB2; tests only")
    ap.add_argument("--bake-cloth", action="store_true", help="simulate and write Alembic to caches_abc/")
    ap.add_argument("--save-blend", action="store_true")
    ap.add_argument("--export-glb", action="store_true", help="light copy for a web preview: hair becomes cards, eyes and cloth lose their shaders")
    ap.add_argument("--out", help="with --save-blend: path of the .blend, default is on Drive")
    ap.add_argument("--check", action="store_true", help="assertions only")
    a = ap.parse_args(argv)
    a.views = [v for v in a.views.split(",") if v]
    if set(a.views) - set(VIEWS):
        ap.error("unknown view %s" % sorted(set(a.views) - set(VIEWS)))
    a.samples = a.samples or TIERS[a.tier][2]
    a.save_blend = a.save_blend or bool(a.out)
    if a.samples > 64 and not a.approved:
        ap.error("more than 64 samples needs --approved")
    if a.standins and a.tier > 2:
        ap.error("stand-ins are for tests; a final tier needs MPFB2 bodies")
    if not 0.01 <= a.density <= 1:
        ap.error("--density is between 0.01 and 1")
    return a


if __name__ == "__main__":
    try:
        main()
    except MpfbMissing as exc:
        print("[hero] ERROR:", exc)
        sys.exit(2)
