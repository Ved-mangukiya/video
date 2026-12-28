"""Hero auto-rickshaw: three-wheel, rear-engine passenger class (section 9).

    blender -b --factory-startup -P blender_pipeline/vehicles/build_auto_rickshaw.py -- [options]
"""
from __future__ import annotations

import math
import os
import sys

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    __package__ = "blender_pipeline.vehicles"

from mathutils import Matrix, Vector  # type: ignore

from . import assemble, builder_main
from .vehicle_config import VEHICLES, BuildOptions, clamp, font_dir
from .vehicle_geometry import (
    Geo, Groove, PlanCurve, Rig, StationLoft, V, bar, bisect, bolts, circle, curve, ellipsoid, extrude, fill,
    fillet_path, grid, lathe, lerp, linspace, look, loop_on, merge, offset_poly, pi, rbox, rect, resample, round_poly,
    rrect, seg_dist, smooth, spline_pts, surf_frame, surf_normal, sweep, trim_patch, tube,
)
from . import vehicle_parts as vp

KEY = "auto_rickshaw"
SPEC = VEHICLES[KEY]
GREEN, YELLOW = "paint-rickshaw-green", "paint-rickshaw-yellow"

# section 15.1: half profiles bottom -> top, crease at y = 0.78
NOSE = [
    (1.275, [(0.000, 0.420), (0.095, 0.435), (0.165, 0.485), (0.190, 0.575), (0.185, 0.695), (0.155, 0.775),
             (0.090, 0.812), (0.000, 0.822)]),
    (1.215, [(0.000, 0.382), (0.135, 0.395), (0.245, 0.445), (0.298, 0.545), (0.302, 0.680), (0.275, 0.780),
             (0.190, 0.855), (0.000, 0.880)]),
    (1.100, [(0.000, 0.362), (0.185, 0.370), (0.330, 0.430), (0.398, 0.545), (0.402, 0.700), (0.365, 0.780),
             (0.270, 0.895), (0.000, 0.930)]),
    (0.960, [(0.000, 0.360), (0.220, 0.362), (0.395, 0.415), (0.468, 0.545), (0.472, 0.710), (0.445, 0.780),
             (0.340, 0.935), (0.000, 0.970)]),
    (0.810, [(0.000, 0.360), (0.255, 0.360), (0.455, 0.400), (0.528, 0.540), (0.532, 0.715), (0.505, 0.780),
             (0.405, 0.960), (0.000, 0.990)]),
    (0.690, [(0.000, 0.360), (0.280, 0.360), (0.485, 0.390), (0.548, 0.540), (0.550, 0.720), (0.530, 0.780),
             (0.445, 0.978), (0.000, 1.002)]),
]
# section 15.2
BOW = [(0.590, 0.960), (0.592, 1.180), (0.585, 1.380), (0.562, 1.495), (0.515, 1.568), (0.435, 1.615),
       (0.320, 1.652), (0.180, 1.678), (0.080, 1.688), (0.000, 1.692)]
BOWS = [(0.58, 1.645), (0.02, 1.692), (-0.58, 1.692), (-1.14, 1.665)]

RAKE = math.radians(18)
WS_Y0, WS_Y1, WS_Z0 = 0.97, 1.54, 0.76


def ws_z(y: float) -> float:
    """Depth of the raked windscreen plane at height y."""
    return WS_Z0 - (y - WS_Y0) * math.tan(RAKE)


def nose_surface() -> StationLoft:
    rings = []
    for z, k in ((1.2885, 0.03), (1.2875, 0.55), (1.2845, 0.86)):   # softly closed front face
        rings.append([(x * k, 0.625 + (y - 0.625) * k, z) for x, y in NOSE[0][1][::-1]])
    for z, prof in NOSE:
        rings.append([(x, y, z) for x, y in prof[::-1]])
    return StationLoft(rings, crease=[2], mirror=True)


