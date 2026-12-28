"""Cinema-hero GJ-05 ambulance: compact semi-bonnet high-roof van (section 13).

    blender -b --factory-startup -P blender_pipeline/vehicles/build_ambulance.py -- \
        [--locale hi --script gujarati] [--rear-doors 1 --ramp 1] [--siren 0.03] [--dome]

The body is one hoop loft from sill to roof rail with the domain (w, y):
w runs round the plan outline, y is height. Doors are cut out of that surface
and rebuilt as separate leaves, so shut-lines, livery and curvature match.
"""
from __future__ import annotations

import math
import os
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    __package__ = "blender_pipeline.vehicles"

from mathutils import Matrix  # type: ignore

from . import assemble, builder_main
from .vehicle_config import VEHICLES, BuildOptions, ackermann, font_dir, ramp_hinge, signage_text, smoothstep01
from .vehicle_geometry import (
    Geo, Groove, HoopLoft, Rig, V, bar, bisect, bolts, cap_surface, ccw, circle, curve, drape, ellipsoid, extrude, fill,
    fillet_path, half_ring, lathe, lerp, linspace, look, merge, offset_poly, pi, plin, rbox, rect, resample, rim_poly, round_poly,
    rrect, smooth, spline_pts, surf_frame, surf_normal, sweep, text_geo, thicken, trim_patch, tube,
)
from . import vehicle_parts as vp

KEY = "ambulance"
SPEC = VEHICLES[KEY]
IVORY, CRIMSON, BLUE = "paint-ambulance-ivory", "paint-ambulance-crimson", "paint-ambulance-slate-blue"
AY, AF, AR = SPEC.wheel_r, SPEC.axle_f, SPEC.axle_r
ARCH = 0.402
SKIRT = 0.330
RAIL = 2.385                                     # height where the roof cap takes over
FLOOR = 0.470
HINGE = V((0.0, 0.465, -2.365))

# ==========================================================================
# Body surface
# ==========================================================================
_front = curve([0.33, 0.45, 0.60, 0.68, 0.90, 1.04, 1.12, 1.19, 1.27, 1.345, 1.40, 1.75, 2.06, 2.14, 2.24, 2.31, 2.355, 2.385],
               [2.440, 2.447, 2.446, 2.438, 2.428, 2.405, 2.350, 2.262, 2.125, 1.985, 1.918, 1.772, 1.640, 1.606, 1.555, 1.490, 1.400, 1.290])
_taper = curve([0.33, 0.50, 1.15, 1.85, 2.24, 2.31, 2.355, 2.385], [0.986, 0.997, 1.0, 0.9666, 0.932, 0.916, 0.880, 0.818])
_cab = curve([1.04, 1.24, 1.42, 2.385], [0.0, 0.55, 1.0, 1.0])
_BLUNT = [(0, 0), (.36, -.007), (.62, -.034), (.790, -.100), (.884, -.235), (.928, -.430)]
_CURVED = [(0, 0), (.36, -.022), (.61, -.070), (.765, -.142), (.856, -.255), (.912, -.430)]
_SIDE = [(.984, .80), (.9870, .30), (.9875, -.40), (.9875, -1.10), (.9875, -1.80), (.9870, -2.14), (.974, -2.285), (.934, -2.360),
         (.862, -2.386), (.45, -2.390), (0, -2.390)]


def _hoop(y):
    zf, t, k = _front(y), _taper(y), _cab(y)
    pts = [((lerp(a[0], b[0], k)) * t, y, zf + lerp(a[1], b[1], k)) for a, b in zip(_BLUNT, _CURVED)]
    pts.append((0.966 * t, y, lerp(pts[-1][2], 0.80, 0.52)))
    return pts + [(x * t, y, z) for x, z in _SIDE]


_YS = [0.33, 0.45, 0.62, 0.80, 0.96, 1.05, 1.12, 1.19, 1.27, 1.345, 1.41, 1.56, 1.75, 1.92, 2.06, 2.14, 2.24, 2.31, 2.355, 2.385]
_LOFT = HoopLoft([_hoop(y) for y in _YS])
_uy = curve(_YS, _LOFT.ku)
Q = _LOFT.Q


def S(w, y):
    if y > RAIL:
        d = _LOFT(w, _uy(RAIL)) - _LOFT(w, _uy(RAIL - 0.004))
        return _LOFT(w, _uy(RAIL)) + d * ((y - RAIL) / 0.004)
    return _LOFT(w, _uy(y))


def wz(z, y):
    """Left-flank w at a given z and height."""
    return bisect(lambda w: S(w, y).z - z, 0.0, Q)


def wx(x, y, rear=False):
    if rear:
        return bisect(lambda w: S(w, y).x - x, Q - 0.90, Q)
    return bisect(lambda w: S(w, y).x - x, 0.0, _LOFT.w(4.5))


def wi(i):
    return _LOFT.w(i)


RIM = [S(w, RAIL) for w in linspace(0, Q, 140)]
ROOF = cap_surface(RIM, curve([-2.3, -1.0, 0.6, 1.2], [0.013, 0.013, 0.013, 0.010]), 0.35)


def mir(p):
    return ccw([(-u, v) for u, v in p])


def flank(poly):
    return [(wz(z, y), y) for z, y in poly]


def livery(w, y):
    """Crisp waist band and pinstripe, starting behind the headlamps."""
    if abs(w) < BAND0:
        return None
    if 0.872 < y < 0.962:
        return CRIMSON
    if 0.842 < y < 0.856:
        return BLUE
    return None


# ==========================================================================
# Apertures
# ==========================================================================
HEAD = round_poly([(wx(0.590, 0.86), 0.745), (wx(0.590, 0.86), 0.965), (wz(2.215, 0.98), 1.000), (wz(2.075, 0.95), 0.955), (wz(2.130, 0.8), 0.765)],
                  [0.020, 0.030, 0.07, 0.03, 0.06], 5)
BAND0 = wz(2.020, 0.90)
GRILLE = rrect(0.0, 0.830, 1.040, 0.270, 0.040, 5)
SCREEN = round_poly([(-wi(3.42), 1.420), (wi(3.42), 1.420), (wi(3.36), 2.070), (-wi(3.36), 2.070)], 0.060, 6)
CABWIN = round_poly([(wi(4.55), 1.350), (wz(0.865, 1.35), 1.350), (wz(0.865, 1.98), 1.985), (wi(4.52), 1.985)], [0.03, 0.03, 0.05, 0.09], 5)
SLIDE = round_poly(flank([(0.715, 0.400), (0.715, 2.105), (-0.430, 2.105), (-0.430, 0.400)]), 0.050, 5)
SLIDEWIN = round_poly(flank([(0.600, 1.330), (0.600, 1.900), (-0.315, 1.900), (-0.315, 1.330)]), 0.060, 6)
REARWIN = round_poly(flank([(-0.560, 1.330), (-0.560, 1.900), (-1.650, 1.900), (-1.650, 1.330)]), 0.060, 6)
MIDWIN = round_poly(flank([(0.620, 1.330), (0.620, 1.900), (-0.440, 1.900), (-0.440, 1.330)]), 0.060, 6)
TAILGATE = rrect(Q, 1.352, 1.736, 1.710, 0.050, 5)
TAIL = rrect(Q - 0.957, 1.250, 0.096, 0.560, 0.022, 4)
DOORWIN = rrect(Q - 0.440, 1.580, 0.540, 0.480, 0.070, 6)


def arch_loop(z0, r=ARCH, y0=SKIRT):
    a = math.asin((y0 - AY) / r)
    return [(wz(z0 + r * math.cos(t), AY + r * math.sin(t)), AY + r * math.sin(t)) for t in linspace(a, pi - a, 36)]


def band_lines():
    out = []
    for y in (0.872, 0.962, 0.842, 0.856, 0.992, 1.012, 1.032):          # paint edges, then the swage
        for s in (1, -1):
            out.append([(s * w, y) for w in linspace(BAND0, Q, 70)])
    return out


def clip_lines(lines, poly):
    """Keep only the parts of domain lines inside a polygon (door leaves)."""
    from .vehicle_geometry import inside
    out = []
    for ln in lines:
        run = []
        for p in resample(ln, 0.03, False):
            if inside(poly, *p):
                run.append(p)
            else:
                if len(run) > 1:
                    out.append(run)
                run = []
        if len(run) > 1:
            out.append(run)
    return out


def swage(w, y):
    a = abs(w)
    return 0.0055 * math.exp(-((y - 1.012) / 0.012) ** 2) * smooth(BAND0, BAND0 + 0.25, a) - 0.004 * math.exp(-((y - 2.215) / 0.010) ** 2) * smooth(1.6, 1.9, a)


SWAGE_ROWS = (2.195, 2.206, 2.215, 2.224, 2.236)


def rows(y0, y1, extra=()):
    base = [0.33, 0.40, 0.47, 0.55, 0.62, 0.69, 0.76, 0.80, 0.842, 0.856, 0.872, 0.915, 0.962, 1.07, 1.11, 1.15, 1.19, 1.23, 1.27, 1.31, 1.35, 1.385,
            1.42, 1.50, 1.60, 1.70, 1.80, 1.90, 2.00, 2.07, 2.14, 2.17, 2.26, 2.29, 2.31, 2.33, 2.35, 2.365, 2.376, 2.385]
    return sorted(y for y in set(base) | set(SWAGE_ROWS) | set(extra) if y0 <= y <= y1)


