"""The night outside the hospital (22:00-02:00): sky, wet ground, lit name board, street lamps and strobes.

Used by `hospital_set_build.py`, which passes itself in as `H` for its small geometry and node helpers.
Sizes, words and flicker times come from the TypeScript stage through `stage_source.py`; nothing is copied here.

The badge is a white plus on a teal disc with a green ring. A red cross on white belongs to the Red Cross and the
Geneva Conventions and must never be drawn; `check_sign` refuses a red plus or a plain white ground.
"""
from __future__ import annotations

import glob
import math
import os

import bpy  # type: ignore
from mathutils import Matrix  # type: ignore

from . import stage_source as src
from .vehicles.indic_text import glyph_contours
from .vehicles.vehicle_config import audit_text, cc0_dir, font_dir
from .vehicles.vehicle_geometry import Geo, V, circle, ellipsoid, extrude, glyph_mesh, lathe, linspace, pi, rbox, rect, round_poly
from .vehicles.vehicle_materials import srgb

BOX = src.SIGN_BOX
SW, SH, SY, SZ, SD = (BOX[k] for k in ("w", "h", "y", "z", "depth"))
BADGE_X, BADGE_R = -1.27, 0.44                  # same badge and word columns as nightSign.tsx
WORDS_X0, WORDS_X1 = -0.72, 1.75
RAISE = 0.016                                   # the letters stand this far off the acrylic
RAILS = (0.24, 0.70, 1.16)                      # LED rails behind the face, metres above its lower edge
WARM, ORANGE, ARC = (1.0, 0.93, 0.80), (1.0, 0.27, 0.045), (0.62, 0.78, 1.0)
LETTER, AMBER_POWER = 3.4, 1.9
LETTER_WATTS, BOARD_WATTS = 26.0, 34.0
STROBE_WATTS = 620.0
MOON = V((-0.36, 0.78, 0.46)).normalized()      # Blender axes: above the roof line, left of the middle
LAMP_HEAD, LAMP_REACH, SODIUM = 6.3, 1.55, "#FFB06A"
DRIPS = tuple((-4.3 + 1.31 * i, 4.90, 0.37 * i % 1.0, 1.9 + 0.23 * (i % 3)) for i in range(7))   # x, z, phase, seconds
DRIP_TOP, GRAVITY = 3.62, 9.81

MATS = ("sign-alu", "sign-rust", "sign-acrylic", "sign-letter", "sign-tired", "sign-amber", "badge-teal", "badge-ring", "badge-plus",
        "conduit-pvc", "pole-paint", "lamp-lens", "lamp-cone", "window-cool", "water-drop")


# --------------------------------------------------------------------------
# Materials
# --------------------------------------------------------------------------
def material(lib, key, H):
    mat = bpy.data.materials.new("hosp-" + key)
    mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    n = H.Nodes(mat.node_tree)
    globals()["_m_" + key.replace("-", "_")](lib, n, b, H, mat)
    return mat


def _base(b, colour, rough, metal=0.0, coat=0.0):
    b.inputs["Base Color"].default_value = srgb(colour)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
    b.inputs["Coat Weight"].default_value = coat


def _m_sign_alu(lib, n, b, H, mat):
    """Folded aluminium: brushed, dulled by rain, with rust run down from the steel rivets."""
    _base(b, "#9AA19F", 0.40, 0.88)
    p = n.pos()
    grime = n.ramp(n.noise(n.pos((9, 9, 1.1)), 1.4, 5.0), 0.46, 0.72)
    rust = n.op("MULTIPLY", n.ramp(n.noise(n.pos((14, 14, 1.8)), 2.0, 6.0), 0.60, 0.70), 0.85)
    col = n.mix(n.op("MULTIPLY", grime, 0.6), srgb("#9AA19F"), srgb("#4C4F4C"))
    n.put(n.mix(rust, col, srgb("#6A3E22")), b.inputs["Base Color"])
    n.put(n.op("SUBTRACT", 0.88, n.op("MULTIPLY", rust, 0.85)), b.inputs["Metallic"])
    n.put(n.op("ADD", n.ramp(n.noise(p, 7.0), 0.3, 0.7, 0.30, 0.48), n.op("MULTIPLY", rust, 0.35)), b.inputs["Roughness"])


def _m_sign_rust(lib, n, b, H, mat):
    _base(b, "#6D4A33", 0.82, 0.25)
    n.put(n.mix(n.noise(n.pos(), 90.0), srgb("#4A2E1E"), srgb("#8A5A36")), b.inputs["Base Color"])