def build_nose(rig: Rig):
    S = nose_surface()
    top_v, low_v = S.kv[len(S.kv) // 2], S.kv[-2]
    u_end = S.u1
    u_tip = 0.004
    crease = S.crease_v[0]

    def v_low(u):
        # the open underside lets the wheel, fork and mudguard steer freely
        return low_v - 0.02 * smooth(0.25, 0.0, u)

    us = linspace(u_tip, u_end, 40)
    outline = [(u, v_low(u)) for u in us] + [(u, -v_low(u)) for u in reversed(us)]
    # headlamp aperture: circle r = 0.099 around y = 0.72 on the front face
    def uv_of(x, y):
        # invert S on the bullnose by coordinate descent on (u, v)
        best = min(((S(u, v) - V((x, y, S(u, v).z))).length, u, v)
                   for u in linspace(u_tip, 0.36, 19) for v in linspace(0, low_v, 25))
        _, u, v = best
        su, sv = 0.02, 0.03
        for _ in range(40):
            cand = [(u + a * su, v + b * sv) for a in (-1, 0, 1) for b in (-1, 0, 1)]
            d, u, v = min(((S(clamp(a, 0, 1), clamp(b, 0, low_v)) - V((x, y, S(clamp(a, 0, 1), clamp(b, 0, low_v)).z)))
                           .length, clamp(a, 0, 1), clamp(b, 0, low_v)) for a, b in cand)
            su, sv = su * 0.72, sv * 0.72
        return u, v

    split = [[(u, s * crease) for u in linspace(u_tip, u_end, 24)] for s in (1, -1)]
    mat = lambda u, v: YELLOW if abs(v) < crease else GREEN
    skin = trim_patch(S, outline, lines=split, step=(0.045, 0.045), mat_fn=mat, sign=nose_sign(S), solid=0.004,
                      us=[0.004, 0.02, 0.05, 0.09, 0.13, 0.17] + linspace(0.21, u_end, 13), edge_step=0.03,
                      grooves=[Groove([(u_end - 0.10, v) for v in linspace(-v_low(0.5) * 0.98, v_low(0.5) * 0.98, 40)],
                                      0.004, 0.004)])
    rig.add("Body_Shell", skin)
    # front cap: a slightly proud pressed panel that carries lamp and slots
    cap = [(x * 0.94, 0.625 + (y - 0.625) * 0.94) for x, y in NOSE[0][1]]
    ring = Spline2(cap)
    g = trim_patch(lambda x, y: V((x, y, 1.2895 - 0.010 * ((x / 0.19) ** 2 * 0.6 + ((y - 0.62) / 0.2) ** 2))), ring,
                   [circle(0, 0.700, 0.097, 32)], [[(-0.3, 0.602), (0.3, 0.602)]], step=(0.035, 0.035), mat=GREEN,
                   flange=lambda i: (0.030, GREEN) if i == 0 else (0.012, GREEN))
    rig.add("Body_Shell", g)
    return S


def Spline2(half):
    """Closed smooth outline from a half profile (bottom centre -> top centre)."""
    full = [(x, y) for x, y in half] + [(-x, y) for x, y in reversed(half[1:-1])]
    return [(p.x, p.y) for p in (q.to_2d() if len(q) > 2 else q for q in spline_pts(full, 48, closed=True))]


def nose_sign(S) -> float:
    n = surf_normal(S, S.u1 * 0.6, 0.0, 1.0)
    return 1.0 if n.y > 0 else -1.0


def windscreen_outline(inset=0.0):
    pts = [(-0.55, WS_Y0), (0.55, WS_Y0), (0.52, WS_Y1), (-0.52, WS_Y1)]
    p = round_poly(pts, 0.095, 8)
    return offset_poly(p, inset) if inset else p


def on_ws(g: Geo, dz=0.0) -> Geo:
    """Shear flat XY geometry onto the raked, slightly bowed screen plane."""
    for v in g.v:
        v.z = v.z + ws_z(v.y) + dz - 0.030 * (v.x / 0.55) ** 2
    g.n = [None] * len(g.n)
    return g.shade(40)


def build_windscreen(rig: Rig, S: StationLoft):
    out = windscreen_outline()
    frame = extrude(resample(out, 0.05), 0.030, [resample(offset_poly(out, 0.034), 0.05)], YELLOW, 0.007)
    rig.add("Body_Shell", on_ws(frame))
    gasket = extrude(resample(offset_poly(out, 0.032), 0.05), 0.016, [resample(offset_poly(out, 0.046), 0.05)],
                     "rubber", 0.004)
    rig.add("Bumpers_Trim", on_ws(gasket, 0.004))
    gl = offset_poly(out, 0.043)
    band = WS_Y1 - 0.135

    def G(x, y):
        return V((x, y, ws_z(y) - 0.030 * (x / 0.55) ** 2 + 0.004))
    pane = trim_patch(G, gl, lines=[[(-0.6, band), (0.6, band)]], step=(0.09, 0.09), solid=0.005, mat="glass",
                      mat_fn=lambda x, y: "glass-solar-band" if y > band else None)
    rig.add("Glass_Windscreen", pane)
    # scuttle: ruled panel from the cowl ring up to the frame
    n = 40
    lower_half = [p for p in resample(out, 0.012) if p[1] < 1.12]
    lower_half.sort(key=lambda p: math.atan2(p[0], -(p[1] - 1.12) + 1e-6))
    crease = S.crease_v[0]
    u0 = S.u1 - 0.085

    def R(t, w):
        i = (t + 1) / 2 * (len(lower_half) - 1)
        k = min(len(lower_half) - 2, int(i))
        x = lerp(lower_half[k][0], lower_half[k + 1][0], i - k)
        y = lerp(lower_half[k][1], lower_half[k + 1][1], i - k)
        a = S(u0, crease * 0.995 * (t if S(u0, crease).x > 0 else -t))
        b = V((x, y, ws_z(y) - 0.030 * (x / 0.55) ** 2 + 0.012))
        p = a.lerp(b, w)
        return p + V((0, 0.006, 0.008)) * math.sin(w * pi)
    p = grid(R, linspace(-1, 1, n), linspace(0, 1, 6), YELLOW, 1.0, 50)
    if p.n[len(p.n) // 2][0].y + p.n[len(p.n) // 2][0].z < 0:
        p.flip()
    rig.add("Body_Shell", p)
    # wiper
    y = 1.022
    nrm = V((0, math.sin(RAKE), math.cos(RAKE)))
    piv = V((0, y, ws_z(y) + 0.018))
    a = math.radians(18)
    tip = piv + V((math.sin(a) * 0.24, math.cos(a) * 0.24 * math.cos(RAKE), -math.cos(a) * 0.24 * math.sin(RAKE)))
    tip.z = ws_z(tip.y) - 0.030 * (tip.x / 0.55) ** 2 + 0.012
    rot = Matrix.Rotation(-RAKE, 3, "X")
    rig.node("Wiper_Driver", "Vehicle_Root", piv, rot)
    rig.add("Wiper_Driver", vp.wiper(piv, tip, 0.36, nrm))


# --------------------------------------------------------------------------
TUB_HW = curve([0.28, 0.42, 0.60, 0.80, 0.92, 1.01], [0.612, 0.634, 0.640, 0.634, 0.612, 0.574])
TUB_ZR = curve([0.28, 0.45, 0.62, 0.85, 1.01], [-1.285, -1.312, -1.316, -1.290, -1.232])


def tub_surface():
    plan = PlanCurve([(0.640, -0.10), (0.640, -0.40), (0.640, -0.80), (0.640, -1.08), (0.628, -1.19), (0.585, -1.262),
                      (0.510, -1.294), (0.380, -1.300), (0.180, -1.300), (0.0, -1.300)], open_start=True)
    Q = plan.Q
    ay, az, R = SPEC.wheel_r, SPEC.axle_r, 0.242

    def S(p, y):
        x, z, nx, nz = plan.at(Q - abs(p))
        k = smooth(-0.85, -1.30, z)
        d = math.hypot(y - ay, z - az)
        flare = 0.012 * smooth(R + 0.060, R + 0.004, d) * max(0.0, nx) ** 2 if y > 0.2 else 0.0
        x2 = x / 0.640 * TUB_HW(y) + flare
        return V((math.copysign(x2, p if p else 1.0), y, z + (TUB_ZR(y) + 1.300) * k))
    return S, Q


def build_tub(rig: Rig, fonts: str):
    S, Q = tub_surface()

    def p_at(z, y=0.6):
        return bisect(lambda p: S(p, y).z - z, 0.60, Q)

    # leading edge sweeps back toward the belt line
    lead = curve([0.28, 0.42, 0.62, 0.85, 1.005], [-0.135, -0.150, -0.215, -0.330, -0.395])
    ys = linspace(0.285, 1.000, 16)
    right = [(p_at(lead(y), y), y) for y in ys]
    outline = [(-p, y) for p, y in right] + [(p, y) for p, y in reversed(right)]
    outline = [(-right[0][0], 0.285), (right[0][0], 0.285)] + right[1:] + [(-p, y) for p, y in reversed(right[1:])]
    ay, az, R = SPEC.wheel_r, SPEC.axle_r, 0.242
    arch = [(p_at(az + R * math.cos(a), max(0.3, ay + R * math.sin(a))), ay + R * math.sin(a))
            for a in linspace(-0.1, pi + 0.1, 30)]
    arch_l = [(-p, y) for p, y in arch]
    band = 0.840
    hatch = rrect(0, 0.655, 0.86, 0.42, 0.05, 5)
    lamp = rrect(0.455, 0.640, 0.118, 0.158, 0.014, 4)
    shade = lambda p, y: YELLOW if band < y < 0.905 else GREEN
    skin = trim_patch(
        S, outline, [arch, arch_l, lamp, [(-a, b) for a, b in lamp]],
        lines=[[(-1.7, band), (1.7, band)], [(-1.7, 0.905), (1.7, 0.905)]],
        grooves=[Groove(hatch, 0.005, 0.006, True)],
        step=(0.055, 0.050), mat_fn=shade, sign=-1.0, edge_step=0.028,
        flange=lambda i: (0.018, GREEN) if i in (-1, 0, 1) else (0.03, "abs"))
    rig.add("Body_Shell", skin)
    # rolled lips and inner tunnels
    for lp in (arch, arch_l):
        pts = [q for q in lp if q[1] >= 0.287]
        rig.add("Body_Shell", tube([S(p, y) + surf_normal(S, p, y, -1.0) * 0.001 for p, y in pts], 0.0065, 8, GREEN))
    for s in (1, -1):
        rig.add("Chassis_Underbody", vp.liner(0.250, s * 0.42, s * 0.632, (ay, az), 0.32, pi - 0.32))
    # top edge bead and leading edge lip (entry arch)
    rig.add("Body_Shell", tube([S(p, y) for p, y in right], 0.010, 8, GREEN).both())
    rig.add("Body_Shell", tube(loop_on(S, [(p, 1.000) for p in linspace(-right[-1][0], right[-1][0], 50)],
                                       0, -1.0, 0.2, False), 0.009, 8, GREEN))
    # inner trim so the passenger bay is not a bare shell
    rig.add("Interior_Cabin", trim_patch(S, outline, [arch, arch_l], step=(0.12, 0.12), offset=-0.022, sign=-1.0,
                                         mat="abs-grey").flip())
    # hatch furniture
    def fr(p, y):
        return surf_frame(S, p, y, -1.0)
    for sx in (1, -1):
        rig.add("Body_Shell", vp.louvers(7, 0.27, 0.017, 0.0225, GREEN).xf(fr(sx * 0.205, 0.752)))
    rig.add("Bumpers_Trim", merge(
        extrude(rrect(0, 0, 0.070, 0.045, 0.010), 0.004, [rrect(0, 0, 0.058, 0.033, 0.007)], "abs", 0.001),
        fill(rrect(0, 0, 0.060, 0.035, 0.008), (), "gap", z=-0.0005),
        rbox(0.044, 0.010, 0.010, 0.003, 1, "chrome").move(z=0.006)).xf(fr(0, 0.62)))
    f = fr(0, 0.515)
    rig.node("Plate_Rear", "Vehicle_Root", f.translation)
    rig.add("Plate_Rear", vp.license_plate(SPEC.plate, 0.26, 0.125, True, fonts).xf(f @ Matrix.Translation((0, 0, 0.012))))
    hood = extrude(round_poly([(-0.045, 0), (0.045, 0), (0.040, 0.030), (-0.040, 0.030)], 0.006), 0.040, (), "abs", 0.004)
    hood.add(rbox(0.05, 0.006, 0.022, 0.002, 1, "lamp-head").move(0, -0.002, 0.004))
    rig.add("Bumpers_Trim", hood.xf(fr(0, 0.592) @ Matrix.Translation((0, 0, 0.018))))
    # rear lamps
    box = rrect(0, 0, 0.112, 0.152, 0.012, 4)
    zones = [(rect(-0.054, -0.012, 0.054, 0.074), "lens-red", "lamp-tail"),
             (rect(-0.054, -0.048, 0.054, -0.013), "lens-amber", "lamp-turn"),
             (rect(-0.054, -0.074, 0.054, -0.049), "lens", "lamp-head")]
    for s in (1, -1):
        rig.add("Bumpers_Trim", vp.panel_lamp(box, zones, 0.045, 0.008)
                .xf(fr(s * 0.455, 0.640) @ Matrix.Translation((0, 0, 0.007))))
    # corner bumperettes
    for s in (1, -1):
        pts = [S(s * q, 0.345) + surf_normal(S, s * q, 0.345, -1.0) * 0.010 for q in linspace(0.30, 0.66, 9)]
        pts = [pts[0] + V((0, 0, 0.035))] + pts + [pts[-1] - surf_normal(S, s * 0.66, 0.345, -1.0) * 0.035]
        rig.add("Bumpers_Trim", tube(pts, 0.0125, 10, "chassis"))
    # mud flaps
    for s in (1, -1):
        flap = extrude(round_poly(rect(-0.075, -0.13, 0.075, 0.09), 0.012), 0.006, (), "rubber", 0.002)
        rig.add("Bumpers_Trim", flap.rot("x", -0.06).move(s * 0.565, 0.235, -1.262))
    return S


def build_floor(rig: Rig):
    # corrugated pan with six pressed ribs
    def F(x, z):
        w = 0.0
        for k in range(6):
            c = -0.42 + 0.168 * k
            w += 0.010 * smooth(0.034, 0.018, abs(x - c))
        return V((x, 0.352 + w * smooth(0.72, 0.66, z) * smooth(-0.36, -0.30, z), z))
    xs = sorted({round(-0.42 + 0.168 * k + d, 4) for k in range(6) for d in (-0.034, -0.018, 0.018, 0.034)} | {-0.565, 0.565})
    pan = grid(F, xs, [-0.36, -0.30, -0.1, 0.2, 0.5, 0.66, 0.72], "chassis", -1.0, 25)
    rig.add("Chassis_Underbody", pan)
    rig.add("Chassis_Underbody", fill(rect(-0.565, -0.72, 0.565, 0.36), (), "chassis").rot("x", pi / 2).move(y=0.300))
    mat = extrude(rrect(0, 0, 0.96, 0.62, 0.05), 0.006, (), "rubber", 0.002).rot("x", -pi / 2).move(0, 0.366, -0.02)
    rig.add("Interior_Cabin", mat)
    for i in range(16):
        rig.add("Interior_Cabin", rbox(0.90, 0.004, 0.010, 0.0015, 1, "rubber").move(0, 0.370, -0.29 + i * 0.036))
    # sills with a returned lip, following the widening body
    path = spline_pts([(0.556, 0.335, 0.735), (0.578, 0.335, 0.45), (0.604, 0.335, 0.10), (0.622, 0.335, -0.17)], 14)
    sec = round_poly([(-0.055, -0.020), (0.040, -0.020), (0.040, 0.012), (0.024, 0.026), (-0.040, 0.026), (-0.055, 0.014)],
                     0.008, 3)
    sill = sweep(path, sec, GREEN, up=(0, 1, 0), crease=40)
    rig.add("Body_Shell", sill.both())
    tread = [p + V((-0.030, 0.0425, 0)) for p in path]
    rig.add("Bumpers_Trim", sweep(tread, round_poly(rect(-0.003, -0.030, 0.003, 0.030), 0.002, 1), "rubber",
                                  up=(0, 1, 0)).both())
    # ladder rails and cross members
    for s in (1, -1):
        rail = fillet_path([(s * 0.16, 0.330, 0.80), (s * 0.30, 0.215, 0.50), (s * 0.34, 0.215, -0.30),
                            (s * 0.34, 0.300, -0.62), (s * 0.34, 0.315, -1.20)], 0.10)
        rig.add("Chassis_Underbody", sweep(rail, round_poly(rect(-0.030, -0.020, 0.030, 0.020), 0.005, 1), "chassis",
                                           up=(0, 1, 0)))
    for z in (0.40, 0.05, -0.28):
        rig.add("Chassis_Underbody", rbox(0.70, 0.045, 0.040, 0.006, 1, "chassis").move(0, 0.215, z))
    # CNG cylinder between the rails, with straps
    cyl = lathe([(0.0, -0.33), (0.055, -0.325), (0.092, -0.29), (0.100, -0.25), (0.100, 0.25), (0.092, 0.29),
                 (0.055, 0.325), (0.0, 0.33)], 24, "steel-commercial-rim", "x", crease=50)
    rig.add("Chassis_Underbody", cyl.rot("y", pi / 2).move(0, 0.292, 0.12).scale(0.9, 0.9, 1).move(0, 0.012, 0))
    # sealed toe board and dashboard shelf inside the cowl
    toe = grid(lambda x, t: V((x * lerp(1.0, 0.86, t), lerp(0.352, 0.80, t), lerp(0.70, 0.905, smooth(0, 1, t)))),
               linspace(-0.54, 0.54, 7), linspace(0, 1, 7), "abs", 1.0, 50)
    rig.add("Interior_Cabin", toe)
    dash = vp.side_profile(round_poly([(0.735, 0.800), (0.800, 0.800), (0.780, 0.965), (0.695, 0.965), (0.665, 0.930),
                                       (0.690, 0.880)], 0.015, 3), 0.86, "abs", 0.012)
    rig.add("Interior_Cabin", dash)
    # foot brake and handbrake on the driver's right
    ped = merge(bar((-0.26, 0.40, 0.66), (-0.26, 0.475, 0.57), 0.008, 8, "chassis"),
                rbox(0.075, 0.012, 0.055, 0.004, 1, "rubber").rot("x", 0.55).move(-0.26, 0.482, 0.565))
    rig.add("Interior_Cabin", ped)
    rig.add("Interior_Cabin", tube([(-0.33, 0.37, 0.30), (-0.33, 0.47, 0.36), (-0.33, 0.52, 0.42)], 0.008, 8, "chrome", smooth_n=6),
            vp.grip((-0.33, 0.51, 0.405), (-0.33, 0.565, 0.485), 0.012, 5))


def build_seats(rig: Rig, opts: BuildOptions):
    # driver bench on a boxed plinth
    rig.add("Interior_Cabin", rbox(0.60, 0.115, 0.36, 0.020, 2, GREEN).move(0, 0.420, 0.26))
    c = vp.pad(0.66, 0.40, 0.095, 0.035, 0.014, 7, "z", 0.006)
    rig.add("Seats_Front", c.move(0, 0.468, 0.26))

    def back(w, h, t, pleats):
        g = vp.pad(w, h, t, 0.035, 0.012, pleats, "z", 0.006)
        return g.xf(Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))))     # thickness +Z, length +Y
    rig.add("Seats_Front", back(0.60, 0.30, 0.075, 6).move(0, 0.16, 0).rot("x", -0.16).move(0, 0.560, 0.045))
    for s in (1, -1):
        rig.add("Seats_Front", tube(fillet_path([(s * 0.24, 0.46, 0.09), (s * 0.24, 0.62, 0.045), (s * 0.24, 0.86, 0.000)],
                                                0.05), 0.010, 8, "chassis"))
    # passenger bench over the engine box
    box = vp.side_profile(round_poly([(-0.36, 0.352), (-0.385, 0.500), (-0.90, 0.500), (-0.90, 0.352)], 0.02, 3), 1.02,
                          "abs-grey", 0.006)
    rig.add("Interior_Cabin", box)
    rig.add("Seats_Rear", vp.pad(1.10, 0.48, 0.110, 0.040, 0.016, 12, "z", 0.007, corner=0.07).move(0, 0.497, -0.605))
    rig.add("Seats_Rear", back(1.08, 0.50, 0.095, 12).move(0, 0.25, 0).rot("x", -0.20).move(0, 0.570, -0.865))
    # parcel shelf closing the bay behind the backrest
    rig.add("Interior_Cabin", grid(lambda x, t: V((x, lerp(0.985, 0.955, t), lerp(-0.95, -1.215, t))),
                                   linspace(-0.55, 0.55, 5), [0, 0.5, 1], "abs", 1.0))
    # overhead grab bar and entry handles
    rig.add("Interior_Cabin", tube(fillet_path([(0.555, 1.02, 0.000), (0.50, 0.985, 0.005), (-0.50, 0.985, 0.005),
                                                (-0.555, 1.02, 0.000)], 0.05), 0.0135, 10, "chrome"))
    for s in (1, -1):
        rig.add("Interior_Cabin", bar((s * 0.42, 0.985, 0.005), (s * 0.42, 0.37, 0.06), 0.012, 8, "chassis"))
        rig.add("Interior_Cabin", tube(fillet_path([(s * 0.586, 1.12, -0.395), (s * 0.545, 1.12, -0.37), (s * 0.545, 1.32, -0.37),
                                                    (s * 0.580, 1.32, -0.395)], 0.03), 0.009, 8, "chrome"))
    if opts.fare_meter:
        m = rbox(0.105, 0.150, 0.080, 0.012, 2, "abs")
        m.add(rbox(0.080, 0.040, 0.004, 0.002, 1, "dial-face").move(0, 0.028, -0.041))
        for i, d in enumerate(("0", "0", "0")):
            m.add(rbox(0.014, 0.024, 0.002, 0.0008, 1, "lens-red").move((1 - i) * 0.022, 0.028, -0.0435))
        m.add(bar((0.058, 0.02, 0), (0.075, 0.02, 0), 0.006, 8, "chrome"))
        m.add(rbox(0.004, 0.060, 0.034, 0.0015, 1, "dial-red").move(0.077, 0.045, 0))
        rig.add("Interior_Cabin", m.move(0.40, 1.045, 0.665))
        rig.add("Interior_Cabin", bar((0.40, 0.95, 0.70), (0.40, 0.99, 0.670), 0.010, 8, "chassis"))