def build_shell(rig: Rig):
    af, ar = arch_loop(AF), arch_loop(AR)
    bottom = [(w, SKIRT) for w in linspace(0, af[0][0] - 0.02, 22)] + af + [(w, SKIRT) for w in linspace(af[-1][0] + 0.04, ar[0][0] - 0.04, 18)]
    bottom += ar + [(w, SKIRT) for w in linspace(ar[-1][0] + 0.02, Q, 12)]
    notch = half_ring(TAILGATE, Q)
    top = [(w, RAIL) for w in linspace(Q, 0, 90)]
    # counter-clockwise: mirrored bottom rear -> front, +X bottom, notch, top, notch
    outer = [(-w, y) for w, y in reversed(bottom[1:])] + bottom + notch + top + [(-w, y) for w, y in reversed(top[:-1])] + \
            [(-w, y) for w, y in reversed(notch)]
    outer = dedupe(outer)
    holes = [GRILLE, HEAD, mir(HEAD), SCREEN, CABWIN, mir(CABWIN), SLIDE, REARWIN, mir(REARWIN), mir(MIDWIN), TAIL, mir(TAIL)]
    G = []
    for s in (1, -1):
        fr = [(wi(4.22), 2.105), (wi(4.24), 1.70), (wi(4.27), 1.36), (wz(1.80, 1.10), 1.10), (wz(1.800, 0.90), 0.90), (wz(1.785, 0.72), 0.725)]
        fr = [(p.x, p.y) for p in spline_pts([(w, y, 0) for w, y in fr], 26)]
        path = fr[::-1] + [(w, 2.105) for w in linspace(wi(4.22), wz(0.800, 2.10), 14)][1:]
        path += [(wz(0.800, y), y) for y in linspace(2.105, 0.385, 24)][1:] + [(wz(z, 0.385), 0.385) for z in linspace(0.80, 1.085, 6)][1:]
        G.append(Groove([(s * w, y) for w, y in path], 0.0065, 0.012))
    yb = 1.030                                   # bonnet front shut-line, returning up both wings to the cowl
    bon = [(wi(3.60), 1.372), (wi(3.55), 1.24), (wi(3.50), 1.12), (wi(3.30), 1.045), (wi(2.8), yb)]
    bon = [(p.x, p.y) for p in spline_pts([(w, y, 0) for w, y in bon], 18)]
    G.append(Groove(bon + [(w, yb) for w in linspace(wi(2.8), -wi(2.8), 26)][1:-1] + [(-w, y) for w, y in reversed(bon)], 0.0065, 0.010))

    lines = clip_against(band_lines(), holes) + [[(w, 1.392) for w in linspace(-wi(3.6), wi(3.6), 40)]]

    def mf(w, y):
        if 1.392 < y < 1.42 and abs(w) < wi(3.6):
            return "abs"
        return livery(w, y)

    us = linspace(-Q, Q, 124)
    rig.add("Body_Shell", trim_patch(S, outer, holes, lines, G, step=(0.085, 0.05), us=us, vs=rows(SKIRT, RAIL), mat=IVORY, mat_fn=mf,
                                     relief=swage, edge_step=0.035, seam=Q,
                                     flange=lambda i: (0.030, IVORY) if i in (6,) else (0.022, IVORY) if i < 0 else (0.014, "abs")))
    # roof
    outer = rim_poly(RIM)
    ribs = linspace(-0.54, 0.54, 5)
    rl = [[(x + d, z) for z in linspace(-2.18, 0.72, 40)] for x in ribs for d in (-0.030, -0.010, 0.010, 0.030)]
    rig.add("Pillars_Roof", trim_patch(ROOF, outer, lines=rl, step=(0.10, 0.10), mat=IVORY, sign=-1.0, edge_step=0.045,
                                       relief=lambda x, z: 0.006 * sum(math.exp(-((x - r) / 0.017) ** 2) for r in ribs) *
                                       smooth(0.72, 0.62, z) * smooth(-2.18, -2.08, z)))
    # drip gutter, front brow lip
    for s in (1, -1):
        pts = [S(s * w, 2.308) + surf_normal(S, s * w, 2.308) * 0.006 for w in linspace(wi(4.3), Q - 0.93, 60)]
        rig.add("Pillars_Roof", sweep(pts, round_poly([(-0.005, -0.012), (0.006, -0.012), (0.006, -0.007), (0.0, -0.006), (0.0, 0.010), (-0.005, 0.010)][::1], 0.001, 1),
                                      IVORY, up=(0, 1, 0)))
        # rub rail between the arches and behind the rear one
        for z0, z1 in ((AF - ARCH - 0.075, AR + ARCH + 0.075), (AR - ARCH - 0.075, -2.27)):
            sec = round_poly(rect(-0.045, -0.006, 0.045, 0.007), 0.005, 2)
            pts = [S(s * wz(z, 0.605), 0.605) + surf_normal(S, s * wz(z, 0.605), 0.605) * 0.006 for z in linspace(z0, z1, 26)]
            if s > 0 and z1 > -2:                # leave the sliding door its own strip
                pts = [p for p in pts if p.z < -0.440]
                rig.add("Bumpers_Trim", sweep([S(wz(z, 0.605), 0.605) + V((0.006, 0, 0)) for z in (1.05, 0.90, 0.725)], sec, "abs", up=(0, 1, 0)))
            rig.add("Bumpers_Trim", sweep(pts, sec, "abs", up=(0, 1, 0)))
        # arch cladding, liners, flaps
        for az in (AF, AR):
            y0 = SKIRT + 0.002
            inn, out = arch_loop(az, ARCH - 0.003, y0), arch_loop(az, ARCH + 0.052, y0)
            ring = inn + out[::-1]
            ring = ring if s > 0 else [(-w, y) for w, y in ring]
            rig.add("Bumpers_Trim", trim_patch(S, ring, step=(0.05, 0.03), mat="abs", offset=0.009, flange=lambda i: (0.012, "abs"), edge_step=0.03,
                                               relief=lambda w, y: 0.0))
            ln = vp.liner(ARCH - 0.004, 0.500 if az > 0 else 0.600, 0.950, (AY, az), a0=-0.05, a1=pi + 0.05)
            rig.add("Chassis_Underbody", ln if s > 0 else ln.mirror_x())
            z = az - ARCH - 0.020
            rig.add("Chassis_Underbody", rbox(0.240, 0.290, 0.009, 0.003, 1, "rubber").rot("x", 0.06).move(s * 0.838, 0.265, z),
                    bolts([((s * 0.838 + dx, 0.385, z - 0.004), (0, 0, -1)) for dx in (-0.08, 0.08)], 0.007, 0.004))


def dedupe(p):
    out = []
    for q in p:
        if not out or math.dist(out[-1], q) > 1e-7:
            out.append(q)
    if math.dist(out[0], out[-1]) < 1e-7:
        out.pop()
    return out


def clip_against(lines, holes):
    from .vehicle_geometry import inside
    big = [offset_poly(h, -0.004) for h in holes]
    big.append([(p[0], p[1]) for p in offset_poly(TAILGATE, -0.004)])
    big.append([(p[0] - 2 * Q, p[1]) for p in offset_poly(TAILGATE, -0.004)])
    out = []
    for ln in lines:
        run = []
        for p in resample(ln, 0.03, False):
            if any(inside(h, *p) for h in big):
                if len(run) > 1:
                    out.append(run)
                run = []
            else:
                run.append(p)
        if len(run) > 1:
            out.append(run)
    return out


# ==========================================================================
# Front end
# ==========================================================================
def inw(w, y, d):
    return S(w, y) - surf_normal(S, w, y) * d


def lamp_module(r, emitter, depth=0.9):
    m = lathe([(r * (0.06 + 0.94 * math.sin(t)), -r * depth * math.cos(t)) for t in linspace(0.12, pi / 2, 9)], 28, "reflector", "z", crease=60)
    m.add(ellipsoid(r * 0.22, r * 0.22, r * 0.34, 12, 8, emitter).move(z=-r * 0.40))
    return m.add(lathe([(r * 1.10, -0.020), (r * 1.10, 0.002), (r * 1.02, 0.004), (r * 0.99, 0.0)], 28, "chrome", "z", crease=50))


