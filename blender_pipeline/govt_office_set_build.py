"""A clerk's desk in an old Indian records office: dockets, forms, a rubber stamp and turning pages. Blender 4.2+ Cycles.

    blender -b --factory-startup -P blender_pipeline/govt_office_set_build.py -- \
        [--views desk_wide,stamp_macro | --still] [--locale hi|en] [--aspect portrait|landscape] [--form scholarship]
        [--time 1.2] [--size 640x360] [--samples 32] [--animate] [--save-blend] [--forms FILE] [--gpu]

`--check` builds everything and asserts, without a render. Pictures and .blend files go to MK_DRIVE_ROOT only.

One 12 s timeline, a pure function of time (seconds):
  0.0-1.0 stamp leaves the pad and arcs over the form | 1.0 impact, recoil, dust | 1.0-5.0 wet ink dries, roughness 0.15 to 0.85
  1.9-4.9 the pen signs (ink grows 2.5-4.0) | 4.2-5.4 red ribbon comes untied | 5.2-6.3 docket cover opens | 6.3-7.7 the page turns
  7.8-8.8 the docket closes | 8.8-10.0 the ribbon is tied again | 9.8-12.0 the camera goes down into the paper

Forms, words and seals come from config/paper_forms.example.json, the file the Three.js paper scenes use; a small built-in
form stands in when it is missing. Everything is invented: seals are geometric patterns, numbers are zeros. State
emblems, identity-card numbers and real authorities are refused by `audit_forms`.
Lettering is shaped geometry (`indic_text.py`, held to HarfBuzz by scripts/generate_signage_textures.py --check).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "blender_pipeline"

import bpy  # type: ignore
from mathutils import Matrix  # type: ignore

from . import hospital_set_build as H
from .hospital_set_build import HospitalMaterials, Nodes, Set, at, bl, box, hash_float01, kelvin, lamp, rod, shade
from .vehicles import script_args
from .vehicles.indic_text import text_contours
from .vehicles.qa_turntable_cycles import configure, pick_device
from .vehicles.vehicle_config import BuildOptions, audit_text, font_dir, output_dir
from .vehicles.vehicle_geometry import (
    Geo, V, circle, ellipsoid, extrude, fillet_path, glyph_mesh, helix, lathe, lerp, linspace, pi, rbox, rect, round_poly, set_detail, smooth, spline_pts, sweep, tube,
)
from .vehicles.vehicle_materials import srgb

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FORMS_JSON = os.path.join(REPO, "config", "paper_forms.example.json")
COLLECTIONS = ("OFFICE_00_Cameras_Lights", "OFFICE_01_Room", "OFFICE_02_Desk", "OFFICE_03_Props", "OFFICE_04_Paper", "OFFICE_05_Stamp_Hero")
CAM, ROOM, DESK, PROP, PAPER, HERO = COLLECTIONS
SECONDS, FPS = 12.0, 30
GLASS_TOP, TEAK_TOP = 0.768, 0.760
SHEET_AT, SHEET_YAW = (0.02, 0.10), 0.035
DOCKET_AT, DOCKET_YAW = (-0.47, 0.08), 0.13
PAD_AT = (0.30, 0.20)
IMPACT = 1.0
PICK_UP, WRITE, PEN_DOWN = 1.9, (2.5, 4.0), 4.9
UNTIE, OPEN, CLOSE, TIE = (4.2, 5.4), (5.2, 6.3), (7.8, 8.8), (8.8, 10.0)
TUBE_WATTS, TUBE_GLOW = 38.0, 5.0
WET, DRY, DRY_SECONDS = 0.15, 0.85, 4.0

VIEWS = {   # position, target, lens on 36 mm along the long side, delivery size, time
    "desk_wide": ((0.62, 1.52, 1.62), (-0.10, 0.86, -0.32), 28, (1920, 1080), 0.0),
    "desk_portrait": ((0.42, 1.55, 1.50), (-0.02, 0.90, -0.30), 28, (1080, 1920), 0.0),
    "stamp_macro": ((-0.075, 0.945, 0.150), (0.002, 0.790, 0.0), 45, (1920, 1080), 1.40),          # x and z from the middle of the mark
    "stamp_portrait": ((0.15, 1.00, 0.36), (-0.004, 0.815, 0.0), 50, (1080, 1920), 1.40),
    "flatlay": ((0.02, 1.33, 0.115), (0.02, 0.768, 0.095), 50, (1080, 1920), 5.0),
    "docket": ((-0.30, 1.14, 0.56), (-0.48, 0.775, 0.05), 45, (1920, 1080), 0.0),
    "docket_open": ((-0.24, 1.22, 0.62), (-0.56, 0.775, 0.05), 38, (1920, 1080), 5.85),
    "pen": ((0.16, 0.95, 0.42), (-0.03, 0.785, 0.19), 50, (1920, 1080), 3.3),
    "page_turn": ((0.40, 1.02, 0.52), (-0.02, 0.80, 0.06), 45, (1920, 1080), 7.0),
    "almirah": ((0.15, 1.45, 0.55), (1.22, 1.10, -1.30), 32, (1080, 1920), 0.0),
}
STILLS = "desk_wide,desk_portrait,stamp_macro,pen,flatlay,docket_open,page_turn"
CAMERA_KEYS = (  # seconds, eye, target, lens; x and z of the first two are measured from the mark
    (0.0, (0.21, 1.04, 0.40), (0.015, 0.82, 0.0), 45), (1.0, (0.15, 0.965, 0.32), (0.0, 0.800, 0.0), 50), (2.4, (0.15, 1.02, 0.46), (-0.02, 0.775, 0.17), 45), (4.0, (0.10, 0.98, 0.42), (0.0, 0.775, 0.17), 48),
    (5.4, (-0.24, 1.22, 0.62), (-0.52, 0.775, 0.06), 40), (7.0, (0.10, 1.26, 0.42), (-0.06, 0.775, 0.08), 42), (8.6, (-0.26, 1.20, 0.55), (-0.46, 0.775, 0.07), 42), (10.0, (0.03, 1.24, 0.24), (0.0, 0.768, 0.09), 45),
    (12.0, (0.055, 0.80, 0.105), (0.053, 0.768, 0.10), 65),
)

# key: sRGB, metallic, roughness, coat, recipe
MATS = {
    "wall-paint": ("#D9CFB0", 0.0, 0.86, 0.0, "oldwall"), "oxide-floor": ("#6A2F26", 0.0, 0.42, 0.2, "oxide"), "ceiling-lime": ("#CFC9B8", 0.0, 0.92, 0.0, "stained"),
    "dado-wood": ("#5A3D28", 0.0, 0.50, 0.15, "chipped"), "desk-teak": ("#7A4E2C", 0.0, 0.42, 0.20, "grain"), "desk-steel": ("#5E6A62", 0.25, 0.46, 0.1, "enamel"),
    "almirah-steel": ("#66756C", 0.20, 0.48, 0.1, "enamel"), "desk-glass": ("#DDEFE8", 0.0, 0.015, 0.0, "deskglass"),
    "brass": ("#B08A42", 1.0, 0.24, 0.0, "tarnish"), "brass-dull": ("#8F7038", 1.0, 0.40, 0.0, "tarnish"), "chrome-old": ("#B7BAB9", 1.0, 0.20, 0.0, "tarnish"),
    "steel-rusty": ("#8C8D8A", 0.85, 0.40, 0.0, "rusty"), "bakelite": ("#1D1512", 0.0, 0.24, 0.4, "plain"), "fan-cream": ("#C9C2A6", 0.0, 0.40, 0.25, "stained"), "fan-green": ("#3E5E52", 0.1, 0.36, 0.3, "enamel"),
    "lamp-green-glass": ("#0E5A34", 0.0, 0.10, 0.6, "shadeglass"), "lamp-inner": ("#F4EFE0", 0.0, 0.5, 0.0, "plain"), "clock-face": ("#E6DFC8", 0.0, 0.7, 0.0, "stained"), "black-paint": ("#191817", 0.0, 0.5, 0.0, "plain"),
    "manila": ("#B08A55", 0.0, 0.88, 0.0, "board"), "khaki-dark": ("#8E6E42", 0.0, 0.88, 0.0, "board"), "docket-old": ("#A58A62", 0.0, 0.92, 0.0, "board"), "kraft": ("#A67C4E", 0.0, 0.84, 0.0, "board"),
    "book-cloth": ("#5B1F22", 0.0, 0.80, 0.0, "cloth"), "book-corner": ("#2B2A33", 0.0, 0.6, 0.1, "cloth"), "page-edge": ("#D6C79C", 0.0, 0.9, 0.0, "edges"),
    "ribbon-red": ("#9E1B1E", 0.0, 0.80, 0.0, "ribbon"), "turned-teak": ("#8A5527", 0.0, 0.30, 0.45, "turned"), "die-rubber": ("#7C2620", 0.0, 0.62, 0.0, "plain"),
    "pad-felt": ("#2A1846", 0.0, 0.70, 0.0, "felt"), "pad-tin": ("#31476B", 0.3, 0.35, 0.3, "enamel"), "tea": ("#6A2F10", 0.0, 0.03, 0.0, "tea"), "tumbler-glass": ("#F2F6F4", 0.0, 0.02, 0.0, "clearglass"),
    "wax-red": ("#7A1416", 0.0, 0.34, 0.2, "plain"), "clip-steel": ("#B4B8BA", 1.0, 0.25, 0.0, "plain"), "clip-black": ("#16171A", 0.2, 0.35, 0.3, "plain"), "pen-body": ("#1B2438", 0.0, 0.16, 0.6, "plain"),
    "carbon-blue": ("#1C2347", 0.0, 0.42, 0.1, "plain"), "sticker-green": ("#3F6D55", 0.0, 0.8, 0.0, "plain"),
}
STOCK = {"cream": "#E2D3A8", "buff": "#D3B988", "ivory": "#E6DDC4", "ledger": "#D9D2B0", "green": "#C2CDAE", "blue": "#B9C4C6"}
INKS = {"violet": "#4A1F7A", "indigo": "#1F2E7D", "red": "#A01C22"}


# --------------------------------------------------------------------------
# Forms
# --------------------------------------------------------------------------
FALLBACK = {
    "office": {"en": "River District Records Office", "hi": "नदी ज़िला अभिलेख कार्यालय", "gu": "નદી જિલ્લા અભિલેખ કચેરી"},
    "specimen": {"en": "Specimen made for a film", "hi": "फ़िल्म के लिए बना नमूना", "gu": "ફિલ્મ માટે બનાવેલ નમૂનો"},
    "words": {"photo": {"en": "Photograph", "hi": "चित्र"}, "seal": {"en": "Seal", "hi": "मुहर"}, "file": {"en": "File no.", "hi": "फ़ाइल सं."}, "register": {"en": "Inward · Outward Register", "hi": "आवक · जावक पंजी"}},
    "stageForms": ["scholarship"],
    "forms": [{"id": "scholarship", "title": {"en": "Scholarship Application", "hi": "छात्रवृत्ति आवेदन पत्र", "gu": "શિષ્યવૃત્તિ અરજી પત્ર"}, "sub": {"en": "Page 1", "hi": "पृष्ठ 1"},
               "serial": "SCH-0000-00", "size": [0.215, 0.33], "stock": "cream", "ink": "#5a2620", "seal": "hex", "legend": {"en": "SANCTIONED", "hi": "स्वीकृत"},
               "stamp": {"ink": "violet", "at": [0.72, 0.17], "turn": -0.1}, "creases": {"h": [0.5], "v": []}, "wear": 0.6,
               "blocks": [{"type": "fields", "beside": "photo", "rows": [[{"label": {"en": "Name of student", "hi": "छात्र का नाम"}, "value": {"en": "Asha", "hi": "आशा"}}]]},
                          {"type": "signs", "items": [{"en": "Applicant", "hi": "आवेदक"}, {"en": "Guardian", "hi": "अभिभावक"}]}]}],
}
REAL_THINGS = re.compile(r"government of india|govt\.? of|bharat sarkar|भारत सरकार|ભારત સરકાર|ashok|अशोक|અશોક|satyameva|सत्यमेव|aadha+r|आधार|આધાર|\bpan\b|\bLIC\b|passport|\d{4}[ -]\d{4}[ -]\d{4}|\b[A-Z]{5}\d{4}[A-Z]\b", re.I)
SEALS = ("waves", "squares", "hex", "diamond", "triangles")


def audit_forms(data):
    """Refuse real authorities, emblems, identity numbers, private text and unknown seals."""
    def walk(v):
        if isinstance(v, str):
            if REAL_THINGS.search(v):
                raise ValueError("Form text names a real authority, emblem or number: %r" % v)
            audit_text(v)
        elif isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, list):
            for x in v:
                walk(x)
    walk({k: v for k, v in data.items() if k != "note"})
    for f in data["forms"]:
        if f["seal"] not in SEALS:
            raise ValueError("%s: seal %r is not one of the geometric patterns" % (f["id"], f["seal"]))
        if any(d not in "0" for d in re.sub(r"\D", "", f["serial"])[:4]):
            raise ValueError("%s: serial numbers start with zeros, so none can be real" % f["id"])
    return data


def load_forms(path=""):
    source = path or FORMS_JSON
    if not os.path.isfile(source):
        if path:
            raise SystemExit("Form file not found: " + path)
        return audit_forms(FALLBACK), "built-in"
    with open(source, encoding="utf-8") as fh:
        return audit_forms(json.load(fh)), os.path.basename(source)


def say(text, locale):
    """Words of one language; a plain string is the same in every language."""
    return text if isinstance(text, str) else text.get(locale) or text["en"]


# --------------------------------------------------------------------------
# Materials
# --------------------------------------------------------------------------
class OfficeMaterials(HospitalMaterials):
    """The hospital's recipes plus old paint, card, ribbon, paper and ink. Moving things use object coordinates."""

    def _make(self, key):
        if key.startswith("paper:"):
            return self._paper(key[6:])
        if key.startswith("ink:"):
            return self._print(key[4:])
        if key == "pen-ink":
            return self._pen_ink()
        if key == "wet-ink":
            return self._wet_ink()
        if key in ("tube-office", "bulb"):
            mat, b, n = self._new(key, "#F4F4EC", 0.4)
            b.inputs["Emission Color"].default_value = srgb("#E9F1F2" if key == "tube-office" else "#FFC98A")
            b.inputs["Emission Strength"].default_value = TUBE_GLOW if key == "tube-office" else 7.0
            return mat
        if key not in MATS:
            return super()._make(key)
        hexc, metal, rough, coat, recipe = MATS[key]
        mat, b, n = self._new(key, hexc, rough, metal, coat)
        if recipe != "plain":
            getattr(self, "_o_" + recipe)(n, b, srgb(hexc), rough)
        return mat

    @staticmethod
    def _new(key, colour, rough, metal=0.0, coat=0.0):
        mat = bpy.data.materials.new("office-" + re.sub(r"\W", "-", key))
        mat.use_nodes = True
        b = mat.node_tree.nodes["Principled BSDF"]
        s = b.inputs
        s["Base Color"].default_value, s["Roughness"].default_value, s["Metallic"].default_value = srgb(colour), rough, metal
        s["Coat Weight"].default_value, s["Coat Roughness"].default_value = coat, 0.2
        mat.diffuse_color = srgb(colour)
        return mat, b, Nodes(mat.node_tree)

    @staticmethod
    def obj(n, scale=(1, 1, 1)):
        m = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
        n.put(n.new("ShaderNodeTexCoord").outputs["Object"], m.inputs[0])
        m.inputs[1].default_value = scale
        return m.outputs[0]

    # -- room
    def _o_oldwall(self, n, b, base, rough):
        """Sage below the rail, cream above; patches have come off and shown an older coat."""
        p = n.pos()
        z = n.xyz(p)[2]
        coat = n.mix(n.ramp(z, 1.005, 1.010), srgb("#7F947F"), base)
        flake = n.ramp(n.noise(p, 2.3, 8.0), 0.640, 0.655)
        damp = n.op("MULTIPLY", n.ramp(z, 0.9, 0.0), n.noise(p, 1.7, 5.0))
        col = n.mix(n.ramp(n.noise(p, 0.9, 4.0), 0.3, 0.7), coat, n.mix(0.22, coat, srgb("#5E5440")))
        col = n.mix(flake, col, srgb("#B3AC9B"))
        n.put(n.mix(damp, col, srgb("#4E5247")), b.inputs["Base Color"])
        n.put(n.bump(n.op("SUBTRACT", n.op("MULTIPLY", n.noise(p, 14.0, 6.0), 0.35), flake), 0.0025), b.inputs["Normal"])

    def _o_oxide(self, n, b, base, rough):
        p = n.pos()
        n.put(n.mix(n.noise(p, 2.2, 6.0), shade(base, 0.6), shade(base, 1.25)), b.inputs["Base Color"])
        n.put(n.ramp(n.noise(p, 1.3, 4.0), 0.3, 0.7, 0.24, 0.62), b.inputs["Roughness"])

    def _o_stained(self, n, b, base, rough):
        p = self.obj(n)
        n.put(n.mix(n.ramp(n.noise(p, 5.0, 6.0), 0.45, 0.75, 0.0, 0.6), base, shade(base, 0.55)), b.inputs["Base Color"])

    def _o_grain(self, n, b, base, rough):
        g = n.noise(n.pos((0.8, 11, 11)), 3.4, 7.0)       # grain runs along the desk
        rings = n.op("FRACT", n.op("MULTIPLY", g, 7.0))
        col = n.mix(n.ramp(g, 0.30, 0.70), shade(base, 0.55), shade(base, 1.20))
        n.put(n.mix(n.op("MULTIPLY", n.ramp(rings, 0.75, 1.0), 0.40), col, shade(base, 0.38)), b.inputs["Base Color"])
        n.put(n.bump(g, 0.0006, 0.5), b.inputs["Normal"])

    def _o_chipped(self, n, b, base, rough):
        self._o_grain(n, b, base, rough)
        old = b.inputs["Base Color"].links[0].from_socket
        chip = n.ramp(n.noise(n.pos((1, 1, 1.6)), 16.0, 7.0), 0.61, 0.635)
        n.put(n.mix(chip, old, srgb("#B79B74")), b.inputs["Base Color"])

    def _o_enamel(self, n, b, base, rough):
        p = self.obj(n)
        chip = n.ramp(n.noise(p, 11.0, 8.0), 0.665, 0.685)
        col = n.mix(n.ramp(n.noise(p, 2.0, 5.0), 0.3, 0.75), base, shade(base, 0.66))
        n.put(n.mix(chip, col, srgb("#50301E")), b.inputs["Base Color"])
        n.put(n.op("ADD", rough, n.op("MULTIPLY", chip, 0.35)), b.inputs["Roughness"])
        n.put(n.bump(n.op("SUBTRACT", 1.0, chip), 0.0006), b.inputs["Normal"])

    def _o_tarnish(self, n, b, base, rough):
        g = n.ramp(n.noise(self.obj(n), 24.0, 6.0), 0.35, 0.75)
        n.put(n.mix(n.op("MULTIPLY", g, 0.75), base, shade(base, 0.32)), b.inputs["Base Color"])
        n.put(n.op("ADD", rough, n.op("MULTIPLY", g, 0.22)), b.inputs["Roughness"])

    def _o_rusty(self, n, b, base, rough):
        g = n.ramp(n.noise(self.obj(n), 60.0, 7.0), 0.48, 0.60)
        n.put(n.mix(g, base, srgb("#6E3A1C")), b.inputs["Base Color"])
        n.put(n.op("SUBTRACT", 0.88, n.op("MULTIPLY", g, 0.85)), b.inputs["Metallic"])
        n.put(n.op("ADD", rough, n.op("MULTIPLY", g, 0.45)), b.inputs["Roughness"])

    # -- glass and tea
    def _o_deskglass(self, n, b, base, rough):
        self._r_glass(n, b, base, 0.2)
        b.inputs["Roughness"].default_value, b.inputs["IOR"].default_value = rough, 1.52

    def _o_clearglass(self, n, b, base, rough):
        self._o_deskglass(n, b, base, rough)

    def _o_shadeglass(self, n, b, base, rough):
        b.inputs["Transmission Weight"].default_value = 0.30
        b.inputs["Subsurface Weight"].default_value, b.inputs["Subsurface Scale"].default_value = 0.35, 0.01

    def _o_tea(self, n, b, base, rough):
        b.inputs["Subsurface Weight"].default_value, b.inputs["Subsurface Scale"].default_value = 0.3, 0.01
        b.inputs["IOR"].default_value = 1.333

    # -- card, cloth, ribbon
    def _o_board(self, n, b, base, rough):
        p = self.obj(n)
        fibre = n.noise(self.obj(n, (90, 420, 90)), 1.0, 4.0)
        stain = n.ramp(n.noise(p, 9.0, 6.0), 0.52, 0.72)
        col = n.mix(n.ramp(fibre, 0.35, 0.7), shade(base, 0.82), shade(base, 1.10))
        n.put(n.mix(n.op("MULTIPLY", stain, 0.45), col, shade(base, 0.45)), b.inputs["Base Color"])
        n.put(n.bump(n.op("ADD", n.op("MULTIPLY", fibre, 0.4), n.noise(p, 34.0, 4.0)), 0.0009, 0.7), b.inputs["Normal"])

    def _o_cloth(self, n, b, base, rough):
        weave = n.op("MAXIMUM", *[n.op("SINE", n.op("MULTIPLY", a, 5200.0)) for a in n.xyz(self.obj(n))[:2]])
        n.put(n.mix(n.ramp(n.noise(self.obj(n), 30.0, 5.0), 0.4, 0.75), base, shade(base, 0.5)), b.inputs["Base Color"])
        n.put(n.bump(weave, 0.0002, 0.6), b.inputs["Normal"])

    def _o_ribbon(self, n, b, base, rough):
        uv = n.xyz(n.new("ShaderNodeUVMap", uv_map="UVMap").outputs[0])
        rib = n.op("SINE", n.op("MULTIPLY", uv[0], 4200.0))
        n.put(n.mix(n.ramp(n.noise(self.obj(n), 60.0, 4.0), 0.35, 0.7), base, shade(base, 0.62)), b.inputs["Base Color"])
        n.put(n.bump(rib, 0.0002, 0.7), b.inputs["Normal"])
        b.inputs["Sheen Weight"].default_value = 0.35

    def _o_edges(self, n, b, base, rough):
        z = n.xyz(self.obj(n))[1]
        n.put(n.mix(n.ramp(n.op("SINE", n.op("MULTIPLY", z, 5200.0)), -0.3, 0.8), shade(base, 0.62), base), b.inputs["Base Color"])

    def _o_turned(self, n, b, base, rough):
        g = n.noise(self.obj(n, (60, 6, 60)), 1.0, 6.0)
        n.put(n.mix(n.ramp(g, 0.3, 0.7), shade(base, 0.45), shade(base, 1.25)), b.inputs["Base Color"])

    def _o_felt(self, n, b, base, rough):
        g = n.noise(self.obj(n), 900.0, 2.0)
        n.put(n.mix(g, shade(base, 0.6), shade(base, 1.8)), b.inputs["Base Color"])
        n.put(n.ramp(n.noise(self.obj(n), 18.0, 3.0), 0.4, 0.65, 0.18, 0.75), b.inputs["Roughness"])      # ink still stands in places
        n.put(n.bump(g, 0.0006), b.inputs["Normal"])

    # -- paper and ink
    def _paper(self, spec):
        """`stock,width,height,wear,h creases,v creases`. UV is metres from the lower left corner of the sheet."""
        stock, w, h, wear, hs, vs = spec.split(",")
        w, h, wear = float(w), float(h), float(wear)
        base = srgb(STOCK[stock])
        mat, b, n = self._new("paper-" + stock, STOCK[stock], 0.90)
        uvn = n.new("ShaderNodeUVMap", uv_map="UVMap").outputs[0]
        u, v, _w = n.xyz(uvn)
        fibres = [n.noise(self._turn(n, uvn, a, (260, 2600, 1)), 1.0, 3.0) for a in (0.3, 1.9)]
        fibre = n.op("ADD", *[n.ramp(f, 0.58, 0.74) for f in fibres])
        cloud = n.noise(uvn, 26.0, 5.0)
        edge = n.op("MINIMUM", n.op("MINIMUM", u, n.op("SUBTRACT", w, u)), n.op("MINIMUM", v, n.op("SUBTRACT", h, v)))
        burnt = n.ramp(n.op("ADD", edge, n.op("MULTIPLY", n.op("SUBTRACT", n.noise(uvn, 45.0, 5.0), 0.5), 0.030)), 0.026, 0.0, 0.0, wear)
        fold = 0.0
        for axis, size, marks in ((v, h, hs), (u, w, vs)):
            for m in filter(None, marks.split("+")):
                d = n.op("ABSOLUTE", n.op("SUBTRACT", axis, float(m) * size))
                fold = n.op("ADD", fold, n.ramp(d, 0.0011, 0.0))
        # a tea ring and a few spots of ink
        cx, cy = w * 0.22, h * 0.27
        r = n.op("SQRT", n.op("ADD", n.op("POWER", n.op("SUBTRACT", u, cx), 2.0), n.op("POWER", n.op("SUBTRACT", v, cy), 2.0)))
        ring = n.op("MULTIPLY", n.ramp(n.op("ABSOLUTE", n.op("SUBTRACT", r, 0.031)), 0.0022, 0.0004), n.ramp(n.noise(uvn, 50.0, 3.0), 0.40, 0.60))
        spots, _c = n.cells(uvn, 34.0)
        spot = n.op("MULTIPLY", n.ramp(spots, 0.055, 0.035), n.ramp(n.noise(uvn, 13.0), 0.60, 0.64))
        col = n.mix(n.ramp(cloud, 0.3, 0.75, 0.0, 0.40), base, shade(base, 0.80))
        col = n.mix(n.op("MULTIPLY", fibre, 0.14), col, srgb("#7A6238"))
        col = n.mix(burnt, col, srgb("#8A5E2E"))
        col = n.mix(n.op("MULTIPLY", fold, 0.35 * wear), col, srgb("#F2EBD5"))
        col = n.mix(n.op("MULTIPLY", ring, 0.42), col, srgb("#7B4A1E"))
        n.put(n.mix(n.op("MULTIPLY", spot, 0.55), col, srgb("#2C3358")), b.inputs["Base Color"])
        n.put(n.bump(n.op("ADD", n.op("MULTIPLY", fibre, 0.5), n.op("SUBTRACT", n.op("MULTIPLY", n.noise(uvn, 700.0, 3.0), 0.6), n.op("MULTIPLY", fold, 3.0))), 0.00012, 0.8), b.inputs["Normal"])
        s = b.inputs                             # light comes through a held sheet, warm
        s["Subsurface Weight"].default_value, s["Subsurface Scale"].default_value = 0.22, 0.0006
        s["Subsurface Radius"].default_value = (1.0, 0.72, 0.42)
        n.put(self._through(n, b, base), next(x for x in n.nt.nodes if x.type == "OUTPUT_MATERIAL").inputs["Surface"])
        return mat

    @staticmethod
    def _through(n, b, base):
        """A share of plain translucency: subsurface alone does not work on a sheet without thickness."""
        t, mix = n.new("ShaderNodeBsdfTranslucent"), n.new("ShaderNodeMixShader")
        t.inputs["Color"].default_value = shade(base, 0.85)
        mix.inputs[0].default_value = 0.22
        n.put(b.outputs[0], mix.inputs[1])
        n.put(t.outputs[0], mix.inputs[2])
        return mix.outputs[0]

    @staticmethod
    def _turn(n, vec, angle, scale):
        m = n.new("ShaderNodeMapping")
        m.inputs["Rotation"].default_value, m.inputs["Scale"].default_value = (0, 0, angle), scale
        n.put(vec, m.inputs["Vector"])
        return m.outputs[0]

    def _print(self, hexc):
        """Letterpress ink: sunk a little into the paper, thin in places."""
        mat, b, n = self._new("ink" + hexc, hexc, 0.78)
        gap = n.ramp(n.noise(self.obj(n), 900.0, 3.0), 0.62, 0.72)
        n.put(n.op("SUBTRACT", 1.0, n.op("MULTIPLY", gap, 0.55)), b.inputs["Alpha"])
        return mat

    def _pen_ink(self):
        """The line exists up to `Written`; its last part is still wet."""
        mat, b, n = self._new("pen-ink", "#16245E", 0.6)
        done = n.new("ShaderNodeValue", name="Written")
        done.outputs[0].default_value = 1.0
        s = n.xyz(n.new("ShaderNodeUVMap", uv_map="UVMap").outputs[0])[0]
        n.put(n.op("LESS_THAN", s, done.outputs[0]), b.inputs["Alpha"])
        n.put(n.ramp(n.op("SUBTRACT", done.outputs[0], s), 0.0, 0.6, WET, 0.7), b.inputs["Roughness"])
        return mat

    def _wet_ink(self):
        """Stamp ink: glossy and dark when wet, matt and paler when dry. `Wet` runs from 1 to 0."""
        mat, b, n = self._new("wet-ink", self.stamp_ink, WET)
        wet = n.new("ShaderNodeValue", name="Wet")
        wet.outputs[0].default_value = wetness(self.time)
        w, base = wet.outputs[0], srgb(self.stamp_ink)
        n.put(n.op("ADD", DRY, n.op("MULTIPLY", w, WET - DRY)), b.inputs["Roughness"])
        n.put(n.mix(w, n.mix(0.16, base, srgb("#C9B98C")), shade(base, 0.30)), b.inputs["Base Color"])
        b.inputs["IOR"].default_value = 1.34     # water based; a stronger mirror shows the lamps instead of the violet
        # the rubber never touches everywhere
        p = self.obj(n)
        miss = n.op("MULTIPLY", n.ramp(n.noise(p, 420.0, 4.0), 0.56, 0.66), n.ramp(n.noise(p, 40.0, 3.0), 0.40, 0.62))
        n.put(n.op("SUBTRACT", 1.0, n.op("MULTIPLY", miss, 0.65)), b.inputs["Alpha"])
        n.put(n.bump(n.noise(p, 1500.0, 2.0), 0.00008, 0.6), b.inputs["Normal"])
        return mat