def _light(n):
    """(brightness behind the acrylic, dirt on it): brighter on the LED rails, dim at the edges, one weak module."""
    x, _y, z = n.xyz(n.pos())
    ax, ay = n.op("ADD", x, SW / 2), n.op("SUBTRACT", z, SY - SH / 2)
    rail = 0.0
    for r in RAILS:
        e = n.op("DIVIDE", n.op("SUBTRACT", ay, r), 0.15)
        rail = n.op("ADD", rail, n.op("EXPONENT", n.op("MULTIPLY", n.op("MULTIPLY", e, e), -1.0)))
    cell = n.new("ShaderNodeCombineXYZ")
    n.put(n.op("FLOOR", n.op("DIVIDE", ax, 1.22)), cell.inputs[0])
    n.put(n.op("FLOOR", n.op("DIVIDE", ay, 0.467)), cell.inputs[1])
    rnd = n.new("ShaderNodeTexWhiteNoise", noise_dimensions="2D")
    n.put(cell.outputs[0], rnd.inputs["Vector"])
    one = n.op("ADD", 0.72, n.op("MULTIPLY", rnd.outputs["Value"], 0.38))
    near = lambda a, size, room: n.ramp(n.op("MINIMUM", a, n.op("SUBTRACT", size, a)), 0.0, room)
    edge = n.op("MULTIPLY", near(ax, SW, 0.30), near(ay, SH, 0.16))
    # rain has washed dust and rust down from the lip
    run = n.ramp(n.noise(n.pos((13, 1, 0.55)), 1.6, 5.0), 0.50, 0.70)
    dirt = n.op("ADD", n.op("MULTIPLY", run, n.op("MULTIPLY", n.ramp(ay, 0.15, 1.35), 0.55)), n.op("MULTIPLY", n.ramp(ay, 0.12, 0.0), 0.35), clamp=True)
    led = n.op("MULTIPLY", n.op("ADD", 0.46, n.op("MULTIPLY", n.op("MULTIPLY", rail, one), 0.62)), n.op("ADD", 0.40, n.op("MULTIPLY", edge, 0.60)))
    return n.op("MULTIPLY", led, n.op("SUBTRACT", 1.0, n.op("MULTIPLY", dirt, 0.75))), dirt


def _scaled(n, colour, factor):
    v = n.new("ShaderNodeVectorMath", operation="SCALE")
    v.inputs[0].default_value = colour[:3]
    n.put(factor, v.inputs["Scale"])
    return v.outputs[0]


def _sum(n, *vectors):
    out = vectors[0]
    for v in vectors[1:]:
        a = n.new("ShaderNodeVectorMath", operation="ADD")
        n.put(out, a.inputs[0])
        n.put(v, a.inputs[1])
        out = a.outputs[0]
    return out


