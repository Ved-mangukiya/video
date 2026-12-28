"""Hero compact three-box sedan, sub-4 m class, right-hand drive (section 12).

    blender -b --factory-startup -P blender_pipeline/vehicles/build_compact_sedan.py -- [options]

The body side, bumpers and wings are one wrap-around surface over a plan
outline; bonnet, belt ledge and boot deck form a cap on its rolled rim; the
greenhouse is a hoop loft. Arches, lamps, grille and windows are real holes.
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
from .vehicle_config import VEHICLES, BuildOptions, ackermann, clamp, font_dir
from .vehicle_geometry import (
    Geo, Groove, HoopLoft, PlanCurve, Rig, V, bar, bisect, bolts, cap_surface, ccw, circle, curve, edge_tables, ellipsoid,
    extrude, fill, half_ring, lathe, lerp, linspace, look, loop_on, merge, offset_poly, pi, plin, q_at_x, rbox,
    rect, resample, rim_poly, round_poly, rrect, smooth, spline_pts, surf_frame, surf_normal, sweep, trim_patch, tube, wrap_surface,
)
from . import vehicle_parts as vp

KEY = "compact_sedan"
SPEC = VEHICLES[KEY]
B = "paint-sedan-metallic"
AY, AF, AR = SPEC.wheel_r, SPEC.axle_f, SPEC.axle_r
ARCH = 0.346
SILL = 0.163


# ==========================================================================
# Surfaces
# ==========================================================================
PLAN = PlanCurve([
    (0.0, 1.998), (0.26, 1.990), (0.48, 1.958), (0.65, 1.888), (0.765, 1.775), (0.826, 1.620), (0.852, 1.430), (0.8635, 1.225),
    (0.858, 0.920), (0.8555, 0.50), (0.857, 0.05), (0.859, -0.50), (0.864, -0.92), (0.8675, -1.225), (0.858, -1.500),
    (0.828, -1.700), (0.762, -1.862), (0.640, -1.950), (0.440, -1.985), (0.20, -1.996), (0.0, -1.997)])
Q = PLAN.Q

rim_y = curve([-1.997, -1.93, -1.86, -1.70, -1.50, -1.225, -0.60, 0.05, 0.62, 0.92, 1.225, 1.52, 1.76, 1.90, 1.998],
              [1.012, 1.014, 1.012, 1.000, 0.994, 0.986, 0.972, 0.952, 0.932, 0.914, 0.868, 0.826, 0.786, 0.756, 0.742])
roll_r = curve([-1.90, -1.50, -1.15, 0.80, 1.20, 1.60, 1.95], [0.022, 0.030, 0.013, 0.013, 0.030, 0.046, 0.050])
side_in = curve([0.163, 0.185, 0.235, 0.290, 0.440, 0.615, 0.830, 0.955, 1.02],
                [0.078, 0.060, 0.046, 0.030, 0.010, 0.000, 0.012, 0.040, 0.052], breaks=[6])
front_in = curve([0.163, 0.20, 0.26, 0.34, 0.45, 0.56, 0.66, 0.74, 0.80],
                 [0.120, 0.062, 0.022, 0.004, 0.000, 0.012, 0.036, 0.062, 0.080])
rear_in = curve([0.163, 0.21, 0.28, 0.40, 0.58, 0.655, 0.70, 0.85, 0.95, 1.02],
                [0.110, 0.050, 0.012, 0.000, 0.000, 0.016, 0.046, 0.058, 0.050, 0.038], breaks=[5])


def warp(x, z, nx, nz, v):
    r, top = roll_r(z), rim_y(z)
    y0 = top - r
    if v <= y0:
        y, extra = v, 0.0
    else:
        a = min((v - y0) / r, pi / 2 + 0.02)
        y, extra = y0 + r * math.sin(a), r * (1 - math.cos(a))
    s = side_in(y)
    for az in (AF, AR):                     # sheet flares out to the arch lip
        s *= 1 - 0.92 * smooth(0.56, 0.36, math.hypot(z - az, y - AY))
    f2, r2 = max(nz, 0.0) ** 2, max(-nz, 0.0) ** 2
    d = s * nx * nx + front_in(y) * f2 + rear_in(y) * r2 + extra
    return x - nx * d, y, z - nz * d


S = wrap_surface(PLAN, warp)


def vtop(q):
    z = PLAN.at(min(abs(q), Q))[1]
    return rim_y(z) - roll_r(z) + roll_r(z) * pi / 2


def qz(z, y):
    """Left-flank q at a given z and height."""
    return bisect(lambda q: S(q, y).z - z, 0.0, Q)


def qx(x, y, rear=False):
    return bisect(lambda q: S(q, y).x - x, Q * 0.62, Q) if rear else bisect(lambda q: S(q, y).x - x, 0.0, 1.05)


RIM = [S(q, vtop(q)) for q in linspace(0, Q, 180)]
_xe, _ye, ZR, ZF = edge_tables(RIM)
crown = curve([-1.95, -1.50, -1.10, 0.90, 1.25, 1.70, 1.95], [0.014, 0.014, 0.010, 0.020, 0.036, 0.034, 0.020])
DECK = cap_surface(RIM, crown, 0.30)

_base = [(0, .895, 1.070), (.30, .895, 1.052), (.55, .895, .998), (.690, .895, .930), (.755, .897, .860), (.783, .905, .720),
         (.793, .925, .350), (.795, .938, -.050), (.791, .954, -.500), (.776, .966, -.950), (.735, .972, -1.270),
         (.615, .976, -1.450), (.32, .978, -1.520), (0, .978, -1.535)]
_top = [(0, 1.452, .490), (.25, 1.450, .480), (.45, 1.446, .448), (.560, 1.440, .400), (.612, 1.436, .335), (.636, 1.440, .215),
        (.654, 1.458, .035), (.659, 1.463, -.160), (.654, 1.455, -.460), (.640, 1.438, -.780), (.606, 1.424, -.975),
        (.485, 1.420, -1.050), (.25, 1.421, -1.082), (0, 1.421, -1.092)]


def _hoops():
    n = len(_base)
    out = []
    for i in range(n):
        a, b = _top[max(0, i - 1)], _top[min(n - 1, i + 1)]
        t = V((b[0] - a[0], 0, b[2] - a[2])).normalized()
        out.append(V((-t.z, 0, t.x)) if 0 < i < n - 1 else V((0, 0, 1 if i == 0 else -1)))
    mid = []
    for i in range(n):
        m = (V(_base[i]) + V(_top[i])) / 2
        mid.append(m + out[i] * lerp(0.010, 0.026, abs(out[i].x)) + V((0, 0.006, 0)))
    for i in (0, n - 1):
        mid[i].x = 0.0

    def ring(d, h):
        r = [V(p) - o * d + V((0, h, 0)) for p, o in zip(_top, out)]
        r[0].x = r[-1].x = 0.0
        return r
    return [_base, mid, _top, ring(0.020, 0.0185), ring(0.055, 0.0290)]


CAB = HoopLoft(_hoops())
UT = CAB.ku[2]
CAB_RIM = [CAB(w, CAB.ku[-1]) for w in linspace(0, CAB.Q, 120)]
ROOF = cap_surface(CAB_RIM, curve([-1.0, -0.15, 0.4], [0.016, 0.023, 0.016]), 0.45)


def cw(i, f):
    """Greenhouse domain point: control index i along the hoop, height fraction f."""
    return CAB.w(i), f * UT


def both(rig, node, *geos):
    for g in geos:
        rig.add(node, g.both())


def flank(poly):
    """(z, y) polygon on the left flank -> skin domain."""
    return [(qz(z, y), y) for z, y in poly]


def mir(p):
    return ccw([(-u, v) for u, v in p])


# ==========================================================================
# Apertures shared by skin, lamps and trim
# ==========================================================================
def qr(x, y):
    return qx(x, y, True)


HEAD = round_poly([(0.500, 0.640), (0.730, 0.600), (0.945, 0.628), (1.115, 0.716), (1.02, 0.734), (0.76, 0.704), (0.515, 0.684)],
                  [0.012, 0.03, 0.05, 0.010, 0.05, 0.08, 0.012], 5)
GRILLE = round_poly([(-0.445, 0.655), (-0.400, 0.480), (0.400, 0.480), (0.445, 0.655)], 0.030, 5)
DAM = round_poly([(-0.52, 0.318), (-0.46, 0.232), (0.46, 0.232), (0.52, 0.318)], 0.022, 5)
FOG = round_poly([(0.620, 0.425), (0.660, 0.265), (0.800, 0.285), (0.835, 0.400)], 0.030, 5)
TAIL = round_poly([(Q - 0.545, 0.735), (Q - 0.560, 0.915), (Q - 0.800, 0.925), (Q - 1.060, 0.890), (Q - 0.930, 0.790), (Q - 0.780, 0.735)],
                  [0.012, 0.014, 0.05, 0.012, 0.06, 0.03], 5)
TAIL_IN = round_poly([(Q - 0.345, 0.775), (Q - 0.375, 0.900), (Q - 0.536, 0.914), (Q - 0.521, 0.736), (Q - 0.42, 0.738)], 0.014, 4)


def arch_loop(z0):
    """Arch from its front foot over the crown to its rear foot, in (q, y)."""
    a = math.asin((SILL + 0.004 - AY) / ARCH)
    return [(qz(z0 + ARCH * math.cos(t), AY + ARCH * math.sin(t)), AY + ARCH * math.sin(t)) for t in linspace(a, pi - a, 34)]


def build_body(rig: Rig):
    bot = lambda q: SILL + 0.022 * max(smooth(1.15, 0.55, q), smooth(Q - 1.15, Q - 0.55, q))
    af, ar = arch_loop(AF), arch_loop(AR)
    half = [(q, bot(q)) for q in linspace(0, af[0][0] - 0.01, 18)] + af
    half += [(q, SILL) for q in linspace(af[-1][0] + 0.02, ar[0][0] - 0.02, 14)] + ar
    half += [(q, bot(q)) for q in linspace(ar[-1][0] + 0.01, Q, 18)]
    top = [(q, vtop(q)) for q in linspace(Q, 0, 90)]
    pos = half + top
    outer = [(-q, v) for q, v in half[:0:-1]] + half + top[:-1] + [(-q, v) for q, v in top[::-1]]
    holes = [GRILLE, DAM, HEAD, mir(HEAD), FOG, mir(FOG), TAIL, mir(TAIL), TAIL_IN, mir(TAIL_IN)]
    G, gr = [], Groove
    door_f = [(0.700, 0.262), (0.715, 0.55), (0.742, 0.80), (0.752, 0.930)]
    door_b = [(-0.052, 0.262), (-0.060, 0.60), (-0.070, 0.944)]
    door_r = [(-0.760, 0.262), (-0.775, 0.40), (-0.835, 0.56), (-0.940, 0.72), (-0.985, 0.84), (-0.992, 0.968)]
    for s in (1, -1):
        def f(poly):
            return [(s * q, y) for q, y in flank(poly)]
        G.append(gr(f([(p.z, p.y) for p in spline_pts([(0, y, z) for z, y in door_f], 14)]),
                    0.0055, 0.010))
        G.append(gr(f([(p.z, p.y) for p in spline_pts([(0, y, z) for z, y in door_b], 12)]), 0.0055, 0.010))
        G.append(gr(f([(p.z, p.y) for p in spline_pts([(0, y, z) for z, y in door_r], 18)]), 0.0055, 0.010))
        G.append(gr(f([(z, 0.256) for z in linspace(0.690, -0.044, 12)]), 0.005, 0.010))
        G.append(gr(f([(z, 0.256) for z in linspace(-0.062, -0.752, 12)]), 0.005, 0.010))
        # bumper parting lines: lamp corner to arch
        G.append(gr([(s * 1.128, 0.712), (s * 1.17, 0.650), (s * (qz(AF + 0.332, 0.565)), 0.572)], 0.004, 0.006))
        G.append(gr([(s * (Q - 0.935), 0.772), (s * (Q - 0.985), 0.700), (s * qz(AR - 0.300, 0.62), 0.628)], 0.004, 0.006))
        # boot lid: from the deck down beside the lamp, then across above the bumper
        G.append(gr([(s * (Q - 0.548), 0.990), (s * (Q - 0.548), 0.925)], 0.005, 0.008))
        G.append(gr([(s * (Q - 0.529), 0.725), (s * (Q - 0.505), 0.688), (s * (Q - 0.40), 0.678), (s * (Q - 0.004), 0.678)], 0.005, 0.008))
    fz, fy, fr = -1.420, 0.855, 0.072
    G.append(gr([(qz(z, y), y) for z, y in rrect(fz, fy, 2 * fr, 2 * fr, 0.030, 5)], 0.004, 0.006, closed=True))
    crease = [[(s * q, 0.830) for q in linspace(qz(0.980, 0.80), qz(-1.10, 0.83), 50)] for s in (1, -1)]
    lines = crease + [[(s * q, 0.655) for q in linspace(Q - 0.90, Q - 0.545, 8)] for s in (1, -1)]
    cups = [(z, 0.822) for z in (0.085, -0.735)]
    lines += [[(s * Q, y0), (s * (Q - 0.300), y0), (s * (Q - 0.300), y1), (s * Q, y1)] for s in (1, -1) for y0, y1 in ((0.728, 0.862),)]
    for k in (4, 3, 2, 1):                   # rows that follow the shoulder roll
        row = [(q, vtop(q) - roll_r(PLAN.at(abs(min(q, Q)))[1]) * pi / 2 * k / 4) for q in linspace(0, Q - 0.004, 120)]
        lines += [row, [(-q, y) for q, y in row]]
    for az in (AF, AR):                      # rings that follow the arch lip and flare
        for d, a in ((0.005, 0.10), (0.011, 0.10), (0.022, 0.12), (0.042, 0.16), (0.085, 0.24)):
            R = ARCH + d
            t0 = math.asin((SILL + 0.016 - AY) / R)
            ring = [(qz(az + R * math.cos(t), AY + R * math.sin(t)), AY + R * math.sin(t)) for t in linspace(t0, pi - t0, 40)]
            lines += [ring, [(-q, y) for q, y in ring]]
    for cz, cy in cups:
        for k in (0.95, 0.6, 0.25):
            e = [(qz(cz + 0.062 * k * math.cos(t), cy), cy + 0.027 * k * math.sin(t)) for t in linspace(0, 2 * pi, 19)]
            lines += [e, [(-q, y) for q, y in e]]

    def relief(q, v):
        r = 0.0
        a = abs(q)
        if not (0.9 < a < Q - 0.55):
            return 0.0
        p = PLAN.at(a)
        for az in (AF, AR):                  # rolled lip bead
            d = math.hypot(p[1] - az, v - AY) - ARCH
            if d < 0.05:
                r = max(r, 0.0075 * math.exp(-((d - 0.011) / 0.010) ** 2))
        for cz, cy in cups:                  # finger scoops behind the handles
            e = ((p[1] - cz) / 0.062) ** 2 + ((v - cy) / 0.027) ** 2
            if e < 1:
                r -= 0.017 * (1 - e) ** 0.7
        return r

    vs = sorted([0.163, 0.178, 0.20, 0.235, 0.28, 0.34, 0.40, 0.46, 0.52, 0.58, 0.635, 0.68, 0.725, 0.765, 0.80, 0.86, 0.895, 0.925, 0.950,
                 0.968, 0.984, 1.000, 1.014, 1.026])
    us = linspace(-Q, Q, 128)
    g = trim_patch(S, outer, holes, lines, G, step=(0.075, 0.045), us=us, vs=vs, mat=B, relief=relief, edge_step=0.030, seam=Q,
                   flange=lambda i: (0.016, B) if i < 0 else (0.014, "abs" if i in (0, 1, 4, 5) else B))
    # cut the plate cove: drop faces inside it (crisp edge hidden by the cove frame)
    keep = Geo()
    keep.v = g.v
    from .vehicle_geometry import inside
    for f, m, u, n in zip(g.f, g.m, g.uv, g.n):
        c = [sum(x[k] for x in u) / len(u) for k in (0, 1)]
        if not (abs(c[0]) > Q - 0.300 and 0.728 < c[1] < 0.862):
            keep.face(f, m, u, n)
    rig.add("Body_Shell", keep)

    # bonnet, belt ledge and boot deck
    cab_hole = rim_poly([CAB(w, 0.030) for w in linspace(0, CAB.Q, 60)])
    cab_hole = offset_poly(cab_hole, 0.004)
    outer2 = rim_poly(RIM)
    zc = 1.150                                # bonnet rear edge
    seam = [(0.715, zc), (0.735, 1.35), (0.722, 1.60), (0.640, 1.785), (0.48, 1.856)]
    front = [(x, 1.856 + 0.040 * (1 - (x / 0.48) ** 2)) for x in linspace(0.48, -0.48, 21)]
    bon = [tuple(p)[:2] for p in spline_pts([(x, z, 0) for x, z in seam], 20)]
    u_line = bon[:-1] + front + [(-x, z) for x, z in reversed(bon[:-1])]
    g1 = Groove(u_line, 0.0055, 0.010)
    lid = [(0.600, -1.565), (0.590, -1.70), (0.555, -1.86), (0.535, -1.925)]
    lid = [p for p in lid if abs(p[0]) < _xe(p[1]) - 0.004]
    g3 = [Groove([(s * x, z) for x, z in lid], 0.0055, 0.010) for s in (1, -1)]
    g4 = Groove([(x, -1.560 - 0.025 * (1 - (x / 0.6) ** 2)) for x in linspace(-0.592, 0.592, 24)], 0.0055, 0.010)

    rear = sorted((abs(p.x), p.z) for p in RIM if p.z < -1.60)
    z_rear = plin([p[0] for p in rear], [p[1] for p in rear])

    def swage(x, z):                           # twin power creases on the bonnet, ducktail on the boot
        a = abs(x)
        k = 0.0055 * math.exp(-((a - lerp(0.36, 0.52, smooth(1.85, 1.1, z))) / 0.045) ** 2) * smooth(1.88, 1.70, z) * smooth(1.10, 1.22, z)
        d = z - z_rear(a)
        return k + 0.012 * smooth(0.002, 0.040, d) * smooth(0.150, 0.050, d) * smooth(0.74, 0.62, a)

    def cowl(x, z):
        return "abs" if 0.93 < z < zc and abs(x) < 0.722 else None
    lines2 = [[(x, zc) for x in linspace(-0.722, 0.722, 24)], [(0.722, zc), (0.722, 0.92)], [(-0.722, zc), (-0.722, 0.92)]]
    for off in (-0.040, -0.014, 0.014, 0.040):
        ln = [(lerp(0.36, 0.52, smooth(1.85, 1.1, z)) + off, z) for z in linspace(1.16, 1.80, 20)]
        lines2 += [ln, [(-x, z) for x, z in ln]]
    for z in (-1.815, -1.850, -1.885):
        lines2.append([(x, z) for x in linspace(-_xe(z) + 0.006, _xe(z) - 0.006, 30)])
    rig.add("Body_Shell", trim_patch(DECK, outer2, [cab_hole], lines2, [g1, *g3, g4], step=(0.065, 0.065), mat=B, mat_fn=cowl, sign=-1.0,
                                     relief=swage, edge_step=0.030))
    for i in range(24):                       # cowl intake slats
        x = lerp(-0.60, 0.60, i / 23)
        p = DECK(x, 1.112)
        rig.add("Bumpers_Trim", rbox(0.034, 0.006, 0.034, 0.002, 1, "gap").move(p.x, p.y + 0.0005, p.z - 0.004))
    # belt weatherstrip where glass meets the ledge
    for s in (1, -1):
        pts = [CAB(s * CAB.w(i), 0.040) + V((s * 0.004, 0, 0)) for i in linspace(4.2, 9.6, 40)]
        rig.add("Pillars_Roof", sweep([V((p.x, DECK(p.x, p.z).y + 0.003, p.z)) for p in pts],
                                      round_poly(rect(-0.006, -0.007, 0.006, 0.007), 0.003, 2), "abs", up=(0, 1, 0)))
    # handles
    for s, side in ((1, "L"), (-1, "R")):
        for cz, cy in cups:
            pts = []
            for t in linspace(-1, 1, 11):
                z = cz + 0.090 * t
                q = s * qz(z, cy)
                n = surf_normal(S, q, cy)
                pts.append(S(q, cy) + n * (0.005 + 0.021 * (1 - t ** 4)))
            sec = round_poly(rect(-0.0055, -0.012, 0.0055, 0.012), 0.005, 3)
            rig.add("Bumpers_Trim", sweep(pts, [(a, b) for a, b in sec], B, up=(s, 0, 0)))
            for t in (-1, 1):
                q = s * qz(cz + 0.092 * t, cy)
                rig.add("Bumpers_Trim", extrude(rrect(0, 0, 0.030, 0.030, 0.012, 4), 0.012, (), B, 0.004)
                        .xf(surf_frame(S, q, cy)))
        if s < 0:                             # key cylinder, driver's door
            q = s * qz(cups[0][0] - 0.092, 0.822)
            rig.add("Bumpers_Trim", lathe([(0.0068, 0), (0.0068, 0.0085), (0.004, 0.0088), (0, 0.0080)], 16, "chrome", "z")
                    .xf(surf_frame(S, q, 0.822)))
    # black sill strip and mud flaps
    for s in (1, -1):
        pts = [S(s * qz(z, 0.205), 0.205) + surf_normal(S, s * qz(z, 0.205), 0.205) * 0.002 for z in linspace(0.845, -0.845, 30)]
        rig.add("Bumpers_Trim", sweep(pts, round_poly(rect(-0.028, -0.005, 0.028, 0.005), 0.004, 2), "abs", up=(0, 1, 0)))
        for az in (AF, AR):
            z = az - ARCH - 0.012
            rig.add("Bumpers_Trim", rbox(0.170, 0.190, 0.007, 0.003, 1, "rubber").rot("x", 0.10).move(s * 0.752, 0.215, z))


def build_fascias(rig: Rig, fonts: str):
    inw = lambda q, y, d: S(q, y) - surf_normal(S, q, y) * d
    # radiator core and lower dam mesh
    for poly, d in ((GRILLE, 0.058), (DAM, 0.050)):
        ring = resample(poly, 0.04)
        g = Geo()
        for q, y in ring:
            g.v += [S(q, y) - surf_normal(S, q, y) * 0.012, inw(q, y, d)]
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            g.face((2 * i, 2 * j, 2 * j + 1, 2 * i + 1), "gap")
        rig.add("Bumpers_Trim", g.shade(40))
        rig.add("Bumpers_Trim", trim_patch(lambda q, y, d=d: inw(q, y, d), poly, step=(0.08, 0.05), mat="gap"))
        ys = [p[1] for p in poly]
        for k in range(11):                     # condenser fins
            y = lerp(min(ys) + 0.010, max(ys) - 0.010, k / 10)
            w = 0.37 if poly is GRILLE else 0.44
            rig.add("Bumpers_Trim", tube([inw(q, y, d - 0.006) for q in linspace(-w, w, 12)], 0.0022, 4, "alloy-dark"))
    for k in range(4):                          # grille slats
        y = lerp(0.507, 0.628, k / 3)
        w = lerp(0.392, 0.430, k / 3)
        rig.add("Bumpers_Trim", sweep([inw(q, y, 0.016) for q in linspace(-w, w, 22)],
                                      round_poly(rect(-0.0075, -0.012, 0.0075, 0.012), 0.005, 3), "piano-black", up=(0, 1, 0)))
    for q0 in linspace(-0.30, 0.30, 7):
        rig.add("Bumpers_Trim", sweep([inw(q0, y, 0.024) for y in (0.484, 0.57, 0.652)], rect(-0.003, -0.006, 0.003, 0.006), "abs", up=(1, 0, 0)))
    ring = resample(offset_poly(GRILLE, -0.004), 0.03)
    rig.add("Bumpers_Trim", tube([S(q, y) + surf_normal(S, q, y) * 0.0015 for q, y in ring], 0.0055, 8, "piano-black", closed=True))
    low = [(q, 0.4785 - 0.002) for q in linspace(-0.385, 0.385, 24)]
    low = [(-0.447, 0.640), (-0.428, 0.560), (-0.408, 0.492)] + low + [(0.408, 0.492), (0.428, 0.560), (0.447, 0.640)]
    rig.add("Bumpers_Trim", tube([S(q, y) + surf_normal(S, q, y) * 0.005 for q, y in low], 0.0062, 8, "chrome", smooth_n=60))
    for y in (0.262, 0.290):
        rig.add("Bumpers_Trim", sweep([inw(q, y, 0.018) for q in linspace(-0.475, 0.475, 22)], rect(-0.005, -0.009, 0.005, 0.009), "abs",
                                      up=(0, 1, 0)))
    for s in (1, -1):
        p = [(s * q, y) for q, y in HEAD]
        rig.add("Bumpers_Trim", vp.lamp_pod(S, p, 0.105, 1.0, "lens", (), "alloy-dark", "abs", 0.0012, 0.05, 0.86))
        # projector module, high-beam bowl, corner turn lamp, DRL brow
        for q, y, r, kind in ((0.800, 0.654, 0.036, "proj"), (0.655, 0.655, 0.027, "bowl"), (0.960, 0.676, 0.022, "turn")):
            f = Matrix.Translation(inw(s * q, y, 0.030)) @ Matrix.Rotation(s * 0.28 * (q > 0.7), 4, "Y")
            f = f @ Matrix.Rotation(s * 0.45 * (q > 0.9), 4, "Y")
            m = Geo()
            if kind == "proj":
                m.add(lathe([(r * 1.30, -0.050), (r * 1.30, -0.004), (r * 1.18, 0.006), (r * 1.00, 0.004)], 32, "reflector", "z", crease=50))
                m.add(ellipsoid(r, r, r * 0.62, 28, 8, "lens", t1=pi / 2))
                m.add(ellipsoid(r * 0.55, r * 0.55, r * 0.3, 14, 6, "lamp-head").move(z=-0.018))
                m.add(lathe([(r * 0.99, -0.030), (r * 0.99, 0.0)], 24, "gap", "z").flip())
            else:
                e = "lamp-head" if kind == "bowl" else "lamp-turn"
                m.add(lathe([(r * (0.06 + 0.94 * math.sin(t)), -r * 0.9 * math.cos(t)) for t in linspace(0.12, pi / 2, 8)], 24,
                            "reflector", "z", crease=60))
                m.add(ellipsoid(r * 0.24, r * 0.24, r * 0.36, 10, 7, e).move(z=-r * 0.35))
                m.add(lathe([(r * 0.99, 0.0), (r * 1.09, 0.002), (r * 1.09, -0.020)][::-1], 24, "chrome", "z", crease=50))
            rig.add("Bumpers_Trim", m.xf(f))
        # satin inner bezel closing the housing around the modules
        inner = offset_poly(ccw(p), 0.010)
        rig.add("Bumpers_Trim", trim_patch(lambda q, y: inw(q, y, 0.044), inner, [], step=(0.05, 0.03), mat="anodized"))
        brow = [inw(s * q, y, 0.012) for q, y in ((0.530, 0.668), (0.64, 0.677), (0.77, 0.689), (0.90, 0.708), (1.02, 0.722), (1.065, 0.716))]
        rig.add("Bumpers_Trim", tube(brow, 0.0050, 8, "lamp-drl", smooth_n=26))
        # fog lamps
        p = [(s * q, y) for q, y in FOG]
        rig.add("Bumpers_Trim", vp.lamp_pod(S, p, 0.040, 1.0, "abs", (), "abs", "abs", -0.034, 0.05, 0.9))
        f = Matrix.Translation(inw(s * 0.728, 0.342, 0.026)) @ Matrix.Rotation(s * 0.30, 4, "Y")
        rig.add("Bumpers_Trim", vp.round_lamp(0.044, 0.026, "chrome", segs=28).xf(f))
        # tail clusters
        for poly, d in ((TAIL, 0.050), (TAIL_IN, 0.030)):
            p = [(s * q, y) for q, y in poly]
            rig.add("Bumpers_Trim", vp.lamp_pod(S, p, d, 1.0, "lens-red", (), "abs", "reflector", 0.0016, 0.05, 0.88))
        guide = [(Q - 0.575, 0.752), (Q - 0.700, 0.754), (Q - 0.780, 0.765), (Q - 0.910, 0.805), (Q - 1.000, 0.872), (Q - 0.90, 0.893),
                 (Q - 0.740, 0.900), (Q - 0.585, 0.893)]
        rig.add("Bumpers_Trim", tube([inw(s * q, y, 0.014) for q, y in guide], 0.0062, 8, "lamp-tail", smooth_n=48))
        for q, y, r, e in ((Q - 0.660, 0.828, 0.030, "lamp-turn"), (Q - 0.760, 0.832, 0.027, "lamp-tail"),
                           (Q - 0.440, 0.826, 0.029, "lamp-head")):
            c = lathe([(r * (0.06 + 0.94 * math.sin(t)), -r * 0.6 * math.cos(t)) for t in linspace(0.12, pi / 2, 7)], 22, "reflector", "z", crease=60)
            c.add(ellipsoid(r * 0.24, r * 0.24, r * 0.3, 10, 6, e).move(z=-r * 0.25))
            rig.add("Bumpers_Trim", c.xf(surf_frame(S, s * q, y) @ Matrix.Translation((0, 0, -0.010))))
        clear = ccw([(s * q, y) for q, y in rrect(Q - 0.440, 0.826, 0.110, 0.074, 0.012, 4)])
        rig.add("Bumpers_Trim", trim_patch(S, clear, step=(0.03, 0.03), mat="lens", offset=0.0022, solid=0.002, edge_step=0.02))
        # bumper reflectors
        pr = ccw([(s * q, y) for q, y in rrect(Q - 0.700, 0.420, 0.170, 0.030, 0.010, 4)])
        rig.add("Bumpers_Trim", trim_patch(S, pr, step=(0.04, 0.02), mat="reflex-red", offset=0.004, flange=lambda i: (0.006, "abs"),
                                           edge_step=0.02))
    # rear valance diffuser
    val = [(Q - 0.62, 0.196), (Q - 0.55, 0.330), (Q + 0.55, 0.330), (Q + 0.62, 0.196)]
    rig.add("Bumpers_Trim", trim_patch(S, round_poly(val, 0.030, 4), step=(0.06, 0.03), mat="abs", offset=0.0035,
                                       flange=lambda i: (0.006, "abs"), edge_step=0.03))
    for q in linspace(-0.30, 0.30, 5):
        rig.add("Bumpers_Trim", rbox(0.007, 0.085, 0.030, 0.003, 1, "abs").move(q, 0.250, -1.982))
    # plate cove: five-sided tub closing the opening
    x0, y0, y1 = 0.300, 0.728, 0.862
    zb = S(Q, 0.80).z + 0.028
    tub = Geo()
    loop = [(q, y) for q, y in resample(rrect(Q, (y0 + y1) / 2, 2 * x0, y1 - y0, 0.022, 4), 0.03)]
    for q, y in loop:
        p = S(q, y)
        tub.v += [p + surf_normal(S, q, y) * 0.0025, V((p.x * 0.95, lerp(y, 0.795, 0.10), zb))]
    n = len(loop)
    for i in range(n):
        j = (i + 1) % n
        tub.face((2 * i, 2 * j, 2 * j + 1, 2 * i + 1), B)
    tub.face([2 * i + 1 for i in range(n)], B)
    rig.add("Bumpers_Trim", tub.shade(30))
    rig.add("Bumpers_Trim", trim_patch(S, offset_poly(ccw(loop), -0.022), [offset_poly(ccw(loop), 0.002)], step=(0.05, 0.02), mat=B,
                                       offset=0.0025, flange=lambda i: (0.004, B), edge_step=0.02))
    gar = [S(q, 0.876) + surf_normal(S, q, 0.876) * 0.006 for q in linspace(Q - 0.335, Q + 0.335, 24)]
    rig.add("Bumpers_Trim", sweep(gar, round_poly(rect(-0.011, -0.006, 0.011, 0.006), 0.005, 3), "chrome", up=(0, 1, 0)))
    for x in (-0.13, 0.13):
        rig.add("Bumpers_Trim", rbox(0.050, 0.010, 0.020, 0.004, 1, "abs").move(x, 0.848, zb - 0.012),
                rbox(0.034, 0.003, 0.012, 0.001, 1, "lens").move(x, 0.842, zb - 0.012))
    rig.node("Plate_Rear", pivot=(0, 0.788, zb - 0.004))
    rig.add("Plate_Rear", vp.license_plate([" ".join(SPEC.plate)], 0.480, 0.098, False, fonts)
            .xf(look((0, 0.786, zb - 0.0035), (0, 0, -1))))
    zf = S(0, 0.392).z
    rig.node("Plate_Front", pivot=(0, 0.392, zf))
    rig.add("Bumpers_Trim", rbox(0.530, 0.122, 0.018, 0.006, 2, "abs").move(0, 0.392, zf + 0.002 - 0.006))
    rig.add("Plate_Front", vp.license_plate([" ".join(SPEC.plate)], 0.480, 0.098, False, fonts).move(0, 0.392, zf + 0.0075))


def build_greenhouse(rig: Rig):
    wq = CAB.w(3.42)
    ws = round_poly([(-wq, 0.075 * UT), (wq, 0.075 * UT), (CAB.w(3.34), 0.945 * UT), (-CAB.w(3.34), 0.945 * UT)], 0.05, 5)
    d = CAB.Q - CAB.w(10.95)
    d2 = CAB.Q - CAB.w(10.90)
    bl = round_poly([(CAB.Q - d, 0.10 * UT), (CAB.Q + d, 0.10 * UT), (CAB.Q + d2, 0.93 * UT), (CAB.Q - d2, 0.93 * UT)], 0.05, 5)
    sf = round_poly([cw(4.80, 0.085), cw(6.98, 0.085), cw(6.93, 0.90), cw(4.86, 0.90), cw(4.62, 0.70)], [0.02, 0.018, 0.025, 0.05, 0.10], 4)
    sr = round_poly([cw(7.28, 0.085), cw(8.70, 0.085), cw(8.84, 0.90), cw(7.23, 0.90)], [0.018, 0.02, 0.03, 0.025], 4)
    sq = round_poly([cw(8.86, 0.085), cw(9.60, 0.085), cw(9.62, 0.40), cw(9.30, 0.82), cw(9.00, 0.90)], [0.02, 0.05, 0.12, 0.06, 0.02], 4)
    sm = lambda p: ccw([(-w, u) for w, u in p])
    top = CAB.ku[-1]
    holes = [ws, sf, sr, sq, sm(sf), sm(sr), sm(sq)]
    a, b = CAB.w(5.60), CAB.w(8.98)
    f0, f1 = 0.070 * UT, 0.925 * UT

    def mf(w, u):
        return "piano-black" if a - 0.0 < abs(w) < b and f0 < u < f1 else None
    lines = [[(s * a, f0), (s * a, f1), (s * b, f1), (s * b, f0), (s * a, f0)] for s in (1, -1)]
    G = [Groove([(s * CAB.w(i), 0.962 * UT) for i in linspace(4.35, 9.35, 50)], 0.0055, 0.009) for s in (1, -1)]
    # The domain is cut at the rear centre line, so the backlight is opened by
    # notching both ends of the outline with half of its ring.
    cut = CAB.Q
    right = half_ring(bl, cut)
    outer = [(-cut, 0.0), (cut, 0.0)] + right + [(cut, top), (-cut, top)] + [(-w, u) for w, u in reversed(right)]
    us = sorted(set([s * w for s in (1, -1) for w in linspace(0, cut, 44)]))
    vs = [f * UT for f in (0, .07, .16, .27, .38, .50, .61, .72, .82, .90, .945, 1.0)] + [lerp(UT, top, t) for t in (.18, .36, .55, .78, 1.0)]
    rig.add("Pillars_Roof", trim_patch(CAB, outer, holes, lines, G, step=(0.07, 0.05), us=us, vs=vs, mat=B, mat_fn=mf, edge_step=0.03, seam=cut,
                                       flange=lambda i: (0.016, "abs")))
    # roof sheet with ditch mouldings
    outer = rim_poly(CAB_RIM)
    rig.add("Pillars_Roof", trim_patch(ROOF, outer, step=(0.09, 0.09), mat=B, sign=-1.0, edge_step=0.035,
                                       relief=lambda x, z: 0.003 * math.exp(-((abs(x) - 0.30) / 0.05) ** 2) * smooth(0.40, 0.25, z) * smooth(-1.0, -0.85, z)))
    for s in (1, -1):
        pts = [CAB(s * CAB.w(i), lerp(CAB.ku[3], CAB.ku[4], 0.75)) + V((0, 0.0004, 0)) for i in linspace(3.6, 10.4, 50)]
        rig.add("Pillars_Roof", sweep(pts, round_poly(rect(-0.004, -0.007, 0.004, 0.007), 0.003, 2), "abs", up=(0, 1, 0)))
    # headliner
    inner = offset_poly(outer, 0.01)
    rig.add("Interior_Cabin", trim_patch(lambda x, z: ROOF(x, z) - V((0, 0.022, 0)), inner, step=(0.14, 0.14), mat="headliner", sign=1.0,
                                         edge_step=0.08))

    # glazing: panes just larger than their apertures, set in rubber
    def pane(node, poly, frit=0.0, band=False, mat="glass", sink=0.006):
        big = offset_poly(ccw(poly), -0.010)
        m = None
        if band:
            m = lambda w, u: "glass-solar-band" if u > 0.865 * UT else None
        ln = [[(-0.62, 0.865 * UT), (0.62, 0.865 * UT)]] if band else []
        rig.add(node, trim_patch(CAB, big, lines=ln, step=(0.075, 0.065), mat=mat, mat_fn=m, offset=-sink, solid=0.004, edge_step=0.04))
        rub = offset_poly(ccw(poly), 0.007)
        rig.add("Pillars_Roof", trim_patch(CAB, offset_poly(ccw(poly), -0.003), [rub], step=(0.06, 0.03), mat="abs", offset=-0.0015,
                                           flange=lambda i: (0.005, "abs"), edge_step=0.03))
        if frit:
            rig.add(node, trim_patch(CAB, offset_poly(ccw(poly), -0.004), [offset_poly(ccw(poly), frit)], step=(0.06, 0.03), mat="frit",
                                     offset=-sink - 0.0048, sign=1.0, edge_step=0.03))
            back = trim_patch(CAB, offset_poly(ccw(poly), -0.004), [offset_poly(ccw(poly), frit)], step=(0.06, 0.03), mat="frit",
                              offset=-sink - 0.0056, sign=1.0, edge_step=0.03).flip()
            rig.add(node, back)
    pane("Glass_Windscreen", ws, 0.040, True)
    pane("Glass_Backlight", bl, 0.034)
    for tag, s in (("L", 1), ("R", -1)):
        f = (lambda p: p) if s > 0 else sm
        pane("Glass_Side_F" + tag, f(sf))
        pane("Glass_Side_R" + tag, f(sr))
        pane("Glass_Side_R" + tag, f(sq))
    for k in range(9):                        # defogger traces
        u = lerp(0.20, 0.84, k / 8) * UT
        dd = d - 0.075
        rig.add("Glass_Backlight", sweep([CAB(w, u) - surf_normal(CAB, w, u) * 0.0118 for w in linspace(CAB.Q - dd, CAB.Q + dd, 26)],
                                         rect(-0.0006, -0.0008, 0.0006, 0.0008), "rust-iron", up=(0, 1, 0)))
    # wipers rest low on the glass; both pivots biased for right-hand drive
    for name, px, tx, L in (("Wiper_Driver", -0.500, -0.130, 0.56), ("Wiper_Passenger", 0.080, 0.390, 0.46)):
        w0, w1 = CAB_w_at_x(px), CAB_w_at_x(tx)
        p = CAB(w0, 0.048 * UT) + surf_normal(CAB, w0, 0.05 * UT) * 0.004
        t = CAB(w1, 0.150 * UT) - surf_normal(CAB, w1, 0.15 * UT) * 0.004
        n = surf_normal(CAB, (w0 + w1) / 2, 0.12 * UT)
        rig.node(name, pivot=p)
        rig.add(name, vp.wiper(p, t, L, n, 0.0))
    # shark-fin antenna, kept below the roof peak
    fin = vp.side_profile(round_poly([(-0.955, 0.0), (-0.800, 0.0), (-0.840, 0.016), (-0.925, 0.040), (-0.955, 0.034)], 0.006, 3), 0.022, B, 0.008)
    y = ROOF(0, -0.88).y
    rig.add("Pillars_Roof", fin.move(y=y - 0.004))


def CAB_w_at_x(x):
    return bisect(lambda w: CAB(w, 0.1 * UT).x - x, -CAB.w(3.5), CAB.w(3.5))


def build_interior(rig: Rig):
    g = Geo()
    floor = [(0.45, 0.98), (0.45, 0.86), (0.73, 0.86), (0.73, -0.86), (0.55, -0.86), (0.55, -1.10)]
    floor += [(-x, z) for x, z in reversed(floor)]
    g.add(fill(ccw(floor), (), "carpet").rot("x", -pi / 2).scale(1, 1, -1).move(y=0.215))
    g.add(rbox(0.24, 0.13, 1.90, 0.05, 3, "carpet").move(0, 0.235, -0.10))
    g.add(rbox(1.48, 0.29, 0.020, 0.004, 1, "abs").move(0, 0.780, 0.985), rbox(0.92, 0.44, 0.020, 0.004, 1, "abs").move(0, 0.430, 0.985))              # firewall
    for s in (1, -1):                         # kick panels ahead of the doors
        g.add(rbox(0.012, 0.74, 0.170, 0.003, 1, "carpet").move(s * 0.722, 0.565, 0.805))
        g.add(rbox(0.250, 0.74, 0.012, 0.003, 1, "carpet").move(s * 0.670, 0.565, 0.886))
        g.add(rbox(0.110, 0.74, 0.012, 0.003, 1, "carpet").move(s * 0.768, 0.565, 0.728))      # return to the door card
    # sills and door cards
    for s in (1, -1):
        g.add(rbox(0.10, 0.12, 1.70, 0.02, 2, "carpet").move(s * 0.745, 0.255, 0.0))
        for z0, z1 in ((0.735, -0.045), (-0.075, -0.93)):
            card = rect(z1, 0.33, z0, 0.93)
            if z1 < -0.5:                     # follows the rear arch like the door itself
                card = [(z1, 0.62), (-0.80, 0.33), (z0, 0.33), (z0, 0.93), (z1, 0.93)]

            def C(z, y, s=s):
                p = S(s * qz(z, y), y)
                return V((p.x - s * (0.060 + 0.030 * math.exp(-((y - 0.62) / 0.05) ** 2)), y, z))
            g.add(trim_patch(C, card, step=(0.13, 0.05), mat="abs", sign=1.0 if s > 0 else -1.0, edge_step=0.1))
            c = V(C((z0 + z1) / 2, 0.62))
            g.add(rbox(0.050, 0.030, (z0 - z1) * 0.55, 0.012, 2, "vinyl").move(c.x - s * 0.018, 0.645, c.z))
            g.add(bar((c.x - s * 0.030, 0.720, c.z + 0.20), (c.x - s * 0.030, 0.720, c.z + 0.28), 0.007, 8, "chrome"))
        # A-pillar and quarter trims behind the paint
        for i0, i1 in ((3.2, 4.6), (9.7, 10.8)):
            P = [(s * CAB.w(i0), 0.04 * UT), (s * CAB.w(i1), 0.04 * UT), (s * CAB.w(i1), 0.98 * UT), (s * CAB.w(i0), 0.98 * UT)]
            g.add(trim_patch(CAB, P, step=(0.07, 0.12), mat="headliner", offset=-0.024, edge_step=0.1).flip())
    # dashboard: moulded profile with a soft brow
    prof = round_poly([(0.985, 0.895), (0.700, 0.925), (0.575, 0.900), (0.545, 0.820), (0.580, 0.700), (0.640, 0.560), (0.770, 0.500),
                       (0.860, 0.505), (0.985, 0.660)], [0.01, 0.06, 0.03, 0.03, 0.05, 0.05, 0.04, 0.02, 0.01], 5)
    g.add(vp.side_profile(prof, 1.460, "abs", 0.012))
    g.add(rbox(1.36, 0.030, 0.012, 0.005, 1, "abs-grey").rot("x", 0.3).move(0, 0.775, 0.560))
    # binnacle on the right
    hood = lathe([(0.150, -0.055), (0.158, 0.050), (0.148, 0.056), (0.142, 0.048), (0.142, -0.055)], 26, "abs", "z", a0=0.0, a1=pi, crease=40)
    g.add(hood.scale(1.0, 0.55, 1.0).rot("y", pi).move(-0.35, 0.895, 0.555))
    fr = look((-0.35, 0.918, 0.575), (0, 0.25, -1))
    clus = fill(rrect(0, 0, 0.270, 0.105, 0.040, 5), (), "dial-face", z=-0.002)
    clus.add(vp.dial(0.044, 180, 6, 0).move(0.062, 0, 0), vp.dial(0.044, 8, 8, 0).move(-0.062, 0, 0))
    g.add(clus.xf(fr))
    # centre stack
    cf = look((0, 0.815, 0.532), (0, 0.22, -1))
    g.add(merge(rbox(0.250, 0.150, 0.030, 0.012, 2, "abs"), rbox(0.205, 0.112, 0.006, 0.004, 1, "piano-black").move(z=0.015),
                bar((-0.112, -0.02, 0.010), (-0.112, -0.02, 0.026), 0.009, 14, "chrome")).xf(cf))
    for i in range(3):
        g.add(lathe([(0.021, 0), (0.021, 0.012), (0.017, 0.018), (0, 0.018)], 18, "abs", "z", crease=35)
              .xf(look((-0.075 + 0.075 * i, 0.690, 0.565), (0, 0.25, -1))))
    for x in (-0.62, -0.125, 0.125, 0.62):                                                # air vents
        v = rbox(0.095, 0.058, 0.014, 0.010, 2, "abs")
        for k in range(4):
            v.add(rbox(0.078, 0.003, 0.012, 0.001, 1, "alloy-dark").move(0, -0.018 + 0.012 * k, 0.006))
        g.add(v.xf(look((x, 0.850 if abs(x) > 0.3 else 0.740, 0.541 if abs(x) > 0.3 else 0.553), (0, 0.10, -1))))
    g.add(rbox(0.40, 0.004, 0.006, 0.001, 1, "gap").move(0.40, 0.760, 0.553), rbox(0.40, 0.004, 0.006, 0.001, 1, "gap").move(0.40, 0.640, 0.603))
    # console, gear lever, handbrake
    g.add(rbox(0.190, 0.210, 0.860, 0.030, 3, "abs").move(0, 0.365, 0.130))
    g.add(rbox(0.170, 0.110, 0.260, 0.030, 3, "vinyl").move(0, 0.500, -0.190))
    g.add(vp.gaiter((0, 0.468, 0.310), (0, 0.555, 0.300), 0.045, 0.012, 4, "vinyl"))
    g.add(bar((0, 0.540, 0.302), (0, 0.630, 0.290), 0.006, 8, "chrome"), ellipsoid(0.022, 0.026, 0.022, 14, 10, "abs").move(0, 0.640, 0.289))
    g.add(vp.grip((-0.055, 0.480, 0.100), (-0.055, 0.540, 0.230), 0.0135, 4))
    for x in (-0.43, -0.34, -0.26):                                                        # pedals
        g.add(rbox(0.055, 0.075, 0.010, 0.004, 1, "rubber").rot("x", -0.5).move(x, 0.345, 0.780), bar((x, 0.37, 0.79), (x, 0.55, 0.88), 0.006, 6, "chassis"))
    # interior mirror, visors, belts, parcel shelf
    hd = CAB(0, 0.90 * UT)
    g.add(bar(hd - V((0, 0.012, 0.02)), (0, 1.385, 0.430), 0.006, 8, "abs"), vp.mirror_head(0.230, 0.062, 0.020, 4).rot("x", -0.10).move(0, 1.370, 0.420))
    for s in (1, -1):
        g.add(rbox(0.36, 0.014, 0.150, 0.006, 2, "headliner").rot("x", 0.42).move(s * 0.33, 1.415, 0.370))
        p0 = CAB(s * CAB.w(7.08), 0.80 * UT) - V((s * 0.040, 0, 0))
        belt = [p0, p0 + V((0, -0.45, 0.02)), V((s * 0.690, 0.330, -0.115))]
        g.add(sweep(belt, rect(-0.0008, -0.023, 0.0008, 0.023), "piping", up=(s, 0, 0)), rbox(0.016, 0.055, 0.050, 0.006, 1, "abs").move(*p0))
        pil = [CAB(s * CAB.w(7.12), f * UT) - surf_normal(CAB, s * CAB.w(7.12), f * UT) * 0.030 for f in (0.02, 0.35, 0.65, 0.97)]
        g.add(sweep(pil, round_poly(rect(-0.014, -0.052, 0.014, 0.052), 0.010, 3), "headliner", up=(s, 0, 0)))
    g.add(rbox(1.36, 0.016, 0.420, 0.006, 1, "carpet").move(0, 0.962, -1.300))
    g.add(rbox(1.40, 0.30, 0.018, 0.004, 1, "carpet").rot("x", 0.18).move(0, 0.815, -1.170), rbox(1.08, 0.46, 0.018, 0.004, 1, "carpet").rot("x", 0.18).move(0, 0.450, -1.105))
    stop = rbox(0.300, 0.026, 0.040, 0.008, 2, "abs").add(rbox(0.280, 0.016, 0.004, 0.0015, 1, "lens-red").move(z=-0.020))
    g.add(stop.move(0, 0.988, -1.420))
    rig.add("Interior_Cabin", g)

    for s in (1, -1):
        rig.add("Seats_Front", vp.bucket_seat(0.50).move(s * 0.36, 0.215, -0.030))
    r = Geo()
    r.add(vp.pad(1.300, 0.50, 0.170, 0.05, 0.012, 0, "z", 0.004, "fabric-seat-grey", 0.09, None).rot("x", -0.10).move(0, 0.350, -0.830))
    back = vp.pad(1.300, 0.620, 0.120, 0.05, 0.010, 0, "z", 0.004, "fabric-seat-grey", 0.09, None)
    back.xf(Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))).move(0, 0.31, 0).rot("x", -math.radians(22))
    r.add(back.move(0, 0.430, -1.010))
    for x in (-0.42, 0.0, 0.42):
        h = vp.pad(0.250, 0.130, 0.080, 0.03, 0.006, 0, "z", 0, "fabric-seat-grey", 0.05, None, step=0.04)
        h.xf(Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))).rot("x", -math.radians(16))
        r.add(h.move(x, 1.075, -1.215), bar((x, 0.990, -1.200), (x, 1.05, -1.200), 0.006, 6, "chrome"))
    rig.add("Seats_Rear", r)

    piv = V((-0.35, 0.850, 0.460))
    tilt = Matrix.Rotation(-math.radians(22), 3, "X")
    rig.node("Steering_Wheel", "Interior_Cabin", piv, tilt)
    # local +Z of the part points at the driver (rearward)
    f = Matrix.Translation(piv) @ (tilt @ Matrix.Rotation(pi, 3, "Y")).to_4x4()
    rig.add("Steering_Wheel", vp.steering_wheel(0.180).xf(f))


def build_mirrors(rig: Rig):
    for name, s in (("Mirror_L", 1), ("Mirror_R", -1)):
        root = CAB(s * CAB.w(4.75), 0.16 * UT)
        rig.node(name, pivot=root)
        tri = [cw(4.42, 0.070), cw(5.00, 0.075), cw(4.94, 0.30), cw(4.56, 0.32)]
        tri = ccw([(s * w, u) for w, u in tri])
        g = trim_patch(CAB, round_poly(tri, 0.012, 3), step=(0.05, 0.05), mat="abs", offset=0.004, flange=lambda i: (0.010, "abs"))
        c = V((s * 0.888, 1.000, 0.735))
        g.add(sweep([root + V((-s * 0.010, -0.002, 0)), V((s * 0.815, 0.955, 0.745)), c + V((-s * 0.040, -0.034, 0.004))],
                    round_poly(rect(-0.012, -0.028, 0.012, 0.028), 0.010, 4), "abs", up=(0, 1, 0)))
        head = vp.mirror_head(0.178, 0.118, 0.080, 3.0, B)
        # lower third of the cap in black, plus the repeater strip
        head.m = ["abs" if m == B and sum(head.v[i].y for i in f) / len(f) < -0.026 else m for f, m in zip(head.f, head.m)]
        strip = tube([V((x, -0.004 - 0.010 * (x / 0.07) ** 2, 0.079 - 5.2 * x * x)) for x in linspace(-0.045, 0.070, 10)], 0.0042, 8, "lens-amber")
        if s < 0:
            strip.mirror_x()
        g.add(head.add(strip).rot("y", s * 0.12).move(*c))
        rig.add(name, g)


def build_underbody(rig: Rig):
    g = Geo()
    # belly pan with wheel-tub notches
    half = [(0.0, 1.90), (0.45, 1.86), (0.66, 1.74), (0.455, AF + ARCH), (0.455, AF - ARCH), (0.775, AF - ARCH - 0.01), (0.775, AR + ARCH + 0.01),
            (0.56, AR + ARCH), (0.56, AR - ARCH), (0.70, AR - ARCH - 0.02), (0.60, -1.85), (0.0, -1.90)]
    pan = ccw(half + [(-x, z) for x, z in reversed(half[1:-1])])
    p = extrude(pan, 0.012, (), "chassis", 0.003).rot("x", pi / 2).scale(1, -1, 1)
    g.add(p.move(y=0.186))
    for s in (1, -1):
        for az, tag in ((AF, "F"), (AR, "R")):
            ln = vp.liner(ARCH - 0.002, 0.460 if tag == "F" else 0.545, 0.828, (AY, az), a0=-0.42, a1=pi + 0.42)
            g.add(ln if s > 0 else ln.mirror_x())
        # lower control arms, subframe, struts
        g.add(bar((s * 0.30, 0.235, AF - 0.02), (s * 0.640, 0.225, AF), 0.018, 8, "chassis"))
        g.add(vp.coilover((s * 0.540, 0.300, AF - 0.01), (s * 0.512, 0.640, AF - 0.03), 0.045, 0.0060, 7))
        g.add(vp.coilover((s * 0.565, 0.270, AR - 0.02), (s * 0.560, 0.620, AR - 0.02), 0.048, 0.0060, 6))
    g.add(bar((-0.62, 0.300, AR), (0.62, 0.300, AR), 0.030, 14, "chassis"), rbox(0.66, 0.07, 0.10, 0.02, 2, "chassis").move(0, 0.215, AF))
    # exhaust line
    g.add(tube([(-0.12, 0.185, 1.0), (-0.12, 0.172, 0.2), (-0.20, 0.178, -0.75), (-0.33, 0.250, -1.25), (-0.42, 0.235, -1.62)], 0.022, 12,
               "exhaust", smooth_n=40))
    g.add(rbox(0.46, 0.13, 0.19, 0.05, 4, "exhaust").move(-0.36, 0.245, -1.735))
    g.add(tube([(-0.50, 0.225, -1.79), (-0.515, 0.215, -1.88), (-0.52, 0.205, -1.965)], 0.025, 18, "chrome", smooth_n=12, cap=False))
    g.add(tube([(-0.50, 0.225, -1.79), (-0.515, 0.215, -1.88), (-0.52, 0.205, -1.963)], 0.0225, 16, "soot", smooth_n=12, cap=False).flip())
    g.add(lathe([(0.0224, 0), (0, 0)], 16, "soot", "z").rot("y", pi).move(-0.517, 0.212, -1.90))
    rig.add("Chassis_Underbody", g)


def build_wheels(rig: Rig, opts: BuildOptions):
    hf, hr = SPEC.track_f / 2, SPEC.track_r / 2
    ang = ackermann(opts.steer, SPEC.wheelbase, SPEC.track_f, SPEC.max_steer)
    rot = {}
    for tag, s, a in (("FL", 1, ang[0]), ("FR", -1, ang[1])):
        c = V((s * hf, AY, AF))
        rig.node("Steer_" + tag, pivot=c)
        rig.node("Caliper_" + tag, "Steer_" + tag, c)
        rig.node("Wheel_" + tag, "Steer_" + tag, c)
        rig.add("Caliper_" + tag, vp.brake_caliper(0.128, 0.022, math.radians(60), s).move(c.x - s * 0.030, c.y, c.z))
        k = merge(lathe([(0.045, -0.115), (0.045, -0.060), (0.030, -0.055)], 18, "cast", "x"),
                  rbox(0.040, 0.24, 0.050, 0.012, 2, "cast").move(-0.110, 0.02, -0.01))
        rig.add("Caliper_" + tag, (k if s > 0 else k.mirror_x()).move(*c))
        rot[tag] = c
        rig.pose("Steer_" + tag, "y", a)
    for tag, s in (("RL", 1), ("RR", -1)):
        c = V((s * hr, AY, AR))
        rig.node("Wheel_" + tag, pivot=c)
        rot[tag] = c
        rig.add("Chassis_Underbody", vp.brake_drum(0.120, 0.050, s, False).move(c.x - s * 0.045, c.y, c.z))
    for tag, c in rot.items():
        s = 1 if c.x > 0 else -1
        w = vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "alloy-5-twin", s, 56)
        w.add(vp.brake_rotor(0.128, 0.022, 0.070, 0.030, s).move(-s * 0.030))
        rig.add("Wheel_" + tag, w.move(*c))
        rig.pose("Wheel_" + tag, "x", opts.wheel_angle)


def make_rig(opts: BuildOptions) -> Rig:
    rig = Rig(KEY, opts.detail)
    for n in ("Chassis_Underbody", "Body_Shell", "Pillars_Roof", "Bumpers_Trim", "Interior_Cabin", "Seats_Front", "Seats_Rear"):
        rig.node(n)
    build_body(rig)
    build_fascias(rig, font_dir())
    build_greenhouse(rig)
    build_interior(rig)
    build_mirrors(rig)
    build_underbody(rig)
    build_wheels(rig, opts)
    return rig


def build(opts: BuildOptions = BuildOptions()):
    over = {B: opts.body_color} if opts.body_color else None
    return assemble(make_rig(opts), opts, over)


if __name__ == "__main__":
    builder_main(KEY)