# --------------------------------------------------------------------------
# Motion: closed forms of time
# --------------------------------------------------------------------------
def wetness(t):
    """1 at the impact, 0 when dry; ink loses its shine quickly first and slowly later."""
    if t <= IMPACT:
        return 1.0
    u = min(1.0, (t - IMPACT) / DRY_SECONDS)
    return (1 - u) ** 1.6


def ink_roughness(t):
    return DRY + wetness(t) * (WET - DRY)


def stamp_target():
    """Middle of the impression on the desk, and its turn."""
    m = FORM["stamp"]
    w, h = FORM["size"]
    p = sheet_matrix() @ V(((m["at"][0] - 0.5) * w, 0.0, (0.5 - m["at"][1]) * h))
    return p, SHEET_YAW + m["turn"]


def sheet_matrix():
    return at(SHEET_AT[0], GLASS_TOP + 0.0006, SHEET_AT[1], SHEET_YAW)


def stamp_pose(t):
    """(position of the die face, yaw, tilt, squash) of the hero stamp."""
    hit, yaw = stamp_target()
    y0 = GLASS_TOP + 0.0009
    pad, rest = V((PAD_AT[0], GLASS_TOP + 0.0135, PAD_AT[1])), V((PAD_AT[0] + 0.115, GLASS_TOP + 0.0005, PAD_AT[1] - 0.03))
    if t < 0.16:                                  # pressed into the ink
        return pad + V((0, -0.0012 * smooth(0, 0.08, t), 0)), 0.25, 0.0, 0.0
    if t < 0.80:                                  # lift and arc, with a short hang above the paper
        u = (t - 0.16) / 0.64
        e = u * u * (3 - 2 * u)
        p = pad.lerp(hit, e)
        p.y = lerp(pad.y, y0 + 0.095, e) + 0.085 * math.sin(pi * u) ** 1.2
        return p, lerp(0.25, yaw, e), -0.30 * math.sin(pi * u), 0.0
    if t < IMPACT:                                # a breath up, then down hard
        u = (t - 0.80) / (IMPACT - 0.80)
        y = 0.095 + 0.016 * math.sin(pi * min(1, u / 0.45)) if u < 0.45 else 0.095 * (1 - ((u - 0.45) / 0.55) ** 2.6)
        return V((hit.x, y0 + y, hit.z)), yaw, 0.0, 0.0
    s = t - IMPACT
    if s < 0.12:                                  # rubber gives and holds
        return V((hit.x, y0, hit.z)), yaw, 0.0, math.sin(pi * min(1, s / 0.12)) * 0.45 + 0.55 * (1 - s / 0.12)
    s -= 0.12
    if s < 0.55:                                  # crisp recoil on a damped spring
        y = 0.052 * (1 - math.exp(-9.0 * s) * (math.cos(17.0 * s) + 0.53 * math.sin(17.0 * s)))
        return V((hit.x + 0.010 * smooth(0, 0.5, s), y0 + max(0.0, y), hit.z + 0.012 * smooth(0, 0.5, s))), yaw, 0.10 * smooth(0.0, 0.3, s), 0.0
    u = smooth(0.0, 0.75, s - 0.55)
    a = V((hit.x + 0.010, y0 + 0.052, hit.z + 0.012))
    p = a.lerp(rest, u)
    p.y += 0.07 * math.sin(pi * u)
    return p, lerp(yaw, 0.5, u), 0.10 * (1 - u), 0.0