def _glowing(n, b, colour):
    n.put(colour, b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 1.0


def _m_sign_acrylic(lib, n, b, H, mat):
    _base(b, "#0F3F38", 0.32, 0.0, 0.5)
    led, dirt = _light(n)
    n.put(n.mix(n.op("MULTIPLY", dirt, 0.7), srgb("#0F3F38"), srgb("#2A1C10")), b.inputs["Base Color"])
    n.put(n.ramp(dirt, 0.0, 1.0, 0.26, 0.60), b.inputs["Roughness"])
    _glowing(n, b, _scaled(n, (0.010, 0.120, 0.094), n.op("MULTIPLY", led, lib.sign_power)))


def _m_sign_letter(lib, n, b, H, mat):
    _base(b, "#E9E5D8", 0.30, 0.0, 0.4)
    led, _dirt = _light(n)
    _glowing(n, b, _scaled(n, WARM, n.op("MULTIPLY", led, LETTER * lib.sign_power)))


def _m_sign_amber(lib, n, b, H, mat):
    _base(b, "#B9A46A", 0.35)
    led, _dirt = _light(n)
    _glowing(n, b, _scaled(n, (1.0, 0.60, 0.19), n.op("MULTIPLY", led, AMBER_POWER * lib.sign_power)))


def _m_sign_tired(lib, n, b, H, mat):
    """The letter with the dying lamp: smoked acrylic, warm light, an orange filament and a spark at one end."""
    _base(b, "#4A4740", 0.30, 0.0, 0.4)
    led, _dirt = _light(n)
    now = src.hospital_sign_flicker(round(lib.time * lib.fps), lib.fps)
    value = {}
    for k in ("level", "afterglow", "arc"):
        v = n.new("ShaderNodeValue", name=k)
        v.outputs[0].default_value = now[k]
        value[k] = v.outputs[0]
    x, _y, z = n.xyz(n.pos())
    filament = n.ramp(n.op("ABSOLUTE", n.op("SUBTRACT", z, lib.tired_at[1])), 0.11, 0.0)
    spark = n.op("MULTIPLY", value["arc"], n.ramp(n.noise(n.pos(), 23.0, 2.0), 0.55, 0.70))
    _glowing(n, b, _sum(n, _scaled(n, WARM, n.op("MULTIPLY", n.op("MULTIPLY", led, value["level"]), LETTER * lib.sign_power)),
                        _scaled(n, ORANGE, n.op("MULTIPLY", value["afterglow"], n.op("ADD", 0.10, n.op("MULTIPLY", filament, 0.55)))),
                        _scaled(n, ARC, n.op("MULTIPLY", spark, 5.0))))


def _badge(b, base, colour, power, lib):
    _base(b, base, 0.28, 0.0, 0.6)
    b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = srgb(colour), power * lib.sign_power


def _m_badge_teal(lib, n, b, H, mat):
    _badge(b, "#0F5A52", "#0B8A78", 0.42, lib)


def _m_badge_ring(lib, n, b, H, mat):
    _badge(b, "#D9EFE2", "#8FE3B4", 1.5, lib)


def _m_badge_plus(lib, n, b, H, mat):
    _badge(b, "#F2F5F0", "#FFF3DE", 3.0, lib)


def _m_conduit_pvc(lib, n, b, H, mat):
    _base(b, "#8B9192", 0.46)


def _m_pole_paint(lib, n, b, H, mat):
    _base(b, "#6E7674", 0.45, 0.35)
    n.put(n.mix(n.ramp(n.noise(n.pos((6, 6, 1.5)), 2.0, 6.0), 0.58, 0.68), srgb("#6E7674"), srgb("#5B3A25")), b.inputs["Base Color"])


def _m_lamp_lens(lib, n, b, H, mat):
    _base(b, "#FFE0B4", 0.4)
    b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = srgb("#FFC98A"), 16.0 if lib.night else 0.0


def _m_window_cool(lib, n, b, H, mat):
    _base(b, "#22303A", 0.4)
    b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = srgb("#BFD4E0"), 0.35 if lib.night else 0.05


def _m_water_drop(lib, n, b, H, mat):
    _base(b, "#FFFFFF", 0.02)
    b.inputs["IOR"].default_value, b.inputs["Transmission Weight"].default_value = 1.333, 1.0


def _m_lamp_cone(lib, n, b, H, mat):
    """Damp air under a street lamp: light is only added, so nothing behind the cone is hidden."""
    nt = mat.node_tree
    nt.nodes.remove(b)
    out = next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL")
    clear, glow, add = n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeEmission"), n.new("ShaderNodeAddShader")
    facing = n.op("SUBTRACT", 1.0, n.new("ShaderNodeLayerWeight").outputs["Facing"])
    z = n.xyz(n.pos())[2]
    high = n.op("DIVIDE", z, LAMP_HEAD)
    mist = n.ramp(n.noise(n.pos(), 0.9, 2.0), 0.25, 0.75, 0.55, 1.25)
    glow.inputs["Color"].default_value = srgb(SODIUM)
    n.put(n.op("MULTIPLY", n.op("MULTIPLY", n.op("POWER", facing, 1.8), n.op("MULTIPLY", high, high)), n.op("MULTIPLY", mist, 0.055)), glow.inputs["Strength"])
    n.put(clear.outputs[0], add.inputs[0])
    n.put(glow.outputs[0], add.inputs[1])
    n.put(add.outputs[0], out.inputs["Surface"])


def wet_asphalt(n, b, base, H, time, night):
    """Tarmac after rain. Roughness: puddle 0.04-0.12, damp rim 0.18-0.34, dry 0.85-0.94; water has IOR 1.333."""
    p = n.pos()
    d, _c = n.cells(p, 120.0)
    x, y, _z = n.xyz(p)
    # water stands where the ground dips, most of it near the canopy drip line and the ambulance bay
    near = n.op("MULTIPLY", n.ramp(n.op("ABSOLUTE", n.op("ADD", y, 6.2)), 6.5, 0.0), 0.10)
    low = n.op("ADD", n.op("ADD", n.noise(p, 0.42, 3.0), n.op("MULTIPLY", n.op("SUBTRACT", n.noise(p, 2.6, 3.0), 0.5), 0.10)), near)
    a = 0.500 if night else 0.555
    core, damp = n.ramp(low, a + 0.045, a + 0.070), n.ramp(low, a - 0.085, a + 0.020)
    grain = n.ramp(n.noise(p, 3.0, 4.0), 0.3, 0.7)
    dry_r, rim_r, core_r = (n.op("ADD", lo, n.op("MULTIPLY", grain, hi - lo)) for lo, hi in ((0.85, 0.94), (0.18, 0.34), (0.04, 0.12)))
    blend = lambda f, u, v: n.op("ADD", n.op("MULTIPLY", u, n.op("SUBTRACT", 1.0, f)), n.op("MULTIPLY", v, f))
    n.put(blend(core, blend(damp, dry_r, rim_r), core_r), b.inputs["Roughness"])
    n.put(blend(damp, 1.50, 1.333), b.inputs["IOR"])
    col = n.mix(n.ramp(n.noise(p, 1.4, 6.0), 0.3, 0.7), H.shade(base, 0.70), H.shade(base, 1.10))
    n.put(n.mix(n.op("MULTIPLY", damp, 0.78), col, H.shade(base, 0.22)), b.inputs["Base Color"])
    # stones stand out of the damp, and drown in the puddle; wind leaves small ripples on the water
    stones = n.op("MULTIPLY", n.ramp(d, 0.55, 0.0), n.op("SUBTRACT", 1.0, core))
    ripple = n.op("MULTIPLY", core, n.op("ADD", n.op("MULTIPLY", n.noise(p, 9.0, 2.0), 0.10), n.op("MULTIPLY", n.noise(p, 31.0, 1.0), 0.03)))
    clock = n.new("ShaderNodeValue", name="Time")
    clock.outputs[0].default_value = time
    rings = 0.0
    for dx, dz, phase, period in DRIPS:          # rings where the canopy still drips
        r = n.op("SQRT", n.op("ADD", n.op("POWER", n.op("SUBTRACT", x, dx), 2.0), n.op("POWER", n.op("ADD", y, dz), 2.0)))
        age = n.op("FRACT", n.op("ADD", n.op("DIVIDE", clock.outputs[0], period), phase))
        s = n.op("SUBTRACT", r, n.op("MULTIPLY", age, 0.62))
        env = n.op("EXPONENT", n.op("MULTIPLY", n.op("MULTIPLY", s, s), -420.0))
        rings = n.op("ADD", rings, n.op("MULTIPLY", n.op("MULTIPLY", n.op("SINE", n.op("MULTIPLY", s, 105.0)), env), n.op("SUBTRACT", 1.0, age)))
    height = n.op("ADD", n.op("MULTIPLY", stones, 1.0), n.op("ADD", ripple, n.op("MULTIPLY", n.op("MULTIPLY", rings, damp), 0.55)))
    n.put(n.bump(height, 0.003), b.inputs["Normal"])


# --------------------------------------------------------------------------
# Name board
# --------------------------------------------------------------------------
def raised(contours, mat, depth):
    """A flat glyph with side walls down to z = 0: a letter cut from acrylic."""
    g = glyph_mesh(contours, mat)
    for v in g.v:
        v.z = depth
    seen = {}
    for f in g.f:
        for a, c in zip(f, f[1:] + f[:1]):
            seen[(a, c)] = seen.get((a, c), 0) + 1
    rim = [(a, c) for a, c in seen if (c, a) not in seen]
    low = {}
    for i in {i for e in rim for i in e}:
        low[i] = len(g.v)
        g.v.append(V((g.v[i].x, g.v[i].y, 0.0)))
    for a, c in rim:
        g.face((a, low[a], low[c], c), mat)
    return g.shade(30)


def _script(ch):
    o = ord(ch)
    return "devanagari" if 0x900 <= o < 0x980 else "gujarati" if 0xA80 <= o < 0xB00 else "latin"


def words(text, em, x0, top, room, mat, tired=None, face="", centre=False):
    """One line in board coordinates: starts at x0, baseline `top` metres under the upper edge, at most `room` wide.

    Returns (steady letters, tired letter or None, its box). `tired` is the glyph index of the letter with the bad lamp.
    """
    glyphs, width = glyph_contours(audit_text(text), next((s for s in map(_script, text) if s != "latin"), "latin"), font_dir(), 6, face)
    k = min(em, room / width)
    ox, oy = x0 - (width * k / 2 if centre else 0.0), SH / 2 - top
    put = lambda cs: [[(ox + x * k, oy + y * k) for x, y in c] for c in cs]
    if tired is not None:
        tired %= len(glyphs)
    good = put([c for i, g in enumerate(glyphs) if i != tired for c in g])
    if tired is None:
        return raised(good, mat, RAISE), None, None
    bad = put(glyphs[tired])
    xs, ys = [p[0] for c in bad for p in c], [p[1] for c in bad for p in c]
    return raised(good, mat, RAISE), raised(bad, "sign-tired", RAISE), (min(xs), max(xs), min(ys), max(ys))


def lettering(locale):
    """(steady letters, small letters, tired letter, its box on the board)."""
    name = src.fascia_words()[locale]
    room = WORDS_X1 - WORDS_X0
    if locale == "en":                           # the name on two lines, as nightSign.tsx sets it
        first, last = name[0].rsplit(" ", 1)
        at = src.flicker_letter("en")[1] - len(first) - 1
        a = words(first, SH * 0.30, WORDS_X0, SH * 0.34, room, "sign-letter")
        b = words(last, SH * 0.42, WORDS_X0, SH * 0.70, room, "sign-letter", tired=at)
        small = words(name[1], SH * 0.12, WORDS_X0, SH * 0.89, room, "sign-amber")
    else:
        b = words(name[0], SH * 0.30, WORDS_X0, SH * 0.375, room, "sign-letter", tired=-1)
        a = words(name[1], SH * 0.28, WORDS_X0, SH * 0.665, room, "sign-letter", face="gujarati-civic")
        small = words(name[2], SH * 0.125, WORDS_X0, SH * 0.885, room, "sign-amber")
    hours = words("24×7", SH * 0.30, 2.52, SH * 0.60, 1.0, "sign-amber", centre=True)
    return Geo().add(a[0], b[0]), Geo().add(small[0], hours[0]), b[1], b[2]


def plus(r, arm, soft):
    p = [(arm, r), (arm, arm), (r, arm), (r, -arm), (arm, -arm), (arm, -r), (-arm, -r), (-arm, -arm), (-r, -arm), (-r, arm), (-arm, arm), (-arm, r)]
    return round_poly(p[::-1], soft, 5)


def sign_board(H, st, locale):
    """Riveted aluminium light box on the canopy edge, with drip lip, brackets, conduit, badge and raised letters."""
    COL, zc, top = H.EXT, SZ - SD / 2, 4.07      # 4.07: upper side of the canopy slab
    steady, small, tired, box = lettering(locale)
    place = lambda g: g.move(0, SY, SZ)
    st.add(COL, "Fascia_Sign_Letters", place(steady), place(small))
    st.add(COL, "Fascia_Sign_Tired_Letter", place(tired))
    st.lib.tired_at = ((box[0] + box[1]) / 2, SY + box[2] + 0.42 * (box[3] - box[2]))
    st.tired_box = (box[0], box[1], SY + box[2], SY + box[3])
    st.add(COL, "Fascia_Sign_Acrylic", H.box(-SW / 2, SW / 2, SY - SH / 2, SY + SH / 2, SZ - 0.012, SZ, "sign-acrylic"))
    g = Geo()
    for s in (-1, 1):
        g.add(rbox(SW + 0.145, 0.075, SD + 0.03, 0.007, 2, "sign-alu").move(0, SY + s * (SH / 2 + 0.035), zc + 0.015),
              rbox(0.075, SH + 0.145, SD + 0.03, 0.007, 2, "sign-alu").move(s * (SW / 2 + 0.035), SY, zc + 0.015))
    g.add(rbox(SW + 0.10, SH + 0.10, 0.02, 0.003, 1, "sign-alu").move(0, SY, SZ - SD))
    for x in (-1.6, 0.0, 1.6):
        g.add(rbox(0.05, SH, 0.03, 0.003, 1, "frame-dark").move(x, SY, SZ - SD - 0.02))
    # folded lip that throws the rain clear of the face
    g.add(rbox(SW + 0.24, 0.006, 0.20, 0.002, 1, "sign-alu").rot("x", 0.24).move(0, SY + SH / 2 + 0.092, SZ + 0.03),
          rbox(SW + 0.24, 0.034, 0.005, 0.002, 1, "sign-alu").move(0, SY + SH / 2 + 0.052, SZ + 0.127))
    st.add(COL, "Fascia_Sign_Frame", g)
    dome = lathe([(0.0125, 0.0), (0.0115, 0.0035), (0.0070, 0.0060), (0.0, 0.0070)], 14, "steel-brushed", "z")
    old = lathe([(0.0125, 0.0), (0.0115, 0.0035), (0.0070, 0.0060), (0.0, 0.0070)], 14, "sign-rust", "z")
    spots = [(x, SY + s * (SH / 2 + 0.035)) for x in linspace(-SW / 2 - 0.02, SW / 2 + 0.02, 27) for s in (-1, 1)]
    spots += [(s * (SW / 2 + 0.035), y) for y in linspace(SY - SH / 2 + 0.2, SY + SH / 2 - 0.2, 5) for s in (-1, 1)]
    for i, (x, y) in enumerate(spots):
        st.add(COL, "Fascia_Sign_Rivets", (old if H.hash_float01(i, 5) > 0.72 else dome).copy().move(x, y, SZ + 0.030))
    for x in (-2.02, 2.02):                      # joints of the acrylic
        st.add(COL, "Fascia_Sign_Frame", rbox(0.022, SH, 0.010, 0.002, 1, "sign-alu").move(x, SY, SZ + 0.004))
    # brackets bolted to the slab, and two struts behind
    low = SY - SH / 2 - 0.072
    for x in (-2.9, -1.0, 1.0, 2.9):
        st.add(COL, "Fascia_Sign_Brackets", rbox(0.07, 0.19, 0.008, 0.002, 1, "frame-dark").move(x, top + 0.095, SZ + 0.036),
               rbox(0.07, 0.008, 0.075, 0.002, 1, "frame-dark").move(x, top + 0.005, SZ + 0.070),
               lathe([(0.014, 0.0), (0.014, 0.012), (0.0, 0.013)], 6, "sign-rust", "y").move(x, top + 0.009, SZ + 0.078),
               lathe([(0.013, 0.0), (0.013, 0.010), (0.0, 0.011)], 6, "sign-rust", "z").move(x, top + 0.135, SZ + 0.040),
               rbox(0.06, max(0.004, low - top), 0.12, 0.002, 1, "frame-dark").move(x, (low + top) / 2, zc))
        st.add(COL, "Fascia_Sign_Brackets", H.rod((x, SY + 0.45, SZ - SD - 0.02), (x, top, SZ - SD - 1.05), 0.022, "frame-dark", 10),
               rbox(0.12, 0.01, 0.12, 0.002, 1, "frame-dark").move(x, top + 0.005, SZ - SD - 1.05))
    # grey conduit: out of the box, through the slab, to a junction box on the porch ceiling and back to the wall
    jx, soffit, jz, back = 2.62, 3.65, SZ - 0.54, SZ - SD - 0.03
    st.add(COL, "Fascia_Sign_Conduit", H.rod((jx, SY - SH / 2 + 0.05, back), (jx, soffit - 0.02, back), 0.016, "conduit-pvc", 14),
           H.rod((jx, soffit - 0.02, back), (jx, soffit - 0.02, -2.98), 0.014, "conduit-pvc", 14),
           rbox(0.17, 0.075, 0.13, 0.010, 2, "conduit-pvc").move(jx, soffit - 0.0375, jz),
           *[rbox(0.055, 0.022, 0.022, 0.003, 1, "steel-brushed").move(jx, soffit - 0.02, jz - d) for d in (0.9, 2.4, 3.9, 5.4)],
           *[lathe([(0.0, -0.006), (0.007, -0.004), (0.008, 0.0)], 10, "steel-brushed", "y").move(jx + sx * 0.068, soffit - 0.075, jz + sz * 0.048) for sx in (-1, 1) for sz in (-1, 1)])
    # badge: disc, ring and a dimensional plus, nine centimetres off the face
    c = lambda r: circle(0, 0, r, 72)
    put = lambda g, z: g.move(BADGE_X, SY, SZ + z)
    st.add(COL, "Fascia_Plus_Emblem", put(extrude(c(BADGE_R - 0.04), 0.050, (), "badge-teal", 0.008), 0.027),
           put(extrude(c(BADGE_R), 0.070, [c(BADGE_R - 0.045)], "badge-ring", 0.008), 0.037),
           put(extrude(plus(0.262, 0.090, 0.030), 0.050, (), "badge-plus", 0.013, side_mat="badge-plus"), 0.078))


# --------------------------------------------------------------------------
# Street lamps and drips
# --------------------------------------------------------------------------
def street(H, st):
    for i, lamp in enumerate(src.STREET_LAMPS):
        x, z, a = lamp["x"], lamp["z"], lamp["arm"]
        st.add(H.EXT, "Street_Lamps", lathe([(0.17, 0.0), (0.17, 0.02), (0.095, 0.05), (0.09, 0.9), (0.075, 0.95), (0.05, LAMP_HEAD - 0.2), (0.0, LAMP_HEAD - 0.18)], 28, "pole-paint", "y").move(x, 0, z),
               H.rod((x, LAMP_HEAD - 0.32, z), (x + a * LAMP_REACH * 0.5, LAMP_HEAD + 0.02, z), 0.032, "pole-paint", 14),
               H.rod((x + a * LAMP_REACH * 0.5, LAMP_HEAD + 0.02, z), (x + a * (LAMP_REACH - 0.2), LAMP_HEAD + 0.05, z), 0.030, "pole-paint", 14),
               rbox(0.62, 0.10, 0.24, 0.035, 3, "pole-paint").move(x + a * LAMP_REACH, LAMP_HEAD + 0.05, z),
               H.box(x + a * LAMP_REACH - 0.23, x + a * LAMP_REACH + 0.23, LAMP_HEAD - 0.012, LAMP_HEAD + 0.002, z - 0.085, z + 0.085, "lamp-lens"),
               rbox(0.13, 0.34, 0.02, 0.004, 1, "conduit-pvc").move(x, 1.15, z + 0.082))
    if not st.lib.night:
        return
    for i, lamp in enumerate(src.STREET_LAMPS):
        cone = lathe([(2.9, 0.02), (0.16, LAMP_HEAD - 0.02)], 64, "lamp-cone", "y", crease=80)
        st.copies(H.ATM, "Street_Lamp_Cone_%d" % i, cone, [H.at(lamp["x"] + lamp["arm"] * LAMP_REACH, 0, lamp["z"])])


def drop_at(i, t):
    """A water drop under the canopy edge: hangs, falls, lands exactly when its ring starts."""
    x, z, phase, period = DRIPS[i]
    left = (1.0 - (t / period + phase) % 1.0) * period
    fall = math.sqrt(2 * DRIP_TOP / GRAVITY)
    y = DRIP_TOP if left >= fall else DRIP_TOP - 0.5 * GRAVITY * (fall - left) ** 2
    return V((x, max(0.004, y), z))


def drops(H, st, time):
    st.drops = []
    for i in range(len(DRIPS)):
        st.copies(H.EXT, "Canopy_Drop_%d" % i, ellipsoid(0.0032, 0.0032, 0.0048, 14, 9, "water-drop").rot("x", -pi / 2), [H.at(0, 0, 0)])
        ob = st.objects["Canopy_Drop_%d" % i]
        ob.location = H.bl(drop_at(i, time))
        st.drops.append(ob)


# --------------------------------------------------------------------------
# Sky and lamps
# --------------------------------------------------------------------------
def night_sky_file():
    """A CC0 night panorama from the cache (`scripts/fetch_ambientcg_cc0.py --slot hdri_night`), or None."""
    found = [f for r in ("8K", "4K", "2K", "1K") for f in sorted(glob.glob(os.path.join(cc0_dir(), "Night*HDRI*_%s" % r, "*_HDR.exr")))]
    return found[0] if found else None


def panorama(n, path, ray, level=0.024):
    """Environment picture brought to `level` on average over its upper half and pulled towards indigo."""
    tex = n.new("ShaderNodeTexEnvironment")
    tex.image = bpy.data.images.load(path, check_existing=True)
    n.put(ray, tex.inputs["Vector"])
    small = tex.image.copy()
    small.scale(16, 8)
    px = list(small.pixels)
    bpy.data.images.remove(small)
    mean = max(1e-6, sum(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2] for i in range(64 * 4, 128 * 4, 4)) / 64)
    v = n.new("ShaderNodeVectorMath", operation="MULTIPLY")
    n.put(tex.outputs["Color"], v.inputs[0])
    v.inputs[1].default_value = [level / mean * k for k in (0.72, 0.90, 1.55)]
    return v.outputs[0]


