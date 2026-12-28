"""Hero commuter motorcycle, 100-125 cc upright class (section 11).

    blender -b --factory-startup -P blender_pipeline/vehicles/build_commuter_bike.py -- [options]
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
from .vehicle_config import VEHICLES, BuildOptions, clamp, font_dir
from .vehicle_geometry import (
    Geo, Rig, StationLoft, V, align, bar, bolts, circle, curve, ellipsoid, extrude, fill, fillet_path, grid, lathe, lerp,
    linspace, look, merge, offset_poly, pi, rbox, rect, resample, round_poly, rrect, smooth, spline_pts, surf_frame,
    surf_normal, sweep, thicken, trim_patch, tube,
)
from . import vehicle_parts as vp

KEY = "commuter_bike"
SPEC = VEHICLES[KEY]
PAINT, STRIPE = "paint-bike-gloss", "paint-bike-stripe"
LEAN = 0.125
CASTER = math.radians(25)
AY, AF, AR = SPEC.wheel_r, SPEC.axle_f, SPEC.axle_r


def both(rig, node, *geos):
    for g in geos:
        rig.add(node, g.both())


def hull(c1, r1, c2, r2, n=16):
    """Outline (z, y) of two circles joined by tangents; c1 is the front one."""
    th = math.asin((r1 - r2) / math.dist(c1, c2))
    b = math.atan2(c1[1] - c2[1], c1[0] - c2[0])
    f = [(c1[0] + r1 * math.cos(t), c1[1] + r1 * math.sin(t)) for t in linspace(b - pi / 2 - th, b + pi / 2 + th, n)]
    r = [(c2[0] + r2 * math.cos(t), c2[1] + r2 * math.sin(t)) for t in linspace(b + pi / 2 + th, b + 3 * pi / 2 - th, n)]
    return f + r


def build_frame(rig: Rig):
    c = "chassis"
    g = Geo()
    ha, hb = V((0, 0.800, 0.408)), V((0, 0.665, 0.471))
    g.add(tube([ha, hb], 0.0265, 18, c))
    g.add(lathe([(0.0265, -0.004), (0.031, 0.0), (0.031, 0.012), (0.0265, 0.016)], 18, "bolt", "y").xf(align(hb, ha)))
    g.add(tube([(0, 0.765, 0.422), (0, 0.695, 0.180), (0, 0.638, -0.060)], 0.019, 12, c, smooth_n=10))
    for s in (1, -1):
        g.add(tube(fillet_path([(s * 0.032, 0.680, 0.460), (s * 0.085, 0.540, 0.365), (s * 0.085, 0.205, 0.165),
                                (s * 0.085, 0.195, -0.080), (s * 0.092, 0.265, -0.165)], 0.06), 0.014, 12, c))
        g.add(tube(fillet_path([(s * 0.020, 0.645, -0.040), (s * 0.088, 0.640, -0.060), (s * 0.112, 0.668, -0.420),
                                (s * 0.112, 0.695, -0.820)], 0.05), 0.012, 10, c))
        g.add(tube(fillet_path([(s * 0.095, 0.285, -0.175), (s * 0.142, 0.345, -0.460), (s * 0.112, 0.668, -0.480)], 0.05), 0.011, 10, c))
        g.add(tube([(s * 0.085, 0.638, -0.060), (s * 0.092, 0.265, -0.165)], 0.0135, 10, c))
        # forged pivot gusset
        tri = vp.side_profile(round_poly([(-0.205, 0.345), (-0.120, 0.345), (-0.110, 0.225), (-0.190, 0.225)], 0.016, 3), 0.010, c, 0.002)
        g.add(tri.move(x=s * 0.098))
        g.add(bolts([((s * 0.104, 0.285, -0.160), (s, 0, 0))], 0.012, 0.009))
        # box swingarm and chain adjuster
        arm = [(s * 0.105, 0.285, -0.160), (s * 0.105, 0.300, -0.400), (s * 0.105, 0.308, -0.655)]
        g.add(sweep(arm, round_poly(rect(-0.022, -0.013, 0.022, 0.013), 0.005, 2), c, up=(0, 1, 0)))
        g.add(rbox(0.006, 0.030, 0.052, 0.002, 1, "bolt").move(s * 0.120, 0.308, AR))
        g.add(bar((s * 0.120, 0.308, AR), (s * 0.120, 0.308, -0.688), 0.0035, 6, "bolt"))
        g.add(bolts([((s * 0.123, 0.308, AR), (s, 0, 0))], 0.0125, 0.010))
        # upper shock clevis and battery box strap
        g.add(rbox(0.026, 0.040, 0.030, 0.006, 1, c).move(s * 0.118, 0.668, -0.498))
    g.add(bar((-0.115, 0.285, -0.160), (0.115, 0.285, -0.160), 0.011, 10, c))
    g.add(bar((-0.118, 0.308, AR), (0.118, 0.308, AR), 0.0085, 10, "bolt"))
    g.add(bar((-0.112, 0.690, -0.760), (0.112, 0.690, -0.760), 0.010, 8, c))
    rig.add("Chassis_Underbody", g)
    for s in (1, -1):
        rig.add("Chassis_Underbody", vp.coilover((s * 0.140, 0.322, -0.612), (s * 0.136, 0.668, -0.500), 0.0245, 0.0050, 11,
                                                 0.0145, prog=0.35, mat="chrome"))


def build_tank(rig: Rig, B: str):
    rows = [  # z, half width, top, widest y, lower lip
        (0.408, 0.030, 0.822, 0.800, 0.778), (0.392, 0.062, 0.848, 0.806, 0.758), (0.350, 0.100, 0.874, 0.812, 0.738),
        (0.280, 0.140, 0.894, 0.816, 0.720), (0.190, 0.158, 0.901, 0.812, 0.706), (0.070, 0.139, 0.888, 0.800, 0.700),
        (-0.040, 0.121, 0.858, 0.784, 0.700), (-0.110, 0.104, 0.828, 0.768, 0.704), (-0.128, 0.060, 0.806, 0.764, 0.722)]
    rings = []
    for z, w, t, m, lo in rows:
        rings.append([(0, t, z), (w * 0.42, t - 0.10 * (t - m), z), (w * 0.80, lerp(t, m, 0.42), z), (w, m, z),
                      (w * 0.985, lerp(m, lo, 0.55), z), (w * 0.86, lo, z), (w * 0.45, lo + 0.004, z)])
    S = StationLoft(rings, crease=[5], mirror=True)
    sg = 1.0 if surf_normal(S, S.u1 / 2, 0).y > 0 else -1.0
    k = len(S.kv) // 2
    v3, v2, v4 = S.kv[k + 3], S.kv[k + 2], S.kv[k + 4]
    u0, u1 = 0.045, S.u1 - 0.05
    # tapering geometric stripe
    up = [(lerp(u0, u1, t), lerp(v2 + 0.030, v3 - 0.004, t ** 0.8)) for t in linspace(0, 1, 18)]
    dn = [(lerp(u0, u1, t), lerp(v3 + 0.022, v3 + 0.004, t ** 0.8)) for t in linspace(0, 1, 18)]
    band = up + dn[::-1]
    thin = [(u, v + 0.012) for u, v in dn] + [(u, v + 0.017) for u, v in reversed(dn)]
    from .vehicle_geometry import inside

    def mf(u, v):
        return STRIPE if inside(band, u, abs(v)) or inside(thin, u, abs(v)) else None
    lines = []
    for p in (band, thin):
        for s in (1, -1):
            q = [(u, s * v) for u, v in p]
            lines.append(q + [q[0]])
    g = trim_patch(S, rect(0.001, S.v0, S.u1 - 0.001, S.v1), lines=lines, step=(0.030, 0.034), mat=B, mat_fn=mf, sign=sg,
                   edge_step=0.022)
    rig.add("Body_Shell", g)
    # rolled pinch seam
    for s in (1, -1):
        rig.add("Body_Shell", tube([S(u, s * S.crease_v[0]) for u in linspace(0.05, S.u1 - 0.03, 30)], 0.0042, 6, B))
    # flush filler cap
    f = surf_frame(S, S.u_at(2, 0.225, 0.0), 0.0, sg)
    cap = merge(lathe([(0.041, -0.004), (0.041, 0.0025), (0.037, 0.0045), (0.030, 0.0050), (0.029, 0.0030), (0.0, 0.0035)], 32,
                      "chrome", "z", crease=25))
    cap.add(bolts([((0.0345 * math.cos(a), 0.0345 * math.sin(a), 0.0045), (0, 0, 1)) for a in (0.8, 2.36, 3.93, 5.5)], 0.0032, 0.002))
    cap.add(rbox(0.030, 0.009, 0.006, 0.002, 1, "chrome").move(z=0.005))
    rig.add("Bumpers_Trim", cap.xf(f))
    # knee pads
    for s in (1, -1):
        q = round_poly([(S.u_at(2, 0.13), s * (v3 - 0.006)), (S.u_at(2, -0.03), s * (v3 + 0.002)), (S.u_at(2, -0.03), s * (v4 + 0.018)),
                        (S.u_at(2, 0.10), s * (v4 + 0.022))], 0.016, 3)
        rig.add("Bumpers_Trim", trim_patch(S, q, step=(0.03, 0.03), mat="rubber", sign=sg, offset=0.0025,
                                           flange=lambda i: (0.003, "rubber"), edge_step=0.015))
    # petcock and fuel line
    pk = merge(rbox(0.022, 0.030, 0.020, 0.005, 1, "cast").move(0.070, 0.690, 0.020),
               lathe([(0.010, 0), (0.010, 0.008), (0, 0.009)], 12, "chrome", "x").move(0.081, 0.690, 0.020),
               rbox(0.006, 0.026, 0.008, 0.002, 1, "abs").move(0.091, 0.680, 0.020))
    rig.add("Chassis_Underbody", pk, tube([(0.070, 0.676, 0.020), (0.074, 0.600, 0.030), (0.045, 0.520, 0.045), (0.030, 0.468, 0.055)],
                                          0.0040, 8, "cable", smooth_n=14))


def build_engine(rig: Rig):
    g = Geo()
    case = round_poly([(-0.135, 0.245), (-0.120, 0.345), (-0.070, 0.385), (0.060, 0.385), (0.125, 0.350), (0.120, 0.250),
                       (0.070, 0.190), (-0.090, 0.190)], 0.030, 4)
    g.add(vp.side_profile(case, 0.150, "cast", 0.012))
    # clutch cover (right) and stator cover (left): stepped domes
    for s, c, r, d, n in ((-1, (-0.030, 0.292), 0.086, 0.040, 8), (1, (0.055, 0.284), 0.076, 0.034, 6)):
        pr = [(r + 0.006, 0.0), (r + 0.006, 0.010), (r, 0.012), (r * 0.97, d * 0.62), (r * 0.80, d * 0.92), (r * 0.40, d), (0.0, d)]
        cov = lathe(pr, 32, "cast", "z", crease=38)
        cov.add(lathe([(r * 0.40, d + 0.0005), (r * 0.38, d + 0.004), (0.0, d + 0.005)], 24, "aluminum-machined-alloy", "z"))
        cov.add(bolts([(((r + 0.001) * math.cos(a), (r + 0.001) * math.sin(a), 0.010), (0, 0, 1)) for a in linspace(0, 2 * pi, n + 1)[:-1]],
                      0.0055, 0.006))
        g.add(cov.xf(look((s * 0.074, c[1], c[0]), (s, 0, 0))))
    g.add(vp.side_profile(hull((0.040, 0.284), 0.060, (-0.105, 0.300), 0.052, 12), 0.026, "cast", 0.007).move(x=0.084))
    g.add(vp.side_profile(hull((-0.030, 0.292), 0.070, (0.075, 0.262), 0.045, 12), 0.022, "cast", 0.007).move(x=-0.082))
    g.add(lathe([(0.010, 0), (0.010, 0.012), (0.006, 0.020), (0, 0.020)], 10, "abs", "z").xf(look((-0.098, 0.345, -0.055), (-0.5, 0.85, 0))))
    # sloping barrel: axis 72 degrees forward of vertical
    a = math.radians(72)
    base, d = V((0, 0.318, 0.100)), V((0, math.cos(a), math.sin(a)))
    fr = align(base, base + d)
    cyl = lathe([(0.050, -0.02), (0.050, 0.150)], 24, "cast", "y")
    cyl.add(lathe([(0.0502, 0.0), (0.0502, 0.12)], 24, "soot", "y"))
    for i in range(9):
        y = 0.010 + 0.013 * i
        k = 1.0 if i < 7 else 1.06
        fin = extrude(rrect(0, 0, 0.146 * k, 0.136 * k, 0.026, 4), 0.0045, (), "aluminum-cast-engine", 0.0012, bevel_segs=1)
        cyl.add(fin.rot("x", pi / 2).move(y=y))
    cyl.add(rbox(0.112, 0.036, 0.104, 0.014, 3, "cast").move(y=0.142))
    cyl.add(lathe([(0.034, 0), (0.034, 0.010), (0.028, 0.014), (0, 0.014)], 6, "cast", "y", crease=25).move(y=0.158))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl.add(bolts([((sx * 0.044, 0.160, sz * 0.040), (0, 1, 0))], 0.007, 0.008))
    g.add(cyl.xf(fr))
    # spark plug and HT lead on the left
    p = fr @ V((0.052, 0.135, -0.010))
    g.add(bar(p, p + V((0.040, 0.012, 0.004)), 0.0075, 10, "dial-mark"))
    g.add(bar(p + V((0.034, 0.010, 0.004)), p + V((0.062, 0.022, 0.0)), 0.0095, 10, "abs"))
    g.add(tube([p + V((0.060, 0.021, 0)), (0.110, 0.470, 0.215), (0.060, 0.580, 0.170), (0.020, 0.660, 0.140)], 0.0038, 6, "cable",
               smooth_n=14))
    # carburettor, manifold, ribbed boot, air box
    g.add(tube([(0, 0.395, 0.165), (0, 0.440, 0.125), (0, 0.450, 0.085)], 0.017, 12, "cast", smooth_n=8))
    g.add(rbox(0.050, 0.064, 0.056, 0.012, 2, "cast").move(0, 0.452, 0.052))
    g.add(lathe([(0.022, 0), (0.022, 0.022), (0.018, 0.026), (0, 0.027)], 18, "aluminum-machined-alloy", "y", crease=30).move(0, 0.482, 0.052))
    g.add(rbox(0.044, 0.030, 0.042, 0.012, 2, "cast").move(0, 0.412, 0.050))
    g.add(vp.gaiter((0, 0.452, 0.024), (0, 0.470, -0.060), 0.027, 0.030, 5))
    g.add(rbox(0.130, 0.170, 0.150, 0.025, 2, "abs").move(0, 0.505, -0.135))
    # pegs, brake pedal, gear lever, kick starter
    for s in (1, -1):
        g.add(bar((s * 0.080, 0.215, -0.095), (s * 0.150, 0.250, -0.090), 0.009, 8, "chassis"))
        g.add(vp.grip((s * 0.145, 0.252, -0.090), (s * 0.245, 0.256, -0.092), 0.0125, 8))
    g.add(tube([(-0.135, 0.248, -0.075), (-0.140, 0.232, 0.010), (-0.138, 0.262, 0.078)], 0.0065, 8, "chrome", smooth_n=10))
    g.add(rbox(0.050, 0.009, 0.026, 0.003, 1, "rubber").move(-0.142, 0.270, 0.084))
    g.add(tube([(0.128, 0.272, -0.015), (0.140, 0.262, 0.060), (0.140, 0.268, 0.090)], 0.0055, 8, "chrome", smooth_n=8))
    g.add(tube([(0.128, 0.272, -0.015), (0.138, 0.280, -0.120), (0.140, 0.300, -0.165)], 0.0055, 8, "chrome", smooth_n=8))
    for z, y in ((0.092, 0.268), (-0.168, 0.302)):
        g.add(vp.grip((0.128, y, z), (0.172, y, z), 0.0080, 3))
    ks = fillet_path([(-0.116, 0.330, -0.085), (-0.150, 0.335, -0.090), (-0.155, 0.440, -0.150), (-0.158, 0.470, -0.150)], 0.02)
    g.add(tube(ks, 0.0075, 10, "chrome"), vp.grip((-0.152, 0.470, -0.150), (-0.225, 0.476, -0.150), 0.0085, 4))
    # chain case: painted pressing with plug and a cutaway showing the chain
    x = 0.098
    outer = hull((-0.112, 0.300), 0.058, (AR, AY), 0.102, 18)
    slot = round_poly([(-0.255, 0.250), (-0.415, 0.232), (-0.415, 0.256), (-0.255, 0.270)], 0.010, 3)
    cg = extrude(outer, 0.034, (), "piano-black", 0.007)
    rig.add("Chassis_Underbody", merge(
        trim_patch(lambda z, y: V((x + 0.0172, y, z)), offset_poly(outer, 0.007), [slot], step=(0.08, 0.08), mat="piano-black",
                   sign=-1.0, flange=lambda i: (0.010, "piano-black") if i >= 0 else None)))
    walls = vp.side_profile(outer, 0.034, "piano-black", 0.007, side_mat="piano-black")
    keep = Geo()
    keep.v = walls.v
    for f, m, u, n in zip(walls.f, walls.m, walls.uv, walls.n):     # drop the flat outer face: replaced above
        if not all(walls.v[i].x > 0.0168 for i in f):
            keep.face(f, m, u, n)
    rig.add("Chassis_Underbody", keep.move(x=x))
    for i in range(12):                                         # rollers and side plates behind the slot
        t = i / 11
        z, y = lerp(-0.250, -0.420, t), lerp(0.2605, 0.243, t)
        rig.add("Chassis_Underbody", lathe([(0.0042, -0.004), (0.0042, 0.004)], 8, "chain", "x").move(x + 0.006, y, z))
        rig.add("Chassis_Underbody", rbox(0.0016, 0.0085, 0.0165, 0.0006, 1, "chain").move(x + 0.011, y, z))
    rig.add("Chassis_Underbody", lathe([(0.017, 0), (0.017, 0.003), (0.013, 0.005), (0, 0.005)], 18, "rubber", "x")
            .move(x + 0.017, 0.345, -0.360))
    rig.add("Chassis_Underbody", bolts([((x + 0.0172, y, z), (1, 0, 0)) for z, y in
                                        ((-0.150, 0.335), (-0.520, 0.375), (-0.520, 0.242), (-0.690, 0.308))], 0.0055, 0.004))
    rig.add("Chassis_Underbody", g)
    # exhaust, right side
    e = Geo()
    head = fr @ V((-0.010, 0.140, 0.055))
    hdr = [head, head + V((-0.012, -0.052, 0.030)), (-0.070, 0.215, 0.265), (-0.112, 0.196, 0.150), (-0.128, 0.200, 0.000),
           (-0.142, 0.224, -0.150), (-0.150, 0.236, -0.235)]
    e.add(tube(hdr, 0.0160, 14, "exhaust", smooth_n=40))
    e.add(lathe([(0.028, 0), (0.028, 0.008), (0.016, 0.009)], 12, "bolt", "y").xf(align(head, V(hdr[1]))))
    a, b = V((-0.150, 0.234, -0.225)), V((-0.158, 0.270, -0.904))
    L = (b - a).length
    m = align(a, b)
    pr = [(0.0165, 0.0), (0.030, 0.050), (0.042, 0.120), (0.046, 0.170), (0.046, L - 0.10), (0.041, L - 0.035), (0.034, L - 0.006),
          (0.028, L)]
    e.add(lathe(pr, 30, "chrome", "y", crease=50).xf(m))
    e.add(lathe([(0.028, L), (0.0245, L - 0.003), (0.0245, L - 0.060), (0.0, L - 0.060)], 26, "soot", "y", crease=30).xf(m))
    e.add(lathe([(0.0535, 0.16), (0.0555, 0.17), (0.0555, 0.50), (0.0535, 0.51)], 14, "chrome", "y", a0=pi + 0.35, a1=2 * pi - 0.35).xf(m))
    for y in (0.20, 0.47):
        e.add(bar(m @ V((-0.044, y, 0)), m @ V((-0.055, y, 0)), 0.006, 8, "bolt"),
              bolts([(m @ V((-0.0555, y, 0)), m.to_3x3() @ V((-1, 0, 0)))], 0.0065, 0.004))
    e.add(rbox(0.006, 0.080, 0.040, 0.002, 1, "chassis").move(-0.132, 0.315, -0.470))
    rig.add("Chassis_Underbody", e)


def build_seat_tail(rig: Rig, B: str, fonts: str):
    zs = linspace(-0.110, -0.735, 12)
    hw = curve([-0.74, -0.60, -0.40, -0.20, -0.10], [0.118, 0.132, 0.134, 0.126, 0.104])
    top = curve([-0.74, -0.55, -0.35, -0.20, -0.10], [0.792, 0.787, 0.780, 0.778, 0.790])
    base = curve([-0.74, -0.10], [0.712, 0.706])
    rig.add("Seats_Front", vp.saddle(zs, hw, top, base, 0.010, "vinyl", 10, (-0.200, -0.700), roll=0.040, rib_depth=0.0045))
    # riveted pillion strap
    st = [(x, top(-0.44) + (0.0135 if abs(x) < 0.10 else -0.010 if abs(x) < 0.130 else -0.055), -0.440) for x in
          (-0.137, -0.128, -0.085, 0.0, 0.085, 0.128, 0.137)]
    rig.add("Seats_Front", sweep(spline_pts(st, 18), round_poly(rect(-0.0015, -0.013, 0.0015, 0.013), 0.001, 1), "vinyl", up=(0, 1, 0)))
    for s in (1, -1):
        rig.add("Seats_Front", bolts([((s * 0.139, 0.732, -0.440), (s, 0, 0))], 0.006, 0.004, "chrome"))
        # side panel: pressed triangle with crown and seam
        poly = round_poly([(-0.095, 0.640), (-0.400, 0.655), (-0.385, 0.560), (-0.230, 0.440), (-0.120, 0.440)], 0.030, 4)

        def P(z, y, s=s):
            d = 0.018 * (1 - ((z + 0.245) / 0.17) ** 2) * (1 - ((y - 0.55) / 0.13) ** 2)
            return V((s * (0.112 + max(0.0, d)), y, z))
        pan = trim_patch(P, poly, step=(0.035, 0.035), mat=B, sign=-1.0 * s, flange=lambda i: (0.022, B), edge_step=0.018)
        rig.add("Body_Shell", pan)
        q = round_poly([(-0.150, 0.600), (-0.340, 0.612), (-0.330, 0.592), (-0.165, 0.580)], 0.006, 2)
        rig.add("Body_Shell", trim_patch(P, q, step=(0.04, 0.04), mat=STRIPE, sign=-1.0 * s, offset=0.0008))
        rig.add("Body_Shell", bolts([(P(-0.130, 0.470), (s, 0, 0))], 0.007, 0.004, "chrome"))
    # tail cowl
    rows = [(-0.470, 0.122, 0.706, 0.640), (-0.600, 0.128, 0.712, 0.632), (-0.760, 0.122, 0.722, 0.640), (-0.880, 0.098, 0.730, 0.664),
            (-0.915, 0.088, 0.729, 0.672)]
    rings = [[(0, t, z), (w * 0.70, t - 0.002, z), (w * 0.96, t - 0.014, z), (w, lerp(t, lo, 0.5), z), (w * 0.90, lo, z)] for z, w, t, lo in rows]
    S = StationLoft(rings, mirror=True)
    sg = 1.0 if surf_normal(S, S.u1 / 2, 0).y > 0 else -1.0
    rig.add("Body_Shell", trim_patch(S, rect(0, S.v0, S.u1, S.v1), step=(0.045, 0.035), mat=B, sign=sg, flange=lambda i: (0.006, B)))
    # tail lamp
    box = rrect(0, 0, 0.150, 0.066, 0.012, 4)
    rig.add("Bumpers_Trim", vp.panel_lamp(box, [(box, "lens-red", "lamp-tail")], 0.034, 0.012).rot("y", pi).move(0, 0.699, -0.926))
    # indicators on flexible stalks
    for s in (1, -1):
        rig.add("Bumpers_Trim", indicator(V((s * 0.090, 0.668, -0.880)), V((s * 0.158, 0.668, -0.892)), -1))
    # carrier
    c = Geo()
    loop = fillet_path([(0.112, 0.720, -0.640), (0.122, 0.800, -0.700), (0.118, 0.812, -0.955), (-0.118, 0.812, -0.955),
                        (-0.122, 0.800, -0.700), (-0.112, 0.720, -0.640)], 0.045)
    c.add(tube(loop, 0.0085, 10, "chrome"))
    for x in (-0.055, 0.0, 0.055):
        c.add(tube([(x, 0.8085, -0.775), (x, 0.8115, -0.955)], 0.0055, 8, "chrome"))
    c.add(bar((-0.119, 0.806, -0.775), (0.119, 0.806, -0.775), 0.0065, 8, "chrome"))
    for s in (1, -1):
        c.add(bar((s * 0.112, 0.812, -0.900), (s * 0.100, 0.690, -0.815), 0.0065, 8, "chrome"))
    rig.add("Bumpers_Trim", c)
    # rear mudguard, flap, plate, reflector
    rig.add("Bumpers_Trim", vp.mudguard(0.342, 0.112, 0.030, 40, 92, (AY, AR), "chassis", segs=30))
    path = spline_pts([(0, 0.560, -0.905), (0, 0.440, -0.975), (0, 0.300, -1.005), (0, 0.215, -1.020)], 12)
    rig.add("Bumpers_Trim", sweep(path, round_poly(rect(-0.003, -0.066, 0.003, 0.066), 0.002, 1), "rubber", up=(0, 0, 1)))
    f = look((0, 0.500, -0.972), (0, 0.22, -1.0))
    rig.add("Bumpers_Trim", rbox(0.050, 0.120, 0.010, 0.003, 1, "chassis").move(0, 0.590, -0.915))
    rig.node("Plate_Rear", "Lean_Pivot", f.translation)
    rig.add("Plate_Rear", vp.license_plate(SPEC.plate, 0.200, 0.100, False, fonts).xf(f @ Matrix.Translation((0, 0, 0.010))))
    rig.add("Bumpers_Trim", rbox(0.070, 0.018, 0.026, 0.005, 2, "abs").move(0, 0.563, -0.974))
    rig.add("Bumpers_Trim", extrude(rrect(0, 0, 0.060, 0.024, 0.005), 0.007, (), "reflex-red", 0.0015)
            .xf(look((0, 0.375, -0.996), (0, 0.15, -1.0))))
    # battery / tool box fills the space behind the side panels
    rig.add("Chassis_Underbody", rbox(0.190, 0.150, 0.160, 0.016, 2, "abs").move(0, 0.560, -0.290))


def indicator(root, tip, facing) -> Geo:
    g = bar(root, tip, 0.0075, 10, "rubber")
    body = vp.superdome(0.052, 0.040, 0.030, 2.6, 20, 5, "abs")
    lens = vp.superdome(0.050, 0.038, 0.020, 2.6, 20, 5, "lens-amber")
    lens.add(vp.superdome(0.046, 0.034, 0.017, 2.6, 20, 5, "lens-amber").flip())
    blob = body.rot("y", pi).add(lens, ellipsoid(0.007, 0.007, 0.006, 8, 6, "lamp-turn").move(z=0.004),
                                 fill([(0.022 * math.cos(a), 0.016 * math.sin(a)) for a in linspace(0, 2 * pi, 17)[:-1]], (), "reflector"))
    if facing < 0:
        blob.rot("y", pi)
    return g.add(blob.move(*tip))


def build_saree_guard(rig: Rig):
    x = 0.196
    pts = [(x, 0.640, -0.390), (x, 0.655, -0.700), (x, 0.560, -0.800), (x, 0.350, -0.800), (x, 0.320, -0.430)]
    loop = fillet_path(pts + [pts[0], pts[1]], 0.05)[1:]
    ring = round_poly([(p[2], p[1]) for p in pts], 0.055, 6)
    g = tube([V((x, y, z)) for z, y in resample(ring, 0.05)], 0.0085, 10, "chrome", closed=True)
    from .vehicle_geometry import inside
    for i in range(6):
        z = lerp(-0.470, -0.740, i / 5)
        ys = [y for y in linspace(0.30, 0.67, 150) if inside(ring, z, y)]
        g.add(bar((x, ys[0], z), (x, ys[-1], z), 0.0050, 8, "chrome"))
    # shelf plate for side-saddle feet
    shelf = extrude(rrect(0, 0, 0.092, 0.290, 0.018, 4), 0.006, (), "aluminum-anodized", 0.002).rot("x", -pi / 2)
    g.add(shelf.move(x + 0.010, 0.312, -0.590))
    for i in range(7):
        g.add(rbox(0.070, 0.0035, 0.007, 0.0012, 1, "rubber").move(x + 0.012, 0.3165, -0.485 - 0.035 * i))
    for a, b in (((0.112, 0.668, -0.420), (x, 0.642, -0.430)), ((0.112, 0.686, -0.680), (x, 0.655, -0.680)),
                 ((0.128, 0.330, -0.460), (x, 0.322, -0.470)), ((0.120, 0.312, -0.640), (x, 0.336, -0.640))):
        g.add(bar(a, b, 0.0062, 8, "chrome"))
        g.add(bolts([(V(a) + V((0.010, 0, 0)), (1, 0, 0))], 0.0075, 0.006))
    rig.node("SareeGuard_L", "Lean_Pivot", (x, 0.50, -0.60))
    rig.add("SareeGuard_L", g)


def build_front(rig: Rig, B: str):
    piv = V((0, 0.720, 0.440))
    rot = Matrix.Rotation(-CASTER, 3, "X")
    rig.node("Steer_Front", "Lean_Pivot", piv, rot)
    rig.node("Fork_Assembly", "Steer_Front", piv, rot)
    rig.node("Wheel_Front", "Steer_Front", (0, AY, AF))
    ax = V((0, math.cos(CASTER), -math.sin(CASTER)))
    axle = V((0, AY, AF))
    f = Geo()
    for s in (1, -1):
        o = axle + V((s * 0.088, 0, 0))
        f.add(lathe([(0.017, -0.030), (0.023, -0.022), (0.0225, 0.10), (0.0205, 0.26), (0.0235, 0.262), (0.0235, 0.272)], 20, "cast", "y",
                    crease=40).xf(align(o, o + ax)))
        f.add(vp.gaiter(o + ax * 0.268, o + ax * 0.412, 0.0285, 0.0255, 8))
        f.add(bar(o + ax * 0.40, o + ax * 0.618, 0.0150, 16, "chrome"))
        f.add(bolts([(o + ax * 0.618, ax)], 0.0125, 0.007, "chrome"), bolts([(o + V((s * 0.020, 0, 0)), (s, 0, 0))], 0.011, 0.008))
    f.add(bar(axle - V((0.105, 0, 0)), axle + V((0.105, 0, 0)), 0.0075, 10, "bolt"))
    for d, h in ((0.436, 0.030), (0.600, 0.022)):                # yokes
        y = extrude(round_poly([(-0.115, -0.020), (-0.115, 0.022), (-0.045, 0.034), (0.045, 0.034), (0.115, 0.022), (0.115, -0.020),
                                (0.045, -0.036), (-0.045, -0.036)], 0.012, 3), h, (), "cast", 0.005)
        f.add(y.rot("x", -pi / 2).xf(align(axle, axle + ax)).move(*(ax * d)))
    f.add(bolts([(axle + ax * 0.612, ax)], 0.017, 0.010, "chrome"))
    f.add(vp.brake_drum(0.066, 0.040, -1).move(-0.050, AY, AF))
    f.add(tube([axle + V((-0.075, 0.05, -0.05)), axle + V((-0.110, 0.18, -0.11)), axle + V((-0.10, 0.38, -0.16)), (-0.06, 0.88, 0.47)],
               0.0040, 6, "cable", smooth_n=16))
    f.add(tube([axle + V((0.062, 0.012, 0.02)), axle + V((0.112, 0.14, -0.02)), axle + V((0.112, 0.36, -0.14)), (0.05, 0.86, 0.50)],
               0.0036, 6, "cable", smooth_n=16))
    f.add(vp.mudguard(0.338, 0.108, 0.030, 70, 78, (AY, AF), B, segs=34))

    def ring(a, r, x):
        a = math.radians(a)
        return V((x, AY + r * math.cos(a), AF + r * math.sin(a)))
    for s in (1, -1):
        for a in (52, -58):
            f.add(tube([ring(a, 0.312, s * 0.056), ring(a * 0.8, 0.18, s * 0.066), axle + V((s * 0.076, 0.012, 0))], 0.0040, 8, "chrome",
                       smooth_n=6))
            f.add(bolts([(ring(a, 0.314, s * 0.0545), (s, 0, 0))], 0.006, 0.004))
        f.add(rbox(0.024, 0.060, 0.022, 0.004, 1, "chassis").rot("x", -CASTER).move(*(axle + V((s * 0.064, 0, 0)) + ax * 0.300)))
    rig.add("Fork_Assembly", f)
    rig.add("Wheel_Front", vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "spoke-wire", 1, 48, 0.016).move(0, AY, AF))

    h = Geo()
    # headlamp with ears
    lc = V((0, 0.855, 0.545))
    h.add(vp.round_lamp(0.090, 0.068, "chrome", bucket="chrome", flutes=9, bulge=0.20).rot("x", 0.04).move(*lc))
    for s in (1, -1):
        ear = vp.side_profile(round_poly([(0.500, 0.875), (0.500, 0.835), (0.395, 0.800), (0.375, 0.880)], 0.010, 2), 0.004, "chassis", 0.001)
        h.add(ear.move(x=s * 0.099))
        h.add(bolts([((s * 0.101, 0.855, 0.485), (s, 0, 0))], 0.009, 0.007))
        h.add(indicator(V((s * 0.100, 0.845, 0.455)), V((s * 0.175, 0.845, 0.470)), 1))
    # twin instruments on a bracket
    for s, vmax, val in ((1, 140, 0), (-1, 100, 45)):
        pod = lathe([(0.012, -0.046), (0.034, -0.040), (0.0405, -0.010), (0.0405, 0.004)], 26, "abs", "z", crease=50)
        pod.add(vp.dial(0.0365, vmax, 7 if s > 0 else 4, val))
        h.add(pod.xf(look((s * 0.050, 0.995, 0.440), (0, 0.80, -0.60), (0, 0.6, 0.8))))
    strip = rbox(0.018, 0.070, 0.012, 0.004, 1, "abs")
    for i, m in enumerate(("lens-amber", "acrylic-lightbar-blue", "lens-red")):
        strip.add(ellipsoid(0.0038, 0.0038, 0.0028, 8, 5, m).move(0, 0.020 - 0.020 * i, 0.006))
    h.add(strip.xf(look((0, 1.000, 0.440), (0, 0.80, -0.60), (0, 0.6, 0.8))))
    h.add(rbox(0.120, 0.008, 0.060, 0.003, 1, "chassis").move(0, 0.945, 0.440))
    # handlebar
    path = fillet_path([(0.352, 0.988, 0.272), (0.215, 1.022, 0.330), (0.120, 0.962, 0.374), (-0.120, 0.962, 0.374),
                        (-0.215, 1.022, 0.330), (-0.352, 0.988, 0.272)], 0.055, 7)
    h.add(tube(path, 0.0110, 14, "chrome"))
    for s in (1, -1):
        h.add(merge(rbox(0.028, 0.034, 0.034, 0.006, 1, "cast").move(s * 0.045, 0.952, 0.374),
                    bolts([((s * 0.045, 0.968, 0.365), (0, 1, 0)), ((s * 0.045, 0.968, 0.384), (0, 1, 0))], 0.0055)))
        a, b = V((s * 0.238, 1.0163, 0.3203)), V((s * 0.359, 0.9863, 0.2690))
        d = (b - a).normalized()
        h.add(rbox(0.044, 0.038, 0.036, 0.009, 2, "abs").xf(look(a - d * 0.008, d)))
        h.add(vp.grip(a + d * 0.014, b, 0.0165, 9))
        h.add(vp.lever(a - d * 0.022 + V((0, -0.004, 0.032)), a + d * 0.128 + V((0, -0.010, 0.060)), (0, 0, 0.018)))
        h.add(rbox(0.009, 0.008, 0.012, 0.002, 1, "dial-red" if s < 0 else "abs-grey").move(*(a + V((0, 0.020, -0.010)))))
        h.add(tube([a - d * 0.03 + V((0, -0.004, 0.034)), (s * 0.150, 0.965, 0.455), (s * 0.075, 0.905, 0.480), (s * 0.03, 0.780, 0.470)],
                   0.0038, 6, "cable", smooth_n=14))
    rig.add("Fork_Assembly", h)
    for name, s in (("Mirror_L", 1), ("Mirror_R", -1)):
        root = V((s * 0.222, 1.034, 0.330))
        rig.node(name, "Steer_Front", root)
        head = V((s * 0.292, 1.150, 0.318))
        g = tube(fillet_path([root, (s * 0.226, 1.085, 0.328), (s * 0.262, 1.132, 0.324), head + V((-s * 0.010, -0.006, 0.014))], 0.03),
                 0.0050, 8, "chrome")
        g.add(vp.gaiter(root - V((0, 0.012, 0)), root + V((0, 0.018, 0)), 0.011, 0.0080, 2, segs=12))
        g.add(vp.mirror_head(0.128, 0.076, 0.026, 4.2).rot("y", s * 0.10).rot("x", -0.05).move(*head))
        rig.add(name, g)


def make_rig(opts: BuildOptions) -> Rig:
    rig = Rig(KEY, opts.detail)
    rig.node("Lean_Pivot")
    for n in ("Chassis_Underbody", "Body_Shell", "Bumpers_Trim", "Seats_Front"):
        rig.node(n, "Lean_Pivot")
    fonts = font_dir()
    build_frame(rig)
    build_tank(rig, PAINT)
    build_engine(rig)
    build_seat_tail(rig, PAINT, fonts)
    if opts.saree_guard:
        build_saree_guard(rig)
    build_front(rig, PAINT)
    rig.node("Wheel_Rear", "Lean_Pivot", (0, AY, AR))
    rig.add("Wheel_Rear", vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "spoke-wire", 1, 48, 0.016).move(0, AY, AR))
    rig.add("Chassis_Underbody", vp.brake_drum(0.064, 0.036, -1).move(-0.048, AY, AR))
    on = opts.kickstand and not opts.center_stand
    M = vp.lean_matrix(rig, SPEC.wheels, LEAN)
    vp.side_stand(rig, "Lean_Pivot", (0.098, 0.205, -0.030), (0.285, -0.075), M, on)
    if on:
        rig.pose_matrix("Lean_Pivot", M)
    # tucked centre stand
    cs = Geo()
    for s in (1, -1):
        cs.add(tube([(s * 0.070, 0.200, -0.120), (s * 0.095, 0.185, -0.260), (s * 0.120, 0.205, -0.380)], 0.0095, 10, "chassis", smooth_n=8))
        cs.add(rbox(0.026, 0.044, 0.014, 0.004, 1, "chassis").move(s * 0.122, 0.212, -0.385))
    cs.add(bar((-0.092, 0.187, -0.250), (0.092, 0.187, -0.250), 0.0085, 8, "chassis"))
    rig.add("Chassis_Underbody", cs)
    rig.pose("Steer_Front", "y", clamp(opts.steer, -SPEC.max_steer, SPEC.max_steer))
    for w in SPEC.wheels:
        rig.pose(w, "x", opts.wheel_angle)
    return rig


def build(opts: BuildOptions = BuildOptions()):
    over = {PAINT: opts.body_color} if opts.body_color else None
    objs = assemble(make_rig(opts), opts, over)
    objs["Lean_Pivot"]["side_stand_lean_rad"] = LEAN
    return objs


if __name__ == "__main__":
    builder_main(KEY)