def build_front(rig: Rig, fonts: str):
    # grille: tub, radiator core, slats
    ring = resample(GRILLE, 0.04)
    g = Geo()
    for w, y in ring:
        g.v += [inw(w, y, 0.012), inw(w, y, 0.075)]
    n = len(ring)
    for i in range(n):
        j = (i + 1) % n
        g.face((2 * i, 2 * j, 2 * j + 1, 2 * i + 1), "gap")
    g.shade(35)
    g.add(trim_patch(lambda w, y: inw(w, y, 0.075), GRILLE, step=(0.1, 0.08), mat="gap"))
    for k in range(17):
        y = lerp(0.708, 0.952, k / 16)
        g.add(tube([inw(w, y, 0.068) for w in linspace(-0.49, 0.49, 8)], 0.0022, 4, "alloy-dark"))
    for k in range(5):
        y = lerp(0.732, 0.928, k / 4)
        g.add(sweep([inw(w, y, 0.012) for w in linspace(-0.512, 0.512, 18)], round_poly(rect(-0.011, -0.012, 0.011, 0.012), 0.006, 3), "abs", up=(0, 1, 0)))
    for w0 in (-0.26, 0.0, 0.26):
        g.add(sweep([inw(w0, y, 0.022) for y in (0.70, 0.83, 0.96)], rect(-0.005, -0.010, 0.005, 0.010), "abs", up=(1, 0, 0)))
    ring = resample(offset_poly(GRILLE, -0.006), 0.04)
    g.add(tube([S(w, y) + surf_normal(S, w, y) * 0.001 for w, y in ring], 0.009, 8, "abs", closed=True))
    rig.add("Bumpers_Trim", g)
    # headlamps: main + dip bowls, amber corner
    for s in (1, -1):
        p = [(s * w, y) for w, y in HEAD]
        rig.add("Bumpers_Trim", vp.lamp_pod(S, p, 0.120, 1.0, "lens", (), "alloy-dark", "abs", 0.0015, 0.05, 0.86))
        rig.add("Bumpers_Trim", trim_patch(lambda w, y: inw(w, y, 0.056), offset_poly(ccw(p), 0.012), step=(0.06, 0.04), mat="anodized"))
        w0 = wx(0.590, 0.86)
        for dw, y, r, e, yaw in ((0.100, 0.866, 0.074, "lamp-head", 0.10), (0.262, 0.868, 0.062, "lamp-head", 0.42), (0.395, 0.880, 0.043, "lamp-turn", 0.95)):
            f = Matrix.Translation(inw(s * (w0 + dw), y, 0.040)) @ Matrix.Rotation(s * yaw, 4, "Y")
            rig.add("Bumpers_Trim", lamp_module(r, e, 0.7).xf(f))
        amber = ccw([(s * w, y) for w, y in rrect(w0 + 0.402, 0.880, 0.110, 0.150, 0.03, 4)])
        rig.add("Bumpers_Trim", trim_patch(S, amber, step=(0.04, 0.04), mat="lens-amber", offset=-0.012, solid=0.002, edge_step=0.03))
        rig.add("Bumpers_Trim", tube([S(a, b) + surf_normal(S, a, b) * 0.001 for a, b in resample(offset_poly(ccw(p), -0.004), 0.04)], 0.0055, 8,
                                     "abs", closed=True))
    # bumper: separate textured moulding proud of the body
    w1 = wz(AF + ARCH + 0.018, 0.48)
    prof = curve([0.330, 0.350, 0.400, 0.500, 0.590, 0.625, 0.640], [0.006, 0.018, 0.027, 0.028, 0.026, 0.016, 0.004])

    def bump(w, y):
        return S(w, y) + surf_normal(S, w, y) * prof(y)
    outer = round_poly([(-w1, 0.332), (w1, 0.332), (w1, 0.640), (-w1, 0.640)], 0.020, 3)
    slot = rrect(0, 0.372, 0.780, 0.044, 0.018, 4)
    fog = lambda s: rrect(s * wx(0.700, 0.47), 0.470, 0.170, 0.140, 0.045, 5)
    steps = [rrect(s * 0.440, 0.500, 0.200, 0.100, 0.018, 4) for s in (1, -1)]
    rig.add("Bumpers_Trim", trim_patch(bump, outer, [slot, fog(1), fog(-1)] + steps, step=(0.07, 0.035), mat="abs-grey", edge_step=0.03,
                                       flange=lambda i: (0.012, "abs-grey") if i < 0 else (0.030, "abs")))
    rig.add("Bumpers_Trim", trim_patch(lambda w, y: bump(w, y) - surf_normal(S, w, y) * 0.0295, rect(-0.60, 0.345, 0.60, 0.585), step=(0.1, 0.08), mat="abs"))
    for s in (1, -1):
        w = s * wx(0.700, 0.47)
        rig.add("Bumpers_Trim", trim_patch(lambda a, b: bump(a, b) - surf_normal(S, a, b) * 0.0295, ccw(offset_poly(fog(s), -0.01)), step=(0.05, 0.05), mat="abs"))
        f = Matrix.Translation(bump(w, 0.470) - surf_normal(S, w, 0.47) * 0.006) @ Matrix.Rotation(s * 0.16, 4, "Y")
        rig.add("Bumpers_Trim", vp.round_lamp(0.048, 0.028, "chrome", segs=28).xf(f))
        rig.add("Bumpers_Trim", rbox(0.170, 0.006, 0.030, 0.002, 1, "steel-diamond-plate").move(s * 0.440, 0.4535, bump(0.44, 0.45).z - 0.014))
    pf = V((0, 0.503, bump(0, 0.50).z))
    rig.node("Plate_Front", pivot=pf)
    rig.add("Bumpers_Trim", rbox(0.545, 0.128, 0.012, 0.005, 2, "abs").move(0, pf.y, pf.z + 0.0005))
    rig.add("Plate_Front", vp.license_plate([" ".join(SPEC.plate)], 0.500, 0.105, SPEC.commercial_plate, fonts).move(0, pf.y, pf.z + 0.0066))
    # windscreen, wipers, cowl slats
    solar = [[(w, 1.985) for w in linspace(-wi(3.45), wi(3.45), 24)]]
    gl, rb = vp.pane(S, SCREEN, "glass", 0.007, 0.050, solar, lambda w, y: "glass-solar-band" if y > 1.985 else None, (0.09, 0.08))
    rig.add("Glass_Windscreen", gl)
    rig.add("Pillars_Roof", rb)
    for k in range(26):
        w = lerp(-0.66, 0.66, k / 25)
        rig.add("Bumpers_Trim", rbox(0.028, 0.004, 0.020, 0.001, 1, "gap").xf(surf_frame(S, w, 1.406) @ Matrix.Rotation(pi / 2, 4, "X")))
    for name, px, tx, L in (("Wiper_Driver", -0.640, -0.270, 0.60), ("Wiper_Passenger", 0.060, 0.400, 0.52)):
        a, b = wx_signed(px, 1.405), wx_signed(tx, 1.480)
        p, t = S(a, 1.405), inw(b, 1.485, 0.006)
        rig.node(name, pivot=p)
        rig.add(name, vp.wiper(p, t, L, surf_normal(S, (a + b) / 2, 1.46)))


def wx_signed(x, y):
    return bisect(lambda w: S(w, y).x - x, -wi(3.6), wi(3.6))


def build_bull_bar(rig: Rig):
    g = Geo()
    c = "chrome"
    loop = fillet_path([(0.440, 0.320, 2.380), (0.560, 0.330, 2.520), (0.740, 0.340, 2.545), (0.740, 0.720, 2.535), (0.690, 0.755, 2.535),
                        (0.0, 0.755, 2.577)], 0.075, 8)
    full = loop + [V((-p.x, p.y, p.z)) for p in reversed(loop[:-1])]
    g.add(tube(full, 0.028, 16, c))
    g.add(tube(spline_pts([(-0.735, 0.340, 2.545), (-0.42, 0.340, 2.572), (0, 0.340, 2.577), (0.42, 0.340, 2.572), (0.735, 0.340, 2.545)], 22), 0.028, 16, c))
    g.add(tube(spline_pts([(-0.735, 0.610, 2.540), (0, 0.610, 2.574), (0.735, 0.610, 2.540)], 18), 0.019, 14, c))
    for s in (1, -1):
        g.add(bar((s * 0.420, 0.345, 2.573), (s * 0.420, 0.755, 2.566), 0.024, 16, c))
        pad = rbox(0.046, 0.330, 0.018, 0.008, 2, "rubber")
        for k in range(12):
            pad.add(rbox(0.040, 0.008, 0.008, 0.002, 1, "rubber").move(0, -0.143 + 0.026 * k, 0.010))
        g.add(pad.move(s * 0.420, 0.550, 2.5935))
        # chassis gussets
        g.add(vp.side_profile(round_poly([(2.330, 0.270), (2.330, 0.360), (2.470, 0.350), (2.560, 0.375), (2.560, 0.315), (2.470, 0.285)], 0.010, 2), 0.010, "chassis", 0.002)
              .move(x=s * 0.470))
        g.add(bolts([((s * 0.476, y, z), (s, 0, 0)) for y, z in ((0.300, 2.360), (0.330, 2.400), (0.335, 2.500))], 0.009, 0.007))
    rig.node("Bull_Bar_Front", pivot=(0, 0.32, 2.38), accessory=True)
    rig.add("Bull_Bar_Front", g)


def pull_handle(z, y, s, length=0.170, vertical=True):
    """Commercial pull handle with dished escutcheon on a flank."""
    w = s * wz(z, y)
    f = surf_frame(S, w, y)
    ew, eh = (0.070, length + 0.050) if vertical else (length + 0.050, 0.070)
    g = extrude(rrect(0, 0, ew, eh, 0.022, 4), 0.006, [rrect(0, 0, ew - 0.018, eh - 0.018, 0.018, 4)], "abs", 0.002)
    g.add(fill(rrect(0, 0, ew - 0.016, eh - 0.016, 0.018, 4), (), "abs", z=0.0012))
    h = length / 2
    arc = [(0, -h, 0.001), (0, -h + 0.014, 0.013), (0, 0, 0.018), (0, h - 0.014, 0.013), (0, h, 0.001)]
    b = sweep(spline_pts(arc, 17), round_poly(rect(-0.006, -0.012, 0.006, 0.012), 0.005, 3), "handle-weathered-metal", up=(0, 0, 1))
    if not vertical:
        b.rot("z", pi / 2)
    g.add(b)
    lock = lathe([(0.010, 0), (0.010, 0.004), (0.006, 0.005), (0, 0.0045)], 14, "chrome", "z")
    g.add(lock.move(0.0 if vertical else h + 0.045, -(h + 0.045) if vertical else 0.0, 0))
    return g.xf(f)


# ==========================================================================
# Doors, glazing, ramp
# ==========================================================================
def frost(w, y):
    return "glass-frosted-band" if y < 1.725 else None


def build_glazing(rig: Rig):
    for tag, s in (("L", 1), ("R", -1)):
        f = (lambda p: p) if s > 0 else mir
        gl, rb = vp.pane(S, f(CABWIN), "glass", 0.008, rubber=0.012)
        rig.add("Glass_Side_F" + tag, gl)
        rig.add("Pillars_Roof", rb)
        for poly in ((REARWIN,) if s > 0 else (REARWIN, MIDWIN)):
            p = f(poly)
            xs = [q[0] for q in p]
            ln = [[(w, 1.725) for w in linspace(min(xs) - 0.006, max(xs) + 0.006, 14)]]
            gl, rb = vp.pane(S, p, "glass-privacy-ambulance", 0.008, 0.0, ln, frost, (0.10, 0.08), 0.014)
            rig.add("Glass_Side_R" + tag, gl)
            rig.add("Pillars_Roof", rb)
            mid = (min(xs) + max(xs)) / 2          # sliding-vent divider
            rig.add("Pillars_Roof", sweep([inw(mid, y, 0.004) for y in (1.335, 1.62, 1.895)], rect(-0.004, -0.009, 0.004, 0.009), "abs", up=(s, 0, 0)))


def build_slide_door(rig: Rig, opts: BuildOptions):
    piv = S(wz(0.14, 1.2), 1.2)
    rig.node("Door_Slide_L", pivot=piv)
    leaf = offset_poly(ccw(SLIDE), 0.0045)
    lines = clip_lines(band_lines(), offset_poly(leaf, 0.003))
    ws = [p[0] for p in leaf]
    g = trim_patch(S, leaf, [SLIDEWIN], lines, step=(0.09, 0.05), us=linspace(min(ws), max(ws), 14), vs=rows(0.42, 2.10), mat=IVORY, mat_fn=livery,
                   relief=swage, edge_step=0.035, flange=lambda i: (0.032, IVORY) if i < 0 else (0.014, "abs"))
    g.add(trim_patch(S, offset_poly(leaf, 0.004), [offset_poly(ccw(SLIDEWIN), -0.004)], step=(0.12, 0.12), mat="bulkhead-sage", offset=-0.034).flip())
    ln = [[(w, 1.725) for w in linspace(wz(0.606, 1.72), wz(-0.321, 1.72), 14)]]
    gl, rb = vp.pane(S, SLIDEWIN, "glass-privacy-ambulance", 0.008, 0.0, ln, frost, (0.10, 0.08), 0.014)
    g.add(gl, rb)
    g.add(pull_handle(0.610, 1.130, 1))
    sec = round_poly(rect(-0.045, -0.006, 0.045, 0.007), 0.005, 2)
    g.add(sweep([S(wz(z, 0.605), 0.605) + V((0.006, 0, 0)) for z in linspace(0.705, -0.420, 10)], sec, "abs", up=(0, 1, 0)))
    # roller bracket riding in the rear rail
    g.add(rbox(0.030, 0.050, 0.110, 0.008, 2, "handle-weathered-metal").move(S(wz(-0.39, 1.255), 1.255).x + 0.004, 1.255, -0.385))
    cross = vp.medical_cross(0.245).xf(look((1.3, 1.150, 0.140), (1, 0, 0)))
    g.add(drape(cross, g.bvh(), (-1, 0, 0), 0.0022))
    rig.add("Door_Slide_L", g)
    # rail recessed look: channel strip behind the door
    rail = [S(wz(z, 1.255), 1.255) + V((0.004, 0, 0)) for z in linspace(-0.445, -1.560, 14)]
    rig.add("Bumpers_Trim", sweep(rail, round_poly(rect(-0.019, -0.005, 0.019, 0.005), 0.003, 2), "aluminum-anodized", up=(0, 1, 0)))
    rig.add("Bumpers_Trim", sweep([p + V((0.0052, 0, 0)) for p in rail], rect(-0.008, -0.0006, 0.008, 0.0006), "gap", up=(0, 1, 0)))
    if opts.slide_door_open > 0:
        k = smoothstep01(opts.slide_door_open)
        out = 0.055 * smooth(0.0, 0.12, k)
        rig.pose_matrix("Door_Slide_L", Matrix.Translation((out, 0, -1.05 * k)))