# --------------------------------------------------------------------------
def bow_ring(z, apex, out=0.0):
    k = (apex - 0.960) / (1.692 - 0.960)
    pts = [(x, 0.960 + (y - 0.960) * k) for x, y in BOW]
    if out:
        pts = [(x + out if x > 0.4 else x * (1 + out / 0.5), y + out * smooth(1.35, 1.60, y)) for x, y in pts]
    return [(x, y, z) for x, y in pts][::-1]         # apex first


def build_canopy(rig: Rig, tub):
    sag = -0.014
    rings = []

    def ring(z, apex, dip=0.0, front=False):
        r = bow_ring(z, apex, 0.008)
        out = []
        for x, y, zz in r:
            d = dip * smooth(1.40, 1.60, y)
            z2 = ws_z(y) + 0.030 if front and y > 1.0 else zz
            out.append((x, y + d, z2 if front else zz))
        return out
    rings.append(ring(0.60, 1.638, 0, True))
    rings.append(ring(0.46, 1.654))
    prev = (0.46, 1.654)
    for z, a in BOWS[1:]:
        for t in (0.25, 0.5, 0.75):
            rings.append(ring(lerp(prev[0], z, t), lerp(prev[1], a, t), sag * math.sin(t * pi)))
        rings.append(ring(z, a))
        prev = (z, a)
    S = StationLoft(rings, mirror=True)
    vtop = S.v1

    def v_at_y(u, y):
        return bisect(lambda v: S(u, v).y - y, 0.42, vtop)
    # hem: high above the entry, dropping to the belt behind the passenger door
    hem = curve([-1.14, -0.86, -0.72, -0.62, -0.54, -0.46, -0.20, 0.60], [0.962, 0.962, 1.03, 1.19, 1.37, 1.455, 1.470, 1.470])
    us = linspace(0, S.u1, 44)
    side = [(u, v_at_y(u, hem(S(u, 0.62).z))) for u in us]
    outline = side + [(u, -v) for u, v in reversed(side)]
    sign = 1.0 if surf_normal(S, S.u1 / 2, 0).y > 0 else -1.0
    seams = [S.ku[1]] + [S.ku[1 + 4 * k] for k in (1, 2)]

    def rel(u, v):                       # stitched seam strips ride over the bows
        return 0.0022 * max(smooth(0.030, 0.024, abs(u - s)) for s in seams)
    lines = [[(s + d, -vtop), (s + d, vtop)] for s in seams for d in (-0.030, -0.024, 0.024, 0.030)]
    skin = trim_patch(S, outline, lines=lines, step=(0.075, 0.075), mat="canvas", sign=sign, solid=0.003, relief=rel,
                      vs=[v for v in linspace(-vtop, vtop, 35)], edge_step=0.05)
    rig.add("Canopy_SoftTop", skin)
    for s in (1, -1):
        rig.add("Canopy_SoftTop", tube([S(u, s * v) for u, v in side], 0.0085, 8, "canvas"))
        # rolled-up curtain bundle with straps
        roll = [S(u, s * v_at_y(u, 1.478)) + V((s * 0.012, -0.004, 0)) for u in linspace(0.04, S.u_at(2, -0.37, 0.0), 9)]
        rig.add("Canopy_SoftTop", tube(roll, 0.024, 10, "canvas"))
        for k in (1, 4, 7):
            c = roll[k]
            rig.add("Canopy_SoftTop", lathe([(0.0262, -0.010), (0.0270, -0.008), (0.0270, 0.008), (0.0262, 0.010)], 12,
                                            "vinyl", "z", crease=60).move(*c))
    # rear curtain: rolls out of the last bow, bellied toward the tub
    last = [(p[0], p[1]) for p in ring(-1.14, 1.665)][::-1]
    arch = [(x, y) for x, y in last] + [(-x, y) for x, y in reversed(last[:-1])]
    arch = [(p[0], p[1]) for p in spline_pts(arch, 60)]
    poly = arch
    depth = curve([0.94, 1.10, 1.40, 1.70], [0.118, 0.105, 0.070, 0.040])

    def edge(x, y):
        d = min(seg_dist(x, y, a, b) for a, b in zip(arch, arch[1:]))
        return clamp(d / 0.095, 0, 1)

    def C(x, y):
        e = edge(x, y)
        return V((x, y, -1.140 - depth(y) * math.sqrt(max(0.0, 1 - (1 - e) ** 2))))
    inner = [[p for p in offset_poly(poly, 0.095 * f)] for f in (0.08, 0.3, 0.62, 1.0)]
    win = rrect(0, 1.365, 0.68, 0.24, 0.05, 6)
    back = trim_patch(C, poly, [win], lines=[l + [l[0]] for l in inner], step=(0.075, 0.075), mat="canvas", sign=-1.0,
                      solid=0.003, edge_step=0.05)
    rig.add("Canopy_SoftTop", back)
    rig.add("Canopy_SoftTop", trim_patch(C, offset_poly(win, -0.012), mat="pvc-rear-window-clouded", sign=-1.0,
                                         offset=-0.002, step=(0.12, 0.12), solid=0.0012))
    rig.add("Canopy_SoftTop", tube(loop_on(C, offset_poly(win, -0.004), 0.002, -1.0, 0.06), 0.0045, 6, "vinyl", True))
    rig.add("Canopy_SoftTop", tube([C(x, 0.966) for x in linspace(-0.59, 0.59, 24)], 0.0085, 8, "canvas"))
    # front valance between the windscreen frame and the first bow
    first = [(p[0], p[1]) for p in ring(0.60, 1.638)][::-1]
    fa = [(p[0], p[1]) for p in spline_pts([(x, y) for x, y in first] + [(-x, y) for x, y in reversed(first[:-1])], 60)]
    fa = [p for p in fa if p[1] > 1.40]
    val = trim_patch(lambda x, y: V((x, y, ws_z(y) + 0.022 - 0.030 * (x / 0.55) ** 2 * smooth(0.62, 0.5, abs(x)))), fa,
                     [windscreen_outline(0.012)], mat="canvas", step=(0.06, 0.05), solid=0.003, edge_step=0.03)
    rig.add("Canopy_SoftTop", val)
    # bows, spines and posts (chassis steel, seen from inside)
    for z, a in BOWS:
        r = [V((x * 0.985, y - 0.008, z)) for x, y, z in bow_ring(z, a)]
        full = r[::-1] + [V((-p.x, p.y, p.z)) for p in r[1:]]
        lo = 1.44 if z > -1.0 else 0.95
        rig.add("Canopy_SoftTop", tube([p for p in spline_pts(full, 40) if p.y > lo], 0.0095, 8, "chassis"))
    for s in (1, -1):
        rig.add("Canopy_SoftTop", tube([(s * 0.33, 1.590, 0.55), (s * 0.33, 1.628, 0.02), (s * 0.33, 1.628, -0.58),
                                        (s * 0.33, 1.602, -1.12)], 0.008, 8, "chassis", smooth_n=14))
        rig.add("Canopy_SoftTop", tube([(s * 0.572, 1.475, 0.58), (s * 0.576, 1.478, 0.02), (s * 0.576, 1.478, -0.41)],
                                       0.0105, 8, "chassis", smooth_n=8))
        # mid post from tub to roof rail, with socket bracket
        rig.add("Canopy_SoftTop", tube(fillet_path([(s * 0.578, 0.86, -0.395), (s * 0.580, 1.05, -0.400),
                                                    (s * 0.576, 1.480, -0.400)], 0.05), 0.013, 10, "chassis"))
        rig.add("Canopy_SoftTop", rbox(0.012, 0.09, 0.055, 0.004, 1, "chassis").move(s * 0.590, 0.965, -0.400))
        # front post hidden behind the frame edge
        rig.add("Canopy_SoftTop", bar((s * 0.525, 1.05, 0.715), (s * 0.545, 1.500, 0.580), 0.011, 8, "chassis"))
    pts = []
    for s in (1, -1):
        for z in (0.56, 0.28, 0.02, -0.40):
            pts.append(((s * 0.5885, 1.478, z), (s, 0, 0)))
    rig.add("Canopy_SoftTop", bolts(pts, 0.0065, 0.005))
    # waist safety rails on the traffic side (-X)
    for y in (0.62, 0.78):
        rig.add("Interior_Cabin", tube(fillet_path([(-0.520, y, 0.70), (-0.578, y, 0.62), (-0.600, y, -0.20),
                                                    (-0.575, y, -0.30)], 0.05), 0.0125, 10, "chrome"))