def world(H, hdri=""):
    """Slate-indigo sky, two cloud decks, the moon breaking through, and the glow of the city along the horizon."""
    w = bpy.data.worlds.new("Hospital_Night")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = H.Nodes(w.node_tree)
    bg = w.node_tree.nodes["Background"]
    ray = n.new("ShaderNodeTexCoord").outputs["Generated"]
    x, y, z = n.xyz(ray)
    up = n.op("MAXIMUM", z, 0.0)
    haze = lambda k: n.op("EXPONENT", n.op("MULTIPLY", up, -k))
    sky = n.mix(haze(3.2), (0.0075, 0.0105, 0.0270, 1), (0.0200, 0.0250, 0.0480, 1))
    if hdri:                                     # a photographed overcast night takes the place of the plain gradient
        sky = panorama(n, hdri, ray)
    # clouds lie on a plane, so they run together towards the horizon
    plane = n.new("ShaderNodeCombineXYZ")
    for i, a in enumerate((x, y)):
        n.put(n.op("DIVIDE", a, n.op("ADD", up, 0.16)), plane.inputs[i])
    deck = lambda scale, detail, shift, a, b: n.ramp(n.noise(_sum(n, plane.outputs[0], _scaled(n, (1.0, 1.0, 1.0), shift)), scale, detail), a, b)
    low, high = deck(0.75, 7.0, 3.7, 0.44, 0.68), deck(1.9, 5.0, 11.3, 0.48, 0.74)
    dot = n.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    n.put(ray, dot.inputs[0])
    dot.inputs[1].default_value = MOON
    m = n.op("MAXIMUM", dot.outputs["Value"], 0.0)
    near, wide = n.op("POWER", m, 220.0), n.op("POWER", m, 16.0)
    gap = n.op("SUBTRACT", 1.0, n.op("MULTIPLY", low, 0.86))
    disc = n.ramp(m, 0.99990, 0.99994)
    silver = n.op("MULTIPLY", wide, n.op("ADD", 0.25, n.op("MULTIPLY", n.op("MULTIPLY", low, n.op("SUBTRACT", 1.0, low)), 3.4)))
    side = n.ramp(n.noise(ray, 1.6, 2.0), 0.25, 0.75, 0.55, 1.25)
    city = n.op("MULTIPLY", haze(9.0), side)
    cloud = _sum(n, _scaled(n, (0.0215, 0.0250, 0.0400), n.op("ADD", 0.55, n.op("MULTIPLY", high, 0.75))), _scaled(n, (0.100, 0.052, 0.024), n.op("MULTIPLY", haze(4.2), side)))
    mixed = n.mix(n.op("MULTIPLY", low, 0.92), sky, cloud)
    total = _sum(n, mixed, _scaled(n, (0.165, 0.082, 0.036), city), _scaled(n, (0.115, 0.130, 0.170), n.op("MULTIPLY", silver, 0.75)),
                 _scaled(n, (0.62, 0.68, 0.80), n.op("MULTIPLY", near, gap)), _scaled(n, (5.0, 5.2, 5.6), n.op("MULTIPLY", disc, gap)))
    n.put(total, bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.0
    w["sky"] = os.path.basename(hdri) if hdri else "generated"
    return w


def lamps(H, st, args, K):
    """Everything outside that gives light at night, plus the warm lobby."""
    d = V((MOON.x, MOON.z, -MOON.y))             # back to the stage frame
    H.lamp(st, "SUN_Moon", "SUN", d * 30, 0.045, (0.72, 0.82, 1.0), (0, 0, 0), angle=math.radians(1.2))
    for i, lamp in enumerate(src.STREET_LAMPS):
        x, z = lamp["x"] + lamp["arm"] * LAMP_REACH, lamp["z"]
        H.lamp(st, "SPOT_Street_%d" % i, "SPOT", (x, LAMP_HEAD - 0.05, z), 760.0, srgb(SODIUM)[:3], (x, 0, z), spot_size=1.75, spot_blend=0.85, shadow_soft_size=0.12)
    # warm lobby: ceiling glow inside, and light falling out over the threshold
    soft = [H.lamp(st, "AREA_Lobby_Warm", "AREA", (0.4, 3.35, -6.6), 85.0, K(2900), (0.4, 0, -6.6), shape="RECTANGLE", size=5.0, size_y=3.4)]
    soft += [H.lamp(st, "AREA_Lobby_Spill", "AREA", (0, 2.55, -2.86), 70.0, K(2850), (0, 0.0, 3.4), shape="RECTANGLE", size=3.4, size_y=1.7, spread=math.radians(120))]
    for ob in soft:                              # they stand for bounced light, so glass and puddles must not mirror them
        ob.visible_glossy = ob.visible_transmission = False
    # the town's glow comes back from the low cloud and keeps the front readable
    H.lamp(st, "AREA_Town_Glow", "AREA", (-4, 15, 25), 420.0, (0.80, 0.86, 1.0), (0, 5.0, -3.0), shape="RECTANGLE", size=26.0, size_y=12.0).visible_glossy = False
    # what the board gives to the porch, the pillars and the puddles: most of it steady, a share from the tired letter
    H.lamp(st, "AREA_Sign_Steady", "AREA", (0.4, SY, SZ + 0.10), BOARD_WATTS * st.lib.sign_power, (0.93, 0.98, 0.86), (0.4, SY - 1.6, SZ + 2.2), shape="RECTANGLE", size=4.6, size_y=0.9).visible_glossy = False


def tired_lamp(H, st):
    """The flickering lamp: a small area light in front of the letter and its share on the canopy and wall."""
    x0, x1, y0, y1 = st.tired_box
    x, y = (x0 + x1) / 2, (y0 + y1) / 2
    front = H.lamp(st, "AREA_Sign_Tired_Letter", "AREA", (x, y, SZ + 0.06), 0.0, WARM, (x, y - 1.9, SZ + 2.4), shape="RECTANGLE", size=x1 - x0, size_y=y1 - y0)
    porch = H.lamp(st, "PT_Sign_Tired_Bounce", "POINT", (x * 0.8, SY - 0.55, SZ + 0.95), 0.0, WARM, shadow_soft_size=0.16)
    front.visible_glossy = porch.visible_glossy = False       # puddles and acrylic mirror the letter itself
    st.tired = {"nodes": st.lib("sign-tired").node_tree, "lamps": (front, porch)}


def set_flicker(st, frame, fps, key=False):
    """Letter, its lamp and its share on the porch for one frame."""
    s = src.hospital_sign_flicker(frame, fps)
    nt, power = st.tired["nodes"], st.lib.sign_power
    for k in ("level", "afterglow", "arc"):
        out = nt.nodes[k].outputs[0]
        out.default_value = s[k]
        if key:
            out.keyframe_insert("default_value", frame=frame)
    rgb = [s["level"] * w + 0.10 * s["afterglow"] * o + 0.35 * s["arc"] * a for w, o, a in zip(WARM, ORANGE, ARC)]
    top = max(rgb)
    for ob, share in zip(st.tired["lamps"], (1.0, 0.42)):
        ob.data.energy, ob.data.color = LETTER_WATTS * power * share * top, [c / top for c in rgb]
        if key:
            ob.data.keyframe_insert("energy", frame=frame)
            ob.data.keyframe_insert("color", frame=frame)
    return s


def flicker_actions(st):
    """Actions that must hold each frame instead of blending into the next."""
    return [st.tired["nodes"].animation_data.action] + [ob.data.animation_data.action for ob in st.tired["lamps"]]


# --------------------------------------------------------------------------
# Checks
# --------------------------------------------------------------------------
def check_sign(H, st, locale):
    letter, steady = st.objects["Fascia_Sign_Tired_Letter"], st.objects["Fascia_Sign_Letters"]
    if len(letter.data.polygons) < 4 or len(steady.data.polygons) < 100:
        raise AssertionError("The name board has lost letters")
    inside = [v.co for ob in (letter, steady) for v in ob.data.vertices]
    if min(v.x for v in inside) < -SW / 2 or max(v.x for v in inside) > SW / 2 or min(v.z for v in inside) < SY - SH / 2 or max(v.z for v in inside) > SY + SH / 2:
        raise AssertionError("Letters run off the board")
    badge_right = BADGE_X + BADGE_R
    if min(v.x for v in inside) < badge_right:
        raise AssertionError("Letters touch the badge")
    colour = lambda key: tuple(st.lib(key).node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value)[:3]
    plus_c, disc_c = colour("badge-plus"), colour("badge-teal")
    if plus_c[0] > 1.5 * plus_c[1] or min(disc_c) > 0.5:
        raise AssertionError("The emblem must stay a white plus on teal, never a red cross on white")
    x0, x1, y0, y1 = st.tired_box
    return {"words": src.fascia_words()[locale], "tired_letter": src.fascia_words()[locale][0][src.flicker_letter(locale)[1]],
            "tired_box_m": [round(v, 3) for v in (x0, x1, y0, y1)], "sky": bpy.context.scene.world.get("sky", "day")}