PEN_REST = at(-0.215, GLASS_TOP + 0.0067, 0.335, 0.22) @ Matrix.Translation((0.143, 0.001, 0))


def pen_tip(sheet, t):
    """Point of the nib on the paper at time t."""
    pts, s = sheet.page.live, written(t) * (len(sheet.page.live) - 1)
    i = min(len(pts) - 2, int(s))
    u, v = (lerp(pts[i][c], pts[i + 1][c], s - i) for c in (0, 1))
    return sheet_matrix() @ V(sheet.at(u, v, 0.0002, 0.0))


def pen_matrix(sheet, t):
    """At rest beside the form, or held like a right hand holds it: up, to the right and towards the writer."""
    back = V((0.50, 0.74, 0.46)).normalized()
    x = -back
    z = x.cross(V((0, 1, 0))).normalized()
    held = Matrix((x, z.cross(x), z)).transposed().to_quaternion()
    on = smooth(PICK_UP, WRITE[0], t) - smooth(WRITE[1] + 0.12, PEN_DOWN, t)
    tip, rest = pen_tip(sheet, t), PEN_REST.to_translation()
    p = rest.lerp(tip, on)
    p.y += 0.055 * math.sin(pi * on)
    if on >= 1 and t > WRITE[1]:
        p.y += 0.004 * smooth(WRITE[1], WRITE[1] + 0.12, t)
    elif t > WRITE[1]:
        p.y += 0.004 * on
    return Matrix.Translation(p) @ PEN_REST.to_quaternion().slerp(held, smooth(0.0, 0.8, on)).to_matrix().to_4x4()


def dust_at(i, t):
    """(offset from the impact, opacity) of a speck pushed out from under the die."""
    s = t - IMPACT
    if s <= 0 or s > 1.7:
        return V((0, 0, 0)), 0.0
    r = lambda k: hash_float01(i, 300 + k)
    a, speed, up = math.tau * r(0), 0.10 + 0.34 * r(1), 0.05 + 0.22 * r(2)
    k = 5.2                                       # air stops dust within a hand's width
    d = speed * (1 - math.exp(-k * s)) / k
    y = up * (1 - math.exp(-k * s)) / k - 0.004 * s * s
    return V((math.cos(a) * (0.020 + d), max(0.0004, 0.002 + y), math.sin(a) * (0.013 + d))), (1 - s / 1.7) ** 1.5


CURL = dict(start=6.3, end=7.7)


def curl_point(u, v, lift, p, w):
    """Sheet point (u, v) in metres from the lower left corner while the page turns over its left edge, p from 0 to 1.

    The free part rolls round a cylinder whose axis leans at first and straightens on the way.
    """
    if p <= 0:
        return u, v, lift
    lean = 0.42 * (1 - p) ** 1.5
    nx, ny = math.cos(lean), -math.sin(lean)
    r = lerp(0.030, 0.012, p) * min(1.0, 0.35 + 3 * p) + 0.004
    c = lerp(w * 1.12, -math.pi * r, p)
    d = u * nx + v * ny - c
    if d <= 0:
        return u, v, lift
    a = d / r
    if a < pi:
        along, high = (r - lift) * math.sin(a), r - (r - lift) * math.cos(a)
    else:
        along, high = -(d - pi * r), 2 * r - lift
    s = along - d
    return u + nx * s, v + ny * s, max(high, lift)


def cover_angle(t):
    """Opening of the docket cover, radians. Open, its free edge lies on the desk; it lands with a small bounce."""
    u = smooth(*OPEN, t) - smooth(*CLOSE, t)
    land = math.exp(-7 * max(0.0, t - OPEN[1])) * math.sin(22 * max(0.0, t - OPEN[1])) * 0.05
    return (pi + 0.072) * u - abs(land)


def untie(t):
    """0 tied, 1 loose beside the docket; the same way back when it is tied again."""
    return smooth(*UNTIE, t) - smooth(*TIE, t)


def written(t):
    """Share of the signature that stands on the paper."""
    u = min(1.0, max(0.0, (t - WRITE[0]) / (WRITE[1] - WRITE[0])))
    return u + 0.035 * math.sin(math.tau * 2 * u)       # the hand slows down in the turns


# --------------------------------------------------------------------------
# Sheets
# --------------------------------------------------------------------------
FACES = {("latin", "serif"): "latin-serif", ("devanagari", "serif"): "devanagari-serif", ("gujarati", "serif"): "gujarati-serif-regular",
         ("latin", "body"): "latin-regular", ("devanagari", "body"): "devanagari-regular", ("gujarati", "body"): "gujarati-civic-regular",
         ("latin", "bold"): "latin", ("devanagari", "bold"): "devanagari", ("gujarati", "bold"): "gujarati-serif"}


def set_line(text, em, style="body", room=None, align=0.0, slant=0.0, steps=3):
    """(contours in metres with the baseline at y = 0, width). align 0 left, 0.5 middle, 1 right of x = 0."""
    out, pen = [], 0.0
    for script, part in H._runs(audit_text(text)):
        body = part.strip(" ")
        if body:
            cs, adv = text_contours(body, script, font_dir(), steps, FACES[(script, style)])
            pen += 0.26 * (len(part) - len(part.lstrip(" ")))
            out += [[(x + pen + slant * y, y) for x, y in c] for c in cs]
            pen += adv
        pen += 0.26 * (len(part) - len(part.rstrip(" ")))
    k = min(em, room / pen) if room and pen else em
    return [[((x - align * pen) * k, y * k) for x, y in c] for c in out], pen * k


class Page:
    """Ink on a sheet: flat shapes in sheet metres (u right, v up), grouped by ink colour."""

    def __init__(self, w, h):
        self.w, self.h, self.shapes, self.live = w, h, {}, None

    def put(self, ink, contours, u, v):
        if contours:
            g = glyph_mesh([[(x + u, y + v) for x, y in c] for c in contours])
            self.shapes.setdefault(ink, Geo()).add(g)

    def text(self, ink, text, u, v, em, style="body", room=None, align=0.0, slant=0.0):
        cs, width = set_line(text, em, style, room, align, slant)
        self.put(ink, cs, u, v)
        return width

    def rule(self, ink, u0, v0, u1, v1, t=0.00025):
        """Hairline, cut into short pieces so it can follow a curl."""
        L = math.hypot(u1 - u0, v1 - v0)
        nu, nv = -(v1 - v0) / L * t / 2, (u1 - u0) / L * t / 2
        k = max(1, int(L / 0.006))
        g = Geo()
        for i in range(k + 1):
            s = i / k
            u, v = lerp(u0, u1, s), lerp(v0, v1, s)
            g.v += [V((u - nu, v - nv, 0)), V((u + nu, v + nv, 0))]
        for i in range(k):
            g.face((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1), ink)
        self.shapes.setdefault(ink, Geo()).add(g)

    def frame(self, ink, u0, v0, u1, v1, t=0.00025):
        for a in ((u0, v0, u1, v0), (u1, v0, u1, v1), (u1, v1, u0, v1), (u0, v1, u0, v0)):
            self.rule(ink, *a, t)

    def ring(self, ink, u, v, r, t):
        self.put(ink, [circle(0, 0, r, 72), circle(0, 0, r - t, 72)[::-1]], u, v)


def pattern(kind, r):
    """Contours of a geometric seal: rings and a repeated figure. Nothing in it is a real emblem."""
    out = [circle(0, 0, r, 72), circle(0, 0, r * 0.94, 72)[::-1], circle(0, 0, r * 0.70, 60), circle(0, 0, r * 0.665, 60)[::-1]]
    for i in range(24):
        a = math.tau * i / 24
        c, s = math.cos(a), math.sin(a)
        out.append([(r * (0.82 * c + 0.035 * x * c - 0.055 * y * s), r * (0.82 * s + 0.035 * x * s + 0.055 * y * c)) for x, y in ((1, 0), (0, 1), (-1, 0), (0, -1))])
    n = {"waves": 9, "squares": 4, "hex": 6, "diamond": 4, "triangles": 3}[kind]
    for k in range(3):
        q = r * (0.56 - 0.17 * k)
        if kind == "waves":
            ring = lambda e, amp: [((q * e) * (1 + amp * math.sin(n * a + k)) * math.cos(a), (q * e) * (1 + amp * math.sin(n * a + k)) * math.sin(a)) for a in linspace(0, math.tau, 96)]
            out += [ring(1.0, 0.07), ring(0.86, 0.07)[::-1]]
        else:
            turn = pi / 4 * (kind == "squares") + pi / 2 * (kind == "triangles") + k * (pi / n)
            poly = lambda e: [(q * e * math.cos(turn + math.tau * i / n), q * e * math.sin(turn + math.tau * i / n)) for i in range(n)]
            out += [poly(1.0), poly(0.84)[::-1]]
    return out


def signature(u, v, i=0):
    """Points of a quick, unreadable signature about 34 mm long, its first point where the pen lands."""
    out = []
    for s in linspace(0, 1, 170):
        a = math.tau * 6.3 * s + i
        out.append((u - 0.017 + 0.034 * s + 0.0019 * math.cos(a) * (1 - 0.4 * s), v + 0.0048 + 0.0046 * math.sin(a) * (1 - 0.62 * s) + 0.0030 * max(0.0, s - 0.86) / 0.14))
    return out


def stroke(points, ink, width=0.00052):
    """Pen line as a strip; its UV x runs from 0 to 1 along the way."""
    g, n = Geo(), len(points) - 1
    for i, (u, v) in enumerate(points):
        a, b = points[max(0, i - 1)], points[min(n, i + 1)]
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
        k = width / 2 * (0.72 + 0.5 * abs(math.sin(i * 0.23)))      # a nib presses more on the way down
        g.v += [V((u - (b[1] - a[1]) / L * s * k, v + (b[0] - a[0]) / L * s * k, 0)) for s in (1, -1)]
    for i in range(n):
        g.face((2 * i + 1, 2 * i + 3, 2 * i + 2, 2 * i), ink, [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)])
    return g