def build_front_end(rig: Rig, S: StationLoft, fonts: str):
    ay, az = SPEC.wheel_r, SPEC.axle_f
    caster = math.radians(11)
    rig.node("Steer_Front", "Vehicle_Root", (0, 0.42, 0.90), Matrix.Rotation(-caster, 3, "X"))
    rig.node("Fork_Assembly", "Steer_Front", (0, 0.42, 0.90), Matrix.Rotation(-caster, 3, "X"))
    rig.node("Wheel_Front", "Steer_Front", (0, ay, az))
    fk = Geo()
    ax = V((0, math.cos(caster), -math.sin(caster)))
    base = V((0, 0.462, 0.892))
    fk.add(bar(base, base + ax * 0.34, 0.024, 16, "chassis"))
    fk.add(lathe([(0.034, 0), (0.036, 0.006), (0.036, 0.030), (0.030, 0.036)], 18, "bolt", "y").xf(
        Matrix.Translation(base) @ Matrix.Rotation(-caster, 4, "X")))
    # crown, forged leg and gusset on the driver's left
    leg = fillet_path([(0.000, 0.470, 0.892), (0.070, 0.470, 0.890), (0.112, 0.430, 0.880), (0.112, 0.262, 0.846)], 0.035)
    fk.add(sweep(leg, round_poly(rect(-0.020, -0.014, 0.020, 0.014), 0.007, 3), "chassis", up=(0, 0, 1),
                 scale=lambda t: 1.15 - 0.30 * t))
    fk.add(extrude(round_poly([(0.0, 0.440), (0.104, 0.440), (0.104, 0.350)], 0.010, 2), 0.008, (), "chassis", 0.002)
           .move(z=0.878))
    # leading link: pivot behind the axle
    pv, axl = V((0.112, 0.245, 0.843)), V((0.112, ay, az))
    link = [pv, pv.lerp(axl, 0.5) + V((0, -0.010, 0)), axl]
    fk.add(sweep(spline_pts(link, 9), round_poly(rect(-0.019, -0.011, 0.019, 0.011), 0.006, 2), "cast", up=(0, 1, 0)))
    for p in (pv, axl):
        fk.add(lathe([(0.012, -0.022), (0.024, -0.020), (0.024, 0.020), (0.012, 0.022)], 18, "cast", "x").move(*p))
        fk.add(bolts([(p + V((0.022, 0, 0)), (1, 0, 0))], 0.012, 0.009))
    fk.add(bar((-0.060, ay, az), (0.112, ay, az), 0.0095, 10, "bolt"))
    fk.add(vp.coilover((0.146, 0.228, 0.960), (0.146, 0.475, 0.900), 0.024, 0.0048, 8))
    fk.add(bar((0.105, 0.475, 0.900), (0.158, 0.475, 0.900), 0.009, 8, "bolt"))
    fk.add(bar((0.105, 0.226, 0.962), (0.158, 0.228, 0.960), 0.009, 8, "bolt"))
    fk.add(bar((0.090, 0.29, 0.858), (0.070, 0.250, 0.985), 0.006, 8, "bolt"))        # torque link
    fk.add(tube([(0.060, 0.30, 0.985), (0.075, 0.36, 0.93), (0.085, 0.44, 0.84), (0.05, 0.52, 0.80)], 0.0045, 6, "cable",
                smooth_n=14))
    fk.add(vp.brake_drum(0.080, 0.050).move(0.062, ay, az))
    rig.add("Fork_Assembly", fk)
    # mudguard steers with the fork
    mg = vp.mudguard(0.242, 0.155, 0.032, 48, 90, (ay, az), YELLOW)
    def ring(a, r, x):
        a = math.radians(a)
        return V((x, ay + r * math.cos(a), az + r * math.sin(a)))
    for x in (-0.030, 0.030):            # green pinstripes, proud of the crown
        mg.add(sweep([ring(a, 0.2424 - 0.012 * (abs(x) / 0.0775) ** 2.2, x) for a in linspace(47, -88, 28)],
                     rect(-0.0006, -0.003, 0.0006, 0.003), GREEN, up=(0, 0, 0) if False else None))
    for s in (1, -1):
        mg.add(bar(ring(20, 0.232, s * 0.074), (s * 0.082, ay + 0.015, az), 0.0045, 6, "chassis"))
        mg.add(bar(ring(-52, 0.232, s * 0.074), (s * 0.082, ay + 0.015, az), 0.0045, 6, "chassis"))
        mg.add(bolts([(ring(20, 0.225, s * 0.0785), (s, 0, 0)), (ring(-52, 0.225, s * 0.0785), (s, 0, 0))], 0.006, 0.004))
    mg.add(bar((-0.092, ay, az), (0.0, ay, az), 0.0085, 10, "bolt"))
    flap = extrude(round_poly(rect(-0.07, -0.055, 0.07, 0.030), 0.010), 0.005, (), "rubber", 0.0015)
    mg.add(flap.rot("x", -0.12).move(0, 0.190, az - 0.244))
    rig.add("Fork_Assembly", mg)
    rig.add("Wheel_Front", vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "steel-dish", 1, 40, lugs=5).move(0, ay, az))
    # handlebar
    top = V((0, 0.930, 0.700))
    hb = Geo()
    hb.add(tube([base + ax * 0.30, (0, 0.85, 0.765), top], 0.020, 12, "chassis", smooth_n=8))
    path = fillet_path([(0.29, 0.945, 0.600), (0.16, 0.945, 0.655), (0.05, 0.930, 0.700), (-0.05, 0.930, 0.700),
                        (-0.16, 0.945, 0.655), (-0.29, 0.945, 0.600)], 0.05)
    hb.add(tube(path, 0.013, 12, "chrome"))
    for s in (1, -1):
        a, b = V((s * 0.175, 0.945, 0.649)), V((s * 0.292, 0.945, 0.599))
        hb.add(vp.grip(a, b, 0.0165, 9))
        d = (b - a).normalized()
        pod = rbox(0.050, 0.044, 0.044, 0.010, 2, "abs").xf(look(a - d * 0.024, d))
        hb.add(pod)
        hb.add(vp.lever(a - d * 0.030 + V((0, -0.002, 0.034)), b + V((s * 0.006, -0.012, 0.064)), (0, 0, 0.020)))
        hb.add(tube([a - d * 0.045 + V((0, 0, 0.03)), (s * 0.10, 0.90, 0.76), (s * 0.05, 0.80, 0.80), (s * 0.03, 0.66, 0.84)],
                    0.0040, 6, "cable", smooth_n=12))
    hb.add(rbox(0.004, 0.012, 0.004, 0.001, 1, "dial-mark").move(0.182, 0.966, 0.644))       # gear index
    pod = vp.superdome(0.150, 0.110, 0.062, 3.2, 24, 6, "abs")
    pod.add(vp.dial(0.043, 60, 6, 0.0).rot("y", pi).move(z=-0.004))
    pod.add(extrude(vp.rrect(0, 0, 0.150, 0.110, 0.030, 4), 0.012, [circle(0, 0, 0.046, 24)], "abs", 0.003).move(z=0.002))
    for i, m in enumerate(("lens-amber", "lens-red", "acrylic-lightbar-blue")):
        pod.add(ellipsoid(0.004, 0.004, 0.003, 8, 5, m).move((i - 1) * 0.030, 0.0480, -0.005))
    hb.add(pod.rot("x", 0.62).move(0, 0.985, 0.668))
    rig.add("Fork_Assembly", hb)

    # headlamp, plate, bumper, indicators, horn slots
    rig.add("Bumpers_Trim", vp.round_lamp(0.088, 0.055, flutes=9).move(0, 0.700, 1.2865))
    rig.node("Plate_Front", "Vehicle_Root", (0, 0.505, 1.292))
    rig.add("Plate_Front", vp.license_plate(SPEC.plate, 0.26, 0.125, True, fonts).move(0, 0.505, 1.2930))
    for s in (1, -1):
        for k in range(2):
            slot = merge(fill(rrect(0, 0, 0.046, 0.013, 0.006, 3), (), "gap", z=0.0012),
                         extrude(rrect(0, 0, 0.054, 0.021, 0.009, 3), 0.004, [rrect(0, 0, 0.045, 0.012, 0.0055, 3)], GREEN, 0.001))
            rig.add("Body_Shell", slot.move(s * 0.128, 0.592 + 0.026 * k, 1.2855))
    path = fillet_path([(0.545, 0.352, 1.000), (0.530, 0.345, 1.130), (0.440, 0.345, 1.225), (0.200, 0.345, 1.272),
                        (-0.200, 0.345, 1.272), (-0.440, 0.345, 1.225), (-0.530, 0.345, 1.130), (-0.545, 0.352, 1.000)], 0.10, 7)
    rig.add("Bumpers_Trim", tube(path, 0.022, 14, "chassis"))
    for s in (1, -1):
        rig.add("Bumpers_Trim", lathe([(0.0, -0.006), (0.024, -0.004), (0.026, 0.0), (0.026, 0.030), (0.022, 0.032)], 14,
                                      "rubber", "z", crease=40).move(s * 0.545, 0.352, 0.998))
        rig.add("Bumpers_Trim", bar((s * 0.30, 0.345, 1.255), (s * 0.24, 0.375, 1.09), 0.012, 8, "chassis"))
        g = extrude(round_poly([(-0.03, -0.028), (0.03, -0.028), (0.02, 0.03), (-0.02, 0.03)], 0.006), 0.006, (), "chassis", 0.001)
        rig.add("Bumpers_Trim", g.move(s * 0.30, 0.362, 1.236))
        rig.add("Bumpers_Trim", bolts([((s * 0.315, 0.350, 1.240), (0, 0, 1)), ((s * 0.285, 0.350, 1.240), (0, 0, 1))], 0.006))
        u = S.u_at(2, 1.165, 0.30)
        side = 1 if S(u, 0.3).x > 0 else -1
        v = bisect(lambda v: S(u, v).y - 0.835, 0.05, S.kv[-2])
        n = surf_normal(S, u, v, nose_sign(S))
        pt = S(u, v)
        pt, n = V((abs(pt.x) * s, pt.y, pt.z)), V((abs(n.x) * s, n.y, n.z))
        n = (n + V((0, -0.35, 0.55))).normalized()
        tz = [(-0.042, -0.024), (0.042, -0.024), (0.034, 0.024), (-0.034, 0.024)]
        lamp = vp.panel_lamp(round_poly(tz, 0.008), [(round_poly(tz, 0.008), "lens-amber", "lamp-turn")], 0.034, 0.007)
        rig.add("Bumpers_Trim", lamp.xf(look(pt + n * 0.020, n)))