def build_rear_doors(rig: Rig, opts: BuildOptions, fonts: str):
    text = signage_text(opts)
    open_a = math.radians(105) * smoothstep01(opts.rear_doors_open)
    for tag, s in (("L", 1), ("R", -1)):
        name = "Door_Rear_" + tag
        rig.node(name, pivot=(s * 0.890, 1.330, -2.378))
        # local domain: k = distance from the seam toward the hinge side
        T = (lambda k, y, s=s: S(s * (Q - k), y))
        sg = -float(s)
        leaf = round_poly([(0.0065, 0.503), (0.862, 0.503), (0.862, 2.201), (0.0065, 2.201)], [0.012, 0.045, 0.045, 0.012], 5)
        win = [(Q - w, y) for w, y in DOORWIN]
        bl = [[(k, y) for k in linspace(0.012, 0.856, 20)] for y in (0.872, 0.962, 0.842, 0.856)]
        g = trim_patch(T, leaf, [win], bl, step=(0.08, 0.05), vs=rows(0.51, 2.195), mat=IVORY, mat_fn=lambda k, y: livery(Q - k, y), sign=sg,
                       relief=lambda k, y: swage(Q - k, y), edge_step=0.035, flange=lambda i: (0.019, IVORY) if i < 0 else (0.014, "abs"))
        g.add(trim_patch(T, offset_poly(leaf, 0.002), [offset_poly(ccw(win), -0.004)], step=(0.12, 0.12), mat="bulkhead-sage", sign=sg, offset=-0.019).flip())
        # thick inner frame outboard of the stowed ramp
        g.add(rbox(0.230, 1.560, 0.024, 0.008, 2, "bulkhead-sage").move(s * 0.690, 1.330, -2.360))
        gl, rb = vp.pane(S, [(s * (Q - k), y) for k, y in win], "glass-privacy-ambulance", 0.008, 0.0,
                         [[(s * (Q - k), 1.700) for k in linspace(0.164, 0.716, 10)]],
                         lambda w, y: "glass-frosted-band" if y < 1.700 else None, (0.10, 0.08), 0.016)
        pane_node = "Glass_Backlight" if s > 0 else "Glass_Backlight_R"
        rig.node(pane_node, name, (s * 0.440, 1.580, -2.385))
        rig.add(pane_node, gl)
        g.add(rb)
        # barrel hinges
        for y in (0.780, 1.880):
            t = _taper(y)
            x = s * 0.884 * t
            z = S(s * (Q - 0.900), y).z - 0.012
            g.add(lathe([(0.0, -0.062), (0.014, -0.060), (0.0155, -0.054), (0.0155, 0.054), (0.014, 0.060), (0.0, 0.062)], 18, "aluminum-anodized", "y", crease=40).move(x, y, z))
            for k in (-0.020, 0.020):
                g.add(lathe([(0.0157, -0.0012), (0.0157, 0.0012)], 18, "gap", "y").move(x, y + k, z))
            strap = extrude(rrect(0, 0, 0.130, 0.056, 0.012, 3), 0.007, (), "aluminum-anodized", 0.0025)
            f = surf_frame(S, s * (Q - 0.812), y)
            g.add(strap.xf(f @ Matrix.Translation((0, 0, 0.004))))
            g.add(bolts([((f @ Matrix.Translation((dx, dy, 0.0075))).translation, f.to_3x3() @ V((0, 0, 1))) for dx in (-0.040, 0.012) for dy in (-0.015, 0.015)],
                        0.0062, 0.005))
        # rubber door stop
        g.add(lathe([(0.017, 0), (0.017, 0.012), (0.010, 0.022), (0, 0.023)], 14, "rubber", "z").xf(surf_frame(S, s * (Q - 0.770), 2.060)))
        if s > 0:
            pts = [S(Q - 0.001, y) + V((0, 0, -0.0035)) for y in linspace(0.512, 2.192, 24)]
            g.add(sweep(pts, round_poly(rect(-0.006, -0.012, 0.006, 0.012), 0.005, 3), "abs", up=(0, 0, -1)))
        else:                                     # locking cam bar and paddle latch on the right leaf
            k = 0.052
            pts = [S(-(Q - k), y) + surf_normal(S, -(Q - k), y) * 0.024 for y in linspace(0.545, 2.150, 20)]
            g.add(tube(pts, 0.0105, 14, "aluminum-anodized"))
            for y in (0.600, 1.000, 1.360, 1.760, 2.100):
                f = surf_frame(S, -(Q - k), y)
                g.add(rbox(0.050, 0.034, 0.012, 0.004, 1, "handle-weathered-metal").xf(f @ Matrix.Translation((0, 0, 0.006))),
                      rbox(0.030, 0.026, 0.036, 0.009, 2, "handle-weathered-metal").xf(f @ Matrix.Translation((0, 0, 0.024))))
            for y in (0.545, 2.150):              # cams
                g.add(rbox(0.026, 0.030, 0.040, 0.006, 1, "handle-weathered-metal").xf(surf_frame(S, -(Q - k), y) @ Matrix.Translation((0, 0, 0.018))))
            f = surf_frame(S, -(Q - k), 1.120)
            grip = [f @ V(p) for p in ((0, 0, 0.026), (0.0, -0.010, 0.050), (-0.060, -0.022, 0.060), (-0.170, -0.034, 0.056), (-0.230, -0.040, 0.048))]
            g.add(sweep(spline_pts(grip, 16), round_poly(rect(-0.006, -0.014, 0.006, 0.014), 0.005, 3), "handle-weathered-metal", up=tuple(f.to_3x3() @ V((0, 0, 1)))))
            g.add(extrude(rrect(0, 0, 0.090, 0.130, 0.018, 4), 0.005, (), "abs", 0.002).xf(surf_frame(S, -(Q - 0.250), 1.080)))
        rig.add(name, g)
        node = "Signage_Rear" if s > 0 else "Signage_Rear_R"
        rig.node(node, name, (s * 0.440, 1.985, -2.392))
        word = text["primary"] if s > 0 else text["secondary"]
        t = text_geo(word, text["script"], fonts, 0.115 if text["script"] == "latin" else 0.150, 0.600, "decal-crimson" if s > 0 else "decal-blue", step=0.05)
        rig.add(node, drape(t.xf(look((s * 0.425, 1.985, -2.7), (0, 0, -1))), g.bvh(), (0, 0, 1), 0.0022))
        rig.pose(name, "y", -s * open_a)


def build_ramp(rig: Rig, opts: BuildOptions):
    """Built in place, stowed upright; local (x, s, t) = across, along, up."""
    L = 1.620
    g = Geo()
    hw = 0.520
    # tread deck with real raised diamonds, wedge tip and rubber lip
    deck = extrude(rect(-hw + 0.030, 0.045, hw - 0.030, L - 0.140), 0.006, (), "steel-diamond-plate", 0.0015).move(z=0.024)
    g.add(deck)
    for j in range(38):
        y = 0.075 + 0.037 * j
        if y > L - 0.165:
            break
        for i in range(17):
            x = lerp(-hw + 0.070, hw - 0.070, i / 16)
            a = 0.62 if (i + j) % 2 else -0.62
            top = Geo()
            top.v = [V((-0.0125, 0, 0)), V((0, -0.0035, 0)), V((0.0125, 0, 0)), V((0, 0.0035, 0)), V((0, 0, 0.0022))]
            for k in range(4):
                top.face((k, (k + 1) % 4, 4), "steel-diamond-plate")
            g.add(top.shade(20).rot("z", a).move(x, y, 0.0270))
    wedge = vp.side_profile([(0.0, L - 0.145), (0.027, L - 0.145), (0.008, L - 0.030), (0.0, L - 0.030)], 2 * hw - 0.060, "aluminum-anodized", 0.001)
    lip = vp.side_profile([(0.0, L - 0.032), (0.0095, L - 0.032), (0.004, L), (0.0, L)], 2 * hw - 0.010, "rubber", 0.0008)
    g.add(wedge, lip)
    for s in (1, -1):
        g.add(vp.side_profile(round_poly([(0.0, 0.020), (0.068, 0.020), (0.068, L - 0.170), (0.020, L - 0.034), (0.0, L - 0.034)], [0.004, 0.02, 0.05, 0.01, 0.004], 3), 0.024,
                              "aluminum-anodized", 0.003).move(x=s * (hw - 0.012)))
        # hazard tape along each curb
        n = 16
        for i in range(n):
            y0 = 0.060 + (L - 0.300) * i / n
            seg = [(-0.0150, y0), (0.0150, y0 + 0.020), (0.0150, y0 + 0.020 + (L - 0.300) / n), (-0.0150, y0 + (L - 0.300) / n)]
            g.add(fill(seg, (), "hazard-yellow" if i % 2 else "plate-ink").move(s * (hw - 0.048), 0, 0.0276))
        g.add(bar((s * (hw + 0.004), 0.120, 0.034), (s * (hw + 0.004), 0.500, 0.040), 0.009, 12, "chassis"))
        g.add(bar((s * (hw + 0.004), 0.500, 0.040), (s * (hw + 0.004), 0.780, 0.044), 0.0045, 10, "chrome"))
        for y, z in ((0.120, 0.034), (0.780, 0.044)):
            g.add(bolts([((s * (hw + 0.010), y, z), (s, 0, 0))], 0.008, 0.007))
    for k in range(6):                           # cross ribs under the deck
        g.add(rbox(2 * hw - 0.05, 0.030, 0.018, 0.003, 1, "aluminum-anodized").move(0, 0.10 + 0.27 * k, 0.011))
    for i in range(7):                           # hinge knuckles
        g.add(lathe([(0.0, -0.045), (0.013, -0.045), (0.013, 0.045), (0.0, 0.045)], 14, "bolt" if i % 2 else "aluminum-anodized", "x", crease=30)
              .move(lerp(-0.42, 0.42, i / 6), 0.0, 0.012))
    # fold-over grip bar
    g.add(tube(fillet_path([(-0.17, L - 0.40, 0.030), (-0.17, L - 0.40, 0.058), (0.17, L - 0.40, 0.058), (0.17, L - 0.40, 0.030)], 0.018), 0.009, 10, "chrome"))
    rig.node("Stretcher_Ramp", pivot=HINGE)
    rig.add("Stretcher_Ramp", g.move(*HINGE))
    rig.pose("Stretcher_Ramp", "x", ramp_hinge(opts.ramp_deploy, HINGE.y, L)["rot_x"])