def compose(form, data, locale, live=False):
    """The whole form as ink shapes. `live` leaves the first signature to the pen: its points are in `page.live`."""
    w, h = form["size"]
    pg, ink, pen, grey = Page(w, h), "ink:" + form["ink"], "ink:#1F2F6B", "ink:#6B6250"
    t = lambda x: say(x, locale)
    m = 0.016
    left, right, mid = m, w - m, w / 2
    y = h - 0.019
    pg.text(ink, t(data["office"]), mid, y, 0.0046, "body", w - 2 * m, 0.5)
    y -= 0.0125
    pg.text(ink, t(form["title"]), mid, y, 0.0098, "serif", w - 2 * m, 0.5)
    if locale == "hi" and "gu" in form["title"]:
        y -= 0.0092
        pg.text(ink, form["title"]["gu"], mid, y, 0.0064, "bold", w - 2 * m, 0.5)
    y -= 0.0066
    pg.text(grey, t(form["sub"]), mid, y, 0.0036, "body", w - 2 * m, 0.5)
    y -= 0.0045
    pg.rule(ink, left, y, right, y, 0.0005)
    pg.rule(ink, left, y - 0.0010, right, y - 0.0010, 0.0002)
    y -= 0.0068
    pg.text(ink, "%s  %s" % (t(data["words"]["file"]), form["serial"]), right, y, 0.0040, "body", None, 1.0)
    y -= 0.0035
    if form.get("border"):
        pg.frame(ink, 0.007, 0.007, w - 0.007, h - 0.007, 0.0006)
        pg.frame(ink, 0.0092, 0.0092, w - 0.0092, h - 0.0092, 0.0002)
    body_top, foot = y, 0.013
    gap = 0.0135
    for b in form["blocks"]:
        edge = right
        box_h = 0.0
        side = b.get("beside")
        if side:
            bw, bh = {"photo": (0.030, 0.038), "plan": (0.048, 0.040), "seal": (0.034, 0.034)}[side]
            x0, y1 = right - bw, y - 0.002
            edge, box_h = x0 - 0.006, bh + 0.006
            if side == "seal":
                pg.put(ink, pattern(form["seal"], bw / 2), x0 + bw / 2, y1 - bh / 2)
            else:
                pg.frame(ink, x0, y1 - bh, x0 + bw, y1, 0.0003)
                word = t(data["words"].get(side, ""))
                if side == "plan":               # an invented house: rooms, a court and a well
                    for q in ((0.1, 0.1, 0.9, 0.9), (0.1, 0.1, 0.45, 0.5), (0.45, 0.5, 0.9, 0.9), (0.6, 0.1, 0.9, 0.5)):
                        pg.frame(ink, x0 + q[0] * bw, y1 - bh + q[1] * bh, x0 + q[2] * bw, y1 - bh + q[3] * bh, 0.0002)
                    pg.ring(ink, x0 + 0.27 * bw, y1 - 0.28 * bh, 0.0032, 0.0002)
                else:
                    pg.text(grey, word, x0 + bw / 2, y1 - bh / 2, 0.0030, "body", bw - 0.004, 0.5)
        start = y
        kind = b["type"]
        if kind == "fields":
            for row in b["rows"]:
                y -= gap
                step = (edge - left) / len(row)
                for i, f in enumerate(row):
                    u = left + i * step
                    used = pg.text(ink, t(f["label"]), u, y, 0.0037, "body", step * 0.52)
                    pg.rule(grey, u + used + 0.002, y - 0.0012, u + step - 0.003, y - 0.0012, 0.00018)
                    pg.text(pen, t(f["value"]), u + used + 0.004, y, 0.0052, "body", step - used - 0.008, 0.0, 0.20)
        elif kind == "grid":
            head, rows = b["head"], b["rows"]
            n, count = len(head), max(len(rows), b.get("ruled", 0))
            widths = [0.40] + [0.60 / (n - 1)] * (n - 1)
            y -= 0.006
            top = y
            xs = [left + sum(widths[:i]) * (right - left) for i in range(n + 1)]
            for j in range(count + 2):
                pg.rule(ink, left, top - j * 0.0092, right, top - j * 0.0092, 0.00022 if j > 1 else 0.0004)
            for x in xs:
                pg.rule(ink, x, top, x, top - (count + 1) * 0.0092, 0.00022)
            for i, c in enumerate(head):
                pg.text(ink, t(c), xs[i] + 0.002, top - 0.0063, 0.0036, "body", xs[i + 1] - xs[i] - 0.004)
            for j, r in enumerate(rows):
                for i, c in enumerate(r):
                    pg.text(pen if i else ink, t(c), xs[i] + 0.002, top - 0.0063 - (j + 1) * 0.0092, 0.0040, "body", xs[i + 1] - xs[i] - 0.004, 0.0, 0.18 if i else 0.0)
            y = top - (count + 1) * 0.0092
        elif kind in ("para", "cite"):
            em = 0.0042 if kind == "para" else 0.0050
            room = edge - left
            for part, style, size in [(t(b["text"]), "body", em)] + [(t(b[k]), s, e) for k, s, e in (("name", "serif", 0.0100), ("after", "body", em)) if k in b]:
                line = ""
                y -= size * 1.7
                for word in part.split(" "):
                    if line and set_line(line + " " + word, size, style)[1] > room:
                        pg.text(ink, line, left, y, size, style)
                        line, y = word, y - size * 1.65
                    else:
                        line = (line + " " + word).strip()
                if kind == "cite":
                    pg.text(pen if style == "serif" else ink, line, (left + edge) / 2, y, size, style, room, 0.5)
                else:
                    pg.text(ink, line, left, y, size, style, room)
        elif kind == "checks":
            y -= gap
            step = (right - left) / len(b["items"])
            for i, c in enumerate(b["items"]):
                u = left + i * step
                pg.frame(ink, u, y - 0.0006, u + 0.0042, y + 0.0036, 0.0003)
                pg.rule(pen, u + 0.0008, y + 0.0016, u + 0.0019, y + 0.0002, 0.0005)
                pg.rule(pen, u + 0.0019, y + 0.0002, u + 0.0052, y + 0.0048, 0.0005)
                pg.text(ink, t(c), u + 0.0068, y, 0.0038, "body", step - 0.009)
        elif kind == "index":
            for i, c in enumerate(b["items"]):
                y -= 0.0125
                wd = pg.text(ink, t(c), left + 0.010, y, 0.0048, "serif")
                pg.rule(grey, left + 0.014 + wd, y + 0.0004, right - 0.012, y + 0.0004, 0.00016)
                pg.text(ink, str(i + 1), right - 0.006, y, 0.0048, "serif")
        elif kind == "tear":
            y -= 0.008
            for i in range(int((w - 0.008) / 0.004)):
                pg.rule(grey, 0.004 + i * 0.004, y, 0.0062 + i * 0.004, y, 0.0004)
        elif kind == "signs":
            y -= 0.024
            step = (right - left) / len(b["items"])
            for i, c in enumerate(b["items"]):
                u = left + (i + 0.5) * step
                pg.rule(ink, u - 0.42 * step, y, u + 0.42 * step, y, 0.00022)
                pg.text(ink, t(c), u, y - 0.0048, 0.0034, "body", step * 0.84, 0.5)
                if live and pg.live is None:
                    pg.live = signature(u, y, i)
                else:
                    pg.shapes.setdefault(pen, Geo()).add(stroke(signature(u, y, i), pen))
            y -= 0.008
        y = min(y, start - box_h)
    if y < foot + 0.004:
        raise AssertionError("%s (%s): the text runs off the sheet by %.1f mm" % (form["id"], locale, 1000 * (foot + 0.004 - y)))
    k = 0                                        # faint pencil rules fill what is left, like a real ledger foot
    while y - 0.012 - k * 0.008 > foot + 0.008:
        pg.rule("ink:#A89C7C", left, y - 0.012 - k * 0.008, right, y - 0.012 - k * 0.008, 0.00012)
        k += 1
    pg.text(grey, t(data["specimen"]), mid, foot - 0.004, 0.0028, "body", w - 2 * m, 0.5)
    pg.body = (body_top, y)
    if live and pg.live is None:                 # a form without a place for a name is signed at the foot
        pg.live = signature(w * 0.30, foot + 0.010)
    return pg


def sheet_geo(w, h, mat, seed, wear=0.5):
    """Paper with slightly torn edges, lying a hair uneven. UV in metres."""
    nu, nv = 44, 60
    g = Geo()
    r = lambda i, k: hash_float01(i, seed + k) - 0.5
    pts = []
    for i in range(nu + 1):
        for j in range(nv + 1):
            u, v = w * i / nu, h * j / nv
            eu, ev = (i in (0, nu)), (j in (0, nv))
            du = r(j, 11 + i) * 0.0009 * wear * eu
            dv = r(i, 77 + j) * 0.0009 * wear * ev
            pts.append((u + du, v + dv))
    g.v = [V((u, v, 0)) for u, v in pts]
    for i in range(nu):
        for j in range(nv):
            q = [i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1]
            g.face(q, mat, [pts[k] for k in q])
    return g


def rest_height(u, v, w, h, wear, seed):
    """Old paper does not lie flat: low waves, and one corner that has lifted."""
    a = 0.00045 * wear * (1 + math.sin(23 * u + seed) * math.sin(17 * v + 2 * seed))
    d = max(0.0, 1 - math.hypot(w - u, h - v) / 0.055)
    return a + 0.010 * wear * d * d


