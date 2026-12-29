"""Hospital opening set for Blender 4.2+ Cycles, matching the Three.js stage metre for metre.

    blender -b --factory-startup -P blender_pipeline/hospital_set_build.py -- \
        [--views corridor,wing_door] [--locale hi] [--time 1.6] [--size 540x960] [--samples 48] [--save-blend] [--animate]
        [--time-of-day night|day] [--night-sky auto|generated|FILE]

Run with `--check` for the assertions only (sign, tube and strobe timing against the TypeScript, sign texts,
grounded props, closed doors). Night (22:00-02:00) is the default; its sky, wet ground, lit name board and lamps
live in `hospital_night.py`. `--still` is short for one draft of every main night view.

Coordinates below are written in the stage frame (+Y up, -Z into the building) and converted once, when a
mesh is made: Blender X = X, Y = -Z, Z = Y. Collections are HOSP_00 .. HOSP_07. Outputs go to MK_DRIVE_ROOT
(Google Drive on Colab), never into the repository. Meshes, text and the ambulance come from
`blender_pipeline/vehicles`; scans are optional and come from the cache `scripts/fetch_cc0_assets.py` fills.

The delivery doors are shut for the whole shot. Nothing in this file shows what is behind them.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "blender_pipeline"

import bpy  # type: ignore
from mathutils import Matrix  # type: ignore

from . import hospital_night as night
from . import people_standins as people
from . import stage_source
from .vehicles import ambientcg_cache, build_ambulance, script_args
from .vehicles import vehicle_parts as vp
from .vehicles.indic_text import text_contours
from .vehicles.qa_turntable_cycles import configure, pick_device
from .vehicles.vehicle_config import VEHICLES, BuildOptions, audit_text, cc0_dir, font_dir, lightbar_pulse, output_dir
from .vehicles.vehicle_geometry import (
    SPEC_TO_BL, Geo, Node, V, _mesh, bar, circle, curve, ellipsoid, extrude, fill, fillet_path, glyph_mesh, grid, helix,
    lathe, lerp, linspace, look, merge, pi, rbox, rect, round_poly, rrect, set_detail, smooth, spline_pts, sweep, thicken, tube,
)
from .vehicles.vehicle_materials import MaterialLibrary, srgb

# --------------------------------------------------------------------------
# Layout (metres, stage frame)
# --------------------------------------------------------------------------
F = 0.16                                        # finished floor, flush with the portico plinth
HALF, LOBBY = 2.20, 3.80                        # half widths of corridor and lobby
Z_GLASS, Z_LOBBY, Z_END = -3.10, -9.20, -27.80
Y_LOBBY, Y_HALL, Y_LOW = 3.50, 3.20, 2.95       # ceilings
Z_DROP = -21.0                                  # just behind fixture 3, so the step does not cut through it
FIXTURES = (-5.5, -10.5, -15.5, -20.5, -25.0)
POOL = (1.70, 1.60, 1.50, 1.45, 1.35)           # relative strength of the light pools, front to back
PILASTERS = (-11.0, -15.2, -19.4, -23.6)
# Everything that stands in the corridor uses the same numbers as src/lifeInMotion/stages/hospital/layout.ts.
WARDS = {-1: ((-13.3, "201"), (-22.5, "205")), 1: ((-12.6, "202"), (-17.8, "204"), (-22.5, "206"))}
DOOR_W, DOOR_H = 1.05, 2.12
BENCH_B, FATHER_AT = (-1.52, -10.8), (-1.45, -10.8)
BIN_AT, DRIPS, GURNEY_AT = (-3.45, -7.5), ((1.55, -11.6), (-1.45, -19.45)), (-1.62, -17.9, 0.04)
WING_W, WING_H, WING_Z = 1.92, 2.26, -27.90
AMBULANCE = (5.8, 5.8, -0.22)                   # x, z, yaw
SECONDS = 12.0

COLLECTIONS = ("HOSP_00_Cameras_Lights", "HOSP_01_Exterior_Site", "HOSP_02_Ambulance_Hero", "HOSP_03_Lobby_Reception",
               "HOSP_04_Corridor_Shell", "HOSP_05_Medical_Props", "HOSP_06_Characters_MPFB2", "HOSP_07_Atmosphere_Volume")
CAM, EXT, AMB, LOB, COR, MED, CHR, ATM = COLLECTIONS

SIGNS = {
    "en": {
        "fascia": stage_source.fascia_words()["en"],
        "wing": ("RESTRICTED WING · PLEASE WAIT",), "exit": ("EXIT",), "reception": ("RECEPTION · ENQUIRY",),
        "bay": ("AMBULANCE",), "ward": ("GENERAL WARD",),
    },
    "hi": {
        "fascia": stage_source.fascia_words()["hi"],
        "wing": ("प्रतिबंधित कक्ष · कृपया प्रतीक्षा करें",), "exit": ("निकास / બહાર",), "reception": ("स्वागत एवं पूछताछ",),
        "bay": ("एम्बुलेंस / એમ્બ્યુલન્સ",), "ward": ("सामान्य वार्ड",),
    },
}

# name: position, target, lens (mm on a 36 mm sensor along the long side), frame w x h, collection note
VIEWS = {
    "ext_portrait": ((-0.7, 1.62, 14.6), (0.95, 3.75, -3.0), 32, (1080, 1920)),
    "ext_wide": ((-2.6, 1.55, 18.5), (1.3, 3.5, 0.0), 30, (1920, 1080)),
    "ambulance_bay": ((1.8, 0.72, 10.6), (5.8, 1.1, 5.8), 40, (1920, 1080)),
    "lobby": ((-2.4, 1.55, -3.8), (2.2, 1.2, -7.2), 32, (1920, 1080)),
    "corridor": ((-0.15, 1.28, -9.8), (0.0, 1.45, -28.0), 40, (1080, 1920)),
    "corridor_wide": ((1.35, 1.42, -7.3), (-0.65, 1.02, -14.0), 28, (1920, 1080)),
    "father": ((0.75, 1.30, -9.35), (-1.45, 0.98, -10.85), 45, (1920, 1080)),
    "wing_door": ((0.0, 1.32, -23.4), (0.0, 1.35, -28.0), 50, (1080, 1920)),
    "props": ((0.6, 1.45, -14.6), (-1.35, 0.85, -18.4), 35, (1920, 1080)),
    "nurse": ((-0.5, 1.35, -11.6), (0.42, 1.0, -15.6), 50, (1080, 1920)),
    "fascia": ((-1.3, 3.0, 12.6), (0.1, 4.62, 4.6), 45, (1920, 1080)),
    "fascia_portrait": ((-1.6, 2.2, 10.4), (0.25, 4.7, 4.6), 40, (1080, 1920)),
    "sign_letter": ((-0.4, 3.9, 7.6), (0.95, 4.75, 4.7), 60, (1920, 1080)),
    "puddle": ((0.2, 0.42, 12.4), (1.6, 1.9, 2.0), 32, (1080, 1920)),
}
STILLS = "ext_portrait,fascia,puddle,corridor,wing_door"


# --------------------------------------------------------------------------
# Tube flicker: same numbers as src/lifeInMotion/stages/hospitalFlicker.ts
# --------------------------------------------------------------------------
M32 = 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    return (a * b) & M32


def hash_float01(index: int, salt: int = 0) -> float:
    x = (_imul(index + 1, 0x9E3779B1) ^ _imul(salt + 17, 0x85EBCA6B)) & M32
    x = _imul(x ^ (x >> 16), 0x7FEB352D)
    x = _imul(x ^ (x >> 15), 0x846CA68B)
    return ((x ^ (x >> 16)) & M32) / 4294967296


def compute_tube_flicker(time_sec: float, fixture: int, seed: int = 101) -> float:
    if fixture != 2:
        return 1.0
    cycle = (time_sec + hash_float01(fixture, seed) * 2.0) % 6.4
    if 2.15 < cycle < 2.23:
        return 0.28
    if 2.23 <= cycle < 2.29:
        return 0.86
    if 2.29 <= cycle < 2.36:
        return 0.34
    if 2.36 <= cycle < 2.43:
        return 0.72
    if 4.85 < cycle < 4.91:
        return 0.42
    if 4.91 <= cycle < 4.97:
        return 0.92
    if 4.97 <= cycle < 5.03:
        return 0.55
    return 0.97 + 0.03 * math.sin(time_sec * 19.0 + fixture * 3.1)


def flicker_dips(seconds: float = SECONDS):
    """[start, end] of every sag, to the millisecond. The hum alone never goes below 0.94."""
    out, start = [], None
    for ms in range(int(seconds * 1000) + 1):
        low = compute_tube_flicker(ms / 1000, 2) < 0.935
        if low and start is None:
            start = ms / 1000
        elif not low and start is not None:
            out.append((start, ms / 1000))
            start = None
    return out


DIPS = ((1.555, 1.835), (4.255, 4.435), (7.955, 8.235), (10.655, 10.835))


def assert_flicker() -> None:
    found = flicker_dips()
    ok = len(found) == len(DIPS) and all(abs(a - c) <= 0.0015 and abs(b - d) <= 0.0015 for (a, b), (c, d) in zip(found, DIPS))
    if not ok:
        raise AssertionError("Tube flicker is out of step with hospitalFlicker.ts: %s" % found)


def beacon(time_sec: float):
    """(red, blue) 0..1: the double bursts of computeLightbarPulse() in kinematics.ts."""
    p = lightbar_pulse(time_sec)
    return p["red"], p["blue"]


# --------------------------------------------------------------------------
# Set builder
# --------------------------------------------------------------------------
C4 = SPEC_TO_BL.to_4x4()


def bl(p):
    return SPEC_TO_BL @ V(p)


class Set:
    """Named geometry per collection, turned into Blender objects at the end."""

    def __init__(self, lib, collections=COLLECTIONS):
        self.lib, self.geo, self.home, self.objects = lib, {}, {}, {}
        self.cols = {}
        for name in collections:
            c = bpy.data.collections.new(name)
            bpy.context.scene.collection.children.link(c)
            self.cols[name] = c

    def add(self, col, name, *geos):
        self.home[name] = col
        self.geo.setdefault(name, Geo()).add(*geos)

    def copies(self, col, name, geo, matrices):
        """One mesh, many objects."""
        me = _mesh(name, self._node(name, geo), self.lib)
        for i, m in enumerate(matrices):
            n = name if len(matrices) == 1 else "%s_%02d" % (name, i + 1)
            ob = bpy.data.objects.new(n, me)
            ob.matrix_world = C4 @ m.to_4x4() @ C4.inverted()
            self.cols[col].objects.link(ob)
            self.objects[n] = ob

    @staticmethod
    def _node(name, geo):
        n = Node(name, None, (0, 0, 0), None)
        n.geo = geo
        return n

    def build(self):
        for name, g in self.geo.items():
            ob = bpy.data.objects.new(name, _mesh(name, self._node(name, g), self.lib))
            self.cols[self.home[name]].objects.link(ob)
            self.objects[name] = ob
        bpy.context.view_layer.update()

    def link(self, col, ob):
        self.cols[col].objects.link(ob)
        self.objects[ob.name] = ob
        return ob


def at(x, y, z, yaw=0.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Y")


def box(x0, x1, y0, y1, z0, z1, mat):
    """Sharp box for structure; props use the rounded one."""
    g = Geo()
    g.v = [V((x, y, z)) for x in sorted((x0, x1)) for y in sorted((y0, y1)) for z in sorted((z0, z1))]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        g.face(f, mat)
    return g.shade(30)


def plane(outer, holes, mat, place, flip=False):
    """Flat polygon with holes; place(u, v) puts it in the room."""
    g = fill(outer, holes, mat)
    g.v = [V(place(v.x, v.y)) for v in g.v]
    g.n = [None] * len(g.n)
    if flip:
        g._reverse()
    return g.shade(30)


def reveal(loop, place0, place1, mat, flip=False):
    """Sides of an opening between two parallel planes."""
    g, n = Geo(), len(loop)
    g.v = [V(place0(*p)) for p in loop] + [V(place1(*p)) for p in loop]
    for i in range(n):
        j = (i + 1) % n
        f = (i, i + n, j + n, j)
        g.face(f[::-1] if flip else f, mat)
    return g.shade(30)


def cut(a, b, gaps):
    """Parts of [a, b] left over after removing (centre, half width) gaps."""
    out, x = [], a
    for lo, hi in sorted((c - h, c + h) for c, h in gaps):
        if hi <= x or lo >= b:
            continue
        if lo > x:
            out.append((x, lo))
        x = max(x, hi)
    if x < b:
        out.append((x, b))
    return out


# -- text ------------------------------------------------------------------
def _runs(text):
    """Split into runs of one script; spaces and punctuation stay with the run before them."""
    out = []
    for ch in text:
        o = ord(ch)
        s = "devanagari" if 0x900 <= o < 0x980 else "gujarati" if 0xA80 <= o < 0xB00 else "latin"
        if out and (out[-1][0] == s or ch == " "):
            out[-1][1] += ch
        else:
            out.append([s, ch])
    return out


def line_of_text(text, size, mat, max_width=None):
    """One shaped line, centred, in the XY plane facing +Z. `size` is the em height in metres."""
    contours, pen = [], 0.0
    for script, part in _runs(audit_text(text)):
        cs, adv = text_contours(part.strip(" "), script, font_dir(), 4)
        lead = 0.26 * (len(part) - len(part.lstrip(" ")))
        contours += [[(x + pen + lead, y) for x, y in c] for c in cs]
        pen += lead + adv + 0.26 * (len(part) - len(part.rstrip(" ")))
    x0, x1 = min(p[0] for c in contours for p in c), max(p[0] for c in contours for p in c)
    k = min(size, max_width / (x1 - x0)) if max_width else size
    mid = (x0 + x1) / 2
    # 0.34 em is half of the usual letter height, so lines centre on their letters and not on their matras
    return glyph_mesh([[((x - mid) * k, (y - 0.34) * k) for x, y in c] for c in contours], mat)


def board(lines, w, h, back, ink, frame="steel-brushed", depth=0.03, sizes=(0.5,), gaps=(0.0,)):
    """Sign board facing +Z, back at z = 0. sizes and gaps are fractions of the height."""
    g = merge(rbox(w, h, depth, 0.004, 1, back).move(z=depth / 2))
    for sx in (-1, 1):
        g.add(rbox(0.012, h + 0.012, depth + 0.010, 0.003, 1, frame).move(sx * w / 2, 0, depth / 2))
        g.add(rbox(w + 0.012, 0.012, depth + 0.010, 0.003, 1, frame).move(0, sx * h / 2, depth / 2))
    for text, s, y in zip(lines, sizes, gaps):
        g.add(line_of_text(text, s * h, ink, w * 0.90).move(0, y * h, depth + 0.002))
    return g


# --------------------------------------------------------------------------
# Materials: world-space recipes on top of the vehicle library
# --------------------------------------------------------------------------
# key: sRGB, metallic, roughness, coat, recipe
MATS = {
    "floor-terrazzo": ("#C9CECB", 0.02, 0.22, 0.58, "terrazzo"),             # H1
    "dado-sage": ("#98ABA2", 0.0, 0.64, 0.0, "dado"),                        # H2
    "ceiling-tile": ("#D9DDD9", 0.0, 0.94, 0.0, "fissure"),                  # H3
    "steel-medical": ("#C8CECE", 0.96, 0.26, 0.0, "brushed"),                # H4
    "steel-perforated": ("#C8CECE", 0.96, 0.30, 0.0, "perforated"),
    "vinyl-mattress": ("#7B8E92", 0.0, 0.54, 0.12, "crease"),                # H5
    "wireglass": ("#E6D8BE", 0.0, 0.42, 0.0, "wireglass"),                   # H6
    "ecg-screen": ("#0E1718", 0.0, 0.12, 0.90, "plain"),                     # H8
    "steel-brushed": ("#AEB4B4", 0.92, 0.34, 0.0, "brushed"),
    "frame-painted": ("#7C8783", 0.0, 0.42, 0.10, "plain"),
    "frame-dark": ("#5A6060", 0.70, 0.40, 0.0, "brushed"),
    "tbar": ("#B2B8B6", 0.80, 0.38, 0.0, "plain"),
    "plaster-in": ("#D5DAD6", 0.0, 0.88, 0.0, "wall"),
    "plaster-out": ("#C9C6BA", 0.0, 0.90, 0.0, "facade"),
    "plaster-band": ("#8D9A94", 0.0, 0.88, 0.0, "facade"),
    "concrete": ("#A9A8A2", 0.0, 0.86, 0.0, "concrete"),
    "granite-dark": ("#3A3C3D", 0.0, 0.24, 0.45, "granite"),
    "skirting": ("#565B5A", 0.0, 0.40, 0.25, "granite"),
    "ash-laminate": ("#7D7165", 0.0, 0.60, 0.08, "wood"),
    "walnut": ("#6B4C35", 0.0, 0.50, 0.15, "wood"),
    "teak-weathered": ("#6E5D4E", 0.0, 0.52, 0.12, "wood"),
    "mullion": ("#2E3436", 0.85, 0.34, 0.0, "plain"),
    "glass-float": ("#E8EFEE", 0.0, 0.02, 0.0, "glass"),
    "glass-window": ("#33424A", 0.0, 0.05, 0.6, "plain"),
    "glass-frosted": ("#DDE6E4", 0.0, 0.38, 0.0, "glass"),
    "acrylic-clear": ("#EDF2F1", 0.0, 0.05, 0.0, "glass"),
    "saline": ("#E4EEEC", 0.0, 0.06, 0.0, "glass"),
    "gel": ("#9CC4BE", 0.0, 0.12, 0.0, "glass"),
    "cotton": ("#D4D8D5", 0.0, 0.94, 0.0, "crease"),
    "abs-white": ("#D9DCD8", 0.0, 0.40, 0.10, "plain"),
    "slate": ("#3A4448", 0.0, 0.46, 0.10, "plain"),
    "oxide-red": ("#8D2F2B", 0.0, 0.42, 0.30, "plain"),
    "powder-grey": ("#9BA19F", 0.10, 0.50, 0.10, "plain"),
    "cork": ("#8F7C63", 0.0, 0.92, 0.0, "granite"),
    "paper-a": ("#D8D4C6", 0.0, 0.92, 0.0, "ruled"),
    "paper-b": ("#C5D2CC", 0.0, 0.92, 0.0, "ruled"),
    "paper-c": ("#D6C8BC", 0.0, 0.92, 0.0, "ruled"),
    "acoustic-sage": ("#9DAAA2", 0.0, 0.90, 0.0, "plain"),
    "emblem-teal": ("#1F4E4A", 0.0, 0.50, 0.10, "plain"),
    "sign-ivory": ("#DAD8CC", 0.0, 0.60, 0.0, "plain"),
    "sign-ink": ("#1E3A3A", 0.0, 0.55, 0.0, "plain"),
    "sign-ink-red": ("#7E2B28", 0.0, 0.55, 0.0, "plain"),
    "stencil": ("#C2B26A", 0.0, 0.86, 0.0, "worn"),
    "stencil-white": ("#C9C8BF", 0.0, 0.86, 0.0, "worn"),
    "tactile": ("#C2952C", 0.0, 0.76, 0.0, "blister"),
    "kerb-paint": ("#C99A22", 0.0, 0.80, 0.0, "kerb"),
    "asphalt-wet": ("#3A3B3C", 0.0, 0.62, 0.0, "asphalt"),
    "ceramic-planter": ("#A49C8C", 0.0, 0.72, 0.0, "concrete"),
    "leaf-snake": ("#4E6B45", 0.0, 0.46, 0.15, "snakeleaf"),
    "leaf-neem": ("#4B6433", 0.0, 0.58, 0.0, "leaf"),
    "bark": ("#5A4C40", 0.0, 0.94, 0.0, "bark"),
    "soil": ("#3E3228", 0.0, 0.96, 0.0, "granite"),
    "guide-line": ("#7F9994", 0.0, 0.40, 0.30, "worn"),
    "skin": ("#7D5D4A", 0.0, 0.52, 0.0, "skin"),
    "eye-white": ("#D8D2C8", 0.0, 0.15, 0.6, "plain"),
    "hair-black": ("#120E0C", 0.0, 0.42, 0.0, "hair"),
    "shirt": ("#8E9AA6", 0.0, 0.88, 0.0, "cloth"),
    "trousers": ("#3B3A38", 0.0, 0.90, 0.0, "cloth"),
    "scrub": ("#7FA39C", 0.0, 0.88, 0.0, "cloth"),
    "scrub-white": ("#D3D8D4", 0.0, 0.88, 0.0, "cloth"),
    "shoe": ("#26221F", 0.0, 0.52, 0.1, "plain"),
    "shoe-white": ("#C9CAC5", 0.0, 0.52, 0.1, "plain"),
}
# key: colour, emission strength
GLOW = {
    "phosphor": ("#4EC8B4", 0.45), "exit-card": ("#1E5C42", 0.55), "monitor-card": ("#8FA9A6", 0.28),
    "window-lit": ("#E8C48E", 0.55), "downlight": ("#FFE6C4", 6.0), "led-amber": ("#E0A040", 1.5), "bleed": ("#F2DFBE", 5.0),
}
# scans used when the cache has them: material -> manifest slot, metres per tile
SCANS = {"asphalt-wet": ("wet_asphalt", 3.2), "concrete": ("concrete", 2.4), "plaster-out": ("plaster", 3.0),
         "teak-weathered": ("teak", 1.6), "floor-terrazzo": ("terrazzo", 1.2)}


def scan_maps(slot, res):
    """Maps of a manifest slot from the shared cache, or None."""
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "config", "cc0_assets_manifest.json")
    try:
        with open(path, encoding="utf-8") as fh:
            ids = [a["assetId"] for a in json.load(fh)["assets"] if a["slot"] == slot]
    except (OSError, ValueError, KeyError):
        return None
    for asset in ids:
        for r in [res] + [x for x in ("4K", "2K", "1K") if x != res]:
            for fmt in ("PNG", "JPG"):
                m = ambientcg_cache.maps_in(os.path.join(cc0_dir(), "%s_%s-%s" % (asset, r, fmt)))
                if "color" in m:
                    return m
    return None


class Nodes:
    """Small wrapper so recipes read as formulas."""

    def __init__(self, nt):
        self.nt = nt

    def new(self, kind, **props):
        n = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, value, socket):
        if hasattr(value, "links") or hasattr(value, "is_linked"):
            self.nt.links.new(value, socket)
        elif value is not None:
            socket.default_value = value

    def op(self, op, *args, clamp=False):
        n = self.new("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, a in enumerate(args):
            self.put(a, n.inputs[i])
        return n.outputs[0]

    def ramp(self, x, a, b, lo=0.0, hi=1.0):
        n = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for s, v in zip(("Value", "From Min", "From Max", "To Min", "To Max"), (x, a, b, lo, hi)):
            self.put(v, n.inputs[s])
        return n.outputs["Result"]

    def mix(self, f, a, b):
        n = self.new("ShaderNodeMix", data_type="RGBA")
        for v, i in ((f, 0), (a, 6), (b, 7)):
            self.put(v, n.inputs[i])
        return n.outputs[2]

    def pos(self, scale=(1, 1, 1)):
        """World position in metres, Blender axes (x across, y into the building, z up)."""
        m = self.new("ShaderNodeVectorMath", operation="MULTIPLY")
        self.put(self.new("ShaderNodeNewGeometry").outputs["Position"], m.inputs[0])
        m.inputs[1].default_value = scale
        return m.outputs[0]

    def xyz(self, v):
        n = self.new("ShaderNodeSeparateXYZ")
        self.put(v, n.inputs[0])
        return n.outputs

    def noise(self, v, scale, detail=3.0):
        n = self.new("ShaderNodeTexNoise")
        self.put(v, n.inputs["Vector"])
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        return n.outputs["Fac"]

    def cells(self, v, scale):
        n = self.new("ShaderNodeTexVoronoi")
        self.put(v, n.inputs["Vector"])
        n.inputs["Scale"].default_value = scale
        c = self.new("ShaderNodeSeparateColor")
        self.put(n.outputs["Color"], c.inputs[0])
        return n.outputs["Distance"], c.outputs

    def bump(self, height, distance, strength=1.0, normal=None):
        n = self.new("ShaderNodeBump")
        n.inputs["Distance"].default_value, n.inputs["Strength"].default_value = distance, strength
        self.put(height, n.inputs["Height"])
        self.put(normal, n.inputs["Normal"])
        return n.outputs["Normal"]

    def seam(self, x, pitch, width):
        """1 on a joint of `width` metres every `pitch` metres."""
        fr = self.op("ABSOLUTE", self.op("SUBTRACT", self.op("FRACT", self.op("ADD", self.op("DIVIDE", x, pitch), 0.5)), 0.5))
        return self.ramp(fr, width / pitch * 0.5, width / pitch * 0.9, 1.0, 0.0)


def shade(c, k):
    return tuple(min(1.0, x * k) for x in c[:3]) + (1.0,)


class HospitalMaterials(MaterialLibrary):
    """Vehicle materials plus the hospital recipes. Tube glass is one material per fixture, so one can sag."""

    def __init__(self, opts, time, fps=30, is_night=True):
        super().__init__(opts)
        self.time, self.fps, self.night = time, fps, is_night
        self.sign_power, self.tired_at = 1.0 if is_night else 0.55, (0.0, night.SY)

    def _make(self, key):
        if key.startswith("tube-"):
            return self._tube(int(key[5:]))
        if key in GLOW:
            return self._glow(key)
        if key in night.MATS:
            return night.material(self, key, sys.modules[__name__])
        if key not in MATS:
            return super()._make(key)
        hexc, metal, rough, coat, recipe = MATS[key]
        mat = bpy.data.materials.new("hosp-" + key)
        mat.use_nodes = True
        base = srgb(hexc)
        mat.diffuse_color = base
        b = mat.node_tree.nodes["Principled BSDF"]
        s = b.inputs
        s["Base Color"].default_value, s["Metallic"].default_value, s["Roughness"].default_value = base, metal, rough
        s["Coat Weight"].default_value, s["Coat Roughness"].default_value = coat, 0.16
        s["IOR"].default_value = 1.52 if recipe in ("terrazzo", "dado", "glass", "wireglass") else 1.50
        n = Nodes(mat.node_tree)
        if recipe != "plain":
            getattr(self, "_r_" + recipe)(n, b, base, rough)
        if key in SCANS and self.o.use_ambientcg:
            slot, tile = SCANS[key]
            maps = scan_maps(slot, self.o.texture_res)
            if maps:
                self._scan(n, b, maps, tile)
                self.textures_used[key] = os.path.basename(os.path.dirname(maps["color"]))
        return mat

    # -- emitters
    def _glow(self, key):
        hexc, power = GLOW[key]
        mat = bpy.data.materials.new("hosp-" + key)
        mat.use_nodes = True
        b = mat.node_tree.nodes["Principled BSDF"].inputs
        b["Base Color"].default_value = shade(srgb(hexc), 0.35)
        if self.night and key == "window-lit":
            power = 1.15
        b["Emission Color"].default_value, b["Emission Strength"].default_value = srgb(hexc), power
        return mat

    def _tube(self, i):
        mat = bpy.data.materials.new("hosp-tube-%d" % i)
        mat.use_nodes = True
        n, b = Nodes(mat.node_tree), mat.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (0.8, 0.8, 0.78, 1)
        b.inputs["Emission Color"].default_value = srgb("#F0C890" if self.night and i == 0 else "#E8F0ED")    # the lobby is warm at night
        level = n.new("ShaderNodeValue", name="Level")
        level.outputs[0].default_value = compute_tube_flicker(self.time, i)
        power = n.op("MULTIPLY", level.outputs[0], 7.5 * POOL[i])
        if i == 2:                               # the tired tube has greyed ends
            x = n.op("ABSOLUTE", n.xyz(n.pos())[0])
            power = n.op("MULTIPLY", power, n.ramp(x, 0.555, 0.47, 0.12, 1.0))
        n.put(power, b.inputs["Emission Strength"])
        return mat

    # -- recipes
    def _scan(self, n, b, maps, tile):
        """Multiply the recipe's colour by the scan's own variation and stack its normal on top."""
        vec = n.pos((1 / tile,) * 3)

        def tex(role, space):
            t = n.new("ShaderNodeTexImage", projection="BOX", projection_blend=0.2)
            t.image = bpy.data.images.load(maps[role], check_existing=True)
            t.image.colorspace_settings.name = space
            n.put(vec, t.inputs["Vector"])
            return t
        c = tex("color", "sRGB")
        small = c.image.copy()
        small.scale(8, 8)
        px = list(small.pixels)
        bpy.data.images.remove(small)
        mean = [max(0.02, sum(px[i::4]) / 64) for i in range(3)]
        norm = n.new("ShaderNodeVectorMath", operation="DIVIDE")
        n.put(c.outputs["Color"], norm.inputs[0])
        norm.inputs[1].default_value = mean
        mul = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
        n.put(norm.outputs[0], mul.inputs[0])
        old = b.inputs["Base Color"]
        if old.is_linked:
            n.put(old.links[0].from_socket, mul.inputs[1])
        else:
            mul.inputs[1].default_value = old.default_value[:3]
        n.put(mul.outputs[0], old)
        if "displacement" in maps:               # height works with box projection; a tangent normal map does not
            nrm = b.inputs["Normal"]
            under = nrm.links[0].from_socket if nrm.is_linked else None
            n.put(n.bump(tex("displacement", "Non-Color").outputs["Color"], 0.006, 0.5, under), nrm)

    def _r_glass(self, n, b, base, rough):
        """Glass that lets shadow rays through, so rooms behind it stay lit."""
        b.inputs["Transmission Weight"].default_value = 0.96
        out = next(x for x in n.nt.nodes if x.type == "OUTPUT_MATERIAL")
        clear, mix = n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeMixShader")
        clear.inputs["Color"].default_value = shade(base, 0.92)
        n.put(n.new("ShaderNodeLightPath").outputs["Is Shadow Ray"], mix.inputs[0])
        n.put(b.outputs[0], mix.inputs[1])
        n.put(clear.outputs[0], mix.inputs[2])
        n.put(mix.outputs[0], out.inputs["Surface"])
        if rough < 0.1:                          # film of dust in the lowest 12 cm of the pane
            z = n.xyz(n.pos())[2]
            n.put(n.ramp(z, F + 0.14, F + 0.02, rough, 0.28), b.inputs["Roughness"])

    def _r_wireglass(self, n, b, base, rough):
        x, _y, z = n.xyz(n.pos())
        d1, d2 = n.op("ADD", x, z), n.op("SUBTRACT", x, z)
        wire = n.op("MAXIMUM", n.seam(d1, 0.030, 0.0022), n.seam(d2, 0.030, 0.0022))
        cloud = n.ramp(n.noise(n.pos(), 5.0, 2.0), 0.3, 0.75, 0.55, 1.0)
        n.put(n.mix(wire, base, srgb("#4A4338")), b.inputs["Base Color"])
        b.inputs["Transmission Weight"].default_value = 0.55
        b.inputs["Emission Color"].default_value = srgb("#F0D9B2")
        n.put(n.op("MULTIPLY", cloud, n.op("SUBTRACT", 1.05, wire)), b.inputs["Emission Strength"])
        n.put(n.bump(wire, 0.0008), b.inputs["Normal"])

    def _r_terrazzo(self, n, b, base, rough):
        p = n.pos()
        x, y, z = n.xyz(p)
        y = n.op("SUBTRACT", y, 9.2)             # joints line up with the corridor threshold
        grout = n.op("MAXIMUM", n.seam(x, 0.60, 0.0030), n.seam(y, 0.60, 0.0030))
        d, c = n.cells(p, 95.0)
        big, cb = n.cells(p, 42.0)
        col = n.mix(n.ramp(n.noise(p, 14.0), 0.3, 0.7), shade(base, 0.90), shade(base, 1.06))
        chip = lambda ch, a, rad, dist: n.op("MULTIPLY", n.op("GREATER_THAN", ch, a), n.ramp(dist, rad, rad * 0.72))
        col = n.mix(chip(c[0], 0.72, 0.42, d), col, srgb("#4A4E50"))
        col = n.mix(chip(c[1], 0.78, 0.45, d), col, srgb("#8E9C92"))
        col = n.mix(chip(cb[0], 0.84, 0.40, big), col, srgb("#A98F6A"))
        col = n.mix(chip(cb[1], 0.86, 0.40, big), col, srgb("#DDE0DC"))
        n.put(n.mix(grout, col, srgb("#7E8482")), b.inputs["Base Color"])
        scuff = n.op("MULTIPLY", n.ramp(n.op("ABSOLUTE", x), 1.05, 0.55), n.ramp(n.noise(n.pos((1.6, 0.45, 1)), 1.5, 3.0), 0.35, 0.70))
        glaze = n.ramp(n.noise(p, 2.4), 0.25, 0.75, 0.08, 0.15)       # 0.08 fresh glaze .. 0.22 where people walk
        r = n.op("ADD", glaze, n.op("MULTIPLY", scuff, 0.07))
        n.put(n.op("MAXIMUM", r, n.op("MULTIPLY", grout, 0.86)), b.inputs["Roughness"])
        n.put(n.ramp(scuff, 0.0, 1.0, 0.58, 0.46), b.inputs["Coat Weight"])
        # each tile was laid a hair out of level, so tube reflections break at the joints
        tile = n.new("ShaderNodeCombineXYZ")
        for i, a in enumerate((x, y)):
            n.put(n.op("FLOOR", n.op("ADD", n.op("DIVIDE", a, 0.60), 0.5)), tile.inputs[i])
        rnd = n.new("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
        n.put(tile.outputs[0], rnd.inputs["Vector"])
        lean = n.new("ShaderNodeVectorMath", operation="MULTIPLY_ADD")
        n.put(rnd.outputs["Color"], lean.inputs[0])
        lean.inputs[1].default_value, lean.inputs[2].default_value = (0.009, 0.009, 0.0), (-0.0045, -0.0045, 1.0)
        unit = n.new("ShaderNodeVectorMath", operation="NORMALIZE")
        n.put(lean.outputs[0], unit.inputs[0])
        nor = n.bump(n.op("SUBTRACT", 1.0, grout), 0.0008, 1.0, unit.outputs[0])
        n.put(nor, b.inputs["Normal"])
        n.put(nor, b.inputs["Coat Normal"])

    def _r_dado(self, n, b, base, rough):
        p = n.pos()
        _x, y, z = n.xyz(p)
        seam = n.seam(y, 1.20, 0.004)
        streak = n.ramp(n.noise(n.pos((1, 1.2, 60)), 3.0, 4.0), 0.60, 0.72)
        scuff = n.op("MULTIPLY", streak, n.op("MULTIPLY", n.ramp(z, 0.30, 0.45), n.ramp(z, 0.78, 0.62)))
        col = n.mix(n.ramp(n.noise(p, 1.3), 0.3, 0.7), shade(base, 0.93), shade(base, 1.04))
        col = n.mix(n.op("MULTIPLY", scuff, 0.45), col, srgb("#59605C"))
        n.put(n.mix(seam, col, shade(base, 0.45)), b.inputs["Base Color"])
        n.put(n.ramp(n.noise(p, 6.0), 0.3, 0.7, 0.54, 0.72), b.inputs["Roughness"])
        n.put(n.bump(n.op("SUBTRACT", n.op("MULTIPLY", n.noise(p, 420.0, 1.0), 0.12), seam), 0.0012), b.inputs["Normal"])

    def _r_fissure(self, n, b, base, rough):
        p = n.pos()
        d, c = n.cells(n.pos((1, 2.2, 1)), 85.0)
        pit = n.op("MULTIPLY", n.op("GREATER_THAN", c[0], 0.55), n.ramp(d, 0.38, 0.15))
        n.put(n.mix(n.op("MULTIPLY", pit, 0.55), base, shade(base, 0.45)), b.inputs["Base Color"])
        n.put(n.bump(n.op("ADD", n.op("MULTIPLY", pit, -1.0), n.op("MULTIPLY", n.noise(p, 300.0), 0.4)), 0.0015), b.inputs["Normal"])

    def _r_wall(self, n, b, base, rough):
        p = n.pos()
        z = n.xyz(p)[2]
        grime = n.op("MULTIPLY", n.noise(p, 1.6, 5.0), n.op("MAXIMUM", n.ramp(z, 2.55, 3.45), n.op("MULTIPLY", n.ramp(z, 1.75, 1.38), 0.55)))
        n.put(n.mix(n.op("MULTIPLY", grime, 0.55), base, shade(base, 0.52)), b.inputs["Base Color"])
        n.put(n.bump(n.op("ADD", n.noise(n.pos((1, 1, 2.4)), 3.2, 4.0), n.op("MULTIPLY", n.noise(p, 160.0), 0.05)), 0.0045, 0.6), b.inputs["Normal"])

    def _r_facade(self, n, b, base, rough):
        p = n.pos()
        streak = n.ramp(n.noise(n.pos((3.2, 3.2, 0.22)), 1.6, 5.0), 0.45, 0.72)
        damp = n.op("MULTIPLY", n.ramp(n.xyz(p)[2], 1.0, 0.0), n.noise(p, 2.5, 5.0))
        col = n.mix(n.ramp(n.noise(p, 0.5), 0.3, 0.7), shade(base, 0.90), shade(base, 1.05))
        col = n.mix(n.op("MULTIPLY", streak, 0.45), col, shade(base, 0.50))
        n.put(n.mix(damp, col, shade(base, 0.38)), b.inputs["Base Color"])
        n.put(n.bump(n.noise(p, 26.0, 6.0), 0.006, 0.5), b.inputs["Normal"])

    def _r_concrete(self, n, b, base, rough):
        p = n.pos()
        n.put(n.mix(n.ramp(n.noise(p, 1.7, 6.0), 0.30, 0.72), shade(base, 0.72), shade(base, 1.08)), b.inputs["Base Color"])
        d, _c = n.cells(p, 26.0)
        n.put(n.bump(n.op("ADD", n.noise(p, 60.0, 5.0), n.ramp(d, 0.10, 0.02, 0.0, -1.0)), 0.0020, 0.6), b.inputs["Normal"])
        # rain has blown a little way in under the canopy edge
        y = n.xyz(p)[1]
        n.put(n.op("SUBTRACT", rough, n.op("MULTIPLY", n.ramp(y, -1.2, -3.4), n.ramp(n.noise(p, 1.1), 0.42, 0.60, 0.0, 0.55))), b.inputs["Roughness"])

    def _r_granite(self, n, b, base, rough):
        d, c = n.cells(n.pos(), 210.0)
        n.put(n.mix(n.ramp(c[0], 0.0, 1.0), shade(base, 0.55), shade(base, 1.9)), b.inputs["Base Color"])

    def _r_wood(self, n, b, base, rough):
        along = n.pos((9, 9, 0.55))              # grain runs up the leaf
        g = n.noise(along, 3.2, 7.0)
        rings = n.op("FRACT", n.op("MULTIPLY", g, 7.0))
        col = n.mix(n.ramp(g, 0.30, 0.70), shade(base, 0.62), shade(base, 1.22))
        n.put(n.mix(n.op("MULTIPLY", n.ramp(rings, 0.75, 1.0), 0.35), col, shade(base, 0.45)), b.inputs["Base Color"])
        n.put(n.ramp(g, 0.3, 0.7, rough + 0.08, rough - 0.06), b.inputs["Roughness"])
        n.put(n.bump(n.noise(n.pos((120, 120, 3)), 1.0, 3.0), 0.0005, 0.5), b.inputs["Normal"])

    def _r_brushed(self, n, b, base, rough):
        g = n.noise(n.pos((420, 420, 5)), 1.0, 2.0)
        n.put(n.op("ADD", n.ramp(g, 0.3, 0.7, rough - 0.07, rough + 0.09), n.ramp(n.noise(n.pos(), 9.0), 0.45, 0.8, 0.0, 0.10)), b.inputs["Roughness"])
        n.put(n.bump(g, 0.0002, 0.4), b.inputs["Normal"])
        b.inputs["Anisotropic"].default_value = 0.62

    def _r_perforated(self, n, b, base, rough):
        self._r_brushed(n, b, base, rough)
        uv = n.new("ShaderNodeUVMap", uv_map="UVMap").outputs[0]
        u, v, _w = n.xyz(uv)
        q = [n.op("SUBTRACT", n.op("FRACT", n.op("DIVIDE", a, 0.018)), 0.5) for a in (u, v)]
        r = n.op("SQRT", n.op("ADD", n.op("MULTIPLY", q[0], q[0]), n.op("MULTIPLY", q[1], q[1])))
        n.put(n.ramp(r, 0.23, 0.26), b.inputs["Alpha"])

    def _r_crease(self, n, b, base, rough):
        p = n.pos((1.0, 1.0, 0.4))
        n.put(n.mix(n.ramp(n.noise(p, 3.0), 0.3, 0.7), shade(base, 0.88), shade(base, 1.05)), b.inputs["Base Color"])
        n.put(n.bump(n.noise(p, 9.0, 4.0), 0.010, 0.55), b.inputs["Normal"])

    def _r_ruled(self, n, b, base, rough):
        """Blurred grey bars instead of writing: nothing on the notices can be read."""
        _x, y, z = n.xyz(n.pos())
        gap = n.op("GREATER_THAN", n.noise(n.pos((1, 26, 60)), 1.0, 0.0), 0.44)
        n.put(n.mix(n.op("MULTIPLY", n.op("MULTIPLY", n.seam(z, 0.017, 0.006), gap), 0.55), base, srgb("#5F6664")), b.inputs["Base Color"])

    def _r_worn(self, n, b, base, rough):
        n.put(n.ramp(n.noise(n.pos(), 34.0, 6.0), 0.40, 0.52), b.inputs["Alpha"])

    def _r_blister(self, n, b, base, rough):
        x, y, _z = n.xyz(n.pos())
        q = [n.op("SUBTRACT", n.op("FRACT", n.op("DIVIDE", a, 0.060)), 0.5) for a in (x, y)]
        r = n.op("SQRT", n.op("ADD", n.op("MULTIPLY", q[0], q[0]), n.op("MULTIPLY", q[1], q[1])))
        n.put(n.bump(n.ramp(r, 0.40, 0.24), 0.005), b.inputs["Normal"])
        n.put(n.mix(n.ramp(n.noise(n.pos(), 5.0, 6.0), 0.45, 0.75), base, shade(base, 0.45)), b.inputs["Base Color"])

    def _r_kerb(self, n, b, base, rough):
        p = n.pos()
        x, _y, _z = n.xyz(p)
        band = n.op("LESS_THAN", n.op("FRACT", n.op("DIVIDE", x, 1.10)), 0.5)
        chip = n.ramp(n.noise(p, 11.0, 8.0), 0.56, 0.60)
        n.put(n.mix(chip, n.mix(band, srgb("#232323"), base), srgb("#8E8C86")), b.inputs["Base Color"])
        n.put(n.bump(n.op("SUBTRACT", 1.0, chip), 0.002), b.inputs["Normal"])

    def _r_asphalt(self, n, b, base, rough):
        night.wet_asphalt(n, b, base, sys.modules[__name__], self.time, self.night)

    def _r_leaf(self, n, b, base, rough):
        n.put(n.mix(n.noise(n.pos(), 4.0), shade(base, 0.55), shade(base, 1.5)), b.inputs["Base Color"])
        b.inputs["Transmission Weight"].default_value = 0.12

    def _r_snakeleaf(self, n, b, base, rough):
        z = n.noise(n.pos((3, 3, 26)), 2.2, 2.0)
        n.put(n.mix(n.ramp(z, 0.42, 0.58), shade(base, 0.45), shade(base, 1.35)), b.inputs["Base Color"])

    def _r_bark(self, n, b, base, rough):
        g = n.noise(n.pos((9, 9, 1.6)), 3.0, 7.0)
        n.put(n.mix(n.ramp(g, 0.35, 0.65), shade(base, 0.45), shade(base, 1.25)), b.inputs["Base Color"])
        n.put(n.bump(g, 0.03), b.inputs["Normal"])

    def _r_skin(self, n, b, base, rough):
        p = n.new("ShaderNodeTexCoord").outputs["Object"]
        b.inputs["Subsurface Weight"].default_value = 0.10
        b.inputs["Subsurface Radius"].default_value = (1.0, 0.35, 0.2)
        b.inputs["Subsurface Scale"].default_value = 0.006
        n.put(n.mix(n.ramp(n.noise(p, 28.0), 0.3, 0.7), shade(base, 0.88), shade(base, 1.08)), b.inputs["Base Color"])
        n.put(n.bump(n.noise(p, 900.0, 1.0), 0.0004, 0.5), b.inputs["Normal"])

    def _r_hair(self, n, b, base, rough):
        p = n.new("ShaderNodeTexCoord").outputs["Object"]
        m = n.new("ShaderNodeMapping")
        m.inputs["Scale"].default_value = (420, 60, 60)
        n.put(p, m.inputs["Vector"])
        g = n.noise(m.outputs[0], 1.0, 3.0)
        n.put(n.bump(g, 0.003), b.inputs["Normal"])
        n.put(n.mix(g, shade(base, 0.6), shade(base, 2.2)), b.inputs["Base Color"])

    def _r_cloth(self, n, b, base, rough):
        p = n.new("ShaderNodeTexCoord").outputs["Object"]
        fold = n.noise(p, 7.0, 3.0)
        n.put(n.mix(n.ramp(fold, 0.3, 0.7), shade(base, 0.85), shade(base, 1.05)), b.inputs["Base Color"])
        n.put(n.bump(fold, 0.018, 0.7, n.bump(n.noise(p, 700.0, 1.0), 0.0006, 0.6)), b.inputs["Normal"])
        b.inputs["Sheen Weight"].default_value = 0.15


# --------------------------------------------------------------------------
# HOSP_01 exterior
# --------------------------------------------------------------------------
def rod(a, b, r=0.02, mat="steel-medical", segs=14):
    return bar(a, b, r, segs, mat)


def exterior(st, signs, rng, locale):
    g = plane(rect(-22, -25, 22, 3.0), [rect(-5.30, -2.30, 5.30, 3.0)], "asphalt-wet", lambda x, z: (x, 0.0, -z))
    st.add(EXT, "Forecourt_Asphalt_Wet", g)
    st.add(EXT, "Forecourt_Asphalt_Wet", box(-40, 40, -0.05, -0.01, -30, 60, "asphalt-wet"))
    # plinth, kerb, drain
    st.add(EXT, "Portico_Plinth", box(-5.30, 5.30, 0.0, F, Z_GLASS + 0.04, 2.18, "concrete"))
    kerb = [(-0.06, 0), (0.06, 0), (0.06, F - 0.03), (0.035, F + 0.002), (-0.06, F + 0.002)]
    for a, b in ((-5.30, -4.28), (-1.72, 5.30)):
        st.add(EXT, "Kerb_YB", sweep([(a, 0, 2.24), (b, 0, 2.24)], [(y, x) for x, y in kerb][::-1], "kerb-paint", up=(0, 1, 0)))
    st.add(EXT, "Drain_Channel", box(-7, 7, 0.001, 0.004, 4.86, 5.10, "frame-dark"),
           *[box(-7 + i * 0.10, -7 + i * 0.10 + 0.045, 0.004, 0.009, 4.87, 5.09, "gap") for i in range(140)])
    # stretcher ramp, 1:12, with two rails on each side
    run = F * 12
    ramp = Geo()
    ramp.v = [V(p) for p in ((-4.2, 0.002, 2.30 + run), (-1.8, 0.002, 2.30 + run), (-1.8, F, 2.18), (-4.2, F, 2.18),
                             (-4.2, 0, 2.18), (-1.8, 0, 2.18))]
    ramp.face((0, 1, 2, 3), "concrete")
    ramp.face((1, 5, 2), "concrete")
    ramp.face((0, 3, 4), "concrete")
    st.add(EXT, "Wheelchair_Ramp_SS", ramp.shade(20))
    for x in (-4.25, -1.75):
        lo, hi = 2.30 + run - 0.10, 2.10
        ground = lambda z: max(0.0, min(F, F * (2.30 + run - z) / run))
        for h in (0.76, 0.94):
            path = [(x, h - 0.12, lo + 0.22), (x, h, lo + 0.22), (x, h + ground(lo), lo), (x, h + F, 2.30), (x, h + F, hi - 0.30), (x, h + F - 0.12, hi - 0.30)]
            st.add(EXT, "Wheelchair_Ramp_SS", tube(fillet_path(path, 0.05), 0.021, 16, "steel-medical"))
        for z in (lo, 3.30, 2.36, 1.86):
            st.add(EXT, "Wheelchair_Ramp_SS", rod((x, ground(z), z), (x, ground(z) + 0.94, z), 0.019),
                   lathe([(0.045, 0), (0.045, 0.006), (0.020, 0.010)], 18, "steel-medical", "y").move(x, ground(z), z))
    st.add(EXT, "Tactile_Strip", box(-4.2, -1.8, 0.0, 0.006, 4.32, 4.62, "tactile"), box(-3.15, -2.85, 0.0, 0.006, 4.62, 8.4, "tactile"),
           box(-1.2, 1.2, F, F + 0.006, -2.62, -2.32, "tactile"))
    # columns, bollards, wheel stops
    for x in (-4.60, 4.60):
        c = round_poly(rect(-0.24, -0.24, 0.24, 0.24), 0.035, 1)
        d = round_poly(rect(-0.275, -0.275, 0.275, 0.275), 0.035, 1)
        up = lambda poly, y0, y1, m: extrude(poly, y1 - y0, (), m, 0.006).rot("x", -pi / 2).move(x, (y0 + y1) / 2, 1.55)
        st.add(EXT, "Portico_Canopy_RCC", up(c, F, 3.68, "concrete"), up(d, F, F + 0.90, "granite-dark"))
    for x in (-5.05, 4.10, 5.10, -4.62):
        st.add(EXT, "Bollards", lathe([(0.0, 0.78), (0.040, 0.775), (0.055, 0.755), (0.055, 0.0)], 28, "steel-brushed", "y").move(x, 0, 2.75),
               lathe([(0.0560, 0.66), (0.0565, 0.655), (0.0565, 0.585), (0.0560, 0.58)], 28, "hazard-yellow", "y").move(x, 0, 2.75))
    # canopy with soffit panel and six cans
    cans = [(x, z) for x in (-3.2, 0.0, 3.2) for z in (0.45, 3.35)]
    st.add(EXT, "Portico_Canopy_RCC", box(-5.3, 5.3, 3.67, 4.05, -3.0, 4.80, "concrete"), box(-5.34, 5.34, 3.98, 4.07, -3.0, 4.84, "concrete"))
    st.add(EXT, "Portico_Soffit", plane(rect(-5.26, -4.76, 5.26, 3.0), [circle(x, -z, 0.085, 24) for x, z in cans], "tbar", lambda x, z: (x, 3.65, -z), flip=True),
           box(-5.28, 5.28, 3.645, 3.70, 4.765, 4.785, "steel-brushed"))
    for x, z in cans:
        st.add(EXT, "Portico_Soffit", lathe([(0.102, 3.650), (0.098, 3.643), (0.086, 3.643), (0.080, 3.668)], 24, "tbar", "y").move(x, 0, z),
               lathe([(0.080, 3.668), (0.0, 3.669)], 24, "downlight", "y").move(x, 0, z))
    facade(st)
    night.sign_board(sys.modules[__name__], st, locale)
    night.street(sys.modules[__name__], st)
    # bay marking: hatched box and stencil, turned with the vehicle
    bay = Geo()
    hw, hl = 1.55, 3.05
    for s in (-1, 1):
        bay.add(box(s * hw - 0.05, s * hw + 0.05, 0.002, 0.0035, -hl, hl, "stencil"))
    for z in (-hl, hl):
        bay.add(box(-hw, hw, 0.002, 0.0035, z - 0.05, z + 0.05, "stencil"))
    for i in range(-3, 4):
        z0 = i * 0.85
        quad = [(-hw, -z0 + 0.55), (-hw, -z0 + 0.43), (hw, -z0 - 0.55), (hw, -z0 - 0.43)]
        bay.add(plane(quad, (), "stencil", lambda x, z: (x, 0.003, -z)))
    word = line_of_text(signs["bay"][0], 0.52, "stencil-white", 2.9).rot("x", -pi / 2).move(0, 0.004, hl + 0.62)
    st.add(EXT, "Ambulance_Bay_Marking", merge(bay, word).xf(at(AMBULANCE[0], 0, AMBULANCE[1], AMBULANCE[2])))
    st.add(EXT, "Ambulance_Bay_Marking", rbox(1.7, 0.11, 0.16, 0.03, 2, "concrete").move(0, 0.055, -2.86).xf(at(AMBULANCE[0], 0, AMBULANCE[1], AMBULANCE[2])))
    # courtyard walls, spear rail, trees, the city behind
    for s in (-1, 1):
        x = s * 15.2
        st.add(EXT, "Compound_Walls", box(x - 0.12, x + 0.12, 0, 2.1, -12, 19.0, "plaster-out"), box(x - 0.17, x + 0.17, 2.1, 2.17, -12, 19.0, "concrete"))
        for z in linspace(-11.8, 18.8, 154):
            st.add(EXT, "Compound_Walls", box(x - 0.009, x + 0.009, 2.17, 2.62, z - 0.009, z + 0.009, "frame-dark"))
        for y in (2.26, 2.52):
            st.add(EXT, "Compound_Walls", box(x - 0.012, x + 0.012, y, y + 0.03, -12, 19, "frame-dark"))
        for z in (-9.0, -4.0, 1.0, 6.0, 11.0, 16.0):
            st.add(EXT, "Compound_Walls", box(x - 0.2, x + 0.2, 0, 2.45, z - 0.2, z + 0.2, "plaster-out"), box(x - 0.25, x + 0.25, 2.45, 2.53, z - 0.25, z + 0.25, "concrete"))
    # after ten in the evening one flat in four is still awake
    late = lambda k: "window-lit" if st.lib.night and rng(k, 60) > 0.80 else "window-cool" if st.lib.night and rng(k, 60) > 0.74 else "glass-window"
    tree(st, (-9.4, 0, 6.2), 5.6, 1, rng)
    tree(st, (11.4, 0, 1.2), 6.2, 2, rng)
    for i, (x, z, w, h, d) in enumerate(((-24, -4, 9, 13, 10), (-33, 9, 9, 17, 12), (23, -6, 8, 16, 11), (32, 5, 9, 12, 10), (-20, -26, 13, 21, 9), (19, -28, 12, 24, 9), (2, -40, 15, 19, 9))):
        st.add(EXT, "City_Blocks", box(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, "plaster-out" if i % 2 else "concrete"))
        for k in range(int(h / 3.2)):
            y = 1.0 + k * 3.2
            for u in range(int(w / 2.2)):
                xx = x - w / 2 + 1.1 + u * 2.2
                st.add(EXT, "City_Blocks", box(xx - 0.55, xx + 0.55, y, y + 1.4, z + d / 2, z + d / 2 + 0.03, late(i * 97 + k * 13 + u)))
            for u in range(int(d / 2.4)):
                zz, side = z - d / 2 + 1.2 + u * 2.4, (1 if x < 0 else -1)
                st.add(EXT, "City_Blocks", box(x + side * w / 2, x + side * (w / 2 + 0.03), y, y + 1.4, zz - 0.55, zz + 0.55, late(i * 89 + k * 17 + u + 400)))


def facade(st):
    """28 x 11.4 m front with 0.2 m deep window bays; ground floor open for the glazed entrance."""
    zf, top, bays, holes = -3.0, 11.4, [], []
    xs = [-12.2, -8.75, -5.25, -1.75, 1.75, 5.25, 8.75, 12.2]
    for f, y in enumerate((1.15, 5.70, 8.55)):
        for i, x in enumerate(xs):
            if f == 0 and abs(x) < 6:
                continue
            bays.append((x, y, f, i))
            holes.append(rect(x - 1.05, y, x + 1.05, y + 1.75))
    door = rect(-LOBBY, 0.0, LOBBY, 3.60)
    outer = [(-14, 0), (-LOBBY, 0), (-LOBBY, 3.60), (LOBBY, 3.60), (LOBBY, 0), (14, 0), (14, top), (-14, top)]
    st.add(EXT, "Facade", plane(outer, holes, "plaster-out", lambda x, y: (x, y, zf)))
    st.add(EXT, "Facade", box(-14, -LOBBY - 0.12, 0, top, -9.0, -8.9, "concrete"), box(LOBBY + 0.12, 14, 0, top, -9.0, -8.9, "concrete"), box(-LOBBY - 0.12, LOBBY + 0.12, 3.62, top, -9.0, -8.9, "concrete"), box(-14, 14, top - 0.05, top, -8.9, zf, "concrete"))
    for s in (-1, 1):
        st.add(EXT, "Facade", box(s * 13.9, s * 14, 0, top, -8.9, zf - 0.001, "plaster-out"), box(s * (LOBBY + 0.003), s * (LOBBY + 0.12), 0, 3.6, Z_LOBBY, zf - 0.001, "plaster-in"))
    for y in (4.55, 7.95, 11.05):
        st.add(EXT, "Facade", box(-14.06, 14.06, y, y + 0.22, zf - 0.02, zf + 0.10, "plaster-band"))
    st.add(EXT, "Facade", box(-14.12, 14.12, top, top + 0.10, zf - 0.30, zf + 0.12, "concrete"))
    for x, y, f, i in bays:
        w = Geo()
        r = rect(x - 1.05, y, x + 1.05, y + 1.75)
        w.add(reveal(r, lambda a, b: (a, b, zf), lambda a, b: (a, b, zf - 0.20), "plaster-band"))
        w.add(box(x - 1.05, x + 1.05, y, y + 1.75, zf - 0.27, zf - 0.262, "window-lit" if (i * 5 + f * 3) % 7 == 2 else "glass-window"))
        drop = (0.35, 0.95, 0.62, 1.20, 0.50)[(i * 3 + f) % 5]
        w.add(box(x - 1.0, x + 1.0, y + 1.72 - drop, y + 1.72, zf - 0.262, zf - 0.258, "cotton"))
        for a, b, c, d in ((-1.05, -1.0, 0, 1.75), (1.0, 1.05, 0, 1.75), (-0.025, 0.025, 0, 1.75), (-1.05, 1.05, 0, 0.05), (-1.05, 1.05, 1.70, 1.75)):
            w.add(box(x + a, x + b, y + c, y + d, zf - 0.262, zf - 0.215, "steel-brushed"))
        w.add(box(x - 1.15, x + 1.15, y - 0.07, y, zf - 0.20, zf + 0.09, "concrete"))
        if f:
            for k in range(4):                   # sun breakers
                w.add(box(x - 1.12, x + 1.12, y + 1.42 + k * 0.10, y + 1.435 + k * 0.10, zf + 0.02, zf + 0.24, "steel-brushed"))
            for s in (-1, 1):
                w.add(box(x + s * 1.10, x + s * 1.13, y + 1.36, y + 1.80, zf, zf + 0.24, "steel-brushed"))
        if (i + f) % 3 == 0 and f:               # outdoor unit and its drain pipe
            w.add(rbox(0.80, 0.56, 0.30, 0.02, 2, "abs-white").move(x + 0.35, y - 0.46, zf + 0.26),
                  lathe([(0.0, 0.004), (0.20, 0.004), (0.215, 0.0)], 28, "frame-dark", "z").move(x + 0.22, y - 0.46, zf + 0.412),
                  rod((x + 0.80, y - 0.70, zf + 0.05), (x + 0.80, y - 2.0, zf + 0.05), 0.010, "abs-white", 8))
        st.add(EXT, "Facade_Windows", w)
    st.add(EXT, "Roof_Plant", box(-6.5, -2.2, top, top + 1.5, -7.6, -5.4, "frame-painted"), *[box(-6.5, -2.2, top + 0.15 + 0.16 * k, top + 0.19 + 0.16 * k, -5.40, -5.34, "frame-dark") for k in range(8)])
    for x in (4.0, 6.1):
        st.add(EXT, "Roof_Plant", lathe([(0.0, 1.95), (0.30, 1.92), (0.36, 1.78), (0.80, 1.62), (0.86, 1.50), (0.86, 0.10), (0.82, 0.0)], 32, "slate", "y").move(x, top + 0.5, -5.8),
               box(x - 0.9, x + 0.9, top, top + 0.5, -6.7, -4.9, "concrete"))


def tree(st, base, height, seed, rng):
    """Neem: forked trunk and sprays of narrow leaflets."""
    g, leaves = Geo(), Geo()
    r = lambda k: rng(k, 700 + seed)
    count = [0]

    def grow(p, d, length, rad, level):
        count[0] += 1
        k = count[0] * 7
        bend = V((r(k) - 0.5, 0.25, r(k + 1) - 0.5)) * 0.35
        q = p + (d + bend * 0.5).normalized() * length * 0.5
        e = q + (d + bend).normalized() * length * 0.5
        g.add(tube([p, q, e], rad, 12 if level < 2 else 7, "bark", smooth_n=6, taper=lambda t: 1 - 0.38 * t, cap=False))
        if level >= 3:
            for j in range(130):
                a, h = r(k * 31 + j) * math.tau, r(k * 37 + j)
                c = e.lerp(p, h * 0.9) + V((math.cos(a), (r(k * 41 + j) - 0.45) * 1.3, math.sin(a))) * (0.16 + 0.34 * r(k * 43 + j))
                stem = V((math.cos(a), -0.55, math.sin(a))).normalized()
                side = stem.cross(V((0, 1, 0))).normalized()
                for m in range(7):               # leaflets in pairs along the stalk
                    o = c + stem * (0.035 * m)
                    for s in (-1, 1):
                        t = o + side * (s * 0.082) + stem * 0.040
                        w = stem * 0.018
                        n = len(leaves.v)
                        leaves.v.extend((o, o.lerp(t, 0.5) - w, t, o.lerp(t, 0.5) + w))
                        leaves.face((n, n + 1, n + 2, n + 3), "leaf-neem")
            return
        for j in range(3 if level else 4):
            a = math.tau * (j / (3 if level else 4)) + r(k * 11 + j) * 1.3
            tilt = 0.45 + 0.35 * r(k * 13 + j)
            nd = (d * math.cos(tilt) + V((math.cos(a), 0.15, math.sin(a))) * math.sin(tilt)).normalized()
            grow(e, nd, length * (0.62 + 0.16 * r(k * 17 + j)), rad * 0.60, level + 1)
    grow(V(base), V((0.04, 1, 0.02)).normalized(), height * 0.40, 0.16, 0)
    st.add(EXT, "Trees_Neem_Pair", g, leaves.shade(10), lathe([(0.95, 0.0), (0.95, 0.14), (0.82, 0.14), (0.82, 0.05), (0.0, 0.05)], 30, "concrete", "y", crease=30).move(*base))


# --------------------------------------------------------------------------
# HOSP_03 lobby
# --------------------------------------------------------------------------
def lobby(st, signs):
    # entrance screen: mullions, transom, two parted leaves in a header track
    y0, y1, zc = F, 3.58, Z_GLASS
    m = Geo()
    post = lambda x, z=zc, a=y0, b=y1: rbox(0.060, b - a, 0.110, 0.004, 1, "mullion").move(x, (a + b) / 2, z)
    for x in (-3.77, -2.86, -1.94, 1.94, 2.86, 3.77):
        m.add(post(x))
    for x0, x1 in ((-3.8, -1.94), (1.94, 3.8)):
        for y in (y0 + 0.04, 2.52, y1 - 0.03):
            m.add(rbox(x1 - x0, 0.065, 0.100, 0.004, 1, "mullion").move((x0 + x1) / 2, y, zc))
    m.add(rbox(3.95, 0.17, 0.20, 0.006, 1, "mullion").move(0, 2.52, zc), rbox(3.9, 0.06, 0.10, 0.004, 1, "mullion").move(0, y1 - 0.03, zc))
    m.add(rbox(3.9, 0.012, 0.16, 0.002, 1, "steel-medical").move(0, F + 0.004, zc), rbox(0.14, 0.05, 0.05, 0.01, 1, "gap").move(0, 2.50, zc + 0.115))
    st.add(LOB, "CurtainWall_Frame", m)
    glass = Geo()
    for a, b in ((-3.74, -2.89), (-2.83, -1.97), (1.97, 2.83), (2.89, 3.74)):
        for c, d in ((y0 + 0.07, 2.49), (2.55, y1 - 0.06)):
            glass.add(rbox(b - a, d - c, 0.010, 0.001, 1, "glass-float").move((a + b) / 2, (c + d) / 2, zc))
    glass.add(rbox(3.82, y1 - 0.06 - 2.61, 0.010, 0.001, 1, "glass-float").move(0, (2.61 + y1 - 0.06) / 2, zc))
    st.add(LOB, "CurtainWall_Glazed_IOR152", glass)
    leaves = Geo()
    for s in (-1, 1):                            # 1.75 m clear between the leaves
        x, w, h = s * (0.875 + 0.52), 1.04, 2.26
        yc = F + 0.02 + h / 2
        leaves.add(rbox(w - 0.09, h - 0.12, 0.010, 0.001, 1, "glass-float").move(x, yc, zc + 0.075),
                   rbox(w - 0.09, 0.16, 0.0115, 0.001, 1, "glass-frosted").move(x, F + 1.22, zc + 0.075))
        for sx in (-1, 1):
            leaves.add(rbox(0.045, h, 0.040, 0.004, 1, "mullion").move(x + sx * (w / 2 - 0.0225), yc, zc + 0.075))
        for y in (F + 0.02 + 0.035, F + 0.02 + h - 0.03):
            leaves.add(rbox(w, 0.065, 0.040, 0.004, 1, "mullion").move(x, y, zc + 0.075))
        leaves.add(rod((x - 0.46, F + 0.98, zc + 0.125), (x + 0.46, F + 0.98, zc + 0.125), 0.014))
        for sx in (-0.42, 0.42):
            leaves.add(rod((x + sx, F + 0.98, zc + 0.080), (x + sx, F + 0.98, zc + 0.125), 0.009))
    st.add(LOB, "Sliding_Vestibule_Doors", leaves)

    # shell
    for s in (-1, 1):
        st.add(LOB, "Lobby_Shell", plane(rect(Z_LOBBY, 1.38, Z_GLASS, Y_LOBBY), (), "plaster-in", lambda z, y: (s * LOBBY, y, z), flip=s < 0))
        st.add(LOB, "Lobby_Shell", box(s * LOBBY, s * (LOBBY - 0.012), 0.28, 1.38, Z_LOBBY, Z_GLASS, "dado-sage"), box(s * LOBBY, s * (LOBBY - 0.022), 1.375, 1.405, Z_LOBBY, Z_GLASS, "frame-painted"))
        st.add(LOB, "Lobby_Shell", box(s * LOBBY, s * (LOBBY - 0.020), F, 0.28, Z_LOBBY, Z_GLASS, "skirting"))
        # chamfered pilasters that squeeze the lobby into the corridor
        prof = [(HALF, 0.30), (HALF, 0.06), (HALF + 0.14, -0.0), (LOBBY, 0.0), (LOBBY, 0.30)]
        g = extrude([(x, z) for x, z in prof], Y_LOBBY - F, (), "plaster-in", 0.004).rot("x", pi / 2).move(0, (F + Y_LOBBY) / 2, Z_LOBBY)
        st.add(LOB, "Lobby_Shell", g if s > 0 else g.mirror_x())
        st.add(LOB, "Lobby_Shell", box(s * (HALF + 0.15), s * LOBBY, F, 0.28, Z_LOBBY, Z_LOBBY + 0.02, "skirting"))
        st.add(LOB, "Lobby_Shell", box(s * (HALF + 0.15), s * LOBBY, 0.28, 1.38, Z_LOBBY, Z_LOBBY + 0.012, "dado-sage"))
    st.add(LOB, "Lobby_Shell", box(-HALF, HALF, Y_HALL, Y_LOBBY, Z_LOBBY - 0.30, Z_LOBBY, "plaster-in"), rbox(2 * HALF, 0.03, 0.32, 0.004, 1, "tbar").move(0, Y_HALL + 0.013, Z_LOBBY - 0.15))
    st.add(LOB, "Lobby_Shell", box(-LOBBY, LOBBY, Y_LOBBY, 3.60, Z_GLASS - 0.06, -3.0, "plaster-in"))
    counter(st, signs)
    st.copies(LOB, "GangBench_West_A", bench(), [at(-3.05, F, -6.2, pi / 2)])
    st.copies(MED, "GangBench_West_B", bench(), [at(BENCH_B[0], F, BENCH_B[1], pi / 2)])
    bin_ = merge(lathe([(0.0, 0.0), (0.125, 0.0), (0.130, 0.008), (0.130, 0.56), (0.135, 0.565), (0.135, 0.59), (0.118, 0.63), (0.075, 0.645)], 32, "steel-medical", "y"),
                 lathe([(0.075, 0.645), (0.070, 0.60), (0.0, 0.58)], 24, "gap", "y"))
    st.add(LOB, "Waste_Bin", bin_.move(BIN_AT[0], F, BIN_AT[1]))
    st.add(LOB, "Snake_Plant", plant().move(-3.40, F, -4.35))
    # hanging direction blade, arrow pointing to the corridor's right side
    w = Geo()
    w.add(rbox(1.50, 0.34, 0.035, 0.006, 1, "sign-ivory"), rbox(1.51, 0.030, 0.040, 0.004, 1, "steel-brushed").move(0, 0.175, 0))
    w.add(line_of_text(signs["ward"][0], 0.150, "sign-ink", 1.02).move(-0.14, 0, 0.0195))
    arrow = [(-0.10, -0.013), (0.035, -0.013), (0.035, -0.052), (0.110, 0.0), (0.035, 0.052), (0.035, 0.013), (-0.10, 0.013)]
    w.add(fill(arrow, (), "sign-ink").move(0.60, 0, 0.0195))
    for sx in (-0.6, 0.6):
        w.add(rod((sx, 0.18, 0), (sx, 0.72, 0), 0.006, "steel-brushed", 8))
    st.add(MED, "Wayfinding_Blades_Localized", w.move(0.0, 2.78, -8.10))


def counter(st, signs):
    """L-shaped desk: low wing toward the door, main run along the east side."""
    g = Geo()
    x0, x1, zl, zm, ze = 2.25, 3.55, -4.80, -5.45, -7.80
    H, LOW, T = F + 1.08, F + 0.78, 0.04
    # carcasses
    g.add(box(x0 + 0.05, x0 + 0.60, F + 0.10, H - T, ze + 0.02, zm, "walnut"), box(x0 + 0.05, x1, F + 0.10, LOW - T, zm, zl - 0.05, "walnut"))
    g.add(box(x0 + 0.09, x0 + 0.56, F, F + 0.10, ze + 0.06, zm, "steel-medical"), box(x0 + 0.09, x1 - 0.02, F, F + 0.10, zm, zl - 0.09, "steel-medical"))
    for z in linspace(ze + 0.045, zl - 0.075, 74):
        top = H - T if z < zm else LOW - T
        g.add(rbox(0.022, top - F - 0.11, 0.026, 0.005, 1, "walnut").move(x0 + 0.042, (top + F + 0.11) / 2, z))
    for x in linspace(x0 + 0.07, x1 - 0.02, 31):
        g.add(rbox(0.026, LOW - T - F - 0.11, 0.022, 0.005, 1, "walnut").move(x, (LOW - T + F + 0.11) / 2, zl - 0.042))
    g.add(rbox(0.70, T, zm - ze + 0.05, 0.008, 2, "granite-dark").move(x0 + 0.31, H - T / 2, (zm + ze) / 2), rbox(x1 - x0 + 0.05, T, zl - zm, 0.008, 2, "granite-dark").move((x0 + x1) / 2, LOW - T / 2, (zl + zm) / 2))
    st.add(LOB, "Reception_Counter_L", g)
    # glass screen with an arched speaking gap
    L0, L1, hs = -2.20, 0.10, 0.52
    arch = [(0.20 * math.cos(a), 0.17 * math.sin(a) + 0.05) for a in linspace(0, pi, 16)]
    poly = [(-1.12, 0), (-0.20, 0)] + [(x, y) for x, y in reversed(arch)] + [(0.20, 0), (1.12, 0), (1.12, hs), (-1.12, hs)]
    pane = extrude(poly, 0.010, (), "glass-frosted", 0.001).rot("y", pi / 2).move(x0 + 0.17, H + 0.045, (zm + ze) / 2 - 0.02)
    st.add(LOB, "Frosted_Sneeze_Glass", pane, *[lathe([(0.0, 0.062), (0.011, 0.062), (0.011, 0.006), (0.024, 0.004), (0.024, 0.0)], 16, "steel-medical", "y").move(x0 + 0.17, H, (zm + ze) / 2 - 0.02 + d) for d in (-1.0, -0.36, 0.36, 1.0)])
    p = Geo()
    for z, yaw in ((-6.05, -1.25), (-7.15, -1.85)):    # screens face the clerk
        mon = merge(rbox(0.54, 0.33, 0.030, 0.012, 2, "slate"), rbox(0.51, 0.30, 0.004, 0.001, 1, "ecg-screen").move(z=-0.0155), rbox(0.22, 0.20, 0.05, 0.02, 2, "slate").move(0, -0.02, 0.030))
        for k, (a, b, c, d) in enumerate(((-0.17, 0.09, 0.14, 0.07), (-0.17, -0.04, 0.14, 0.12), (0.07, 0.09, 0.30, 0.03), (0.07, 0.03, 0.30, 0.03), (0.07, -0.06, 0.30, 0.09))):
            mon.add(rbox(c, d, 0.002, 0.0005, 1, "monitor-card").move(a, b, -0.018))
        mon.move(0, 0.33, 0).add(rod((0, 0.02, 0.03), (0, 0.24, 0.03), 0.017, "slate"), rbox(0.24, 0.014, 0.18, 0.006, 2, "slate").move(0, 0.007, 0.02))
        p.add(mon.rot("y", yaw + pi).move(x0 + 0.42, H, z))
    p.add(lathe([(0.0, 0.062), (0.006, 0.062), (0.007, 0.054), (0.018, 0.050), (0.040, 0.032), (0.047, 0.014), (0.050, 0.012), (0.050, 0.0)], 28, "steel-medical", "y").move(x0 + 0.06, H, -5.95))
    pens = lathe([(0.036, 0.10), (0.036, 0.0), (0.0, 0.002)], 20, "acrylic-clear", "y")
    for i, (c, a) in enumerate((("slate", 0.10), ("decal-blue", -0.13), ("oxide-red", 0.05))):
        pens.add(rod((0.010 * (i - 1), 0.004, 0), (0.010 * (i - 1) + a * 0.16, 0.155, 0.012 * (i - 1)), 0.004, c, 8))
    p.add(pens.move(x0 + 0.07, H, -7.45))
    for i, m in enumerate(("paper-b", "slate", "paper-c")):
        p.add(rbox(0.23, 0.007, 0.32, 0.002, 1, m).rot("y", 0.08 * (i - 1)).move(3.02, LOW + 0.0035 + 0.0072 * i, -5.12))
    p.add(rbox(0.08, 0.008, 0.028, 0.003, 1, "steel-medical").move(3.02, LOW + 0.026, -4.99))
    phone = merge(rbox(0.17, 0.045, 0.20, 0.014, 2, "slate").rot("x", 0.10), rbox(0.055, 0.035, 0.205, 0.016, 2, "gap").move(-0.052, 0.045, 0))
    for i in range(12):
        phone.add(rbox(0.014, 0.006, 0.012, 0.002, 1, "abs-white").move(0.018 + 0.021 * (i % 3), 0.030, -0.035 + 0.021 * (i // 3)))
    p.add(phone.move(x0 + 0.50, H + 0.024, -6.60))
    st.add(LOB, "Reception_Props", p)
    # slatted acoustic panel, unbranded emblem, blade sign
    b = Geo()
    b.add(box(LOBBY - 0.012, LOBBY - 0.030, 1.42, 3.10, -7.75, -4.95, "acoustic-sage"))
    for z in linspace(-7.70, -5.0, 46):
        b.add(rbox(0.024, 1.66, 0.036, 0.004, 1, "acoustic-sage").move(LOBBY - 0.040, 2.26, z))
    b.add(rbox(0.012, 0.66, 0.66, 0.005, 1, "sign-ivory").move(LOBBY - 0.058, 2.42, -6.35))
    b.add(vp.medical_cross(0.46, "emblem-teal", "sign-ivory", True).xf(look((LOBBY - 0.066, 2.42, -6.35), (-1, 0, 0))))
    b.add(rbox(0.07, 0.05, 2.60, 0.006, 1, "steel-brushed").move(LOBBY - 0.34, Y_LOBBY - 0.055, -6.35))
    st.add(LOB, "Reception_Back_Wall", b)
    blade = board(signs["reception"], 1.60, 0.30, "sign-ivory", "sign-ink", "steel-brushed", 0.030, (0.46,), (0.0,)).rot("y", -pi / 2).move(x0 + 0.20, 2.62, -6.55)
    for z in (-7.2, -5.9):
        blade.add(rod((x0 + 0.185, 2.77, z), (x0 + 0.185, Y_LOBBY, z), 0.006, "steel-brushed", 8))
    st.add(MED, "Wayfinding_Blades_Localized", blade)


def bench():
    """Three-seat gang bench, 1.78 m, facing +Z, floor at y = 0."""
    g = Geo()
    prof = [(0.262, 0.418), (0.250, 0.438), (0.19, 0.442), (0.06, 0.426), (-0.08, 0.420), (-0.155, 0.440), (-0.195, 0.50), (-0.228, 0.62), (-0.262, 0.76), (-0.278, 0.832), (-0.296, 0.836)]
    pts = [V((0, y, z)) for z, y in prof]
    c = spline_pts(pts, 26)
    acc = [0.0]
    for a, b in zip(c, c[1:]):
        acc.append(acc[-1] + (b - a).length)
    for x in (-0.595, 0.0, 0.595):
        us = linspace(-0.275, 0.275, 12)

        def S(u, i):
            q = c[int(i)]
            edge = smooth(0.23, 0.275, abs(u))
            return V((x + u, q.y + 0.010 * edge, q.z + 0.006 * edge))
        sh = grid(S, us, list(range(len(c))), "steel-perforated", -1.0, 60)
        sh.uv = [tuple((u, acc[int(v)]) for u, v in uv) for uv in sh.uv]
        g.add(thicken(sh, 0.0025, "steel-perforated"))
        rim = [S(-0.275, i) for i in range(len(c))] + [S(0.275, i) for i in reversed(range(len(c)))]
        g.add(tube(rim, 0.0065, 8, "steel-medical", closed=True))
        g.add(rbox(0.05, 0.05, 0.30, 0.006, 1, "chassis").move(x, 0.388, 0.03))
    g.add(rbox(1.70, 0.060, 0.070, 0.006, 1, "chassis").move(0, 0.340, 0.0))
    for x in (-0.60, 0.60):
        g.add(rbox(0.050, 0.30, 0.060, 0.006, 1, "chassis").move(x, 0.175, 0), rbox(0.050, 0.034, 0.52, 0.010, 2, "chassis").move(x, 0.032, 0))
        for z in (-0.235, 0.235):
            g.add(lathe([(0.0, 0.0), (0.026, 0.0), (0.026, 0.012), (0.018, 0.018)], 16, "rubber", "y").move(x, 0, z))
    for x in (-0.888, -0.297, 0.297, 0.888):
        g.add(tube(fillet_path([(x, 0.36, 0.0), (x, 0.40, 0.20), (x, 0.635, 0.215), (x, 0.655, -0.17)], 0.04), 0.0105, 10, "steel-medical"))
        g.add(rbox(0.044, 0.026, 0.27, 0.012, 3, "slate").move(x, 0.660, 0.045))
    return g


def plant():
    g = lathe([(0.0, 0.0), (0.115, 0.0), (0.150, 0.30), (0.158, 0.33), (0.146, 0.33), (0.138, 0.28)], 36, "ceramic-planter", "y", crease=30)
    g.add(lathe([(0.139, 0.285), (0.0, 0.292)], 30, "soil", "y"))
    for i in range(13):
        a, r = i * 2.399, 0.018 + 0.026 * math.sqrt(i)
        h, w = 0.50 + 0.30 * ((i * 7) % 5) / 5, 0.030 + 0.010 * ((i * 3) % 4) / 4
        lean, tw = 0.10 + 0.05 * (i % 4), 0.8 * math.sin(i * 1.7)

        def S(u, t):
            b = w * (1 - t ** 3.2) * (0.62 + 0.38 * math.sin(min(1.0, t * 1.6) * pi / 2))
            ang = tw * t
            p = V((u * b * math.cos(ang), t * h, u * b * math.sin(ang) + 0.012 * u * u + lean * t * t * h))
            return Matrix.Rotation(a, 3, "Y") @ p + V((r * math.sin(a), 0.28, r * math.cos(a)))
        leaf = grid(S, linspace(-1, 1, 7), linspace(0, 1, 16), "leaf-snake", 1.0, 80)
        g.add(leaf, leaf.copy().flip().move(0, -0.0006, 0))
    return g


# --------------------------------------------------------------------------
# HOSP_04 corridor
# --------------------------------------------------------------------------
def troffer_holes(z0, z1):
    return [rect(-0.60, z - 0.15, 0.60, z + 0.15) for z in FIXTURES if z0 < z < z1]


HVAC = ((-0.9, -7.7, Y_LOBBY), (0.9, -13.1, Y_HALL), (-0.9, -18.5, Y_HALL), (0.9, -23.3, Y_LOW))


def ceiling(st):
    tiles, bars = Geo(), Geo()
    for z0, z1, y, hw in ((Z_LOBBY, Z_GLASS, Y_LOBBY, LOBBY), (Z_DROP, Z_LOBBY - 0.30, Y_HALL, HALF), (Z_END, Z_DROP - 0.06, Y_LOW, HALF)):
        holes = troffer_holes(z0, z1) + [rect(x - 0.29, z - 0.29, x + 0.29, z + 0.29) for x, z, _y in HVAC if z0 < z < z1]
        tiles.add(plane(rect(-hw, z0, hw, z1), holes, "ceiling-tile", lambda x, z: (x, y, z)))
        zs = [z0 + 0.3 + 0.6 * i for i in range(int((z1 - z0) / 0.6) + 1) if z0 + 0.3 + 0.6 * i < z1]
        n = int(hw / 0.6)
        inside = lambda a, lo, hi: lo < a < hi
        for z in zs:
            gaps = [((h[0][0] + h[2][0]) / 2, (h[2][0] - h[0][0]) / 2) for h in holes if inside(z, h[0][1], h[2][1])]
            for a, b in cut(-hw, hw, gaps):
                bars.add(box(a, b, y - 0.016, y, z - 0.012, z + 0.012, "tbar"))
        for i in range(-n, n + 1):
            x = i * 0.6
            gaps = [((h[0][1] + h[2][1]) / 2, (h[2][1] - h[0][1]) / 2) for h in holes if inside(x, h[0][0], h[2][0])]
            for a, b in cut(z0, z1, gaps):
                bars.add(box(x - 0.012, x + 0.012, y - 0.0155, y, a, b, "tbar"))
        for s in (-1, 1):
            bars.add(box(s * hw, s * (hw - 0.024), y - 0.016, y, z0, z1, "tbar"))
    st.add(COR, "Ceiling_Tiles", tiles)
    st.add(COR, "Ceiling_Grid_TBar_600mm", bars)
    st.add(COR, "Ceiling_Drop_Bulkhead", box(-HALF, HALF, Y_LOW, Y_HALL + 0.02, Z_DROP - 0.06, Z_DROP, "plaster-in"), rbox(2 * HALF, 0.035, 0.09, 0.005, 2, "tbar").move(0, Y_LOW + 0.006, Z_DROP - 0.03))
    for i, z in enumerate(FIXTURES):
        y = Y_LOBBY if z > Z_LOBBY else Y_HALL if z > Z_DROP else Y_LOW
        g = Geo()
        r0, r1 = rect(-0.60, -0.15, 0.60, 0.15), rect(-0.565, -0.115, 0.565, 0.115)
        g.add(plane(r0, [r1], "tbar", lambda x, v: (x, -0.004, v)), reveal(r0, lambda x, v: (x, -0.004, v), lambda x, v: (x, 0.02, v), "tbar"))
        g.add(reveal(r1, lambda x, v: (x, -0.004, v), lambda x, v: (x * 0.97, 0.075, v * 0.88), "abs-white", flip=True))
        g.add(plane(rect(-0.55, -0.102, 0.55, 0.102), (), "abs-white", lambda x, v: (x, 0.075, v)))
        for v in (-0.055, 0.055):
            g.add(rod((-0.545, 0.030, v), (0.545, 0.030, v), 0.013, "tube-%d" % i, 18))
            for s in (-1, 1):
                g.add(rod((s * 0.560, 0.030, v), (s * 0.543, 0.030, v), 0.0145, "tbar", 16))
        for x in linspace(-0.46, 0.46, 9):       # shallow cross baffles between and beside the tubes
            for a, b in ((-0.110, -0.074), (-0.036, 0.036), (0.074, 0.110)):
                g.add(box(x - 0.0008, x + 0.0008, 0.004, 0.036, a, b, "tbar"))
        st.copies(COR, "Troffer_%d" % i, g, [at(0, y, z)])
    vents, pucks = Geo(), Geo()
    for x, z, y in HVAC:
        for k in range(4):
            a, b = 0.30 - 0.066 * k, 0.262 - 0.066 * k
            sq0, sq1 = rect(-a, -a, a, a), rect(-b, -b, b, b)
            vents.add(plane(sq0, [sq1], "abs-white", lambda u, v: (x + u, y - 0.012 + 0.010 * k, z + v)),
                      reveal(sq1, lambda u, v: (x + u, y - 0.012 + 0.010 * k, z + v), lambda u, v: (x + u * 1.10, y + 0.055, z + v * 1.10), "frame-dark", flip=True))
        vents.add(box(x - 0.30, x + 0.30, y + 0.055, y + 0.06, z - 0.30, z + 0.30, "gap"))
    for x, z, y in ((0.3, -6.9, Y_LOBBY), (-0.3, -12.9, Y_HALL), (-0.3, -18.9, Y_HALL), (-0.3, -23.9, Y_LOW)):
        pucks.add(lathe([(0.0, -0.048), (0.030, -0.046), (0.044, -0.034), (0.052, -0.014), (0.054, 0.0)], 30, "abs-white", "y").flip().move(x, y, z), ellipsoid(0.003, 0.003, 0.002, 8, 6, "led-amber").move(x + 0.030, y - 0.043, z + 0.018))
    for z, y in ((-4.6, Y_LOBBY), (-8.4, Y_LOBBY), (-12.3, Y_HALL), (-16.5, Y_HALL), (-22.1, Y_LOW), (-26.3, Y_LOW)):
        pucks.add(lathe([(0.040, 0.0), (0.038, -0.006), (0.016, -0.010), (0.010, -0.034), (0.0, -0.036)], 24, "steel-medical", "y").move(-0.9 if z > -9 else 0.3, y, z), lathe([(0.0, -0.042), (0.016, -0.041), (0.017, -0.038), (0.0, -0.037)], 16, "steel-medical", "y").move(-0.9 if z > -9 else 0.3, y, z))
    st.add(COR, "HVAC_Diffusers", vents)
    st.add(COR, "Smoke_Detectors", pucks)


CABINET = (-16.4, 0.23, 0.39)                    # z, half width, half height of the recess in the east wall


def corridor(st, signs):
    floor = plane(rect(-HALF, -Z_LOBBY, HALF, 29.6), (), "floor-terrazzo", lambda x, z: (x, F, -z), flip=True)
    floor.add(plane(rect(-LOBBY, -Z_GLASS, LOBBY, -Z_LOBBY), (), "floor-terrazzo", lambda x, z: (x, F, -z), flip=True))
    st.add(COR, "Floor_Terrazzo_600mm", floor, box(-LOBBY, LOBBY, 0.0, F - 0.002, -29.6, Z_GLASS, "concrete"))
    st.add(COR, "Floor_Guide_Stripe", *[box(s * 1.63, s * 1.66, F + 0.0003, F + 0.0008, Z_END + 0.4, Z_LOBBY - 0.4, "guide-line") for s in (1,)])
    top = F + DOOR_H
    for s in (-1, 1):
        x = s * HALF
        holes = [rect(z - DOOR_W / 2, F - 0.01, z + DOOR_W / 2, top) for z, _room in WARDS[s]]
        lo, hi = Z_END, Z_LOBBY - 0.0
        outer = [(lo, F)]
        for z, _room in WARDS[s][::-1]:                 # door openings reach the floor, so they notch the outline
            outer += [(z - DOOR_W / 2, F), (z - DOOR_W / 2, top), (z + DOOR_W / 2, top), (z + DOOR_W / 2, F)]
        outer += [(hi, F), (hi, Y_HALL + 0.05), (lo, Y_HALL + 0.05)]
        zc, hw, hh = CABINET
        niche = [rect(zc - hw, 1.15 - hh, zc + hw, 1.15 + hh)] if s > 0 else []
        st.add(COR, "Corridor_Walls", plane(outer, niche, "plaster-in", lambda z, y: (x, y, z), flip=s < 0))
        if niche:
            st.add(COR, "Corridor_Walls", reveal(niche[0], lambda z, y: (x, y, z), lambda z, y: (x + 0.17, y, z), "oxide-red", flip=True), box(x + 0.17, x + 0.18, 1.15 - hh, 1.15 + hh, zc - hw, zc + hw, "oxide-red"))
        doors = [(z, DOOR_W / 2 + 0.062) for z, _room in WARDS[s]]
        posts = [(z, 0.14) for z in PILASTERS]
        sunk = [(zc, hw + 0.03)] if s > 0 else []
        for a, b in cut(lo, hi, doors + posts):
            st.add(COR, "Skirting_Coved", sweep([(x, F, a), (x, F, b)] if s > 0 else [(x, F, b), (x, F, a)],
                                                 [(0.0, 0.0), (0.12, 0.0), (0.12, 0.010), (0.112, 0.016), (0.040, 0.018), (0.012, 0.028), (0.0, 0.045)][::-1], "skirting", up=(0, 1, 0)))
        for a, b in cut(lo, hi, doors + posts + sunk):
            st.add(COR, "Dado_Sage_PVC", box(x, x - s * 0.010, 0.28, 1.38, a, b, "dado-sage"), box(x, x - s * 0.018, 1.374, 1.402, a, b, "frame-painted"))
            if b - a > 0.35:
                st.add(COR, "CrashRail_Rubber", rbox(0.045, 0.11, b - a - 0.05, 0.016, 3, "slate").move(x - s * 0.0325, 0.80, (a + b) / 2))
                ra, rb, xr = a + 0.07, b - 0.07, x - s * 0.092
                st.add(COR, "Handrail_SS", tube(fillet_path([(x - s * 0.008, 0.96, ra), (xr, 0.96, ra), (xr, 0.96, rb), (x - s * 0.008, 0.96, rb)], 0.045), 0.022, 16, "steel-medical"))
                for z in linspace(ra + 0.22, rb - 0.22, max(2, int((rb - ra) / 1.5) + 1)):
                    st.add(COR, "Handrail_SS", tube(fillet_path([(x - s * 0.010, 0.895, z), (xr, 0.895, z), (xr, 0.945, z)], 0.025), 0.007, 8, "steel-medical"),
                           lathe([(0.030, 0.0), (0.030, 0.004), (0.0, 0.006)], 16, "steel-medical", "x").scale(-s, 1, 1).move(x - s * 0.010, 0.895, z))
        for z in PILASTERS:
            yt = Y_HALL if z > Z_DROP else Y_LOW
            st.add(COR, "Pilasters_4p2m", rbox(0.16, yt - F, 0.28, 0.010, 2, "plaster-in").move(x - s * 0.08, (yt + F) / 2, z), rbox(0.172, 1.10, 0.292, 0.010, 2, "dado-sage").move(x - s * 0.08, 0.83, z),
                   rbox(0.186, 0.12, 0.306, 0.008, 2, "skirting").move(x - s * 0.08, 0.22, z), rbox(0.180, 0.028, 0.300, 0.006, 1, "frame-painted").move(x - s * 0.08, 1.388, z))
            for dz in (-0.146, 0.146):           # steel corner guards
                st.add(COR, "Pilasters_4p2m", rbox(0.030, 1.10, 0.004, 0.001, 1, "steel-medical").move(x - s * 0.152, 0.83, z + dz * 1.006))
    ward = ward_door()
    st.copies(COR, "Ward_Door_West", ward, [at(-HALF, F, z, pi / 2) for z, _room in WARDS[-1]])
    st.copies(COR, "Ward_Door_East", ward, [at(HALF, F, z, -pi / 2) for z, _room in WARDS[1]])
    for s in (-1, 1):                            # plain room numbers, chosen to avoid any helpline number
        for z, room in WARDS[s]:
            plate = board((room,), 0.15, 0.10, "sign-ivory", "sign-ink", "steel-brushed", 0.006, (0.62,), (0.0,))
            st.add(COR, "Ward_Number_Plates", plate.xf(at(s * (HALF - 0.001), F + 1.62, z + 0.68, -s * pi / 2)))
    wing(st, signs)


def ward_door():
    """Closed flush leaf, 8 cm back in a painted steel frame. Wall face at z = 0, looking +Z."""
    g = Geo()
    w, h = DOOR_W, DOOR_H
    for s in (-1, 1):
        g.add(rbox(0.062, h + 0.062, 0.014, 0.003, 1, "frame-painted").move(s * (w / 2 + 0.031), (h + 0.062) / 2, 0.007), box(s * w / 2, s * (w / 2 - 0.022), 0, h, -0.14, 0.0, "frame-painted"))
    g.add(rbox(w + 0.124, 0.062, 0.014, 0.003, 1, "frame-painted").move(0, h + 0.031, 0.007), box(-w / 2, w / 2, h - 0.022, h, -0.14, 0.0, "frame-painted"))
    g.add(rbox(w - 0.050, h - 0.032, 0.042, 0.003, 1, "ash-laminate").move(0, h / 2 - 0.012, -0.101))
    g.add(rbox(w - 0.11, 0.28, 0.003, 0.001, 1, "steel-medical").move(0, 0.165, -0.0785))
    slit = rrect(0.10, 1.42, 0.13, 0.62, 0.02, 4)
    g.add(extrude(rrect(0.10, 1.42, 0.17, 0.66, 0.03, 4), 0.010, [slit], "frame-dark", 0.002).move(z=-0.077), extrude(slit, 0.004, (), "glass-window", 0.0).move(z=-0.079))
    x = 0.385
    g.add(rbox(0.045, 0.21, 0.007, 0.003, 2, "steel-medical").move(x, 0.95, -0.0765), rod((x, 0.985, -0.076), (x, 0.985, -0.026), 0.0095),
          tube(fillet_path([(x, 0.985, -0.030), (x - 0.045, 0.985, -0.026), (x - 0.135, 0.985, -0.030)], 0.02), 0.0090, 12, "steel-medical"), lathe([(0.0, 0.003), (0.009, 0.003), (0.010, 0.0)], 14, "brass", "z").move(x, 0.895, -0.073))
    for y in (0.22, 1.05, 1.88):
        g.add(rod((-w / 2 + 0.026, y - 0.05, -0.076), (-w / 2 + 0.026, y + 0.05, -0.076), 0.007, "steel-medical", 10))
    return g


def wing(st, signs):
    """The shut double doors at the end. Warm light, no view."""
    zf, top = Z_END, F + WING_H
    outer = [(-HALF, F), (-WING_W / 2 - 0.02, F), (-WING_W / 2 - 0.02, top + 0.02), (WING_W / 2 + 0.02, top + 0.02), (WING_W / 2 + 0.02, F), (HALF, F), (HALF, Y_LOW + 0.05), (-HALF, Y_LOW + 0.05)]
    st.add(COR, "End_Wall", plane(outer, (), "plaster-in", lambda x, y: (x, y, zf)))
    for s in (-1, 1):
        a, b = s * (WING_W / 2 + 0.11), s * HALF
        st.add(COR, "End_Wall", box(a, b, 0.28, 1.38, zf, zf + 0.010, "dado-sage"), box(a, b, F, 0.28, zf, zf + 0.018, "skirting"), box(a, b, 1.374, 1.402, zf, zf + 0.018, "frame-painted"))
    # box behind the doors keeps the warm light in; it is empty
    for q in (box(-1.3, -1.25, F, 2.7, -29.4, -28.02, "sign-ivory"), box(1.25, 1.3, F, 2.7, -29.4, -28.02, "sign-ivory"), box(-1.3, 1.3, 2.65, 2.7, -29.4, -28.02, "sign-ivory"), box(-1.3, 1.3, F, 2.7, -29.45, -29.4, "sign-ivory")):
        st.add(COR, "WingDoors_Light_Trap", q)
    d = Geo()
    for s in (-1, 1):
        x = s * (WING_W / 2 + 0.0)
        d.add(rbox(0.11, WING_H + 0.10, 0.030, 0.006, 2, "steel-brushed").move(s * (WING_W / 2 + 0.055), F + (WING_H + 0.10) / 2, zf + 0.015), box(x, x + s * 0.03, F, top, zf - 0.22, zf, "frame-dark"))
    d.add(rbox(WING_W + 0.22, 0.11, 0.030, 0.006, 2, "steel-brushed").move(0, top + 0.055, zf + 0.015), box(-WING_W / 2, WING_W / 2, top, top + 0.03, zf - 0.22, zf, "frame-dark"))
    ports, gasket = Geo(), Geo()
    lw, gap = WING_W / 2 - 0.004, 0.018
    zd = WING_Z                                 # centre plane of the leaves
    for s in (-1, 1):
        cx = s * (WING_W / 4)
        leaf = rect(-lw / 2 + 0.002, gap, lw / 2 - 0.002, WING_H - 0.004)
        pill = rrect(0, 1.52 - F, 0.28, 0.46, 0.139, 10)
        d.add(extrude(leaf, 0.044, [pill], "teak-weathered", 0.002).move(cx, F, zd))
        face = zd + 0.022
        gasket.add(extrude(rrect(0, 1.52 - F, 0.325, 0.505, 0.160, 10), 0.016, [rrect(0, 1.52 - F, 0.262, 0.442, 0.130, 10)], "rubber", 0.005).move(cx, F, face + 0.004))
        ports.add(extrude(pill, 0.007, (), "wireglass", 0.0).move(cx, F, zd))
        d.add(rbox(lw - 0.05, 0.32, 0.003, 0.001, 1, "steel-medical").move(cx, F + 0.20, face + 0.0015))
        for px in (-0.42, 0.42):
            for py in (0.055, 0.345):
                d.add(lathe([(0.0, 0.0022), (0.004, 0.002), (0.005, 0.0)], 10, "bolt", "z").move(cx + px, F + py, face + 0.003))
        yb = 1.02                                # push bar on cast end brackets
        d.add(rod((cx - 0.36, yb, face + 0.062), (cx + 0.36, yb, face + 0.062), 0.0175))
        for px in (-0.36, 0.36):
            d.add(rbox(0.045, 0.085, 0.080, 0.012, 3, "steel-brushed").move(cx + px, yb, face + 0.040))
        hx = s * (WING_W / 2 - 0.20)             # closer: body on the leaf, scissor arm up to the lintel
        yc = top - 0.10
        d.add(rbox(0.26, 0.062, 0.050, 0.010, 3, "steel-brushed").move(hx - s * 0.02, yc, face + 0.026), lathe([(0.0, 0.012), (0.015, 0.012), (0.017, 0.0)], 18, "steel-medical", "y").move(hx, yc + 0.031, face + 0.028))
        elbow = V((hx - s * 0.20, yc + 0.047, face + 0.190))
        d.add(bar((hx, yc + 0.047, face + 0.028), elbow, 0.0065, 8, "steel-brushed"), bar(elbow + V((0, 0.010, 0)), (hx - s * 0.42, yc + 0.057, face + 0.105), 0.0065, 8, "steel-brushed"),
              lathe([(0.0, 0.020), (0.012, 0.018), (0.012, 0.0)], 14, "steel-medical", "y").move(*(elbow + V((0, -0.006, 0)))), rbox(0.055, 0.050, 0.030, 0.005, 2, "steel-brushed").move(hx - s * 0.42, yc + 0.075, zf + 0.035))
        for y in (0.28, 1.13, 1.98):
            d.add(rod((s * (WING_W / 2 - 0.006), F + y - 0.06, face + 0.004), (s * (WING_W / 2 - 0.006), F + y + 0.06, face + 0.004), 0.009, "steel-medical", 12))
    gasket.add(rbox(0.016, WING_H - 0.03, 0.052, 0.004, 1, "rubber").move(0, F + gap + (WING_H - 0.03) / 2, zd + 0.004))
    for s in (-1, 1):
        d.add(rbox(0.022, WING_H - 0.40, 0.002, 0.0008, 1, "steel-medical").move(s * 0.022, F + 0.36 + (WING_H - 0.42) / 2, zd + 0.0232))
    st.add(COR, "WingDoors_Double_Teak", d, gasket)
    st.add(COR, "Portholes_WireGlass_Emissive", ports)
    st.add(COR, "UnderDoor_Bleed_Slot", box(-WING_W / 2 + 0.01, WING_W / 2 - 0.01, F + 0.001, F + gap - 0.002, zd - 0.030, zd - 0.026, "bleed"))
    plate = board(signs["wing"], 1.56, 0.17, "sign-ivory", "sign-ink", "frame-dark", 0.008, (0.50,), (0.0,))
    st.add(MED, "Wayfinding_Blades_Localized", plate.move(0, top + 0.215, zf + 0.002))


# --------------------------------------------------------------------------
# HOSP_05 props
# --------------------------------------------------------------------------
def caster(r=0.075, w=0.030):
    """Swivel caster, floor at y = 0."""
    g = lathe([(r * 0.35, -w / 2), (r * 0.94, -w / 2), (r, -w * 0.30), (r, w * 0.30), (r * 0.94, w / 2), (r * 0.35, w / 2)], 28, "rubber", "x").move(0, r, 0)
    g.add(lathe([(0.0, -w * 0.55), (r * 0.36, -w * 0.52), (r * 0.36, w * 0.52), (0.0, w * 0.55)], 20, "abs-grey", "x").move(0, r, 0))
    for s in (-1, 1):
        g.add(rbox(0.003, r * 1.25, r * 0.55, 0.001, 1, "steel-medical").move(s * (w / 2 + 0.005), r * 1.50, r * 0.18))
    g.add(rbox(w + 0.014, 0.005, r * 0.75, 0.001, 1, "steel-medical").move(0, r * 2.12, r * 0.22), lathe([(0.0, r * 2.12), (0.016, r * 2.12), (0.016, r * 2.45), (0.0, r * 2.45)], 16, "steel-medical", "y").move(0, 0, r * 0.30))
    return g


def iv_stand():
    g = Geo()
    for i in range(5):
        a = i * math.tau / 5
        d = V((math.sin(a), 0, math.cos(a)))
        g.add(tube([V((0, 0.105, 0)), d * 0.14 + V((0, 0.098, 0)), d * 0.265 + V((0, 0.068, 0))], 0.0115, 10, "steel-medical", smooth_n=8))
        g.add(lathe([(0.0, -0.013), (0.020, -0.013), (0.025, -0.008), (0.025, 0.008), (0.020, 0.013), (0.0, 0.013)], 18, "rubber", "x").rot("y", a + 0.6).move(*(d * 0.272 + V((0, 0.025, 0)))),
              rod(d * 0.272 + V((0, 0.045, 0)), d * 0.265 + V((0, 0.070, 0)), 0.006, "steel-medical", 8))
    g.add(lathe([(0.0, 0.080), (0.030, 0.082), (0.034, 0.095), (0.030, 0.118), (0.0145, 0.128)], 24, "steel-medical", "y"), rod((0, 0.10, 0), (0, 1.12, 0), 0.0125), rod((0, 1.10, 0), (0, 1.82, 0), 0.0085),
          lathe([(0.0125, 1.085), (0.019, 1.090), (0.019, 1.130), (0.0085, 1.138)], 20, "slate", "y"), rod((0.015, 1.11, 0), (0.045, 1.11, 0), 0.005, "slate", 8), ellipsoid(0.012, 0.012, 0.007, 12, 8, "slate").rot("y", pi / 2).move(0.048, 1.11, 0))
    for s in (-1, 1):
        g.add(tube([(0, 1.812, 0), (s * 0.05, 1.835, 0), (s * 0.105, 1.812, 0), (s * 0.118, 1.782, 0), (s * 0.135, 1.780, 0), (s * 0.146, 1.806, 0)], 0.0042, 8, "steel-medical", smooth_n=20))
    bag = Geo()

    def S(u, t):
        a = u * math.tau
        sq = lambda c: math.copysign(abs(c) ** 0.55, c)
        taper = min(1.0, (t / 0.10) ** 0.5 if t < 0.10 else 1.0, 0.35 + ((1 - t) / 0.10) * 0.65 if t > 0.90 else 1.0)
        return V((0.052 * sq(math.cos(a)) * taper, 0.24 * t, (0.012 + 0.012 * math.sin(pi * min(1, t * 1.25)) ** 1.2) * sq(math.sin(a)) * taper))
    bag.add(grid(S, linspace(0, 1, 33)[:-1], linspace(0.001, 1, 18), "saline", -1.0, 70, closed_u=True))
    bag.add(rbox(0.070, 0.022, 0.003, 0.001, 1, "saline").move(0, 0.245, 0), rbox(0.062, 0.085, 0.0008, 0.0003, 1, "paper-b").move(0, 0.135, 0.0245))
    bag.add(rod((0, 0.0, 0), (0, -0.030, 0), 0.004, "abs-white", 8), lathe([(0.0, -0.028), (0.008, -0.030), (0.009, -0.075), (0.0, -0.080)], 16, "acrylic-clear", "y"))
    g.add(bag.move(0.127, 1.528, 0))
    g.add(tube([(0.127, 1.448, 0), (0.118, 1.25, 0.012), (0.075, 0.92, 0.030), (0.035, 0.86, 0.030), (0.018, 0.98, 0.018), (0.016, 1.06, 0.014)], 0.0022, 6, "acrylic-clear", smooth_n=40), rbox(0.022, 0.050, 0.018, 0.004, 2, "decal-blue").move(0.112, 1.20, 0.014))
    return g


def gurney():
    """Trolley bed along Z, head end at +Z, deck 0.76 m above the floor."""
    g = Geo()
    L, W = 2.02, 0.70
    hx, hz, dk = W / 2 - 0.05, L / 2 - 0.14, 0.60
    for s in (-1, 1):
        g.add(rbox(0.045, 0.030, L - 0.14, 0.008, 2, "chassis").move(s * hx, dk, 0), rbox(0.040, 0.040, L - 0.36, 0.008, 2, "chassis").move(s * (hx - 0.02), 0.235, 0))
        for z in (-hz, hz):
            g.add(caster().move(s * (hx - 0.02), 0, z + (0.0)), rod((s * (hx - 0.02), 0.17, z), (s * (hx - 0.02), 0.235, z), 0.016, "steel-medical"))
        # X-lift arms
        g.add(bar((s * (hx - 0.05), 0.25, -0.62), (s * (hx - 0.05), dk - 0.01, 0.52), 0.016, 10, "chassis"), bar((s * (hx - 0.08), 0.25, 0.62), (s * (hx - 0.08), dk - 0.01, -0.52), 0.016, 10, "chassis"))
        # folding side rail
        x = s * (W / 2 + 0.012)
        rail = fillet_path([(x, dk + 0.02, -0.60), (x, dk + 0.40, -0.50), (x, dk + 0.40, 0.50), (x, dk + 0.02, 0.60)], 0.07)
        g.add(tube(rail, 0.0125, 14, "steel-medical"), rod((x, dk + 0.20, -0.545), (x, dk + 0.20, 0.545), 0.008))
        for z in linspace(-0.40, 0.40, 7):
            g.add(rod((x, dk + 0.01, z), (x, dk + 0.40, z), 0.0065, "steel-medical", 10))
        g.add(rbox(0.020, 0.030, 1.26, 0.005, 1, "steel-medical").move(x, dk + 0.012, 0))
    for z in (-hz, 0, hz):
        g.add(rbox(2 * hx, 0.030, 0.045, 0.006, 1, "chassis").move(0, dk - 0.002, z))
    for z in (-hz + 0.1, hz - 0.1):
        g.add(rbox(2 * hx - 0.04, 0.035, 0.045, 0.006, 1, "chassis").move(0, 0.235, z))
    g.add(rod((0, 0.24, -0.10), (0, 0.44, 0.04), 0.030, "chassis", 18), rod((0, 0.42, 0.03), (0, dk, 0.15), 0.017, "steel-medical", 16), box(-hx, hx, dk + 0.014, dk + 0.022, -L / 2 + 0.05, L / 2 - 0.05, "steel-medical"))
    g.add(rbox(0.13, 0.012, 0.06, 0.004, 1, "oxide-red").rot("x", 0.3).move(0.0, 0.17, -hz + 0.02), bar((0, 0.18, -hz + 0.05), (0, 0.235, -hz + 0.1), 0.008, 8, "steel-medical"))
    for z in (-1, 1):                            # push handles
        g.add(tube(fillet_path([(-0.22, dk + 0.01, z * (L / 2 - 0.06)), (-0.22, dk + 0.27, z * (L / 2 + 0.0)), (0.22, dk + 0.27, z * (L / 2 + 0.0)), (0.22, dk + 0.01, z * (L / 2 - 0.06))], 0.06), 0.0125, 12, "steel-medical"))
    g.add(vp.pad(W - 0.06, L - 0.10, 0.115, 0.035, 0.006, 0, "z", 0, "vinyl-mattress", 0.06, "piping").move(0, dk + 0.022, 0))
    ty = dk + 0.142

    def sheet(x, z):                             # folded cotton sheet that hangs a little over both sides
        e = abs(x) - 0.31
        y = ty + 0.004 + 0.003 * math.sin(z * 31 + x * 9) * math.sin(x * 17 + 1)
        if e > 0:
            y -= e * 1.0
            x = math.copysign(0.31 + 0.018 * math.sin(min(1.0, e / 0.05) * pi / 2) + 0.004 * math.sin(z * 40), x)
        return V((x, y, z))
    g.add(thicken(grid(sheet, linspace(-0.45, 0.45, 41), linspace(-0.88, 0.30, 60), "cotton", -1.0, 70), 0.003))
    g.add(rbox(0.66, 0.012, 0.16, 0.005, 2, "cotton").move(0, ty + 0.010, 0.24))
    pillow = Geo()

    def P(u, v):
        a, b = math.copysign(abs(u) ** 0.9, u), v
        t = max(0.0, (1 - abs(u) ** 3.0) * (1 - abs(v) ** 3.0)) ** 0.5
        return a * 0.225 * (1 - 0.06 * v * v), t, b * 0.155 * (1 - 0.05 * u * u)
    for sgn, k in ((1, 0.072), (-1, 0.028)):
        pillow.add(grid(lambda u, v: V((P(u, v)[0], sgn * k * P(u, v)[1] * (1 - (0.22 * math.exp(-(u * u + v * v) * 5) if sgn > 0 else 0)), P(u, v)[2])), linspace(-1, 1, 29), linspace(-1, 1, 23), "cotton", -sgn, 80))
    g.add(pillow.move(0, ty + 0.030, 0.72))
    return g


def oxygen():
    """Small cylinder lying in a cradle under the deck, along Z."""
    g = lathe([(0.0, -0.31), (0.050, -0.31), (0.057, -0.30), (0.057, 0.16)], 28, "slate", "z")
    g.add(lathe([(0.057, 0.16), (0.057, 0.19), (0.045, 0.235), (0.020, 0.262), (0.016, 0.275), (0.0, 0.276)], 28, "abs-white", "z"), rbox(0.030, 0.034, 0.040, 0.006, 2, "brass").move(0, 0, 0.292), rod((0, 0.015, 0.295), (0, 0.045, 0.295), 0.005, "brass", 10),
          lathe([(0.0, 0.052), (0.020, 0.052), (0.022, 0.048), (0.020, 0.044), (0.0, 0.044)], 16, "brass", "y").move(0, 0, 0.295), lathe([(0.0, 0.040), (0.021, 0.040), (0.023, 0.036), (0.023, 0.016), (0.0, 0.016)], 22, "steel-medical", "x").move(0, 0, 0.292), lathe([(0.0, 0.0405), (0.019, 0.0405)], 20, "dial-mark", "x").move(0, 0, 0.292))
    for z in (-0.20, 0.10):
        g.add(tube([(0.060 * math.cos(a), 0.060 * math.sin(a), z) for a in linspace(0, math.tau, 25)[:-1]], 0.004, 6, "steel-medical", closed=True))
        g.add(rbox(0.16, 0.012, 0.030, 0.002, 1, "chassis").move(0, -0.064, z))
    return g


def monitor():
    """Vital-signs display with an abstract trace; facing +Z, wall 0.24 m behind."""
    g = merge(rbox(0.38, 0.28, 0.08, 0.018, 3, "slate"), rbox(0.335, 0.215, 0.004, 0.001, 1, "ecg-screen").move(0, 0.014, 0.0395))
    for i in range(5):
        g.add(lathe([(0.0, 0.004), (0.006, 0.004), (0.007, 0.0)], 12, "abs-grey", "z").move(-0.10 + 0.05 * i, -0.115, 0.040))
    for y in linspace(-0.07, 0.10, 6):
        g.add(rbox(0.325, 0.0006, 0.0004, 0.0001, 1, "abs-grey").move(0, y, 0.0418))
    pts = []
    for i in range(241):
        x = i / 240
        t = (x * 3.0) % 1.0
        y = 0.010 * math.exp(-((t - 0.24) / 0.035) ** 2) - 0.012 * math.exp(-((t - 0.375) / 0.010) ** 2) + 0.070 * math.exp(-((t - 0.40) / 0.011) ** 2) - 0.020 * math.exp(-((t - 0.430) / 0.012) ** 2) + 0.016 * math.exp(-((t - 0.62) / 0.05) ** 2)
        pts.append((-0.155 + 0.31 * x, 0.012 + y, 0.0424))
    g.add(sweep(pts, rect(-0.0011, -0.0004, 0.0011, 0.0004), "phosphor", up=(0, 0, 1)), ellipsoid(0.0045, 0.0045, 0.0008, 14, 6, "phosphor").move(0.145, 0.098, 0.0420))
    g.add(rbox(0.10, 0.10, 0.012, 0.004, 1, "steel-brushed").move(0, 0, -0.046), bar((0, 0, -0.05), (0.10, 0, -0.14), 0.014, 12, "steel-brushed"), ellipsoid(0.021, 0.026, 0.021, 14, 10, "steel-brushed").move(0.10, 0, -0.14))
    return g


def notice_board():
    g = rbox(1.05, 0.72, 0.012, 0.002, 1, "cork").move(z=0.006)
    for s in (-1, 1):
        g.add(rbox(0.024, 0.744, 0.030, 0.004, 1, "steel-brushed").move(s * 0.525, 0, 0.015), rbox(1.05, 0.024, 0.030, 0.004, 1, "steel-brushed").move(0, s * 0.360, 0.015))
    for x, y, w, h, r, m in ((-0.34, 0.08, 0.21, 0.297, 0.02, "paper-a"), (-0.07, 0.10, 0.21, 0.297, -0.015, "paper-b"), (0.22, 0.06, 0.297, 0.21, 0.01, "paper-c"), (-0.22, -0.22, 0.21, 0.148, -0.03, "paper-a")):
        g.add(rbox(w, h, 0.0008, 0.0003, 1, m).rot("z", r).move(x, y, 0.0128), lathe([(0.0, 0.007), (0.005, 0.006), (0.006, 0.0)], 12, "oxide-red", "z").move(x, y + h * 0.45, 0.013))
    g.add(rbox(0.16, 0.20, 0.003, 0.001, 1, "paper-b").move(0.25, -0.215, 0.0145), rbox(0.05, 0.016, 0.008, 0.003, 1, "steel-medical").move(0.25, -0.118, 0.018))
    return g


def sanitizer():
    g = merge(rbox(0.12, 0.24, 0.092, 0.022, 4, "abs-white").move(z=0.048), rbox(0.030, 0.10, 0.010, 0.004, 2, "gel").move(0, 0.035, 0.092), rbox(0.085, 0.030, 0.040, 0.010, 3, "slate").rot("x", 0.3).move(0, -0.098, 0.088), rod((0, -0.115, 0.058), (0, -0.142, 0.058), 0.006, "slate", 10))
    g.add(rbox(0.11, 0.004, 0.09, 0.002, 1, "steel-medical").move(0, -0.235, 0.050), rbox(0.11, 0.012, 0.004, 0.001, 1, "steel-medical").move(0, -0.230, 0.094), rbox(0.05, 0.13, 0.004, 0.001, 1, "steel-medical").move(0, -0.175, 0.002))
    return g


def extinguisher():
    """Recessed cabinet front at z = 0 facing +Z, niche behind, centred on the opening."""
    _z, hw, hh = CABINET
    g = extrude(rect(-hw - 0.035, -hh - 0.035, hw + 0.035, hh + 0.035), 0.016, [rect(-hw + 0.012, -hh + 0.012, hw - 0.012, hh - 0.012)], "oxide-red", 0.004).move(z=0.010)
    g.add(rbox(2 * hw - 0.02, 2 * hh - 0.02, 0.004, 0.001, 1, "acrylic-clear").move(z=0.004), rbox(0.020, 0.075, 0.018, 0.005, 2, "steel-medical").move(hw - 0.012, 0, 0.026))
    e = lathe([(0.0, 0.0), (0.060, 0.0), (0.066, 0.010), (0.066, 0.40), (0.056, 0.45), (0.024, 0.478), (0.020, 0.50), (0.0, 0.50)], 32, "oxide-red", "y")
    e.add(rbox(0.036, 0.040, 0.036, 0.006, 2, "brass").move(0, 0.515, 0), rbox(0.022, 0.012, 0.115, 0.004, 2, "slate").rot("x", -0.22).move(0, 0.555, 0.035), rbox(0.022, 0.010, 0.10, 0.004, 2, "slate").move(0, 0.530, 0.040), lathe([(0.0, 0.010), (0.014, 0.010), (0.015, 0.0)], 18, "steel-medical", "z").move(0, 0.512, 0.018), lathe([(0.0, 0.0105), (0.012, 0.0105)], 16, "dial-mark", "z").move(0, 0.512, 0.018),
          tube([(0.018, 0.512, 0), (0.075, 0.49, 0.015), (0.088, 0.38, 0.025), (0.082, 0.20, 0.030), (0.078, 0.10, 0.030)], 0.0085, 10, "rubber", smooth_n=20), lathe([(0.009, 0.0), (0.014, -0.055), (0.0, -0.056)], 14, "rubber", "y").move(0.078, 0.10, 0.030), rbox(0.075, 0.13, 0.001, 0.0004, 1, "paper-a").move(0, 0.24, 0.0665))
    g.add(e.move(0, -hh + 0.004, -0.085))
    return g


def electrical(ceiling_y):
    """Panel facing +Z with its centre at the origin; conduits end inside the ceiling."""
    g = merge(rbox(0.52, 0.68, 0.15, 0.010, 2, "powder-grey").move(z=0.075), rbox(0.48, 0.64, 0.010, 0.004, 2, "powder-grey").move(z=0.155))
    for y in (-0.22, 0.22):
        g.add(rod((-0.247, y - 0.035, 0.156), (-0.247, y + 0.035, 0.156), 0.006, "steel-medical", 10))
    g.add(lathe([(0.0, 0.006), (0.014, 0.006), (0.016, 0.0)], 20, "steel-medical", "z").move(0.20, 0.02, 0.160), rbox(0.003, 0.016, 0.002, 0.0005, 1, "gap").move(0.20, 0.02, 0.1665))
    tri = lambda r: [(r * math.cos(a), r * math.sin(a)) for a in (pi / 2, pi / 2 + 2 * pi / 3, pi / 2 + 4 * pi / 3)]
    g.add(fill(round_poly(tri(0.075), 0.010, 3), (), "hazard-yellow", z=0.1605), fill([(0.008, 0.045), (-0.018, 0.002), (0.0, 0.002), (-0.008, -0.034), (0.020, 0.012), (0.002, 0.012)], (), "plate-ink", z=0.1610))
    for x in (-0.14, 0.0, 0.14):
        g.add(rod((x, 0.33, 0.055), (x, ceiling_y + 0.03, 0.055), 0.0135, "steel-galvanized-bolt", 14), lathe([(0.022, 0.0), (0.022, 0.020), (0.0135, 0.024)], 18, "steel-galvanized-bolt", "y").move(x, 0.34, 0.055))
        for y in (0.62, 1.12):
            g.add(rbox(0.050, 0.014, 0.018, 0.003, 1, "steel-galvanized-bolt").move(x, y, 0.058), rbox(0.030, 0.014, 0.050, 0.003, 1, "steel-galvanized-bolt").move(x, y, 0.025))
    return g


def props(st, signs):
    st.copies(MED, "IV_Stand", iv_stand(), [at(DRIPS[0][0], F, DRIPS[0][1], 0.5), at(DRIPS[1][0], F, DRIPS[1][1], 2.3)])
    st.copies(MED, "Gurney_Stretcher_West", gurney(), [at(GURNEY_AT[0], F, *GURNEY_AT[1:])])
    st.copies(MED, "O2_Cylinder", oxygen(), [at(GURNEY_AT[0], F, *GURNEY_AT[1:]) @ Matrix.Translation((0.12, 0.325, -0.36))])
    st.copies(MED, "Monitor_Cart_ECG_Glow", monitor(), [at(1.96, 1.52, -14.2, -pi / 2 + math.radians(18))])
    st.add(MED, "Monitor_Wall_Bracket", rbox(0.020, 0.16, 0.10, 0.004, 1, "steel-brushed").move(HALF - 0.012, 1.52, -14.26))
    st.copies(MED, "NoticeBoards", notice_board(), [at(-HALF + 0.001, 1.78, -14.05, pi / 2), at(HALF - 0.001, 1.78, -10.2, -pi / 2)])
    st.copies(MED, "Sanitizer_Stations", sanitizer(), [at(s * (HALF - 0.010), 1.36, z + 0.74, -s * pi / 2) for s in (-1, 1) for z, _room in WARDS[s]])
    st.copies(MED, "Fire_Extinguisher", extinguisher(), [at(HALF - 0.010, 1.15, CABINET[0], -pi / 2)])
    st.copies(MED, "Electrical_Panel_Conduits", electrical(Y_LOW - 1.75), [at(-HALF + 0.001, 1.75, -21.62, pi / 2)])
    x = Geo()                                    # exit blade hangs from the ceiling step
    x.add(rbox(0.62, 0.22, 0.040, 0.008, 2, "steel-brushed"), rbox(0.590, 0.190, 0.004, 0.001, 1, "exit-card").move(z=0.020), line_of_text(signs["exit"][0], 0.105, "sign-ivory", 0.52).move(0, 0, 0.0226))
    for sx in (-0.22, 0.22):
        x.add(rod((sx, 0.11, 0), (sx, Y_HALL - 2.68, 0), 0.005, "steel-brushed", 8))
    st.add(MED, "Wayfinding_Blades_Localized", x.move(0, 2.68, -20.58 - 0.04))


# --------------------------------------------------------------------------
# HOSP_02, 06, 07, 00
# --------------------------------------------------------------------------
def ambulance(st, args):
    """The hero ambulance from the vehicle set, tyres on y = 0."""
    opts = BuildOptions(locale=args.locale, siren_time=args.time, wetness=0.35, dust=0.18, detail=args.ambulance_detail,
                        texture_res=args.texture_res, use_ambientcg=not args.no_scans)
    st.amb_lib = MaterialLibrary(opts, prefix="amb-")
    objs = build_ambulance.make_rig(opts).build(st.amb_lib, st.cols[AMB])
    root = objs["Vehicle_Root"]
    x, z, yaw = AMBULANCE
    root.matrix_world = C4 @ at(x, 0, z, yaw) @ C4.inverted()
    root.name = "Ambulance_GJ05_Body"
    st.objects[root.name] = root
    st.wheels = [objs[w] for w in VEHICLES["ambulance"].wheels]


def figures(st, args):
    lib = st.lib
    common = {"skin": lib("skin"), "eye": lib("eye-white"), "hair": lib("hair-black")}
    col = st.cols[CHR]
    st.father, st.father_p = people.make_person("Father_Seated_BenchB", "father", col, dict(common, top=lib("shirt"), trousers=lib("trousers"), shoe=lib("shoe")), sleeve=1.42)
    st.nurse, st.nurse_p = people.make_person("Nurse_Walking_Corridor", "nurse", col, dict(common, top=lib("scrub"), trousers=lib("scrub-white"), shoe=lib("shoe-white")), sleeve=0.72, tunic=True, bun=True)
    st.objects.update({st.father.name: st.father, st.nurse.name: st.nurse})


NURSE_SPEED = 1.32  # same walk as layout.ts


def pose_figures(st, t, frame=None):
    glance = smooth(6.2, 7.0, t) * smooth(8.8, 8.0, t)          # one look toward the shut doors
    people.apply_pose(st.father, st.father_p, people.solve_pose(st.father_p, "wait", t, seat=0.445, stoop=0.42, look=(lerp(0.62, 0.12, glance), 0.75 * glance)), frame)
    st.father.matrix_world = C4 @ at(FATHER_AT[0], F, FATHER_AT[1], pi / 2) @ C4.inverted()
    people.apply_pose(st.nurse, st.nurse_p, people.solve_pose(st.nurse_p, "walk", t, speed=NURSE_SPEED, phase=0.08, sole=0.0025), frame)
    st.nurse.matrix_world = C4 @ at(0.42, F, -4.5 - NURSE_SPEED * t, pi) @ C4.inverted()
    if frame is not None:
        st.nurse.keyframe_insert("location", frame=frame)


def mote(i, t):
    """Slow closed-form drift inside a light pool; 3 to 7 cm/s."""
    r = lambda k: hash_float01(i, 900 + k)
    zone = i % 6
    if zone == 5:
        c, size = (0.0, 1.9, 0.5), (3.0, 1.4, 1.6)
    else:
        c, size = (0.0, 1.75, FIXTURES[zone]), (1.15, 1.15, 0.95)
    p = [c[k] + (r(k) * 2 - 1) * size[k] for k in range(3)]
    a = [0.10 + 0.10 * r(3 + k) for k in range(3)]
    w = [0.16 + 0.16 * r(6 + k) for k in range(3)]
    return V((p[k] + a[k] * math.sin(math.tau * (w[k] * t + r(9 + k))) for k in range(3)))


def atmosphere(st, args):
    mat = bpy.data.materials.new("hosp-dust-scatter")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out, vol = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeVolumeScatter")
    vol.inputs["Density"].default_value, vol.inputs["Anisotropy"].default_value = 0.004, 0.62
    nt.links.new(vol.outputs[0], out.inputs["Volume"])
    me = bpy.data.meshes.new("VOL_Corridor_DustScatter_Box")
    a, b = V((-LOBBY + 0.01, F + 0.003, Z_END + 0.02)), V((LOBBY - 0.01, Y_LOBBY - 0.03, Z_GLASS - 0.12))
    vs = [bl((x, y, z)) for x in (a.x, b.x) for y in (a.y, b.y) for z in (a.z, b.z)]
    me.from_pydata(vs, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    me.materials.append(mat)
    ob = st.link(ATM, bpy.data.objects.new(me.name, me))
    ob.display_type = "WIRE"
    ob.hide_render = args.no_volume
    # motes: very faint soft spheres
    m = bpy.data.materials.new("hosp-mote")
    m.use_nodes = True
    n = Nodes(m.node_tree)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.8, 0.8, 0.76, 1)
    face = n.new("ShaderNodeLayerWeight").outputs["Facing"]
    n.put(n.op("MULTIPLY", n.op("POWER", n.op("SUBTRACT", 1.0, face), 2.0), 0.16), bsdf.inputs["Alpha"])
    st.motes = []
    for i in range(80):
        r = 0.002 + 0.0025 * hash_float01(i, 950)
        me = _mesh("Dust_Mote", Set._node("m", ellipsoid(r, r, r, 10, 6, "x")), lambda k: m)
        ob = st.link(ATM, bpy.data.objects.new("Dust_Mote_%02d" % i, me))
        ob.visible_shadow = False
        ob.location = bl(mote(i, args.time))
        st.motes.append(ob)


def lamp(st, name, kind, pos, energy, color, target=None, col=CAM, **props):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    for k, v in props.items():
        setattr(data, k, v)
    ob = bpy.data.objects.new(name, data)
    ob.location = bl(pos)
    if target is not None:
        ob.rotation_euler = (bl(target) - bl(pos)).to_track_quat("-Z", "Y").to_euler()
    ob.visible_camera = False
    return st.link(col, ob)


def _black_body(k):
    """Linear RGB of a black body (Tanner Helland fit)."""
    t = k / 100
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.1 * (t - 60) ** -0.0755
    b = 255 if t >= 66 else 0 if t <= 19 else 138.5 * math.log(t - 10) - 305.04
    lin = [max(0, min(255, c)) / 255 for c in (r, g, b)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in lin]
    return lin


def kelvin(k, white=5300):
    """Lamp colour as a camera balanced for `white` records it, so 4800 K tubes stay near neutral."""
    c = [a / b for a, b in zip(_black_body(k), _black_body(white))]
    return tuple(v / max(c) for v in c)


TROFFER_WATTS = 46.0


def lights(st, args):
    """Separate cool pools inside, one warm sealed threshold; outside either the night or a grey late afternoon."""
    is_night, H = st.lib.night, sys.modules[__name__]
    K = lambda k: kelvin(k, 4350 if is_night else 5300)       # at night the camera is balanced so 4700 K tubes read cool-neutral
    if is_night:
        choice = args.night_sky
        night.world(H, (night.night_sky_file() or "") if choice == "auto" else "" if choice == "generated" else choice)
        night.lamps(H, st, args, K)
    else:
        if args.sky:
            from . import chapter_skies
            chapter_skies.sky(args.sky, "generated" if args.no_scans else "auto")
        else:
            dusk(st)
    night.tired_lamp(H, st)
    night.set_flicker(st, round(args.time * args.fps), args.fps)
    night.drops(H, st, args.time)
    st.troffers = []
    for i, z in enumerate(FIXTURES):
        y = Y_LOBBY if z > Z_LOBBY else Y_HALL if z > Z_DROP else Y_LOW
        ob = lamp(st, "AREA_Troffer_%d" % i, "AREA", (0, y - 0.008, z), TROFFER_WATTS * POOL[i] * compute_tube_flicker(args.time, i), K(3300 if is_night and i == 0 else 4700), (0, 0, z),
                  shape="RECTANGLE", size=1.10, size_y=0.22, spread=math.radians(95))
        ob.rotation_euler = (0, 0, 0)            # a lamp without rotation already points down
        st.troffers.append(ob)
    ob = lamp(st, "AREA_WingDoor_WarmBleed", "AREA", (0, 1.45, -29.2), 24.0, K(2850), (0, 1.35, -27.0), shape="RECTANGLE", size=1.9, size_y=2.2)
    slot = lamp(st, "AREA_UnderDoor_Slot", "AREA", (0, F + 0.012, WING_Z + 0.026), 1.6, K(2850), (0, F + 0.004, -26.0), shape="RECTANGLE", size=1.86, size_y=0.012)
    for s in (-1, 1):                            # soft glow leaving each porthole
        lamp(st, "AREA_Porthole_%s" % ("L" if s > 0 else "R"), "AREA", (s * WING_W / 4, 1.52, WING_Z + 0.034), 1.5, K(2850), (s * WING_W / 4, 1.40, -26.0), shape="ELLIPSE", size=0.26, size_y=0.44)
    for i, (x, z) in enumerate([(x, z) for x in (-3.2, 0.0, 3.2) for z in (0.45, 3.35)]):
        lamp(st, "SPOT_Portico_%d" % i, "SPOT", (x, 3.63, z), 42.0 if is_night else 95.0, K(3400), (x, 0, z), spot_size=1.6, spot_blend=0.7, shadow_soft_size=0.06)
    # wall washer over the reception panel, the one warm practical in the lobby
    lamp(st, "AREA_Reception_Washer", "AREA", (LOBBY - 0.34, Y_LOBBY - 0.10, -6.35), 30.0, K(3400), (LOBBY - 0.02, 2.0, -6.35), shape="RECTANGLE", size=2.5, size_y=0.06)
    red, blue = beacon(args.time)
    x, z, yaw = AMBULANCE
    m = at(x, 0, z, yaw)
    st.beacons, st.beacon_watts = [], night.STROBE_WATTS if is_night else 40.0
    for name, sx, col, k in (("PT_AmbBeacon_Red", -0.45, "#E02A22", red), ("PT_AmbBeacon_Blue", 0.45, "#2462D8", blue)):
        p = m @ V((sx, 2.60, 1.02))
        st.beacons.append(lamp(st, name, "POINT", p, st.beacon_watts * k, srgb(col)[:3], shadow_soft_size=0.10))


def dusk(st):
    """The grey late afternoon of the first version, kept for `--time-of-day day`."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Hospital_Dusk")
    scene.world = world
    world.use_nodes = True
    n = Nodes(world.node_tree)
    bg = world.node_tree.nodes["Background"]
    sky = n.new("ShaderNodeTexSky")
    elevation, azimuth = math.radians(17), math.radians(215)
    if "NISHITA" in [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]:
        sky.sky_type = "NISHITA"
        sky.sun_disc, sky.sun_elevation, sky.sun_rotation = False, elevation, azimuth
        sky.air_density, sky.dust_density = 1.6, 2.4
    grey = n.new("ShaderNodeHueSaturation")      # thin overcast: most of the blue is gone
    grey.inputs["Saturation"].default_value = 0.42
    n.put(sky.outputs[0], grey.inputs["Color"])
    n.put(grey.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.085
    d = V((math.sin(azimuth) * math.cos(elevation), math.sin(elevation), -math.cos(azimuth) * math.cos(elevation)))
    lamp(st, "SUN_Nishita_Exterior", "SUN", d * 30, 0.55, kelvin(5200), (0, 0, 0), angle=math.radians(9))


# The upright and the wide film walk in on different lines, so each camera has the keys of its own shape.
MOVING = {"CAM_Hosp_Portrait_9x16": stage_source.camera_keys(True), "CAM_Hosp_Landscape_16x9": stage_source.camera_keys(False)}


def cam_path(t, name):
    """Same curve as hospitalCamera() in layout.ts: a Hermite pass through every key, at rest at both ends."""
    ks = [(k["t"], (*k["eye"], *k["at"], k["lens"])) for k in MOVING[name]]
    last = len(ks) - 1
    tt = min(ks[last][0], max(0.0, t))
    i = 0
    while i < last - 1 and tt > ks[i + 1][0]:
        i += 1

    def slope(n, c):
        if n in (0, last):
            return 0.0
        d0 = (ks[n][1][c] - ks[n - 1][1][c]) / (ks[n][0] - ks[n - 1][0])
        d1 = (ks[n + 1][1][c] - ks[n][1][c]) / (ks[n + 1][0] - ks[n][0])
        return 0.0 if d0 * d1 <= 0 else 2 * d0 * d1 / (d0 + d1)

    (ta, a), (tb, b) = ks[i], ks[i + 1]
    h = tb - ta
    u = (tt - ta) / h
    u2, u3 = u * u, u ** 3
    v = [(2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * slope(i, c) + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * slope(i + 1, c) for c in range(7)]
    # The operator breathes: never more than 0.008 rad.
    yaw = 0.0032 * math.sin(t * 0.73) + 0.0014 * math.sin(t * 1.87 + 1)
    pitch = 0.0026 * math.sin(t * 0.91 + 0.6) + 0.001 * math.sin(t * 2.3)
    reach = math.hypot(v[3] - v[0], v[5] - v[2])
    return V(v[:3]), V((v[3] + yaw * reach, v[4] + pitch * reach, v[5])), v[6]


def aim(ob, pos, target, lens):
    ob.location = bl(pos)
    ob.rotation_euler = (bl(target) - bl(pos)).to_track_quat("-Z", "Y").to_euler()
    ob.data.lens = lens


def cameras(st, args):
    for name, (p, t, lens, _size) in VIEWS.items():
        ob = st.link(CAM, bpy.data.objects.new("CAM_QA_" + name, bpy.data.cameras.new("CAM_QA_" + name)))
        aim(ob, p, t, lens)
    st.moving = []
    for name in MOVING:
        ob = st.link(CAM, bpy.data.objects.new(name, bpy.data.cameras.new(name)))
        aim(ob, *cam_path(args.time, name))
        st.moving.append(ob)
    # lensMmToFovDeg() of the preview: 36 mm along an upright frame, but 24 mm (not 20.25) over the height of a wide one
    ob.data.sensor_fit, ob.data.sensor_height = "VERTICAL", 24.0
    for ob in st.cols[CAM].objects:
        if ob.type == "CAMERA":
            ob.data.clip_start, ob.data.clip_end = 0.03, 300


def animate(st, args):
    """Keyframes for the whole opening. Flicker is keyed on every frame, held, exactly as the previz shows it."""
    scene = bpy.context.scene
    fps, last = args.fps, int(round(args.seconds * args.fps))
    scene.render.fps, scene.frame_start, scene.frame_end = fps, 0, last
    level = st.lib("tube-2").node_tree.nodes["Level"].outputs[0] if "tube-2" in st.lib.cache else None
    # the coloured domes carry their own light; at build time they were set for `args.time`
    domes = []
    if hasattr(st, "amb_lib"):
        for key, colour in (("siren-red", "red"), ("siren-blue", "blue"), ("siren-amber", "amber")):
            if key in st.amb_lib.cache:
                socket = st.amb_lib(key).node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
                domes.append((socket, colour, socket.default_value / lightbar_pulse(args.time)[colour]))
    for mat in bpy.data.materials:               # rain rings run on the shot's own clock
        clock = mat.node_tree and mat.node_tree.nodes.get("Time")
        if clock:
            for f, t in ((0, 0.0), (last, last / fps)):
                clock.outputs[0].default_value = t
                clock.outputs[0].keyframe_insert("default_value", frame=f)
            for fc in mat.node_tree.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"
    for f in range(last + 1):
        t = f / fps
        k = compute_tube_flicker(t, 2)
        st.troffers[2].data.energy = TROFFER_WATTS * POOL[2] * k
        st.troffers[2].data.keyframe_insert("energy", frame=f)
        level.default_value = k
        level.keyframe_insert("default_value", frame=f)
        for ob, b in zip(st.beacons, beacon(t)):
            ob.data.energy = st.beacon_watts * b
            ob.data.keyframe_insert("energy", frame=f)
        for socket, colour, full in domes:
            socket.default_value = full * lightbar_pulse(t)[colour]
            socket.keyframe_insert("default_value", frame=f)
        night.set_flicker(st, f, fps, key=True)
        for i, ob in enumerate(st.drops):
            ob.location = bl(night.drop_at(i, t))
            ob.keyframe_insert("location", frame=f)
        if f % 2 == 0 or f == last:
            if not args.no_people:
                pose_figures(st, t, f)
            for ob in st.moving:
                aim(ob, *cam_path(t, ob.name))
                for path in ("location", "rotation_euler"):
                    ob.keyframe_insert(path, frame=f)
                ob.data.keyframe_insert("lens", frame=f)
        if f % (fps // 2) == 0:
            for i, ob in enumerate(st.motes):
                ob.location = bl(mote(i, t))
                ob.keyframe_insert("location", frame=f)
    held = [st.troffers[2].data.animation_data.action, st.lib("tube-2").node_tree.animation_data.action] + night.flicker_actions(st)
    held += [ob.data.animation_data.action for ob in st.beacons] + [socket.id_data.animation_data.action for socket, _c, _k in domes]
    held += [ob.animation_data.action for ob in st.drops]
    for action in held:
        for fc in action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"


# --------------------------------------------------------------------------
# Checks
# --------------------------------------------------------------------------
def lowest(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    z = min((e.matrix_world @ v.co).z for v in me.vertices)
    e.to_mesh_clear()
    return z


def check(st, now=0.8):
    """Assertions on the finished scene; returns a report."""
    H = sys.modules[__name__]
    rep = {"typescript_parity": stage_source.check_parity(600, 30, compute_tube_flicker), "sign": night.check_sign(H, st, st.locale), "flicker_dips": flicker_dips(), "collections": {n: len(c.objects) for n, c in st.cols.items()}}
    assert_flicker()
    for lines in (l for s in SIGNS.values() for l in s.values()):
        for text in lines:
            audit_text(text)
    if any(n == 0 for k, n in rep["collections"].items() if k not in st.skipped):
        raise AssertionError("Empty collection: %s" % rep["collections"])
    ground = {}
    for name in ("IV_Stand_01", "IV_Stand_02", "Gurney_Stretcher_West", "GangBench_West_A", "GangBench_West_B", "Waste_Bin", "Snake_Plant", "Reception_Counter_L"):
        ground[name] = round((lowest(st.objects[name]) - F) * 1000, 2)
    for w in getattr(st, "wheels", ()):
        ground["Ambulance_" + w.name] = round(lowest(w) * 1000, 2)
    for arm in (getattr(st, "father", None), getattr(st, "nurse", None)):
        if arm:
            ground[arm.name] = round((min(lowest(c) for c in arm.children) - F) * 1000, 2)
    rep["lowest_point_mm"] = ground
    for name, mm in ground.items():
        limit = 12.0 if name in ("Father_Seated_BenchB", "Nurse_Walking_Corridor") else 4.0
        if abs(mm) > limit:
            raise AssertionError("%s is %.1f mm off the floor" % (name, mm))
    if getattr(st, "nurse", None):               # a full stride and more: a foot on the floor in every pose, never through it
        steps = []
        for i in range(16):
            pose_figures(st, 0.04 + i * 0.09)
            bpy.context.view_layer.update()
            steps.append(round((min(lowest(c) for c in st.nurse.children) - F) * 1000, 1))
        pose_figures(st, now)
        bpy.context.view_layer.update()
        rep["nurse_walk_mm"] = steps
        if min(steps) < -4 or max(steps) > 12:
            raise AssertionError("The walking nurse leaves the floor: %s mm" % steps)
    doors = st.objects["WingDoors_Double_Teak"]
    me = doors.data
    teak = [i for i, m in enumerate(me.materials) if m.name.startswith("hosp-teak")]
    xs = [me.vertices[i].co.x for p in me.polygons if p.material_index in teak for i in p.vertices]
    rep["wing_door_gap_mm"] = round((min(x for x in xs if x > 0) - max(x for x in xs if x < 0)) * 1000, 1)
    if rep["wing_door_gap_mm"] > 10 or doors.animation_data:
        raise AssertionError("The wing doors must stay shut")
    rep["triangles"] = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    return rep


# --------------------------------------------------------------------------
# Entry point
# --------------------------------------------------------------------------
def build_set(args):
    set_detail("hero")
    lib = HospitalMaterials(BuildOptions(dust=0.0, texture_res=args.texture_res, use_ambientcg=not args.no_scans), args.time, args.fps, args.time_of_day == "night")
    st = Set(lib)
    st.skipped, st.locale = set(), args.locale
    signs = SIGNS[args.locale]
    exterior(st, signs, hash_float01, args.locale)
    lobby(st, signs)
    corridor(st, signs)
    ceiling(st)
    props(st, signs)
    st.build()
    if args.no_ambulance:
        st.skipped.add(AMB)
    else:
        ambulance(st, args)
    set_detail("hero")
    if args.no_people:
        st.skipped.add(CHR)
    else:
        figures(st, args)
        pose_figures(st, args.time)
    atmosphere(st, args)
    lights(st, args)
    cameras(st, args)
    bpy.context.view_layer.update()
    return st


def parse(argv):
    ap = argparse.ArgumentParser(description="Hospital opening set (Cycles)")
    ap.add_argument("--views", default="", help="comma separated: %s, move_portrait, move_landscape" % ", ".join(VIEWS))
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--time-of-day", default="night", choices=("night", "day"))
    ap.add_argument("--sky", choices=("monsoon", "afternoon", "dusk"), help="a sky of the later chapters (chapter_skies.py); means --time-of-day day")
    ap.add_argument("--night-sky", default="auto", help="auto: a cached CC0 night panorama, else the generated sky; generated; or a file")
    ap.add_argument("--still", action="store_true", help="one draft of every main night view: %s" % STILLS)
    ap.add_argument("--aspect", choices=("portrait", "landscape"), help="with --still: only the views of this shape")
    ap.add_argument("--time", type=float, default=0.8, help="seconds into the shot")
    ap.add_argument("--size", help="WxH; default is a third of the delivery frame")
    ap.add_argument("--samples", type=int, default=48)
    ap.add_argument("--approved", action="store_true", help="needed above 64 samples")
    ap.add_argument("--exposure", type=float, default=0.0)
    ap.add_argument("--tag", default="")
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--texture-res", default="2K", choices=("1K", "2K", "4K", "8K"))
    ap.add_argument("--no-scans", action="store_true", help="procedural surfaces only")
    ap.add_argument("--no-volume", action="store_true")
    ap.add_argument("--no-ambulance", action="store_true")
    ap.add_argument("--no-people", action="store_true", help="leave HOSP_06 empty for MPFB2 heroes")
    ap.add_argument("--ambulance-detail", default="hero", choices=("hero", "web"))
    ap.add_argument("--animate", action="store_true", help="key the opening: camera, flicker, beacons, nurse, dust")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--seconds", type=float, default=SECONDS)
    ap.add_argument("--save-blend", action="store_true")
    ap.add_argument("--check", action="store_true", help="assertions only")
    a = ap.parse_args(argv)
    if a.sky:
        a.time_of_day = "day"
    if a.samples > 64 and not a.approved:
        ap.error("more than 64 samples needs --approved")
    known = set(VIEWS) | {"move_portrait", "move_landscape"}
    a.views = [v for v in (a.views or (STILLS if a.still else "")).split(",") if v]
    if a.still and a.aspect:
        a.views = [v for v in a.views if (VIEWS[v][3][0] < VIEWS[v][3][1]) == (a.aspect == "portrait")]
    if set(a.views) - known:
        ap.error("unknown view %s" % sorted(set(a.views) - known))
    return a


def main():
    args = parse(script_args())
    assert_flicker()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    st = build_set(args)
    print("[hospital] checks", json.dumps(check(st, args.time), ensure_ascii=False))
    if st.lib.textures_used:
        print("[hospital] scans", st.lib.textures_used)
    if args.animate:
        animate(st, args)
        bpy.context.scene.frame_set(int(round(args.time * args.fps)))
    if args.save_blend:
        path = os.path.join(output_dir("assets", "hospital"), "hospital_set_%s.blend" % args.locale)
        bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        print("[hospital] saved", path)
    if args.check:
        return
    scene, device = bpy.context.scene, pick_device() if args.gpu else "CPU"
    out = output_dir("qa", "hospital")
    for view in args.views:
        if view in VIEWS:
            cam, size = "CAM_QA_" + view, VIEWS[view][3]
        else:
            cam, size = ("CAM_Hosp_Portrait_9x16", (1080, 1920)) if view.endswith("portrait") else ("CAM_Hosp_Landscape_16x9", (1920, 1080))
        w, h = (int(v) for v in args.size.split("x")) if args.size else (size[0] // 3, size[1] // 3)
        if (w > h) != (size[0] > size[1]):
            w, h = h, w                          # one --size serves both orientations
        configure(w, h, args.samples, device)
        c = scene.cycles
        c.volume_bounces, c.max_bounces, c.diffuse_bounces = 1, 10, 4
        scene.view_settings.exposure = args.exposure
        scene.camera = bpy.data.objects[cam]
        scene.render.filepath = os.path.join(out, "hosp_%s%s.png" % (view, args.tag))
        bpy.ops.render.render(write_still=True)
        print("[hospital] wrote", scene.render.filepath)


if __name__ == "__main__":
    main()