# ==========================================================================
# Rear end
# ==========================================================================
def build_rear(rig: Rig, fonts: str):
    g = Geo()
    for s in (1, -1):
        whole = ccw([(s * w, y) for w, y in TAIL])
        w0, w1 = Q - 0.957 - 0.048, Q - 0.957 + 0.048
        rig.add("Bumpers_Trim", vp.lamp_pod(S, whole, 0.046, 1.0, "abs", (), "abs", "alloy-dark", -0.040, 0.05, 0.92))
        for y0, y1, lens, e in ((0.975, 1.155, "lens", "lamp-head"), (1.161, 1.345, "lens-red", "lamp-tail"), (1.351, 1.525, "lens-amber", "lamp-turn")):
            p = ccw([(s * w, y) for w, y in round_poly(rect(w0 + 0.003, y0, w1 - 0.003, y1), 0.014, 3)])
            rig.add("Bumpers_Trim", trim_patch(S, p, step=(0.03, 0.05), mat=lens, offset=0.004, solid=0.003, edge_step=0.02, flange=None))
            for dy in (-0.042, 0.042):
                f = surf_frame(S, s * (Q - 0.957), (y0 + y1) / 2 + dy) @ Matrix.Translation((0, 0, -0.012))
                rig.add("Bumpers_Trim", lamp_module(0.034, e, 0.55).xf(f))
        rig.add("Bumpers_Trim", tube([S(a, b) + surf_normal(S, a, b) * 0.001 for a, b in resample(offset_poly(whole, -0.003), 0.04)], 0.0050, 8, "abs", closed=True))
        # roof corner markers, dock blocks, reflectors
        g.add(vp.superdome(0.060, 0.034, 0.022, 3, 18, 5, "lens-red").add(ellipsoid(0.008, 0.012, 0.006, 8, 6, "lamp-tail").move(z=0.005)).xf(surf_frame(S, s * (Q - 0.700), 2.262)))
        g.add(rbox(0.110, 0.095, 0.050, 0.012, 2, "rubber").move(s * 0.700, 0.378, -2.4495))
        g.add(extrude(rrect(0, 0, 0.055, 0.085, 0.006, 3), 0.006, (), "reflex-red", 0.0015).xf(surf_frame(S, s * (Q - 0.957), 0.760) @ Matrix.Translation((0, 0, 0.003))))
    # diamond-plate step bumper
    outline = [(-0.940, -2.360), (0.940, -2.360), (0.925, -2.440), (0.880, -2.470), (-0.880, -2.470), (-0.925, -2.440)]
    step = extrude(round_poly(outline, [0, 0, 0.02, 0.02, 0.02, 0.02], 3), 0.082, (), "steel-diamond-plate", 0.006, side_mat="steel-commercial-rim")
    step.xf(Matrix(((1, 0, 0), (0, 0, 1), (0, 1, 0)))).move(y=0.381)
    g.add(step)
    for i in range(40):                          # raised tread on the top face
        for j in range(3):
            x = lerp(-0.86, 0.86, i / 39)
            top = Geo()
            top.v = [V((-0.012, 0, 0)), V((0, 0, 0.0035)), V((0.012, 0, 0)), V((0, 0, -0.0035)), V((0, 0.0022, 0))]
            for k in range(4):
                top.face((k, (k + 1) % 4, 4), "steel-diamond-plate")
            g.add(top.shade(20).rot("y", 0.7 if (i + j) % 2 else -0.7).move(x, 0.4222, -2.392 - 0.026 * j))
    g.add(rbox(1.60, 0.10, 0.05, 0.01, 1, "chassis").move(0, 0.360, -2.330))
    # threshold, door frame gaskets
    g.add(rbox(1.72, 0.028, 0.050, 0.006, 1, "aluminum-anodized").move(0, 0.4585, -2.343))
    frame = resample(offset_poly(TAILGATE, 0.012), 0.06)
    g.add(tube([inw(w, y, 0.026) for w, y in frame], 0.007, 8, "rubber", closed=True))
    # high stop lamp and camera
    p = rrect(Q, 2.262, 0.360, 0.026, 0.010, 4)
    g.add(trim_patch(S, p, step=(0.04, 0.02), mat="lens-red", offset=0.013, flange=lambda i: (0.013, "abs"), edge_step=0.02))
    for k in range(9):
        w = Q + lerp(-0.155, 0.155, k / 8)
        g.add(ellipsoid(0.007, 0.007, 0.004, 8, 5, "lamp-tail").xf(surf_frame(S, w, 2.262) @ Matrix.Translation((0, 0, 0.004))))
    g.add(rbox(0.070, 0.042, 0.050, 0.010, 2, "abs").move(0, 2.318, -2.200 - 0.020), lathe([(0.012, 0), (0.012, 0.006), (0.008, 0.008), (0, 0.007)], 16, "lens", "z").xf(look((0, 2.312, -2.245), (0, -0.4, -1))))
    rig.add("Bumpers_Trim", g)
    # rear plate on the lower right leaf side of the bumper face
    pf = V((0.0, 0.381, -2.4725))
    rig.node("Plate_Rear", pivot=pf)
    rig.add("Plate_Rear", vp.license_plate([" ".join(SPEC.plate)], 0.420, 0.078, SPEC.commercial_plate, fonts, bezel=False).xf(look(pf + V((0, 0, 0.0025)), (0, 0, -1))))
    # exhaust louvre, upper left
    lv = vp.louvers(6, 0.220, 0.017, 0.026, IVORY)
    rig.add("Body_Shell", lv.xf(look(S(wz(-1.980, 2.055), 2.055) + V((0.001, 0, 0)), surf_normal(S, wz(-1.980, 2.055), 2.055))))


# ==========================================================================
# Roof equipment, mirrors, steps
# ==========================================================================
def dome(x0, x1, mat, coarse=False):
    """Fluted acrylic dome segment of the light bar, extruded along X."""
    y0, h, d = 2.4080, 0.0715, 0.128
    prof = []
    n = 12 if coarse else 24
    for i in range(n + 1):
        a = pi * i / n
        c, s = math.cos(a), math.sin(a)
        prof.append((math.copysign(abs(c) ** 0.62, c) * d, y0 + abs(s) ** 0.55 * h))
    g = Geo()
    xs = linspace(x0, x1, 3 if coarse else max(3, int(abs(x1 - x0) / 0.013)))
    for x in xs:
        fl = 0.0 if coarse else 0.0009 * (1 if int(round((x - x0) / 0.013)) % 2 else -1)
        g.v += [V((x, y + fl, z)) for z, y in prof]
    m = len(prof)
    for i in range(len(xs) - 1):
        for k in range(m - 1):
            g.face((i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k), mat)
    for e, flip in ((0, True), (len(xs) - 1, False)):
        f = [e * m + k for k in range(m)]
        g.face(f if flip else f[::-1], mat)
    g.shade(70)
    c = V(((x0 + x1) / 2, y0, 0))
    for f, nn in zip(g.f, g.n):                   # make sure the skin faces outward
        mid = sum((g.v[i] for i in f), V((0, 0, 0))) / len(f)
        if nn[0].dot(mid - c) < 0:
            g.flip()
        break
    return thicken(g, 0.003)


def barrel(x, emitter, spin=0.0):
    """Rotating beacon: faceted parabolic trough on a motor puck."""
    g = lathe([(0.030, 2.410), (0.030, 2.420), (0.020, 2.422), (0, 2.422)], 18, "abs", "y", crease=30)
    n = 9
    for i in range(n):
        a0, a1 = lerp(-1.15, 1.15, i / n), lerp(-1.15, 1.15, (i + 1) / n)
        P = lambda a: (0.046 * math.sin(a), -0.030 * math.cos(a) + 0.006)
        (xa, za), (xb, zb) = P(a0), P(a1)
        o = len(g.v)
        g.v += [V((xa, 2.422, za)), V((xb, 2.422, zb)), V((xb, 2.466, zb)), V((xa, 2.466, za))]
        g.face((o, o + 1, o + 2, o + 3), "reflector")
        g.face((o + 3, o + 2, o + 1, o), "alloy-dark")
    g.add(lathe([(0.0085, 2.424), (0.0085, 2.458), (0.004, 2.462), (0, 2.462)], 12, emitter, "y", crease=50).move(z=-0.004))
    g.shade(20)
    return g.rot("y", spin).move(x, 0, 0)