def build_rear_axle(rig: Rig):
    ay, az, x = SPEC.wheel_r, SPEC.axle_r, SPEC.track_r / 2
    for name, s in (("Wheel_RL", 1), ("Wheel_RR", -1)):
        rig.node(name, "Vehicle_Root", (s * x, ay, az))
        rig.add(name, vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "steel-dish", s, 40, lugs=5).move(s * x, ay, az))
        rig.add("Chassis_Underbody", vp.brake_drum(0.085, 0.055, s).move(s * (x - 0.012), ay, az))
        arm = fillet_path([(s * 0.30, 0.275, -0.62), (s * 0.44, 0.240, -0.80), (s * 0.505, ay, az)], 0.08)
        rig.add("Chassis_Underbody", tube(arm, 0.026, 12, "chassis"))
        rig.add("Chassis_Underbody", vp.coilover((s * 0.462, 0.235, -0.96), (s * 0.400, 0.505, -1.045), 0.034, 0.0062, 6))
        # half shaft with pleated CV boots
        rig.add("Chassis_Underbody", bar((s * 0.13, 0.262, az), (s * 0.52, ay, az), 0.013, 10, "chain"))
        a, b = V((s * 0.125, 0.262, az)), V((s * 0.215, 0.250, az))
        rig.add("Chassis_Underbody", vp.gaiter(a, b, 0.046, 0.024, 5))
        a, b = V((s * 0.500, 0.213, az)), V((s * 0.415, 0.223, az))
        rig.add("Chassis_Underbody", vp.gaiter(a, b, 0.040, 0.022, 4))
    # gearbox, engine cases and fan shroud under the deck
    rig.add("Chassis_Underbody", ellipsoid(0.125, 0.095, 0.120, 24, 14, "cast").move(0, 0.272, az))
    rig.add("Chassis_Underbody", rbox(0.30, 0.19, 0.24, 0.035, 3, "cast").move(0.02, 0.330, -0.80))
    for k in range(7):
        rig.add("Chassis_Underbody", rbox(0.17, 0.006, 0.17, 0.002, 1, "cast").move(0.02, 0.232 - 0.0, -0.84 + 0.0).move(0, 0.013 * k - 0.03, 0))
    rig.add("Chassis_Underbody", fill(rect(-0.42, 0.40, 0.42, 1.24), (), "chassis").rot("x", pi / 2).move(y=0.44).move(z=0))
    # silencer and turned-down tail pipe, rear right
    rig.add("Chassis_Underbody", tube([(-0.05, 0.265, -0.86), (-0.16, 0.235, -0.98), (-0.20, 0.262, -1.09)], 0.015, 10,
                                      "exhaust", smooth_n=10))
    muf = lathe([(0.0, -0.17), (0.040, -0.168), (0.050, -0.15), (0.052, 0.15), (0.040, 0.168), (0.0, 0.17)], 22, "exhaust", "x")
    rig.add("Chassis_Underbody", muf.move(-0.17, 0.272, -1.165))
    tail = spline_pts([(-0.33, 0.272, -1.165), (-0.385, 0.268, -1.195), (-0.392, 0.225, -1.262)], 9)
    rig.add("Chassis_Underbody", tube(tail, 0.0150, 14, "exhaust", cap=False))
    e, d = tail[-1], (tail[-1] - tail[-2]).normalized()
    rig.add("Chassis_Underbody", tube([e - d * 0.03, e + d * 0.001], 0.0128, 14, "soot"),
            lathe([(0.0128, 0), (0.0156, 0.0), (0.0156, 0.004), (0.0128, 0.004)], 14, "soot", "z").xf(look(e, d)))