def soft_mesh(st, col, name, g, matrix):
    """Mesh with exactly the vertices of `g`, in order, so it can be moved vertex by vertex (the shared helper welds)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([bl(v) for v in g.v], [], [list(f) for f in g.f])
    slots = sorted(set(g.m))
    for m in slots:
        me.materials.append(st.lib(m))
    me.polygons.foreach_set("material_index", [slots.index(m) for m in g.m])
    me.polygons.foreach_set("use_smooth", [True] * len(g.f))
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for uv in g.uv for q in uv for c in q])
    me.update()
    ob = st.link(col, bpy.data.objects.new(name, me))
    place(ob, matrix)
    return ob


class Sheet:
    """A page with its ink. `place(p)` gives vertex positions for a page-turn progress p."""

    def __init__(self, st, name, form, data, locale, matrix, seed, live=False):
        self.w, self.h = form["size"]
        self.form, self.seed, self.wear = form, seed, form.get("wear", 0.5)
        cr = form.get("creases", {})
        spec = "paper:%s,%g,%g,%g,%s,%s" % (form["stock"], self.w, self.h, self.wear, "+".join("%g" % x for x in cr.get("h", [])), "+".join("%g" % x for x in cr.get("v", [])))
        self.page = compose(form, data, locale, live)
        parts = [("", sheet_geo(self.w, self.h, spec, 40 + seed, wear=self.wear), 0.0)]
        for i, (ink, g) in enumerate(self.page.shapes.items()):
            g.m = [ink] * len(g.f)
            parts.append(("_Ink_%d" % i, g, 0.00006))
        self.objects = []
        for tail, g, up in parts:
            flat = [(v.x, v.y, up) for v in g.v]
            for v, q in zip(g.v, flat):
                v[:] = self.at(*q, 0.0)
            ob = soft_mesh(st, PAPER, name + tail, g, matrix)
            self.objects.append((ob, flat))
            if tail:
                ob.visible_shadow = False
        self.matrix = matrix
        if live:
            self.add(st, HERO, name + "_Signature_Live", stroke(self.page.live, "pen-ink"), 0.00008)

    def add(self, st, col, name, g, up):
        """More ink on this sheet; `g` is flat, in sheet metres."""
        flat = [(v.x, v.y, up) for v in g.v]
        for v, q in zip(g.v, flat):
            v[:] = self.at(*q, 0.0)
        ob = soft_mesh(st, col, name, g, self.matrix)
        ob.visible_shadow = False
        self.objects.append((ob, flat))
        return ob

    def at(self, u, v, lift, p):
        """Local stage position: x right, y up, z towards the reader; the origin is the middle of the sheet."""
        a, b, c = curl_point(u, v, lift, p, self.w)
        flat = 1.0 - min(1.0, p * 6)
        return a - self.w / 2, c + rest_height(u, v, self.w, self.h, self.wear, self.seed) * (flat if c <= lift + 1e-9 else 0.25 * flat), self.h / 2 - b

    def bend(self, p):
        for ob, flat in self.objects:
            for v, q in zip(ob.data.vertices, flat):
                v.co = bl(self.at(*q, p))
            ob.data.update()

    def key(self, times, progress):
        """Shape keys: one per step, each fading into the next."""
        steps = sorted({round(progress(t), 4) for t in times})
        for ob, flat in self.objects:
            ob.shape_key_add(name="flat", from_mix=False)
            for p in steps[1:]:
                k = ob.shape_key_add(name="turn_%.3f" % p, from_mix=False)
                for d, q in zip(k.data, flat):
                    d.co = bl(self.at(*q, p))
            keys = ob.data.shape_keys.key_blocks
            for t in times:
                now = round(progress(t), 4)
                for p, k in zip(steps[1:], list(keys)[1:]):
                    k.value = 1.0 if p == now else 0.0
                    k.keyframe_insert("value", frame=round(t * FPS))
            for fc in ob.data.shape_keys.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"


# --------------------------------------------------------------------------
# Room and desk
# --------------------------------------------------------------------------
def room(st):
    zb, xw, top = -1.62, 2.1, 3.0
    st.add(ROOM, "Floor", box(-3.2, 3.2, -0.05, 0.0, zb, 3.0, "oxide-floor"))
    st.add(ROOM, "Walls", box(-3.2, 3.2, 0, top, zb - 0.1, zb, "wall-paint"), box(xw, xw + 0.1, 0, top, zb, 3.0, "wall-paint"), box(-xw - 0.1, -xw, 0, top, zb, -0.55, "wall-paint"),
           box(-xw - 0.1, -xw, 0, 1.05, -0.55, 0.75, "wall-paint"), box(-xw - 0.1, -xw, 2.25, top, -0.55, 0.75, "wall-paint"), box(-xw - 0.1, -xw, 0, top, 0.75, 3.0, "wall-paint"))
    st.add(ROOM, "Ceiling", box(-3.2, 3.2, top, top + 0.1, zb, 3.0, "ceiling-lime"))
    prof = [(-0.045, 0.0), (-0.045, 0.012), (-0.030, 0.026), (0.030, 0.026), (0.045, 0.012), (0.045, 0.0)]
    st.add(ROOM, "Dado_Rail", sweep([(-xw, 1.0, zb), (xw, 1.0, zb)], [(b, a) for a, b in prof][::-1], "dado-wood", up=(0, 1, 0)),
           sweep([(xw, 1.0, zb), (xw, 1.0, 2.9)], [(b, a) for a, b in prof][::-1], "dado-wood", up=(0, 1, 0)))
    st.add(ROOM, "Dado_Rail", box(-xw, xw, 0.0, 0.12, zb, zb + 0.018, "dado-wood"))
    # window in the west wall, wooden bars, night blue behind it
    w = Geo()
    for z in linspace(-0.55, 0.75, 4):
        w.add(box(-xw - 0.09, -xw - 0.03, 1.05, 2.25, z - 0.022, z + 0.022, "dado-wood"))
    for y in (1.07, 1.66, 2.23):
        w.add(box(-xw - 0.09, -xw - 0.03, y - 0.022, y + 0.022, -0.57, 0.77, "dado-wood"))
    for z in linspace(-0.45, 0.65, 12):
        w.add(rod((-xw - 0.075, 1.05, z), (-xw - 0.075, 2.25, z), 0.006, "steel-rusty", 8))
    st.add(ROOM, "Window", w)
    # tube light on the back wall
    st.add(ROOM, "Tubelight", rbox(1.30, 0.045, 0.055, 0.006, 2, "fan-cream").move(-0.35, 2.52, zb + 0.030), rod((-0.95, 2.475, zb + 0.050), (0.25, 2.475, zb + 0.050), 0.014, "tube-office", 18),
           *[rbox(0.026, 0.055, 0.045, 0.004, 1, "bakelite").move(-0.35 + s * 0.612, 2.485, zb + 0.048) for s in (-1, 1)],
           rod((0.30, 2.52, zb + 0.012), (1.5, 2.52, zb + 0.012), 0.006, "fan-cream", 8))
    # switch board
    st.add(ROOM, "Switchboard", rbox(0.20, 0.13, 0.022, 0.004, 1, "dado-wood").move(0.82, 1.42, zb + 0.012), *[lathe([(0.0, 0.026), (0.013, 0.020), (0.020, 0.0)], 18, "bakelite", "z").move(0.76 + 0.06 * i, 1.42, zb + 0.022) for i in range(3)])


def clock(st):
    c = V((0.42, 1.98, -1.605))
    st.add(ROOM, "Wall_Clock", lathe([(0.150, 0.0), (0.158, 0.014), (0.154, 0.040), (0.140, 0.046), (0.134, 0.034)], 56, "dado-wood", "z").move(*c), lathe([(0.136, 0.016), (0.0, 0.0165)], 56, "clock-face", "z").move(*c))
    g = Geo()
    for i in range(60):
        L, w = (0.020, 0.006) if i % 5 == 0 else (0.008, 0.002)
        g.add(rbox(w, L, 0.0008, 0.0002, 1, "black-paint").move(0, 0.122 - L / 2, 0.018).rot("z", -math.tau * i / 60))
    for i in range(12):
        a = math.tau * (i + 1) / 12
        cs, _w = set_line(str(i + 1), 0.026, "bold", None, 0.5)
        g.add(glyph_mesh([[(x + 0.088 * math.sin(a), y - 0.009 + 0.088 * math.cos(a)) for x, y in q] for q in cs], "black-paint").move(0, 0, 0.0180))
    st.add(ROOM, "Wall_Clock", g.move(*c))
    st.hands = []
    for name, L, w, z in (("Clock_Hour", 0.070, 0.0075, 0.021), ("Clock_Minute", 0.108, 0.005, 0.023), ("Clock_Second", 0.112, 0.0014, 0.025)):
        st.copies(ROOM, name, rbox(w, L + 0.02, 0.0012, 0.0004, 1, "black-paint").move(0, L / 2 - 0.01, 0), [at(0, 0, 0)])
        st.hands.append((st.objects[name], V((c.x, c.y, c.z + z))))
    st.add(ROOM, "Wall_Clock", lathe([(0.007, 0.018), (0.007, 0.027), (0.0, 0.028)], 16, "brass", "z").move(*c))


def almirah(st):
    """Steel cupboard with its doors off, packed with dockets."""
    x0, x1, z0, z1, h = 0.98, 1.92, -1.58, -1.14, 1.98
    g = Geo().add(box(x0, x0 + 0.02, 0.08, h, z0, z1, "almirah-steel"), box(x1 - 0.02, x1, 0.08, h, z0, z1, "almirah-steel"), box(x0, x1, 0.08, h, z0, z0 + 0.01, "almirah-steel"),
                  rbox(x1 - x0 + 0.02, 0.03, z1 - z0 + 0.02, 0.006, 2, "almirah-steel").move((x0 + x1) / 2, h, (z0 + z1) / 2), *[box(x - 0.02, x + 0.02, 0, 0.08, z - 0.02, z + 0.02, "almirah-steel") for x in (x0 + 0.03, x1 - 0.03) for z in (z0 + 0.03, z1 - 0.03)])
    shelves = (0.10, 0.48, 0.86, 1.24, 1.62)
    for y in shelves:
        g.add(rbox(x1 - x0 - 0.03, 0.018, z1 - z0 - 0.01, 0.003, 1, "almirah-steel").move((x0 + x1) / 2, y, (z0 + z1) / 2))
    st.add(ROOM, "Almirah", g)
    r = lambda i, k: hash_float01(i, 500 + k)
    n = 0
    for s, y in enumerate(shelves):
        x = x0 + 0.03
        while x < x1 - 0.075:
            n += 1
            t, tall, deep = 0.022 + 0.040 * r(n, 0), 0.24 + 0.075 * r(n, 1), 0.27 + 0.05 * r(n, 2)
            lean = 0.10 * r(n, 3) if r(n, 4) > 0.55 else 0.0
            stock = ("manila", "docket-old", "khaki-dark", "kraft")[int(4 * r(n, 5)) % 4]
            f = Geo().add(rbox(t, tall, deep, 0.003, 1, stock).move(t / 2, tall / 2, 0), rbox(t * 0.74, tall - 0.014, 0.012, 0.001, 1, "page-edge").move(t / 2, tall / 2, deep / 2 + 0.002))
            if r(n, 6) > 0.35:
                f.add(rbox(t + 0.004, 0.011, deep + 0.016, 0.001, 1, "ribbon-red").move(t / 2, tall * 0.5, 0))
            if r(n, 7) > 0.45:
                f.add(rbox(t * 0.7, 0.05, 0.001, 0.0002, 1, "page-edge").move(t / 2, tall * 0.74, deep / 2 + 0.009))
            st.add(ROOM, "Docket_Bundles", f.rot("z", -lean).move(x, y + 0.010, (z0 + z1) / 2 + 0.03 + 0.03 * r(n, 8)))
            x += t + 0.004 + tall * math.sin(lean)
    for i in range(5):                           # a pile tied up on top
        st.add(ROOM, "Docket_Bundles", rbox(0.33, 0.045, 0.25, 0.004, 1, ("manila", "docket-old", "kraft")[i % 3]).rot("y", 0.2 * (r(i, 40) - 0.5)).move(1.32, h + 0.038 + 0.047 * i, -1.36))


def desk(st):
    w, d = 1.72, 0.90
    st.add(DESK, "Desk_Top", rbox(w, 0.040, d, 0.008, 3, "desk-teak").move(0, TEAK_TOP - 0.020, 0))
    st.add(DESK, "Desk_Body", box(-0.80, 0.80, 0.60, TEAK_TOP - 0.040, -0.36, -0.34, "desk-steel"))
    for s in (-1, 1):                            # two steel pedestals with drawers
        st.add(DESK, "Desk_Body", rbox(0.42, 0.62, 0.72, 0.006, 1, "desk-steel").move(s * 0.60, 0.40, 0))
        for k in range(3):
            st.add(DESK, "Desk_Body", rbox(0.38, 0.175, 0.012, 0.004, 1, "desk-steel").move(s * 0.60, 0.60 - 0.195 * k, 0.366), tube(fillet_path([(s * 0.60 - 0.05, 0.60 - 0.195 * k, 0.37), (s * 0.60 - 0.05, 0.60 - 0.195 * k, 0.395), (s * 0.60 + 0.05, 0.60 - 0.195 * k, 0.395), (s * 0.60 + 0.05, 0.60 - 0.195 * k, 0.37)], 0.01), 0.004, 10, "chrome-old"))
    # thick glass with a polished edge; it rests on four thin felt dots, so slips fit under it
    st.add(DESK, "Desk_Glass", extrude(round_poly(rect(-0.80, -0.41, 0.80, 0.41), 0.012, 5), 0.0070, (), "desk-glass", 0.0016).rot("x", -pi / 2).move(0, GLASS_TOP - 0.0035, 0))
    for i, (x, z, yaw, sw, sh, m) in enumerate(((-0.30, 0.27, 0.05, 0.13, 0.08, "paper-a"), (0.52, -0.10, -0.08, 0.15, 0.10, "paper-b"), (0.36, 0.33, 0.02, 0.10, 0.06, "paper-c"), (-0.05, -0.30, 0.1, 0.12, 0.09, "sticker-green"), (-0.66, 0.30, -0.12, 0.09, 0.12, "paper-b"))):
        st.add(DESK, "Slips_Under_Glass", rbox(sw, 0.0002, sh, 0.00005, 1, m).rot("y", yaw).move(x, TEAK_TOP + 0.0004, z))


def fans(st):
    top, y = 3.0, 2.52
    st.add(ROOM, "Ceiling_Fan_Rod", rod((0.1, y + 0.10, -0.25), (0.1, top, -0.25), 0.011, "fan-cream"), lathe([(0.055, top - 0.075), (0.040, top - 0.01), (0.0, top - 0.005)][::1], 28, "fan-cream", "y").move(0.1, 0, -0.25))
    g = Geo().add(lathe([(0.0, -0.060), (0.075, -0.058), (0.115, -0.030), (0.118, 0.020), (0.090, 0.050), (0.030, 0.062), (0.018, 0.105), (0.0, 0.105)], 44, "fan-cream", "y"), lathe([(0.119, -0.012), (0.1195, 0.0), (0.119, 0.012)], 44, "brass", "y"))
    for i in range(3):
        blade = extrude(round_poly([(0.17, -0.050), (0.62, -0.068), (0.62, 0.068), (0.17, 0.050)], 0.022, 5), 0.0035, (), "fan-cream", 0.001).rot("x", -pi / 2 + 0.20)
        arm = rbox(0.13, 0.005, 0.034, 0.002, 1, "fan-cream").move(0.15, 0, 0)
        g.add(Geo().add(blade, arm).rot("y", math.tau * i / 3))
    st.copies(ROOM, "Ceiling_Fan", g, [at(0.1, y, -0.25)])
    # table fan on a side cabinet
    bx, bz, by = -1.42, -1.15, 0.80
    st.add(ROOM, "Side_Cabinet", rbox(0.50, by - 0.02, 0.44, 0.008, 2, "almirah-steel").move(bx, by / 2 - 0.01, bz), *[rbox(0.44, 0.22, 0.012, 0.004, 1, "almirah-steel").move(bx, 0.66 - 0.25 * k, bz + 0.224) for k in range(3)],
           *[rbox(0.09, 0.014, 0.018, 0.004, 1, "chrome-old").move(bx, 0.70 - 0.25 * k, bz + 0.236) for k in range(3)], rbox(0.52, 0.02, 0.46, 0.006, 2, "almirah-steel").move(bx, by - 0.01, bz))
    st.add(ROOM, "Table_Fan_Base", lathe([(0.0, 0.0), (0.105, 0.0), (0.108, 0.014), (0.070, 0.034), (0.022, 0.050), (0.018, 0.19), (0.0, 0.195)], 40, "fan-green", "y").move(bx, by, bz))
    head = Geo().add(lathe([(0.0, -0.13), (0.045, -0.125), (0.058, -0.05), (0.055, 0.0), (0.0, 0.004)], 32, "fan-green", "z"))
    for r in (0.030, 0.075, 0.115, 0.150):
        for z, k in ((0.072, 0.96), (0.010, 1.0)):
            head.add(tube([V((r * k * math.cos(a), r * k * math.sin(a), z - 0.10 * (r / 0.15) ** 4 * 0.2)) for a in linspace(0, math.tau, 49)[:-1]], 0.0013, 6, "brass-dull", closed=True))
    for i in range(20):
        a = math.tau * i / 20
        c, s = math.cos(a), math.sin(a)
        head.add(tube([V((0.030 * c, 0.030 * s, 0.074)), V((0.115 * c, 0.115 * s, 0.070)), V((0.153 * c, 0.153 * s, 0.040)), V((0.115 * c, 0.115 * s, 0.004)), V((0.030 * c, 0.030 * s, 0.002))], 0.0012, 6, "brass-dull", smooth_n=10))
    head.add(lathe([(0.030, 0.072), (0.026, 0.078), (0.0, 0.080)], 28, "brass", "z"))
    st.copies(ROOM, "Table_Fan_Head", head, [at(0, 0, 0)])
    rot = Geo().add(lathe([(0.0, 0.022), (0.024, 0.024), (0.026, 0.050), (0.0, 0.056)], 24, "brass", "z"))
    for i in range(4):
        leaf = extrude(round_poly([(0.020, -0.018), (0.075, -0.046), (0.132, -0.030), (0.134, 0.030), (0.070, 0.044), (0.020, 0.016)], 0.016, 5), 0.0014, (), "brass-dull", 0.0004).rot("x", 0.45).move(0, 0, 0.037)
        rot.add(leaf.rot("z", math.tau * i / 4))
    st.copies(ROOM, "Table_Fan_Blades", rot, [at(0, 0, 0)])
    st.fan_at = V((bx, by + 0.30, bz))


# --------------------------------------------------------------------------
# Props on the desk
# --------------------------------------------------------------------------
def stamp_geo(form, data, locale, hero=True):
    """Turned handle, brass ferrule, wooden mount, ribbed red rubber die. Origin: middle of the die face, y up."""
    g = Geo().add(rbox(0.066, 0.010, 0.040, 0.0015, 2, "turned-teak").move(0, 0.0095, 0))
    g.add(rbox(0.062, 0.0045, 0.036, 0.0008, 1, "die-rubber").move(0, 0.0025, 0))
    for i in range(13):                          # ribs round the edge of the rubber
        x = -0.029 + 0.0048 * i
        for s in (-1, 1):
            g.add(rbox(0.0016, 0.0045, 0.0010, 0.0003, 1, "die-rubber").move(x, 0.0025, s * 0.0183))
    g.add(lathe([(0.0160, 0.0140), (0.0165, 0.0170), (0.0125, 0.0200), (0.0120, 0.0275), (0.0132, 0.0290), (0.0, 0.0292)], 36, "brass", "y"))
    prof = [(0.0105, 0.0285), (0.0100, 0.034), (0.0085, 0.044), (0.0090, 0.052), (0.0130, 0.062), (0.0168, 0.073), (0.0175, 0.083), (0.0150, 0.093), (0.0090, 0.0995), (0.0, 0.101)]
    pts = spline_pts([V((r, y, 0)) for r, y in prof], 40)
    return g.add(lathe([(max(0.0, p.x), p.y) for p in pts], 40, "turned-teak", "y"))


def impression(form, locale):
    """The mark: two rounded frames, the legend, and a geometric seal on each side. Units metres, flat."""
    a, b = 0.031, 0.018
    rounded = lambda k: round_poly(rect(-a + k, -b + k, a - k, b - k), max(0.0005, 0.004 - k), 5)
    cs = [rounded(0.0), rounded(0.0014)[::-1], rounded(0.0022), rounded(0.0027)[::-1]]
    room = 2 * a - 0.008
    word, _w = set_line(say(form["legend"], locale), 0.0125, "bold", room, 0.5, 0.0, 6)
    cs += [[(x, y - 0.0022) for x, y in c] for c in word]
    if locale == "hi" and "gu" in form["legend"]:
        low, _w = set_line(form["legend"]["gu"], 0.0058, "bold", room * 0.55, 0.5, 0.0, 5)
    else:
        low, _w = set_line(form["serial"], 0.0042, "bold", room * 0.6, 0.5, 0.0, 5)
    cs += [[(x, y - 0.0124) for x, y in c] for c in low]
    for s in (-1, 1):
        cs += [[(x + s * 0.0235, y - 0.0104) for x, y in c] for c in pattern(form["seal"], 0.0044)]
    cs += [[(x + s, y + 0.0130) for x, y in circle(0, 0, 0.0007, 10)] for s in linspace(-0.022, 0.022, 15)]
    return cs


def hero_stamp(st, data, locale):
    st.lib.stamp_ink = INKS[FORM["stamp"]["ink"]]
    st.copies(HERO, "Stamp_Hero", stamp_geo(FORM, data, locale), [at(0, 0, 0)])
    # the mark sits just above the print, on the same uneven sheet
    hit, yaw = stamp_target()
    g = glyph_mesh(impression(FORM, locale), "wet-ink")
    u0, v0, turn = FORM["stamp"]["at"][0] * st.sheet.w, FORM["stamp"]["at"][1] * st.sheet.h, FORM["stamp"]["turn"]
    ca, sa = math.cos(turn), math.sin(turn)
    for v in g.v:
        v[:] = (u0 + v.x * ca - v.y * sa, v0 + v.x * sa + v.y * ca, 0)
    st.sheet.add(st, HERO, "Stamp_Impression_WetInk", g, 0.00011)
    # ink pad in its tin
    x, z = PAD_AT
    tin = lambda y, m: extrude(round_poly(rect(-0.058, -0.040, 0.058, 0.040), 0.010, 6), 0.011, (), m, 0.0015).rot("x", -pi / 2).move(0, y, 0)
    st.add(HERO, "Ink_Pad", tin(0.0056, "pad-tin").move(x, GLASS_TOP, z), extrude(round_poly(rect(-0.052, -0.034, 0.052, 0.034), 0.007, 5), 0.004, (), "pad-felt", 0.0012).rot("x", -pi / 2).move(x, GLASS_TOP + 0.0116, z))
    lid = tin(0.0, "pad-tin").rot("x", 1.92).move(x, GLASS_TOP + 0.050, z - 0.056)
    st.add(HERO, "Ink_Pad", lid, rod((x - 0.05, GLASS_TOP + 0.010, z - 0.041), (x + 0.05, GLASS_TOP + 0.010, z - 0.041), 0.0022, "steel-rusty", 10))
    # dust: specks and a soft puff, one material whose opacity is the object's colour
    mat = bpy.data.materials.new("office-dust")
    mat.use_nodes = True
    n, b = Nodes(mat.node_tree), mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = srgb("#CDBB92"), 1.0
    info = n.new("ShaderNodeObjectInfo")
    face = n.op("SUBTRACT", 1.0, n.new("ShaderNodeLayerWeight").outputs["Facing"])
    n.put(n.op("MULTIPLY", info.outputs["Alpha"], n.op("POWER", face, 1.6)), b.inputs["Alpha"])
    st.dust = []
    from .vehicles.vehicle_geometry import _mesh
    for i in range(150):
        puff = i >= 126
        r = 0.010 + 0.007 * hash_float01(i, 310) if puff else 0.00022 + 0.00036 * hash_float01(i, 311)
        me = _mesh("Dust", Set._node("d", ellipsoid(r, r, r * (0.55 if puff else 1), 14 if puff else 7, 8 if puff else 5, "x").rot("x", -pi / 2)), lambda _k: mat)
        ob = st.link(HERO, bpy.data.objects.new("Stamp_Dust_%03d" % i, me))
        ob.visible_shadow = False
        st.dust.append((ob, puff))


def cabinet_props(st, data, locale):
    """Everything else that lives on the glass."""
    y = GLASS_TOP
    r = lambda i, k: hash_float01(i, 700 + k)
    # register, closed, with a paper label
    reg = Geo().add(rbox(0.35, 0.004, 0.235, 0.0015, 1, "book-cloth").move(0, 0.002, 0), rbox(0.338, 0.030, 0.225, 0.002, 1, "page-edge").move(0.003, 0.019, 0), rbox(0.35, 0.004, 0.235, 0.0015, 1, "book-cloth").move(0, 0.036, 0),
                    rbox(0.008, 0.038, 0.235, 0.003, 2, "book-cloth").move(-0.174, 0.019, 0), rbox(0.045, 0.0046, 0.236, 0.001, 1, "book-corner").move(-0.153, 0.0360, 0), rbox(0.17, 0.0004, 0.074, 0.0001, 1, "paper-a").move(0.03, 0.0383, -0.01))
    for s in (-1, 1):
        reg.add(rbox(0.030, 0.0046, 0.030, 0.001, 1, "book-corner").move(0.161, 0.0360, s * 0.1035))
    line = lambda text, em, style, room, ink: glyph_mesh(set_line(text, em, style, room, 0.5)[0], ink).rot("x", -pi / 2)
    reg.add(line(say(data["words"]["register"], locale), 0.0155, "serif", 0.155, "ink:#2A2A33").move(0.03, 0.0387, -0.010), line("0000", 0.010, "body", 0.1, "ink:#1F2F6B").move(0.03, 0.0387, 0.014))
    st.add(PROP, "Register_Book", reg.xf(at(-0.42, y, -0.265, 0.06)))
    # banker's lamp
    g = Geo().add(lathe([(0.0, 0.0), (0.082, 0.0), (0.085, 0.008), (0.060, 0.020), (0.022, 0.030), (0.0, 0.032)], 48, "brass", "y"), lathe([(0.007, 0.028), (0.0065, 0.30), (0.0, 0.305)], 20, "brass", "y"), ellipsoid(0.012, 0.012, 0.012, 20, 12, "brass").move(0, 0.165, 0))
    arc = [(0.062 * math.cos(a), 0.060 * math.sin(a)) for a in linspace(0.12, pi - 0.12, 26)]
    hood = [(x, h) for x, h in arc] + [(x * 0.955, h * 0.945) for x, h in arc[::-1]]
    g.add(extrude(hood, 0.250, (), "lamp-green-glass", 0.0008).rot("y", pi / 2).move(0, 0.285, 0.055))
    liner = [(x * 0.945, h * 0.935) for x, h in arc] + [(x * 0.935, h * 0.925) for x, h in arc[::-1]]
    g.add(extrude(liner, 0.246, (), "lamp-inner", 0.0002).rot("y", pi / 2).move(0, 0.285, 0.055))
    for s in (-1, 1):
        g.add(lathe([(0.0, 0.003), (0.008, 0.002), (0.010, 0.0)], 16, "brass", "x").move(s * 0.126, 0.315, 0.055))
    g.add(rod((0, 0.290, 0), (0, 0.330, 0.055), 0.005, "brass", 12), rod((-0.085, 0.305, 0.055), (0.085, 0.305, 0.055), 0.010, "bulb", 18), rod((0.045, 0.285, 0.055), (0.045, 0.205, 0.055), 0.0008, "brass-dull", 6), ellipsoid(0.004, 0.004, 0.004, 12, 8, "brass").move(0.045, 0.203, 0.055))
    st.lamp_at = at(0.40, y, -0.27, -0.10)
    st.add(PROP, "Bankers_Lamp", g.xf(st.lamp_at))
    # stamp rack with three more stamps
    rack = Geo().add(lathe([(0.0, 0.0), (0.060, 0.0), (0.062, 0.006), (0.0, 0.010)], 44, "steel-rusty", "y"), rod((0, 0.008, 0), (0, 0.185, 0), 0.0045, "chrome-old", 14), ellipsoid(0.008, 0.008, 0.008, 18, 10, "chrome-old").move(0, 0.187, 0), tube([V((0.050 * math.cos(a), 0.150, 0.050 * math.sin(a))) for a in linspace(0, math.tau, 41)[:-1]], 0.0022, 8, "chrome-old", closed=True))
    for i in range(6):
        a = math.tau * i / 6 + 0.3
        c, s = math.cos(a), math.sin(a)
        rack.add(rod((0.004 * c, 0.150, 0.004 * s), (0.050 * c, 0.150, 0.050 * s), 0.0018, "chrome-old", 8))
        if i in (0, 1, 3, 4):
            rack.add(stamp_geo(FORM, data, locale).scale(0.78, 0.78, 0.78).rot("y", -a).move(0.055 * c, 0.066, 0.055 * s))
    st.add(PROP, "Stamp_Carousel", rack.move(0.64, y, 0.06))
    # service bell
    st.add(PROP, "Service_Bell", lathe([(0.0, 0.0), (0.036, 0.0), (0.038, 0.004), (0.036, 0.010), (0.0, 0.012)], 40, "bakelite", "y").move(0.55, y, 0.30), lathe([(0.0335, 0.0125), (0.0345, 0.0135), (0.032, 0.026), (0.020, 0.037), (0.006, 0.041), (0.0, 0.0412)], 48, "brass", "y").move(0.55, y, 0.30), lathe([(0.0032, 0.040), (0.0032, 0.048), (0.0062, 0.0485), (0.0062, 0.0510), (0.0, 0.0520)], 20, "brass", "y").move(0.55, y, 0.30))
    # cutting chai in a ribbed glass
    ribs = lambda rad, h: [V(((rad + 0.0007 * math.cos(12 * a)) * math.cos(a), h, (rad + 0.0007 * math.cos(12 * a)) * math.sin(a))) for a in linspace(0, math.tau, 97)[:-1]]
    tum = Geo()
    prof = [(0.0215, 0.0), (0.0225, 0.004), (0.0250, 0.040), (0.0285, 0.082), (0.0272, 0.083), (0.0238, 0.040), (0.0205, 0.010), (0.0, 0.009)]
    rings = [ribs(p, h) if 0 < i < 3 else [V((p * math.cos(a), h, p * math.sin(a))) for a in linspace(0, math.tau, 97)[:-1]] for i, (p, h) in enumerate([(0.0, 0.0)] + prof[:-1])]
    for ring in rings:
        tum.v += ring
    for i in range(len(rings) - 1):
        for k in range(96):
            j = (k + 1) % 96
            tum.face((i * 96 + k, (i + 1) * 96 + k, (i + 1) * 96 + j, i * 96 + j), "tumbler-glass")
    c = len(tum.v)
    tum.v.append(V((0, 0.009, 0)))
    for k in range(96):
        tum.face(((len(rings) - 1) * 96 + k, c, (len(rings) - 1) * 96 + (k + 1) % 96), "tumbler-glass")
    tea = lathe([(0.0, 0.0096), (0.0203, 0.0106), (0.0236, 0.040), (0.0256, 0.062), (0.0250, 0.0612), (0.0, 0.0610)], 64, "tea", "y")
    st.add(PROP, "Chai_Tumbler", tum.shade(40).move(0.72, y, -0.10), tea.move(0.72, y, -0.10))
    # stapler
    s = Geo().add(rbox(0.128, 0.006, 0.026, 0.002, 2, "steel-rusty").move(0, 0.003, 0), rbox(0.120, 0.013, 0.017, 0.004, 3, "steel-rusty").rot("z", 0.10).move(0.004, 0.030, 0), rbox(0.110, 0.007, 0.013, 0.001, 1, "chrome-old").rot("z", 0.10).move(0.006, 0.021, 0), rbox(0.018, 0.034, 0.022, 0.003, 2, "steel-rusty").move(-0.052, 0.018, 0))
    st.add(PROP, "Stapler", s.xf(at(-0.14, y, -0.20, 0.5)))
    # clips: bent wire, thrown down where they fell; and two black binder clips
    st.clips = []
    wire = fillet_path([(0.0, 0, 0.0035), (0.021, 0, 0.0035), (0.021, 0, -0.0035), (-0.004, 0, -0.0035), (-0.004, 0, 0.0022), (0.016, 0, 0.0022), (0.016, 0, -0.0020), (0.001, 0, -0.0020)], 0.0019, 6)
    for i in range(7):
        st.copies(PROP, "Paperclip_%d" % i, tube([V((p.x, 0.0006 + 0.0004 * (p.z > 0), p.z)) for p in wire], 0.00045, 8, "clip-steel"), [at(0, 0, 0)])
        st.clips.append((st.objects["Paperclip_%d" % i], V((0.185 + 0.10 * r(i, 0), y, -0.10 + 0.10 * r(i, 1))), math.tau * r(i, 2)))
    for i, (x, z, a) in enumerate(((0.205, 0.045, 0.7), (0.245, 0.095, 2.2))):
        body = extrude([(-0.0075, 0.0), (0.0075, 0.0), (0.0016, 0.013), (-0.0016, 0.013)], 0.025, (), "clip-black", 0.0008).rot("y", pi / 2)
        st.add(PROP, "Binder_Clips", body.add(tube(fillet_path([(-0.007, 0.0128, 0.001), (-0.0045, 0.026, 0.006), (0.0045, 0.026, 0.006), (0.007, 0.0128, 0.001)], 0.003), 0.0006, 8, "clip-steel")).xf(at(x, y, z, a)))
    # pen with a brass nib, lying at the edge of the form
    pen = Geo().add(lathe([(0.0, 0.0), (0.0050, 0.001), (0.0062, 0.012), (0.0062, 0.070), (0.0054, 0.074), (0.0054, 0.108), (0.0040, 0.120), (0.0, 0.121)], 28, "pen-body", "x"), lathe([(0.0064, 0.062), (0.0066, 0.064), (0.0066, 0.069), (0.0064, 0.071)], 28, "brass", "x"),
                    extrude([(0.118, -0.0030), (0.132, -0.0022), (0.143, 0.0), (0.132, 0.0022), (0.118, 0.0030)], 0.0005, (), "brass", 0.0001).rot("x", -pi / 2 + 0.2).move(0, 0.001, 0), rbox(0.040, 0.0016, 0.0032, 0.0006, 1, "brass").move(0.030, 0.0075, 0))
    st.copies(HERO, "Fountain_Pen", pen.move(-0.143, -0.001, 0), [at(0, 0, 0)])       # the point of the nib is its origin
    # torn kraft envelope with a sticker, a carbon sheet, and a wax seal on card
    env = Geo().add(rbox(0.235, 0.0006, 0.115, 0.0002, 1, "kraft").move(0, 0.0004, 0), rbox(0.225, 0.0006, 0.108, 0.0002, 1, "kraft").move(0.001, 0.0012, 0.001))
    jag = [(-0.1175, -0.0575)] + [(-0.1175 + 0.235 * i / 34, -0.046 + 0.008 * r(i, 20)) for i in range(35)] + [(0.1175, -0.0575)]
    env.add(extrude(jag, 0.0005, (), "khaki-dark", 0.0).rot("x", pi / 2).move(0, 0.0019, 0))
    teeth = lambda n, L: [L * (i / n - 0.5) for i in range(n + 1)]
    edge = [(x, -0.017 + 0.0007 * (i % 2)) for i, x in enumerate(teeth(18, 0.026))] + [(0.013 - 0.0007 * (i % 2), z) for i, z in enumerate(teeth(24, 0.034))] + [(x, 0.017 - 0.0007 * (i % 2)) for i, x in enumerate(teeth(18, 0.026)[::-1])] + [(-0.013 + 0.0007 * (i % 2), z) for i, z in enumerate(teeth(24, 0.034)[::-1])]
    clean = [p for i, p in enumerate(edge) if p != edge[i - 1]]
    env.add(extrude(clean, 0.0002, (), "sticker-green", 0.0).rot("x", -pi / 2).move(0.095, 0.0017, 0.030), glyph_mesh(pattern("diamond", 0.0088), "page-edge").rot("x", -pi / 2).move(0.095, 0.0019, 0.027),
            line(say(data["words"].get("duty", {"en": "Paper duty", "hi": "पत्र शुल्क"}), locale), 0.0034, "bold", 0.021, "page-edge").move(0.095, 0.0019, 0.042))
    st.add(PROP, "Kraft_Envelope_Torn", env.xf(at(0.18, y, -0.30, -0.22)))
    st.add(PROP, "Carbon_Sheet", rbox(0.19, 0.00016, 0.135, 0.00004, 1, "carbon-blue").xf(at(-0.13, y + 0.0002, -0.075, 0.16)))
    wax = lathe([(0.0, 0.0), (0.0165, 0.0), (0.0180, 0.0016), (0.0168, 0.0034), (0.0135, 0.0030), (0.0128, 0.0021), (0.0, 0.0021)], 44, "wax-red", "y")
    for q in wax.v:
        k = 1 + 0.07 * math.sin(5 * math.atan2(q.z, q.x) + 1) + 0.04 * math.sin(11 * math.atan2(q.z, q.x))
        q.x, q.z = q.x * k, q.z * k
    wax.add(glyph_mesh(pattern("hex", 0.0118), "wax-red").rot("x", -pi / 2).move(0, 0.0027, 0))
    st.add(PROP, "Wax_Seal", rbox(0.075, 0.0006, 0.05, 0.0002, 1, "docket-old").xf(at(0.40, y + 0.0003, 0.335, 0.15)), wax.move(0.40, y + 0.0008, 0.335))


def ribbon_path(s, u):
    """Flat ribbon over the docket: tied bow at u = 0, loose ends pulled aside at u = 1. s from 0 to 1."""
    half, top = 0.128, 0.0215
    e = min(1.0, max(0.0, u * 1.6 - 0.6 * (1 - s)))       # the tail goes first and comes back last
    e = e * e * (3 - 2 * e)
    if s < 0.30:                                 # from the left edge to the knot
        k = s / 0.30
        tied = V((lerp(-half - 0.004, 0.0, k), top + 0.0010 - 0.020 * max(0.0, 1 - k * 9) ** 2, 0.004 * math.sin(5 * k)))
    else:                                        # one loop and one tail
        a = (s - 0.30) / 0.70 * 2
        if a < 1:
            w = math.tau * a
            tied = V((0.0323 * (1 - math.cos(w)), top + 0.0030 + 0.013 * math.sin(pi * a) ** 2, 0.017 * math.sin(w)))
        else:
            t = a - 1
            tied = V((0.062 * t, top + 0.0026 - 0.0014 * t, 0.058 * t + 0.006 * math.sin(6 * t)))
    loose = V((-half - 0.004 - 0.150 * s, 0.0008 + 0.0016 * abs(math.sin(9 * s)), 0.050 * math.sin(6.5 * s) * (0.4 + 0.6 * s)))
    p = tied.lerp(loose, e)
    p.y += 0.045 * math.sin(pi * e)              # lifted over the edge of the folder, never through it
    return p


def ribbon_geo(u, side):
    n, w = 90, 0.0045
    pts = [ribbon_path(i / n, u) for i in range(n + 1)]
    g = Geo()
    for i, p in enumerate(pts):
        d = pts[min(n, i + 1)] - pts[max(0, i - 1)]
        across = V((-d.z, 0.0, d.x))
        across = across.normalized() * w if across.length > 1e-6 else V((0, 0, w))
        for k in (-1, 1):
            q = p + across * k
            g.v.append(V((side * q.x, q.y + 0.0006 * (side > 0), side * q.z)))
    for i in range(n):
        f = (2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)
        uv = [(0.0, i * 0.004), (2 * w, i * 0.004), (2 * w, (i + 1) * 0.004), (0.0, (i + 1) * 0.004)]
        g.face(f if side > 0 else f[::-1], "ribbon-red", uv if side > 0 else uv[::-1])
    return g


def docket(st, data, forms, locale):
    """Creased manila folder with brass eyelets and red cotton ribbon, a few folios inside."""
    m = at(DOCKET_AT[0], GLASS_TOP + 0.0004, DOCKET_AT[1], DOCKET_YAW)
    w, h = 0.250, 0.345
    back = Geo().add(rbox(w, 0.0016, h, 0.0006, 2, "manila").move(0, 0.0008, 0), rbox(0.004, 0.019, h, 0.0018, 2, "manila").move(-w / 2, 0.0095, 0))
    for i in range(7):                           # papers inside, none quite straight
        a, sx = 0.02 * (hash_float01(i, 800) - 0.5), 0.004 * (hash_float01(i, 801) - 0.5)
        back.add(rbox(0.216, 0.0016, 0.315, 0.0003, 1, "page-edge").rot("y", a).move(0.004 + sx, 0.0028 + 0.0021 * i, 0))
    st.add(PAPER, "Docket_Back", back.xf(m))
    st.docket_sheet = Sheet(st, "Docket_First_Folio", forms[0], data, locale, m @ at(0.004, 0.0172, 0, 0.008), 9)
    cover = Geo().add(rbox(w + 0.004, 0.0017, h + 0.002, 0.0007, 2, "manila").move(w / 2 + 0.002, 0.0, 0), rbox(0.0008, 0.0021, h, 0.0003, 1, "khaki-dark").move(0.020, 0.0, 0), rbox(0.0008, 0.0021, h, 0.0003, 1, "khaki-dark").move(0.0245, 0.0, 0))
    for z in (-0.030, 0.030):
        cover.add(lathe([(0.0030, 0.0), (0.0062, 0.0006), (0.0068, 0.0002), (0.0070, -0.0006)][::-1], 28, "brass", "y").move(w - 0.012, 0.0012, z), lathe([(0.0031, 0.0010), (0.0, 0.0010)][::-1], 24, "black-paint", "y").move(w - 0.012, 0.0002, z))
    flat = lambda text, em, style, ink, room=None: glyph_mesh(set_line(text, em, style, room, 0.5, 0.0, 4)[0], ink).rot("x", -pi / 2)
    up = 0.00095
    cover.add(flat(say(data["office"], locale), 0.0095, "serif", "ink:#33261A", w - 0.07).move(w / 2 + 0.010, up, -0.125), flat(say(forms[0]["title"], locale), 0.0130, "serif", "ink:#33261A", w - 0.06).move(w / 2 + 0.010, up, -0.098))
    if locale == "hi":
        cover.add(flat(forms[0]["title"].get("gu", ""), 0.0090, "bold", "ink:#33261A", w - 0.08).move(w / 2 + 0.010, up, -0.080))
    cover.add(flat("%s  %s" % (say(data["words"]["file"], locale), forms[0]["serial"]), 0.0080, "body", "ink:#5C1C1E", w - 0.09).rot("y", 0.05).move(w / 2 + 0.028, up, 0.092))
    for k in range(3):                           # a pencil note nobody can read any more
        cover.add(rbox(0.050 - 0.012 * k, 0.00005, 0.0005, 0.00001, 1, "ink:#8A7A60").rot("y", 0.10).move(0.062, up, 0.128 + 0.008 * k))
    st.copies(PAPER, "Docket_Cover", cover, [m])
    st.docket_at = m
    st.ribbons = []
    for side in (-1, 1):
        name = "Docket_Ribbon_%s" % ("L" if side > 0 else "R")
        ob = soft_mesh(st, PAPER, name, ribbon_geo(0.0, side), m)
        ob.modifiers.new("Solid", "SOLIDIFY").thickness = 0.0005
        st.ribbons.append((ob, side))


# --------------------------------------------------------------------------
# Light, cameras, time
# --------------------------------------------------------------------------
def lights(st):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Office_Evening")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value, bg.inputs["Strength"].default_value = (0.055, 0.080, 0.150, 1), 0.5
    K = lambda k: kelvin(k, 4300)
    lamp(st, "AREA_Window_Dusk", "AREA", (-2.35, 1.75, 0.10), 52.0, K(8200), (0.2, 0.8, 0.0), CAM, shape="RECTANGLE", size=1.2, size_y=1.15)
    st.tube = lamp(st, "AREA_Tubelight", "AREA", (-0.35, 2.46, -1.50), TUBE_WATTS, K(5600), (-0.1, 0.8, 0.3), CAM, shape="RECTANGLE", size=1.2, size_y=0.05)
    p = st.lamp_at @ V((0, 0.300, 0.055))
    lamp(st, "AREA_Bankers_Lamp", "AREA", p, 12.0, K(2650), p + V((-0.03, -1, 0.10)), CAM, shape="RECTANGLE", size=0.20, size_y=0.05, spread=math.radians(150))
    lamp(st, "AREA_Room_Fill", "AREA", (0.6, 2.7, 1.9), 30.0, K(3600), (0, 0.8, -0.4), CAM, shape="RECTANGLE", size=2.6, size_y=1.6).visible_glossy = False
    lamp(st, "SPOT_Desk_Raking", "SPOT", (0.95, 1.75, 0.95), 24.0, K(3100), (0.03, 0.77, 0.08), CAM, spot_size=0.55, spot_blend=0.8, shadow_soft_size=0.05)


def from_mark(p):
    hit = stamp_target()[0]
    return (p[0] + hit.x, p[1], p[2] + hit.z)


def view_points(name):
    p, t = VIEWS[name][:2]
    return (from_mark(p), from_mark(t)) if name.startswith("stamp") else (p, t)


def cameras(st):
    for name, (_p, _q, lens, _s, _t) in VIEWS.items():
        p, t = view_points(name)
        ob = st.link(CAM, bpy.data.objects.new("CAM_QA_" + name, bpy.data.cameras.new("CAM_QA_" + name)))
        H.aim(ob, p, t, lens)
    st.moving = [st.link(CAM, bpy.data.objects.new(n, bpy.data.cameras.new(n))) for n in ("CAM_Office_Portrait_9x16", "CAM_Office_Landscape_16x9")]
    for ob in st.cols[CAM].objects:
        if ob.type == "CAMERA":
            ob.data.clip_start, ob.data.clip_end = 0.005, 60
            ob.data.dof.use_dof = "macro" in ob.name or "stamp" in ob.name or "page" in ob.name
            if ob.data.dof.use_dof:
                p, t = view_points(ob.name[7:])
                ob.data.dof.focus_distance, ob.data.dof.aperture_fstop = (V(t) - V(p)).length, 5.6


def camera_path(t):
    """Hermite pass through every key; at rest at both ends."""
    ks = [(k[0], (*(from_mark(k[1]) if i < 2 else k[1]), *(from_mark(k[2]) if i < 2 else k[2]), k[3])) for i, k in enumerate(CAMERA_KEYS)]
    last, t = len(ks) - 1, min(ks[-1][0], max(0.0, t))
    i = max(0, min(last - 1, next((j - 1 for j in range(1, last + 1) if t <= ks[j][0]), last - 1)))

    def slope(n, c):
        if n in (0, last):
            return 0.0
        a, b = ((ks[n + j][1][c] - ks[n + j - 1][1][c]) / (ks[n + j][0] - ks[n + j - 1][0]) for j in (0, 1))
        return 0.0 if a * b <= 0 else 2 * a * b / (a + b)
    (ta, a), (tb, b) = ks[i], ks[i + 1]
    h, u = tb - ta, (t - ta) / (tb - ta)
    v = [(2 * u ** 3 - 3 * u * u + 1) * a[c] + (u ** 3 - 2 * u * u + u) * h * slope(i, c) + (3 * u * u - 2 * u ** 3) * b[c] + (u ** 3 - u * u) * h * slope(i + 1, c) for c in range(7)]
    return V(v[:3]), V(v[3:6]), v[6]


C4 = H.C4


def place(ob, m, frame=None):
    before = ob.rotation_euler.copy()
    ob.matrix_world = C4 @ m.to_4x4() @ C4.inverted()
    if frame is not None:
        ob.rotation_euler.make_compatible(before)        # a full turn goes on, it does not jump back
        for path in ("location", "rotation_euler", "scale"):
            ob.keyframe_insert(path, frame=frame)


def spin(axis, a):
    return Matrix.Rotation(a, 4, axis)


def pose(st, t, frame=None):
    """Put everything that moves where it is at time t; key it when `frame` is given."""
    p, yaw, tilt, squash = stamp_pose(t)
    s = Matrix.Diagonal((1 + 0.03 * squash, 1 - 0.10 * squash if squash else 1.0, 1 + 0.03 * squash, 1))
    place(st.objects["Stamp_Hero"], at(*p, yaw) @ spin("Z", tilt) @ s, frame)
    level = H.compute_tube_flicker(t, 2)          # the same tired tube as in the hospital corridor
    glow = st.lib("tube-office").node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
    st.tube.data.energy, glow.default_value = TUBE_WATTS * level, TUBE_GLOW * level
    if frame is not None:
        st.tube.data.keyframe_insert("energy", frame=frame)
        glow.keyframe_insert("default_value", frame=frame)
    hit, _yaw = stamp_target()
    mark = st.objects["Stamp_Impression_WetInk"]
    mark.hide_render = mark.hide_viewport = t < IMPACT
    if frame is not None:
        mark.keyframe_insert("hide_render", frame=frame)
    wet = st.lib("wet-ink").node_tree.nodes["Wet"].outputs[0]
    wet.default_value = wetness(t)
    if frame is not None:
        wet.keyframe_insert("default_value", frame=frame)
    busy = frame is None or frame == 0 or IMPACT * FPS - 1 <= frame <= (IMPACT + 1.75) * FPS      # no dust, no keys
    for i, (ob, puff) in enumerate(st.dust if busy else ()):
        d, alpha = dust_at(i, t)
        grow = 1.0 + (1.9 * smooth(0, 1.2, t - IMPACT) if puff else 0.0)
        place(ob, at(*(hit + (V((d.x * 0.75, d.y * 0.5 + 0.004, d.z * 0.75)) if puff else d))) @ Matrix.Scale(grow, 4), frame)
        ob.color = (1, 1, 1, alpha * (0.055 if puff else 0.9))
        ob.hide_render = alpha <= 0
        if frame is not None:
            ob.keyframe_insert("color", frame=frame)
            ob.keyframe_insert("hide_render", frame=frame)
    place(st.objects["Fountain_Pen"], pen_matrix(st.sheet, t), frame)
    done = st.lib("pen-ink").node_tree.nodes["Written"].outputs[0]
    done.default_value = written(t) if t > WRITE[0] else -1.0
    if frame is not None:
        done.keyframe_insert("default_value", frame=frame)
    for i, (ob, c, a) in enumerate(st.clips):     # the blow makes the loose clips hop
        u = (t - IMPACT - 0.012 * i) / 0.16
        place(ob, at(c.x, c.y + (0.0035 * (1 - 0.1 * i) * 4 * u * (1 - u) if 0 < u < 1 else 0.0), c.z, a + 0.12 * smooth(0, 1, u)), frame)
    for (ob, c), a in zip(st.hands, (math.tau * (10 + 9 / 60 + t / 3600) / 12, math.tau * (9 + t / 60) / 60, math.tau * (math.floor(t) + 24) / 60)):
        place(ob, Matrix.Translation(c) @ spin("Z", -a), frame)
    place(st.objects["Ceiling_Fan"], at(0.1, 2.52, -0.25, 2.3 * t), frame)
    head = Matrix.Translation(st.fan_at) @ spin("Y", 0.55 + 0.62 * math.sin(math.tau * t / SECONDS)) @ spin("X", -0.06)
    place(st.objects["Table_Fan_Head"], head, frame)
    place(st.objects["Table_Fan_Blades"], head @ spin("Z", -31.0 * t), frame)
    hinge = st.docket_at @ at(-0.125, 0.0212, 0) @ spin("Z", cover_angle(t)) @ at(0, 0, 0)
    place(st.objects["Docket_Cover"], hinge, frame)


def turn_progress(t):
    u = min(1.0, max(0.0, (t - CURL["start"]) / (CURL["end"] - CURL["start"])))
    return u * u * (3 - 2 * u)


def set_ribbons(st, u):
    for ob, side in st.ribbons:
        for v, q in zip(ob.data.vertices, ribbon_geo(u, side).v):
            v.co = bl(q)
        ob.data.update()


def bake_shape(ob, coords, times):
    """Shape keys for geometry that is a function of time; `coords(t)` gives stage positions."""
    ob.shape_key_add(name="start", from_mix=False)
    keys = []
    for t in times:
        k = ob.shape_key_add(name="t%.2f" % t, from_mix=False)
        for d, q in zip(k.data, coords(t)):
            d.co = bl(q)
        keys.append(k)
    for i, k in enumerate(keys):
        for j, t in enumerate(times):
            k.value = float(i == j)
            k.keyframe_insert("value", frame=round(t * FPS))
    for fc in ob.data.shape_keys.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"


def animate(st, args):
    scene = bpy.context.scene
    last = round(SECONDS * FPS)
    scene.render.fps, scene.frame_start, scene.frame_end = FPS, 0, last
    set_ribbons(st, 0.0)
    st.sheet.bend(0.0)
    for f in range(last + 1):
        t = f / FPS
        pose(st, t, f)
        for ob in st.moving:
            H.aim(ob, *camera_path(t))
            for path in ("location", "rotation_euler"):
                ob.keyframe_insert(path, frame=f)
            ob.data.keyframe_insert("lens", frame=f)
    for action in (st.tube.data.animation_data.action, st.lib("tube-office").node_tree.animation_data.action):
        for fc in action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"
    span = lambda a, b, n: [round(x * FPS) / FPS for x in linspace(a, b, n)]
    for ob, side in st.ribbons:
        bake_shape(ob, lambda t, s=side: ribbon_geo(untie(t), s).v, span(*UNTIE, 13) + span(*TIE, 13))
    st.sheet.key(span(CURL["start"], CURL["end"], 22), turn_progress)


def at_time(st, t):
    pose(st, t)
    set_ribbons(st, untie(t))
    st.sheet.bend(turn_progress(t))
    for ob in st.moving:
        H.aim(ob, *camera_path(t))
    bpy.context.view_layer.update()


# --------------------------------------------------------------------------
# Checks and entry point
# --------------------------------------------------------------------------
def check(st, data, source):
    rep = {"forms": [f["id"] for f in data["forms"]], "forms_from": source, "collections": {n: len(c.objects) for n, c in st.cols.items()}}
    if not all(rep["collections"].values()):
        raise AssertionError("Empty collection: %s" % rep["collections"])
    for locale in ("en", "hi"):                  # every folio must fit its sheet in both languages
        for f in data["forms"]:
            compose(f, data, locale)
    # stamp: never through the paper, lands on time, recoils, and the ink dries as asked
    path = [stamp_pose(f / 240)[0].y - (GLASS_TOP + 0.0009) for f in range(int(SECONDS * 240))]
    hit = path[int(IMPACT * 240)]
    after = [y for f, y in enumerate(path) if IMPACT + 0.12 < f / 240 < IMPACT + 0.67]
    if min(path) < -0.0006 or abs(hit) > 1e-4 or not 0.045 < max(after) < 0.09:
        raise AssertionError("Stamp path is off: low %.4f, impact %.4f, recoil %.4f" % (min(path), hit, max(after)))
    jumps = max(abs(b - a) for a, b in zip(path, path[1:]))
    if jumps > 0.013:
        raise AssertionError("The stamp jumps %.1f mm between two 240 Hz steps" % (1000 * jumps))
    if abs(ink_roughness(IMPACT) - WET) > 1e-9 or abs(ink_roughness(IMPACT + DRY_SECONDS) - DRY) > 1e-9:
        raise AssertionError("Ink roughness must run from %.2f to %.2f" % (WET, DRY))
    rep.update(impact_s=IMPACT, recoil_mm=round(1000 * max(after), 1), ink=[round(ink_roughness(IMPACT + k), 3) for k in range(5)])
    # the page never goes through the desk and keeps its area while it turns
    s, area = st.sheet, []
    for k in range(11):
        pts = {(i, j): V(curl_point(s.w * i / 30, s.h * j / 10, 0.0, k / 10, s.w)) for i in range(31) for j in range(11)}
        if min(q.z for q in pts.values()) < -1e-6:
            raise AssertionError("The turning page goes under the desk")
        area.append(sum((pts[(i + 1, j)] - pts[(i, j)]).cross(pts[(i, j + 1)] - pts[(i, j)]).length for i in range(30) for j in range(10)))
    rep["page_area_change"] = round(max(abs(a / area[0] - 1) for a in area), 4)
    if rep["page_area_change"] > 0.03:
        raise AssertionError("The page stretches by %.1f %%" % (100 * rep["page_area_change"]))
    # the nib stays on the line it draws, and pen and ribbon never go into the desk
    gaps = []
    for k in range(31):
        t = lerp(*WRITE, k / 30)
        pts = st.sheet.page.live
        q = pts[min(len(pts) - 1, round(written(t) * (len(pts) - 1)))]
        gaps.append((pen_matrix(st.sheet, t).to_translation() - sheet_matrix() @ V(st.sheet.at(*q, 0.0, 0.0))).length)
    rep["nib_gap_mm"] = round(1000 * max(gaps), 2)
    if max(gaps) > 0.0009:
        raise AssertionError("The nib leaves its line by %.2f mm" % rep["nib_gap_mm"])
    if any(written(k / 60) > written((k + 1) / 60) + 1e-9 for k in range(int(60 * SECONDS))):
        raise AssertionError("The signature must only grow")
    body = [v.co.copy() for v in st.objects["Fountain_Pen"].data.vertices]
    low = min((C4 @ pen_matrix(st.sheet, k / 20) @ C4.inverted() @ v).z for k in range(int(20 * SECONDS)) for v in body[::3])
    rib = min(v.y for k in range(21) for v in ribbon_geo(k / 20, 1).v)
    ends = [abs(untie(t) - w) for t, w in ((0, 0), (UNTIE[1], 1), (CLOSE[1], 1), (TIE[1], 0))]
    tip = (st.docket_at @ at(-0.125, 0.0212, 0) @ spin("Z", cover_angle(OPEN[1] + 0.9)) @ V((0.252, 0, 0))).y - GLASS_TOP
    rep.update(pen_low_mm=round(1000 * (low - GLASS_TOP), 2), ribbon_low_mm=round(1000 * rib, 2), cover_edge_mm=round(1000 * tip, 1))
    if low < GLASS_TOP - 0.0004 or rib < 0 or max(ends) > 1e-6 or not 0 < tip < 0.006 or cover_angle(CLOSE[1] + 0.5) > 1e-3:
        raise AssertionError("Pen, ribbon or cover is in the wrong place: %s, ends %s" % (rep, ends))
    # props rest on the glass
    ground = {n: round(1000 * (H.lowest(st.objects[n]) - GLASS_TOP), 2) for n in ("Register_Book", "Bankers_Lamp", "Stamp_Carousel", "Service_Bell", "Chai_Tumbler", "Stapler", "Kraft_Envelope_Torn", "Ink_Pad", "Docket_Back")}
    rep["above_glass_mm"] = ground
    if any(not -0.3 < v < 1.0 for v in ground.values()):
        raise AssertionError("Something floats or sinks: %s" % ground)
    rep["triangles"] = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    return rep


FORM: dict = {}


def build(args):
    data, source = load_forms(args.forms)
    by = {f["id"]: f for f in data["forms"]}
    if args.form not in by:
        args.form = data["forms"][0]["id"]
    FORM.clear()
    FORM.update(by[args.form])
    set_detail("hero")
    lib = OfficeMaterials(BuildOptions(dust=0.0, texture_res="1K", use_ambientcg=False), args.time or 0.0, FPS)
    lib.stamp_ink = INKS[FORM["stamp"]["ink"]]
    st = Set(lib, COLLECTIONS)
    others = [f for f in data["forms"] if f["id"] != args.form] or [by[args.form]]
    room(st)
    clock(st)
    almirah(st)
    desk(st)
    fans(st)
    st.sheet = Sheet(st, "Hero_Form", FORM, data, args.locale, sheet_matrix(), 3, live=True)
    under = others[0]
    st.below = Sheet(st, "Form_Below", under, data, args.locale, at(SHEET_AT[0] + 0.003, GLASS_TOP + 0.0002, SHEET_AT[1] + 0.002, SHEET_YAW - 0.012), 5)
    for ob, _f in st.below.objects:              # lies flat under the hero sheet
        for v in ob.data.vertices:
            v.co.z *= 0.12
    docket(st, data, [others[-1]] + others, args.locale)
    hero_stamp(st, data, args.locale)
    cabinet_props(st, data, args.locale)
    st.build()
    lights(st)
    cameras(st)
    at_time(st, args.time or 0.0)
    return st, data, source


def parse(argv):
    ap = argparse.ArgumentParser(description="Records office desk set (Cycles)")
    ap.add_argument("--views", default="", help="comma separated: %s, move_portrait, move_landscape" % ", ".join(VIEWS))
    ap.add_argument("--still", action="store_true", help="the main views: " + STILLS)
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--aspect", choices=("portrait", "landscape"), help="with --still: only views of this shape")
    ap.add_argument("--form", default="scholarship", help="id of the form under the stamp")
    ap.add_argument("--forms", default="", help="form JSON; default config/paper_forms.example.json")
    ap.add_argument("--time", type=float, help="seconds; default is each view's own moment")
    ap.add_argument("--size", help="WxH; default is a third of the delivery frame")
    ap.add_argument("--samples", type=int, default=32)
    ap.add_argument("--approved", action="store_true", help="needed above 64 samples")
    ap.add_argument("--exposure", type=float, default=0.0)
    ap.add_argument("--tag", default="")
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--animate", action="store_true")
    ap.add_argument("--save-blend", action="store_true")
    ap.add_argument("--check", action="store_true", help="assertions only")
    a = ap.parse_args(argv)
    if a.samples > 64 and not a.approved:
        ap.error("more than 64 samples needs --approved")
    a.views = [v for v in (a.views or (STILLS if a.still else "")).split(",") if v]
    unknown = set(a.views) - set(VIEWS) - {"move_portrait", "move_landscape"}
    if unknown:
        ap.error("unknown view %s" % sorted(unknown))
    if a.still and a.aspect:
        a.views = [v for v in a.views if (VIEWS[v][3][0] < VIEWS[v][3][1]) == (a.aspect == "portrait")]
    return a


def main():
    args = parse(script_args())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    st, data, source = build(args)
    print("[office] checks", json.dumps(check(st, data, source), ensure_ascii=False))
    if args.check:
        return
    scene, device, out = bpy.context.scene, pick_device() if args.gpu else "CPU", output_dir("qa", "office")
    for view in args.views:
        moving = view.startswith("move_")
        cam = {"move_portrait": "CAM_Office_Portrait_9x16", "move_landscape": "CAM_Office_Landscape_16x9"}.get(view, "CAM_QA_" + view)
        size = VIEWS[view][3] if not moving else (1080, 1920) if view.endswith("portrait") else (1920, 1080)
        at_time(st, args.time if args.time is not None else 0.0 if moving else VIEWS[view][4])
        w, h = (int(v) for v in args.size.split("x")) if args.size else (size[0] // 3, size[1] // 3)
        if (w > h) != (size[0] > size[1]):
            w, h = h, w
        configure(w, h, args.samples, device)
        scene.cycles.transparent_max_bounces = 24
        scene.view_settings.exposure = args.exposure
        scene.camera = bpy.data.objects[cam]
        scene.render.filepath = os.path.join(out, "office_%s%s.png" % (view, args.tag))
        bpy.ops.render.render(write_still=True)
        print("[office] wrote", scene.render.filepath)
    if args.animate:
        animate(st, args)
        scene.frame_set(0)
    if args.save_blend:
        path = os.path.join(output_dir("assets", "office"), "office_set_%s.blend" % args.locale)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        print("[office] saved", path)


if __name__ == "__main__":
    main()