def build_roof(rig: Rig, opts: BuildOptions):
    z0 = 1.060
    piv = (0, 2.400, z0)
    h = Geo()
    yr = lambda x, z: ROOF(x, z).y
    for x in (-0.46, 0.46):
        foot = extrude(rrect(0, 0, 0.090, 0.200, 0.016, 4), 0.010, (), "rubber", 0.003).rot("x", -pi / 2)
        h.add(foot.move(x, yr(x, z0) + 0.003, z0))
        h.add(bolts([((x + dx, yr(x, z0) + 0.007, z0 + dz), (0, 1, 0)) for dx, dz in ((-0.028, -0.080), (0.028, 0.080))], 0.0075, 0.006))
    base = extrude(rrect(0, 0, 1.280, 0.262, 0.060, 6), 0.022, (), "aluminum-anodized", 0.006).rot("x", -pi / 2)
    h.add(base.move(0, 2.4000, z0))
    # centre speaker module with louvres
    spk = rbox(0.180, 0.062, 0.236, 0.012, 3, "aluminum-anodized").move(0, 2.440, z0)
    for k in range(5):
        spk.add(rbox(0.150, 0.0045, 0.010, 0.0015, 1, "abs").move(0, 2.420 + 0.0095 * k, z0 + 0.118))
        spk.add(rbox(0.150, 0.0045, 0.010, 0.0015, 1, "abs").move(0, 2.420 + 0.0095 * k, z0 - 0.118))
    h.add(spk)
    for x in (-0.1735, 0.1735):
        h.add(rbox(0.007, 0.066, 0.250, 0.002, 1, "aluminum-anodized").move(x, 2.440, z0))
    phase = 0.0 if opts.siren_time is None else opts.siren_time * 2 * pi * 2.1
    rig.node("Lightbar_Housing", pivot=piv)
    for x, e, a in ((0.300, "siren-red", 0.5), (0.500, "siren-red", 2.3), (-0.300, "siren-blue", -0.7), (-0.500, "siren-blue", 1.4)):
        h.add(barrel(x, e, a + phase).move(z=z0))
    for s in (1, -1):
        for k in range(4):                       # amber LED strips
            h.add(rbox(0.012, 0.030, 0.006, 0.002, 1, "siren-amber").move(s * (0.106 + 0.017 * k), 2.436, z0 + 0.090))
        h.add(rbox(0.068, 0.040, 0.010, 0.002, 1, "reflector").move(s * 0.131, 2.436, z0 + 0.080))
    rig.add("Lightbar_Housing", h)
    for name, parts in (("Lightbar_Dome_Red", ((0.178, 0.632, "acrylic-lightbar-red"),)), ("Lightbar_Dome_Blue", ((-0.632, -0.178, "acrylic-lightbar-blue"),)),
                        ("Lightbar_Dome_Amber", ((0.0925, 0.169, "acrylic-lightbar-amber"), (-0.169, -0.0925, "acrylic-lightbar-amber")))):
        rig.node(name, "Lightbar_Housing", piv)
        for a, b, m in parts:
            rig.add(name, dome(a, b, m, opts.detail == "web").move(z=z0))
    # condenser pod
    c = Geo()
    zc, yc = -0.580, yr(0, -0.58)

    def P(x, z):
        ex, ez = min(1, (0.420 - abs(x)) / 0.075), min(1, (0.490 - abs(z - zc)) / (0.16 if z > zc else 0.07))
        k = math.sqrt(max(0.0, 1 - (1 - ex) ** 2)) * math.sqrt(max(0.0, 1 - (1 - ez) ** 2))
        return V((x, yc - 0.006 + 0.076 * k, z))
    out = rrect(0, zc, 0.836, 0.976, 0.070, 5)
    c.add(trim_patch(P, out, [circle(0, zc - 0.10, 0.155, 32)], lines=[offset_poly(out, d) + [offset_poly(out, d)[0]] for d in (0.006, 0.018, 0.04, 0.075)],
                     step=(0.07, 0.07), mat=IVORY, sign=-1.0, edge_step=0.035, flange=lambda i: (0.02, IVORY)))
    fan = lathe([(0.156, 0.020), (0.156, 0.066)], 32, "abs", "y").flip()
    fan.add(lathe([(0.156, 0.021), (0, 0.021)][::1], 32, "gap", "y"), lathe([(0.036, 0.040), (0.036, 0.056), (0, 0.058)], 18, "abs", "y", crease=30))
    for i in range(5):
        b = extrude([(0.030, -0.030), (0.140, -0.048), (0.146, 0.020), (0.034, 0.018)], 0.003, (), "abs", 0.0008).rot("x", -pi / 2).rot("x", 0.25)
        fan.add(b.move(y=0.044).rot("y", 2 * pi * i / 5))
    for r in (0.045, 0.080, 0.115, 0.150):
        fan.add(tube([V((r * math.cos(a), 0.0675, r * math.sin(a))) for a in linspace(0, 2 * pi, 33)[:-1]], 0.0020, 5, "chassis", closed=True))
    for i in range(4):
        a = pi * i / 4
        fan.add(bar((-0.155 * math.cos(a), 0.0670, -0.155 * math.sin(a)), (0.155 * math.cos(a), 0.0670, 0.155 * math.sin(a)), 0.0020, 5, "chassis"))
    c.add(fan.move(0, yc, zc - 0.10))
    c.add(vp.louvers(3, 0.560, 0.012, 0.017, IVORY).xf(look((0, yc + 0.034, zc - 0.4865), (0, 0.12, -1))))
    rig.add("Pillars_Roof", c)
    rig.node("Whip_Antenna", pivot=(0.55, yr(0.55, 0.45), 0.45), accessory=True)
    y = yr(0.55, 0.45)
    a = lathe([(0.020, y - 0.002), (0.018, y + 0.012), (0.007, y + 0.030), (0.004, y + 0.050), (0, y + 0.050)], 16, "rubber", "y", crease=40).move(0.55, 0, 0.45)
    a.add(tube([(0.55, y + 0.04, 0.45), (0.55, y + 0.22, 0.435), (0.55, y + 0.38, 0.385)], 0.0022, 6, "cable", smooth_n=12))
    rig.add("Whip_Antenna", a)


def build_mirrors(rig: Rig):
    for name, s in (("Mirror_L", 1), ("Mirror_R", -1)):
        lo, hi = S(s * wz(1.545, 1.300), 1.300), S(s * wi(4.40), 1.640)
        rig.node(name, pivot=lo)
        c = V((s * 1.045, 1.490, 1.600))
        g = Geo()
        path = fillet_path([lo, (s * 1.045, 1.285, 1.585), (s * 1.045, 1.660, 1.585), hi], 0.045, 7)
        g.add(tube(path, 0.0095, 12, "abs"))
        for p, w, y in ((lo, wz(1.545, 1.300), 1.300), (hi, wi(4.40), 1.640)):
            f = surf_frame(S, s * w, y)
            g.add(extrude(rrect(0, 0, 0.050, 0.075, 0.012, 3), 0.008, (), "abs", 0.002).xf(f @ Matrix.Translation((0, 0, 0.004))),
                  bolts([((f @ Matrix.Translation((0, d, 0.008))).translation, f.to_3x3() @ V((0, 0, 1))) for d in (-0.024, 0.024)], 0.006, 0.005))
        head = Geo()
        head.add(vp.mirror_head(0.180, 0.235, 0.060, 4.0).move(0, 0.048, 0), vp.mirror_head(0.180, 0.098, 0.050, 4.0, glass_in=0.0015).move(0, -0.125, 0))
        head.add(rbox(0.160, 0.030, 0.020, 0.004, 1, "abs").move(0, -0.072, 0.010))
        for y in (0.115, -0.120):
            head.add(rbox(0.034, 0.024, 0.040, 0.006, 1, "abs").move(0, y, 0.004))
        g.add(head.rot("y", s * 0.14).move(*c))
        rig.add(name, g)


def build_steps(rig: Rig):
    for name, s in (("Step_Cab_L", 1), ("Step_Cab_R", -1)):
        rig.node(name, pivot=(s * 0.92, 0.33, 1.0), accessory=True)
        g = Geo()
        # stays inside the short sill between door cut and front arch
        z0, z1 = 0.735, 1.095
        g.add(tube(fillet_path([(0.880, 0.330, z0 + 0.04), (1.010, 0.285, z0), (1.010, 0.285, z1), (0.880, 0.330, z1 - 0.04)], 0.05, 7), 0.022, 16, "chrome"))
        pad_ = rbox(0.040, 0.008, z1 - z0 - 0.10, 0.003, 1, "rubber").move(1.010, 0.3085, (z0 + z1) / 2)
        for k in range(12):
            pad_.add(rbox(0.036, 0.004, 0.008, 0.001, 1, "rubber").move(1.010, 0.3140, lerp(z0 + 0.065, z1 - 0.065, k / 11)))
        g.add(pad_, bolts([((0.900, 0.322, z0 + 0.03), (0, -1, 0)), ((0.900, 0.322, z1 - 0.03), (0, -1, 0))], 0.008, 0.006))
        rig.add(name, g if s > 0 else g.mirror_x())
    rig.node("Step_Slide_L", pivot=(0.96, 0.295, 0.14), accessory=True)
    g = Geo()
    zc, L = 0.120, 1.060
    g.add(rbox(0.140, 0.030, L, 0.008, 2, "chassis").move(1.020, 0.276, zc))
    g.add(rbox(0.136, 0.005, L - 0.010, 0.002, 1, "steel-diamond-plate").move(1.020, 0.2935, zc))
    g.add(tube([(1.092, 0.280, zc - L / 2 + 0.01), (1.092, 0.280, zc + L / 2 - 0.01)], 0.012, 12, "chrome"))
    for i in range(5):
        for j in range(34):
            t = Geo()
            t.v = [V((-0.011, 0, 0)), V((0, 0, 0.0032)), V((0.011, 0, 0)), V((0, 0, -0.0032)), V((0, 0.002, 0))]
            for k in range(4):
                t.face((k, (k + 1) % 4, 4), "steel-diamond-plate")
            g.add(t.shade(20).rot("y", 0.7 if (i + j) % 2 else -0.7).move(0.968 + 0.026 * i, 0.2961, zc + lerp(-0.49, 0.49, j / 33)))
    for z in (-0.28, 0.12, 0.52):
        g.add(rbox(0.160, 0.026, 0.050, 0.004, 1, "chassis").move(0.900, 0.272, z), bolts([((0.940, 0.2585, z), (0, -1, 0))], 0.008, 0.006))
    rig.add("Step_Slide_L", g)


# ==========================================================================
# Livery text
# ==========================================================================
def build_signage(rig: Rig, opts: BuildOptions, fonts: str):
    t = signage_text(opts)
    sc = t["script"]
    indic = sc != "latin"                    # matras need height for the same letter size
    skin = merge(rig.nodes["Body_Shell"].geo).bvh()
    rig.node("Signage_Brow", pivot=(0, 2.225, S(0, 2.225).z))
    g = text_geo(t["primary"], sc, fonts, 0.135 if indic else 0.118, 0.980, "decal-crimson", step=0.05)
    n = surf_normal(S, 0, 2.21)
    rig.add("Signage_Brow", drape(g.xf(look(S(0, 2.205) + n * 0.3, n)), skin, -n, 0.0022))
    rig.node("Signage_Hood", pivot=S(0, 1.225))
    n = surf_normal(S, 0, 1.225)
    g = text_geo(t["primary"], sc, fonts, 0.190 if indic else 0.150, 1.080, "decal-blue", step=0.05, mirrored=opts.mirror_hood_text)
    rig.add("Signage_Hood", drape(g.xf(look(S(0, 1.225) + n * 0.4, n)), skin, -n, 0.0022))
    # left copy sits behind the sliding door, clear of its shut-line and rail
    for name, s, zc in (("Signage_Side_L", 1, -1.330), ("Signage_Side_R", -1, -0.430)):
        rig.node(name, pivot=(s * 0.987, 1.12, zc))
        # (height, centre) of both words; the left flank has to stay below the rail at 1.236
        p, q = (((0.128, 0.056), (0.070, -0.047)) if s > 0 else ((0.165, 0.072), (0.078, -0.066))) if indic else ((0.120, 0.060), (0.058, -0.050))
        g = text_geo(t["primary"], sc, fonts, p[0], 0.92, "decal-crimson", step=0.05).move(0, p[1], 0)
        g.add(text_geo(t["secondary"], sc, fonts, q[0], 0.62, "decal-blue", step=0.05).move(0, q[1], 0))
        if s < 0:
            g.add(vp.medical_cross(0.230).move(-0.690, 0.010, 0))
            g.add(vp.ecg_line(0.92, 0.17, 0.010).move(1.070, 0.010, 0))
        else:
            g.add(vp.ecg_line(0.36, 0.15, 0.009).move(0.700, 0.0, 0))
        y = 1.128 if s < 0 else 1.108
        rig.add(name, drape(g.xf(look((s * 1.3, y, zc), (s, 0, 0))), skin, (-s, 0, 0), 0.0022))