def build_mirrors(rig: Rig):
    for name, s in (("Mirror_L", 1), ("Mirror_R", -1)):
        root = V((s * 0.535, 1.105, 0.735))
        rig.node(name, "Vehicle_Root", root)
        head = V((s * 0.652, 1.245, 0.760))
        g = tube(fillet_path([root, (s * 0.590, 1.110, 0.775), (s * 0.640, 1.150, 0.785), head + V((0, -0.02, 0.018))], 0.04),
                 0.0062, 8, "chrome")
        g.add(vp.gaiter(root, root + V((s * 0.022, 0.002, 0.016)), 0.014, 0.010, 2, segs=12))
        m = vp.mirror_head(0.096, 0.142, 0.036, 2.8)
        g.add(m.rot("y", s * 0.20).rot("x", -0.06).move(*head))
        rig.add(name, g)


def make_rig(opts: BuildOptions) -> Rig:
    rig = Rig(KEY, opts.detail)
    for n in ("Chassis_Underbody", "Body_Shell", "Bumpers_Trim", "Interior_Cabin", "Seats_Front", "Seats_Rear",
              "Glass_Windscreen", "Canopy_SoftTop"):
        rig.node(n)
    fonts = font_dir()
    S = build_nose(rig)
    build_windscreen(rig, S)
    tub = build_tub(rig, fonts)
    build_floor(rig)
    build_seats(rig, opts)
    build_canopy(rig, tub)
    build_front_end(rig, S, fonts)
    build_rear_axle(rig)
    build_mirrors(rig)
    rig.pose("Steer_Front", "y", clamp(opts.steer, -SPEC.max_steer, SPEC.max_steer))
    for w in SPEC.wheels:
        rig.pose(w, "x", opts.wheel_angle)
    return rig


def build(opts: BuildOptions = BuildOptions()):
    over = {GREEN: opts.body_color} if opts.body_color else None
    return assemble(make_rig(opts), opts, over)


if __name__ == "__main__":
    builder_main(KEY)