# ==========================================================================
# Interior and chassis
# ==========================================================================
def build_interior(rig: Rig):
    g = Geo()
    # patient bay shell
    z0, z1 = 0.760, -2.330
    for s in (1, -1):
        a, b = wz(z0, 1.2), wz(-2.260, 1.2)
        holes = [REARWIN, SLIDE] if s > 0 else [mir(REARWIN), mir(MIDWIN)]
        t0 = math.asin((0.480 - AY) / (ARCH + 0.020))       # lower edge steps over the wheel tunnel
        well = [(AR + (ARCH + 0.020) * math.cos(t), AY + (ARCH + 0.020) * math.sin(t)) for t in linspace(t0, pi - t0, 24)]
        out = ccw([(a, 0.480)] + flank(well) + [(b, 0.480), (b, 2.300), (a, 2.300)])
        if s < 0:
            out = mir(out)
        g.add(trim_patch(S, out, [offset_poly(ccw(h), -0.004) for h in holes], step=(0.16, 0.14), mat="bulkhead-sage", offset=-0.046, edge_step=0.1).flip())
    ceil = [(-0.86, z1), (0.86, z1), (0.86, z0), (-0.86, z0)]
    g.add(trim_patch(lambda x, z: V((x, 2.318, z)), ceil, step=(0.4, 0.4), mat="headliner", sign=1.0))
    g.add(floor_plate(0.920, 0.555, z0 + 0.01, z1 - 0.01, 0.020, "abs-grey", FLOOR - 0.012))
    for s in (1, -1):                            # wheel boxes
        wb = vp.liner(ARCH + 0.020, 0.560, 0.925, (AY, AR), a0=0.28, a1=pi - 0.28, mat="bulkhead-sage", ribs=False).flip()
        g.add(wb if s > 0 else wb.mirror_x())
    # bulkhead with pass-through window
    bh = extrude(round_poly([(-0.925, 0.47), (0.925, 0.47), (0.900, 1.85), (0.845, 2.300), (-0.845, 2.300), (-0.900, 1.85)], 0.04, 3), 0.024,
                 [rrect(0, 1.62, 0.70, 0.36, 0.05, 4)], "bulkhead-sage", 0.004)
    g.add(bh.move(z=0.775), extrude(rrect(0, 1.62, 0.70, 0.36, 0.05, 4), 0.005, (), "glass", 0.001).move(z=0.775))
    # medical cabinets on the right wall, bench on the left rear
    g.add(rbox(0.32, 1.10, 0.60, 0.020, 2, "bulkhead-sage").move(-0.750, 1.04, 0.420))
    for y in (0.72, 1.02, 1.32):
        g.add(rbox(0.010, 0.24, 0.54, 0.008, 1, "headliner").move(-0.5875, y, 0.420), bar((-0.574, y + 0.08, 0.36), (-0.574, y + 0.08, 0.48), 0.006, 8, "chrome"))
    g.add(rbox(0.36, 0.30, 1.10, 0.02, 2, "bulkhead-sage").move(-0.730, 0.630, -0.45), vp.pad(0.36, 1.08, 0.07, 0.025, 0.006, 0, "z", 0, "mattress", 0.04, None).move(-0.730, 0.782, -0.45))
    # grab rail, IV pole, dome lights
    g.add(tube(fillet_path([(0.18, 2.312, 0.35), (0.18, 2.215, 0.33), (0.18, 2.215, -1.85), (0.18, 2.312, -1.87)], 0.04), 0.0125, 12, "chrome"))
    g.add(bar((0.18, 2.215, -0.55), (0.18, 1.62, -0.55), 0.008, 10, "chrome"))
    for dx in (-1, 1):
        g.add(tube([(0.18, 1.70, -0.55), (0.18 + dx * 0.05, 1.690, -0.55), (0.18 + dx * 0.07, 1.735, -0.55)], 0.0045, 8, "chrome", smooth_n=8))
    for z in (0.20, -0.80, -1.75):
        g.add(rbox(0.20, 0.022, 0.32, 0.010, 2, "headliner").move(-0.18, 2.308, z), rbox(0.16, 0.006, 0.28, 0.003, 1, "dome-lamp").move(-0.18, 2.295, z))
    # folded wheeled stretcher
    st = Geo()
    zc, L = -1.010, 1.86
    for s in (1, -1):
        st.add(tube(fillet_path([(s * 0.255, 0.860, zc - L / 2), (s * 0.265, 0.860, zc + L / 2)], 0.02), 0.014, 12, "aluminum-anodized"))
        for z in (-0.62, 0.62):
            st.add(bar((s * 0.225, 0.850, zc + z), (s * 0.225, 0.590, zc - z * 0.62), 0.012, 10, "aluminum-anodized"))
            st.add(lathe([(0.0, -0.016), (0.052, -0.016), (0.062, -0.008), (0.062, 0.008), (0.052, 0.016), (0.0, 0.016)], 20, "rubber", "x").move(s * 0.225, FLOOR + 0.060, zc + z),
                   rbox(0.030, 0.080, 0.040, 0.008, 1, "chassis").move(s * 0.225, FLOOR + 0.105, zc + z))
        st.add(tube(fillet_path([(s * 0.285, 0.880, zc - 0.40), (s * 0.290, 1.060, zc - 0.40), (s * 0.290, 1.060, zc + 0.35), (s * 0.285, 0.880, zc + 0.35)], 0.05), 0.0085, 10, "chrome"))
    st.add(bar((-0.225, 0.590, zc), (0.225, 0.590, zc), 0.012, 10, "aluminum-anodized"))
    st.add(vp.pad(0.520, 1.80, 0.095, 0.035, 0.008, 5, "x", 0.004, "mattress", 0.07, None).move(0, 0.872, zc))
    st.add(vp.pad(0.400, 0.300, 0.080, 0.035, 0.012, 0, "z", 0, "headliner", 0.06, None).move(0, 0.965, zc + 0.68))
    for z in (-0.45, 0.10):
        st.add(sweep([(-0.268, 0.900, zc + z), (-0.255, 0.976, zc + z), (0, 0.984, zc + z), (0.255, 0.976, zc + z), (0.268, 0.900, zc + z)], rect(-0.0012, -0.024, 0.0012, 0.024), "plate-ink", up=(0, 1, 0)))
        st.add(rbox(0.060, 0.010, 0.055, 0.003, 1, "chrome").move(0, 0.988, zc + z))
    g.add(st)

    # cab: floor, firewall, dash, binnacle, doors
    cf = 0.600
    g.add(floor_plate(0.900, 0.490, 1.850, 0.750, 0.020, "carpet", cf), rbox(1.78, 0.80, 0.020, 0.004, 1, "abs").move(0, 1.020, 1.850))
    g.add(rbox(0.56, 0.24, 0.80, 0.06, 4, "carpet").move(0, 0.700, 1.420))
    prof = round_poly([(1.900, 1.335), (1.640, 1.365), (1.520, 1.330), (1.495, 1.240), (1.540, 1.080), (1.620, 0.960), (1.860, 0.900)],
                      [0.01, 0.06, 0.03, 0.03, 0.05, 0.05, 0.02], 5)
    g.add(vp.side_profile(prof, 1.640, "abs", 0.014))
    hood = lathe([(0.165, -0.060), (0.172, 0.050), (0.160, 0.056), (0.154, 0.046), (0.154, -0.060)], 26, "abs", "z", a0=0.0, a1=pi, crease=40)
    g.add(hood.scale(1.0, 0.55, 1.0).rot("y", pi).move(-0.44, 1.335, 1.530))
    clus = fill(rrect(0, 0, 0.290, 0.110, 0.040, 5), (), "dial-face", z=-0.002)
    clus.add(vp.dial(0.047, 140, 7, 0).move(0.068, 0, 0), vp.dial(0.047, 6, 6, 0).move(-0.068, 0, 0))
    g.add(clus.xf(look((-0.44, 1.362, 1.520), (0, 0.28, -1))))
    f = look((0.0, 1.215, 1.492), (0, 0.18, -1))
    g.add(merge(rbox(0.260, 0.180, 0.030, 0.012, 2, "abs"), rbox(0.190, 0.056, 0.008, 0.003, 1, "piano-black").move(0, 0.045, 0.014)).xf(f))
    for i in range(3):
        g.add(lathe([(0.020, 0), (0.020, 0.012), (0.016, 0.018), (0, 0.018)], 16, "abs-grey", "z", crease=35).xf(f @ Matrix.Translation((-0.07 + 0.07 * i, -0.045, 0.014))))
    mic = tube([f @ V((0.115, 0.02, 0.02)), f @ V((0.150, -0.10, 0.05)), f @ V((0.120, -0.22, 0.03))], 0.004, 6, "cable", smooth_n=12)
    g.add(mic, rbox(0.045, 0.070, 0.026, 0.008, 2, "abs").xf(f @ Matrix.Translation((0.118, 0.045, 0.022))))
    for x in (-0.72, 0.30, 0.66):
        v = rbox(0.110, 0.070, 0.014, 0.010, 2, "abs")
        for k in range(4):
            v.add(rbox(0.092, 0.003, 0.012, 0.001, 1, "alloy-dark").move(0, -0.022 + 0.015 * k, 0.006))
        g.add(v.xf(look((x, 1.270, 1.497), (0, 0.10, -1))))
    for s in (1, -1):
        card = [(0.830, 0.640), (1.120, 0.640), (1.300, 0.800), (1.560, 0.830), (1.560, 1.330), (0.830, 1.330)]

        def C(z, y, s=s):
            p = S(s * wz(z, y), y)
            return V((p.x - s * (0.055 + 0.035 * math.exp(-((y - 1.02) / 0.05) ** 2)), y, z))
        g.add(trim_patch(C, card, step=(0.13, 0.06), mat="abs", sign=1.0 if s > 0 else -1.0, edge_step=0.1))
        c = C(1.15, 1.02)
        g.add(rbox(0.050, 0.034, 0.36, 0.012, 2, "vinyl").move(c.x - s * 0.020, 1.045, 1.15))
        g.add(rbox(0.46, 0.014, 0.170, 0.006, 2, "headliner").rot("x", 0.35).move(s * 0.38, 2.040, 1.490))
        belt = [V((s * 0.835, 1.780, 0.860)), V((s * 0.800, 1.30, 0.900)), V((s * 0.720, 0.80, 0.960))]
        g.add(sweep(belt, rect(-0.0008, -0.023, 0.0008, 0.023), "piping", up=(s, 0, 0)))
    g.add(trim_patch(lambda x, z: V((x, 2.120, z)), [(-0.80, 0.79), (0.80, 0.79), (0.74, 1.44), (-0.74, 1.44)], step=(0.3, 0.3), mat="headliner", sign=1.0))
    g.add(vp.gaiter((-0.10, 0.815, 1.380), (-0.10, 0.930, 1.370), 0.055, 0.014, 4, "vinyl"), bar((-0.10, 0.90, 1.372), (-0.10, 1.080, 1.350), 0.008, 10, "chrome"),
          ellipsoid(0.026, 0.030, 0.026, 14, 10, "abs").move(-0.10, 1.090, 1.349))
    for x in (-0.56, -0.44, -0.34):
        g.add(rbox(0.060, 0.080, 0.010, 0.004, 1, "rubber").rot("x", -0.5).move(x, 0.745, 1.680))
    rig.add("Interior_Cabin", g)
    for s in (1, -1):
        rig.add("Seats_Front", vp.bucket_seat(0.50, height=0.13).move(s * 0.46, cf, 1.085))
    piv = V((-0.440, 1.235, 1.375))
    tilt = Matrix.Rotation(-math.radians(22 + 14), 3, "X")
    rig.node("Steering_Wheel", "Interior_Cabin", piv, tilt)
    rig.add("Steering_Wheel", vp.steering_wheel(0.200).xf(Matrix.Translation(piv) @ (tilt @ Matrix.Rotation(pi, 3, "Y")).to_4x4()))


def floor_plate(wide, narrow, z_front, z_rear, t, mat, y):
    """Horizontal sheet notched clear of both wheel tunnels."""
    r = ARCH + 0.012
    side = [(z_front, narrow if abs(z_front - AF) < r else wide)]
    for z in (AF, AR):
        for ze, a, b in ((z + r, wide, narrow), (z - r, narrow, wide)):
            if z_rear < ze < z_front:
                side += [(ze, a), (ze, b)]
    side.append((z_rear, side[-1][1]))
    poly = [(x, z) for z, x in side]
    poly = ccw(poly + [(-x, z) for x, z in reversed(poly)])
    g = extrude(poly, t, (), mat, 0.002)
    return g.xf(Matrix(((1, 0, 0), (0, 0, 1), (0, 1, 0)))).move(y=y)


def build_chassis(rig: Rig):
    g = Geo()
    c = "chassis"
    for s in (1, -1):
        sec = [(-0.055, -0.024), (0.055, -0.024), (0.055, 0.024), (0.049, 0.024), (0.049, -0.018), (-0.049, -0.018), (-0.049, 0.024), (-0.055, 0.024)]
        if s < 0:
            sec = [(a, -b) for a, b in reversed(sec)]
        g.add(sweep([(s * 0.44, 0.330, 2.36), (s * 0.44, 0.330, 1.95), (s * 0.44, 0.395, 1.55), (s * 0.44, 0.330, 1.10), (s * 0.44, 0.320, -0.90),
                     (s * 0.44, 0.405, -1.52), (s * 0.44, 0.380, -2.33)], sec, c, up=(0, 1, 0), crease=30))
        # hangers and leaf packs over the axle
        ls = vp.leaf_spring(1.10, 0.050, 5, 0.062, 0.008)
        g.add(ls.move(s * 0.600, AY + 0.082, AR))
        for z in (-0.55, 0.55):
            g.add(rbox(0.14, 0.050, 0.060, 0.008, 1, c).move(s * 0.530, 0.480, AR + z))
        g.add(bar((s * 0.565, AY + 0.02, AR + 0.06), (s * 0.500, 0.440, AR + 0.34), 0.019, 12, c))
        # front: lower arm, strut
        g.add(bar((s * 0.36, 0.270, AF - 0.05), (s * 0.690, 0.265, AF), 0.022, 10, c))
        g.add(vp.coilover((s * 0.585, 0.330, AF), (s * 0.560, 0.720, AF - 0.03), 0.055, 0.0075, 6))
        g.add(rbox(0.30, 0.03, 1.70, 0.008, 1, c).move(s * 0.800, 0.345, -0.10))
    for z in (2.10, 0.95, 0.10, -0.85, -2.20):
        g.add(rbox(0.84, 0.070, 0.060, 0.008, 1, c).move(0, 0.340, z))
    g.add(floor_plate(0.900, 0.490, 2.07, -2.33, 0.012, c, 0.452))
    # live rear axle with differential
    g.add(bar((-0.700, AY, AR), (0.700, AY, AR), 0.044, 18, c), ellipsoid(0.135, 0.135, 0.120, 22, 14, c).move(0, AY - 0.004, AR))
    g.add(bar((0, AY + 0.01, AR + 0.10), (0, 0.335, 0.70), 0.032, 14, c), bar((-0.50, 0.275, AF + 0.13), (0.50, 0.275, AF + 0.13), 0.013, 10, c))
    g.add(rbox(0.56, 0.20, 0.62, 0.05, 3, "cast").move(0, 0.340, 1.62))
    # tank, muffler, tailpipe
    g.add(rbox(0.340, 0.175, 0.780, 0.045, 4, "abs").move(0.690, 0.330, -0.32 - 0.10))
    for z in (-0.65, -0.20):
        g.add(rbox(0.350, 0.183, 0.030, 0.046, 4, "bolt").move(0.690, 0.330, z))
    g.add(tube([(-0.16, 0.300, 1.35), (-0.24, 0.262, 0.80), (-0.26, 0.262, 0.20)], 0.026, 12, "exhaust", smooth_n=16))
    g.add(lathe([(0.026, 0.0), (0.082, 0.03), (0.088, 0.05), (0.088, 0.58), (0.082, 0.60), (0.026, 0.63)], 26, "exhaust", "z", crease=30).move(-0.260, 0.290, -0.420))
    pipe = spline_pts([(-0.26, 0.290, -0.42), (-0.28, 0.290, -0.90), (-0.30, 0.430, -1.45), (-0.45, 0.330, -1.98), (-0.600, 0.285, -2.13), (-0.620, 0.240, -2.200)], 40)
    g.add(tube(pipe, 0.0250, 14, "exhaust", cap=False), tube(pipe[-7:], 0.0222, 14, "soot", cap=False).flip())
    e = (pipe[-1] - pipe[-2]).normalized()
    g.add(lathe([(0.0262, -0.012), (0.0268, 0.0), (0.0222, 0.0005)], 18, "soot", "z", crease=60).xf(look(pipe[-1], e)))
    rig.add("Chassis_Underbody", g)


def build_wheels(rig: Rig, opts: BuildOptions):
    h = SPEC.track_f / 2
    ang = ackermann(opts.steer, SPEC.wheelbase, SPEC.track_f, SPEC.max_steer)
    for tag, s, z in (("FL", 1, AF), ("FR", -1, AF), ("RL", 1, AR), ("RR", -1, AR)):
        c = V((s * h, AY, z))
        w = vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "commercial-steel", s, 56)
        if tag[0] == "F":
            rig.node("Steer_" + tag, pivot=c)
            rig.node("Caliper_" + tag, "Steer_" + tag, c)
            rig.node("Wheel_" + tag, "Steer_" + tag, c)
            rig.add("Caliper_" + tag, vp.brake_caliper(0.142, 0.026, math.radians(60), s).move(c.x - s * 0.045, c.y, c.z))
            k = merge(lathe([(0.050, -0.150), (0.050, -0.075), (0.032, -0.070)], 18, "cast", "x"), rbox(0.046, 0.28, 0.060, 0.012, 2, "cast").move(-0.140, 0.02, 0))
            rig.add("Caliper_" + tag, (k if s > 0 else k.mirror_x()).move(*c))
            w.add(vp.brake_rotor(0.142, 0.026, 0.078, 0.040, s).move(-s * 0.045))
            rig.pose("Steer_" + tag, "y", ang[0 if s > 0 else 1])
        else:
            rig.node("Wheel_" + tag, pivot=c)
            rig.add("Chassis_Underbody", vp.brake_drum(0.150, 0.070, s, False).move(c.x - s * 0.055, c.y, c.z))
        rig.add("Wheel_" + tag, w.move(*c))
        rig.pose("Wheel_" + tag, "x", opts.wheel_angle)


def make_rig(opts: BuildOptions) -> Rig:
    rig = Rig(KEY, opts.detail)
    for n in ("Chassis_Underbody", "Body_Shell", "Pillars_Roof", "Bumpers_Trim", "Interior_Cabin", "Seats_Front"):
        rig.node(n)
    fonts = font_dir()
    build_shell(rig)
    build_front(rig, fonts)
    build_glazing(rig)
    build_slide_door(rig, opts)
    build_rear_doors(rig, opts, fonts)
    build_ramp(rig, opts)
    build_rear(rig, fonts)
    build_signage(rig, opts, fonts)
    if opts.bull_bar:
        build_bull_bar(rig)
    if opts.side_steps:
        build_steps(rig)
    build_roof(rig, opts)
    build_mirrors(rig)
    build_interior(rig)
    build_chassis(rig)
    build_wheels(rig, opts)
    for s in (1, -1):
        rig.add("Bumpers_Trim", pull_handle(0.930, 1.165, s))
    return rig


def build(opts: BuildOptions = BuildOptions()):
    over = {IVORY: opts.body_color} if opts.body_color else None
    return assemble(make_rig(opts), opts, over)


if __name__ == "__main__":
    builder_main(KEY)
