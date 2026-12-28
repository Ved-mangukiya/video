"""Hero step-through commuter scooter, 110-125 cc class (section 10).

    blender -b --factory-startup -P blender_pipeline/vehicles/build_commuter_scooter.py -- [options]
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
    Geo, Groove, Rig, StationLoft, V, bar, bisect, bolts, circle, curve, ellipsoid, extrude, fill, fillet_path, grid,
    lathe, lerp, linspace, look, loop_on, merge, offset_poly, pi, rbox, rect, resample, round_poly, rrect, smooth,
    spline_pts, surf_frame, surf_normal, sweep, trim_patch, tube,
)
from . import vehicle_parts as vp

KEY = "commuter_scooter"
SPEC = VEHICLES[KEY]
PAINT = "paint-scooter-metallic"
LEAN = 0.125
CASTER = math.atan2(0.230, 0.623)

# Leg shield rings, centre line -> outer edge. Sections 1-3 follow 15.3; the
# lower ones are pulled behind the tyre, because the brief's z = 0.58 ring
# passes through the front wheel.
APRON = [
    [(0, 0.905, 0.385), (0.070, 0.900, 0.385), (0.130, 0.885, 0.375), (0.175, 0.850, 0.355), (0.190, 0.800, 0.335)],
    [(0, 0.845, 0.470), (0.085, 0.838, 0.462), (0.155, 0.815, 0.435), (0.200, 0.775, 0.385), (0.212, 0.735, 0.350)],
    [(0, 0.725, 0.620), (0.085, 0.715, 0.600), (0.170, 0.690, 0.540), (0.222, 0.650, 0.455), (0.236, 0.615, 0.385)],
    [(0, 0.600, 0.735), (0.085, 0.592, 0.705), (0.175, 0.570, 0.610), (0.232, 0.535, 0.495), (0.248, 0.500, 0.400)],
    [(0, 0.520, 0.725), (0.085, 0.515, 0.700), (0.175, 0.495, 0.615), (0.234, 0.465, 0.500), (0.250, 0.435, 0.405)],
    [(0, 0.470, 0.600), (0.085, 0.465, 0.585), (0.172, 0.440, 0.540), (0.226, 0.400, 0.470), (0.242, 0.370, 0.400)],
    [(0, 0.400, 0.388), (0.085, 0.395, 0.388), (0.165, 0.375, 0.400), (0.215, 0.335, 0.405), (0.230, 0.305, 0.385)],
    [(0, 0.300, 0.355), (0.085, 0.298, 0.355), (0.165, 0.290, 0.360), (0.210, 0.275, 0.360), (0.225, 0.262, 0.350)],
    [(0, 0.225, 0.330), (0.085, 0.225, 0.330), (0.165, 0.225, 0.330), (0.210, 0.222, 0.328), (0.222, 0.218, 0.320)],
]
# 15.3 rear cowl rings, crease index 2
COWL = [
    (-0.06, [(0.080, 0.280), (0.180, 0.340), (0.205, 0.430), (0.190, 0.560), (0.160, 0.660)]),
    (-0.26, [(0.100, 0.290), (0.200, 0.380), (0.228, 0.490), (0.208, 0.620), (0.172, 0.700)]),
    (-0.46, [(0.110, 0.320), (0.215, 0.420), (0.236, 0.540), (0.212, 0.660), (0.168, 0.720)]),
    (-0.66, [(0.100, 0.400), (0.190, 0.480), (0.205, 0.590), (0.182, 0.680), (0.145, 0.720)]),
    (-0.83, [(0.090, 0.530), (0.122, 0.565), (0.132, 0.640), (0.120, 0.690), (0.085, 0.712)]),
    (-0.866, [(0.080, 0.555), (0.106, 0.580), (0.113, 0.635), (0.104, 0.676), (0.075, 0.694)]),
]


def out_sign(S, u, v, axis=0) -> float:
    return 1.0 if surf_normal(S, u, v)[axis] > 0 else -1.0


def build_apron(rig: Rig, B: str):
    S = StationLoft(APRON, crease=[0], mirror=True)
    vm = S.v1
    sg = 1.0 if surf_normal(S, S.ku[2], 0.0).z > 0 else -1.0
    sx = 1.0 if S(S.ku[3], vm).x > 0 else -1.0

    def uv(x, y, lo=1, hi=4):
        """Domain point on the nose for a front-view position (x > 0)."""
        u0, u1 = S.ku[lo], S.ku[hi]
        u, v = (u0 + u1) / 2, x * 1.05
        for _ in range(12):
            u = bisect(lambda q: S(q, v).y - y, u0, u1, 24)
            v = bisect(lambda q: abs(S(u, q).x) - x, 0.0, vm, 24)
        return u, v
    # boomerang indicators
    boom = round_poly([uv(0.090, 0.672), uv(0.185, 0.700), uv(0.212, 0.690), uv(0.196, 0.655), uv(0.120, 0.628)], 0.010, 3)
    boom_r = [(u, -v) for u, v in reversed(boom)]
    trim = [(S.u_at(1, y, 0.0), v) for y, v in ((0.560, -0.075), (0.560, 0.075))]
    skin = trim_patch(S, rect(0.0, -vm, S.u1, vm), [boom, boom_r], step=(0.042, 0.040), mat=B, sign=sg,
                      lines=[[(0.0, 0.0), (S.u1, 0.0)]], edge_step=0.022,
                      flange=lambda i: (0.010, B) if i >= 0 else (0.012, B),
                      grooves=[Groove([(S.ku[1] - 0.012, v) for v in linspace(-vm * 0.99, vm * 0.99, 24)], 0.004, 0.005)])
    rig.add("Body_Shell", skin)
    for p in (boom, boom_r):
        cu, cv = sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)
        rig.add("Bumpers_Trim", vp.lamp_pod(S, p, 0.026, sg, "lens-amber", [(cu, cv, 0.017, "lamp-turn")], "abs",
                                            "reflector", 0.0010))
    # plain bright strip across the nose
    path = [S(S.u_at(1, 0.585 - 0.35 * v * v, v), v) + surf_normal(S, S.u_at(1, 0.585 - 0.35 * v * v, v), v, sg) * 0.002
            for v in linspace(-0.150, 0.150, 21)]
    rig.add("Bumpers_Trim", sweep(path, round_poly(rect(-0.0055, -0.002, 0.0055, 0.002), 0.0018, 1), "chrome", up=(0, 1, 0)))
    # horn grille under the nose lip
    # rider-side shield: ruled between the outer edges, bellied toward the knees
    us = linspace(0.0, S.u1, 30)

    def I(a, u):
        l, r = S(u, vm), S(u, -vm)
        p = l.lerp(r, (a + 1) / 2)
        return p + V((0, 0, -0.020 * (1 - a * a) - 0.002))
    inner = grid(I, linspace(-1, 1, 13), us, "abs", 1.0, 50)
    if inner.n[len(inner.n) // 2][0].z > 0:
        inner.flip()
    rig.add("Interior_Cabin", inner)
    cap = grid(lambda a, t: S(0.0, -vm * a).lerp(I(a, 0.0), t) + V((0, 0.006 * math.sin(t * pi), 0)), linspace(-1, 1, 15),
               linspace(0, 1, 4), "abs", 1.0, 50)
    if cap.n[len(cap.n) // 2][0].y < 0:
        cap.flip()
    rig.add("Interior_Cabin", cap)
    for s in (1, -1):
        rig.add("Body_Shell", tube([S(u, s * vm) for u in us], 0.0065, 8, B))
    # pocket, hook, ignition
    rig.add("Interior_Cabin", merge(
        extrude(rrect(0, 0, 0.150, 0.105, 0.020), 0.012, [rrect(0, 0, 0.132, 0.087, 0.014)], "abs", 0.003),
        fill(rrect(0, 0, 0.136, 0.091, 0.015), (), "gap", z=-0.003)).rot("y", pi).move(0.095, 0.610, 0.352))
    rig.add("Interior_Cabin", tube(fillet_path([(0, 0.700, 0.338), (0, 0.690, 0.300), (0, 0.655, 0.290), (0, 0.650, 0.312)], 0.02),
                                   0.0055, 8, "chrome"))
    rig.add("Interior_Cabin", lathe([(0.021, 0), (0.021, 0.008), (0.017, 0.011), (0.0, 0.011)], 20, "chrome", "z")
            .rot("y", pi).move(-0.095, 0.760, 0.335), rbox(0.003, 0.014, 0.003, 0.001, 1, "gap").move(-0.095, 0.760, 0.3235))
    return S


def build_floor(rig: Rig, B: str):
    top = round_poly([(-0.196, -0.095), (0.196, -0.095), (0.222, 0.10), (0.220, 0.345), (-0.220, 0.345), (-0.222, 0.10)],
                     [0.02, 0.02, 0.06, 0.02, 0.02, 0.06], 4)
    g = extrude(resample(top, 0.06), 0.062, (), B, 0.014)
    rig.add("Body_Shell", g.rot("x", -pi / 2).scale(1, 1, -1).move(0, 0.234, 0))
    inner = offset_poly(top, 0.022)
    rig.add("Bumpers_Trim", extrude(inner, 0.008, (), "abs", 0.002).rot("x", -pi / 2).scale(1, 1, -1).move(0, 0.264, 0))
    for i in range(9):
        x = -0.150 + 0.0375 * i
        rig.add("Bumpers_Trim", rbox(0.013, 0.006, 0.345, 0.0025, 1, "rubber").move(x, 0.270, 0.128))
    # folded pillion rests
    for s in (1, -1):
        rig.add("Bumpers_Trim", rbox(0.022, 0.028, 0.115, 0.008, 2, "rubber").move(s * 0.226, 0.300, -0.150))
        rig.add("Bumpers_Trim", rbox(0.014, 0.022, 0.030, 0.004, 1, "chassis").move(s * 0.215, 0.300, -0.090))
    # frame under the board
    for s in (1, -1):
        rig.add("Chassis_Underbody", tube(fillet_path([(s * 0.03, 0.42, 0.375), (s * 0.095, 0.205, 0.300), (s * 0.095, 0.190, -0.02),
                                                       (s * 0.085, 0.250, -0.16), (s * 0.10, 0.500, -0.34), (s * 0.10, 0.640, -0.74)],
                                                      0.09), 0.0145, 10, "chassis"))
    rig.add("Chassis_Underbody", bar((-0.15, 0.195, -0.035), (0.150, 0.195, -0.035), 0.013, 10, "chassis"))


def build_rear(rig: Rig, B: str):
    rings = [[(x, y, z) for x, y in p] for z, p in COWL]
    S = StationLoft(rings, crease=[2])
    sg = out_sign(S, S.u1 * 0.5, S.v1 * 0.5)
    arch_z, arch_y = SPEC.axle_r, SPEC.wheel_r
    # pressed seam between side cowl and belly plus a service lid
    lid = round_poly([(0.30, S.kv[2] + 0.035), (0.46, S.kv[2] + 0.035), (0.46, S.kv[3] + 0.01), (0.30, S.kv[3] + 0.01)], 0.02)
    skin = trim_patch(S, rect(0, 0, S.u1, S.v1), lines=[[(0, S.crease_v[0]), (S.u1, S.crease_v[0])]],
                      step=(0.050, 0.040), mat=B, sign=sg, edge_step=0.03, flange=lambda i: (0.010, B),
                      grooves=[Groove([(S.ku[1] - 0.095 + 0.35 * v, v) for v in linspace(0.004, S.v1 - 0.004, 16)], 0.004, 0.005),
                               Groove(lid, 0.003, 0.003, True)])
    rig.add("Body_Shell", skin.both())
    # raised light-catching line along the hip fold
    # front closure under the seat nose
    front = [S(0.0, v) for v in linspace(0, S.v1, 14)]

    def F(a, t):
        i = t * 13
        k = min(12, int(i))
        p = front[k].lerp(front[k + 1], i - k)
        q = V((-p.x, p.y, p.z))
        r = p.lerp(q, (a + 1) / 2)
        return r + V((0, 0, 0.030 * math.sqrt(max(0, 1 - a ** 4)) * math.sqrt(max(0, 1 - t ** 14))))
    f = grid(F, linspace(-1, 1, 15), linspace(0, 1, 14), B, 1.0, 50)
    if f.n[len(f.n) // 2][0].z < 0:
        f.flip()
    rig.add("Body_Shell", f)
    # bridge under the seat and tail deck with fuel lid
    def D(a, u):
        p = S(u, S.v1)
        return V((p.x * a, p.y + 0.010 * (1 - a * a), p.z))
    deck = grid(D, linspace(-1, 1, 9), linspace(0, S.u1, 14), "abs", 1.0, 50)
    if deck.n[0][0].y < 0:
        deck.flip()
    rig.add("Body_Shell", deck)
    lid = merge(lathe([(0.034, 0), (0.034, 0.006), (0.028, 0.010), (0.0, 0.011)], 24, "chrome", "y", crease=30),
                lathe([(0.040, -0.004), (0.040, 0.002), (0.035, 0.003)], 24, "gap", "y"))
    rig.add("Bumpers_Trim", lid.move(0, 0.722, -0.795))
    # inner wheel tunnel
    a0, a1 = -0.25, pi + 0.12

    def T(a, x):
        return V((x, arch_y + 0.246 * math.sin(a), arch_z + 0.246 * math.cos(a)))
    rig.add("Chassis_Underbody", grid(T, linspace(a0, a1, 22), [-0.075, 0.0, 0.075], "abs", 1.0, 50))
    for s in (1, -1):
        pts = [(arch_z + 0.246 * math.cos(a), arch_y + 0.246 * math.sin(a)) for a in linspace(0.25, pi - 0.1, 20)]
        poly = pts + [(-0.14, 0.60), (-0.80, 0.66)]
        g = vp.side_profile(poly, 0.003, "abs", 0.0)
        rig.add("Chassis_Underbody", g.move(x=s * 0.077))
    return S


def build_seat(rig: Rig):
    zs = linspace(-0.026, -0.735, 13)
    hw = curve([-0.75, -0.60, -0.42, -0.25, -0.10, -0.03], [0.098, 0.124, 0.140, 0.142, 0.118, 0.092])
    top = curve([-0.75, -0.55, -0.43, -0.37, -0.33, -0.28, -0.16, -0.03],
                [0.800, 0.797, 0.794, 0.788, 0.772, 0.763, 0.758, 0.752])
    base = curve([-0.75, -0.45, -0.25, -0.03], [0.722, 0.708, 0.688, 0.630])
    rig.add("Seats_Front", vp.saddle(zs, hw, top, base, 0.012, "vinyl", roll=0.034))
    # stitched cross welt at the step
    # grab rail
    rail = [(0.118, 0.735, -0.560), (0.138, 0.775, -0.610), (0.138, 0.806, -0.720), (0.112, 0.812, -0.815), (0.045, 0.812, -0.858)]
    path = rail + [(-x, y, z) for x, y, z in reversed(rail)]
    rig.add("Bumpers_Trim", tube(spline_pts(path, 44), 0.0125, 12, "chrome"))
    for s in (1, -1):
        rig.add("Bumpers_Trim", rbox(0.016, 0.040, 0.050, 0.006, 2, "chassis").move(s * 0.128, 0.735, -0.570))
        rig.add("Bumpers_Trim", bolts([((s * 0.137, 0.742, -0.558), (s, 0, 0)), ((s * 0.137, 0.728, -0.580), (s, 0, 0))], 0.006))
        rig.add("Bumpers_Trim", bar((s * 0.070, 0.812, -0.846), (s * 0.055, 0.700, -0.800), 0.008, 8, "chassis"))


def build_tail(rig: Rig, fonts: str):
    # combined lamp closing the tail
    out = round_poly([(-0.110, 0.028), (0.110, 0.028), (0.092, -0.038), (-0.092, -0.038)], [0.02, 0.02, 0.018, 0.018], 4)
    cut = lambda x0, x1: [p for p in clip_x(out, x0, x1)]
    lamp = vp.panel_lamp(out, [(cut(-0.0545, 0.0545), "lens-red", "lamp-tail"),
                               (cut(0.0555, 0.2), "lens-amber", "lamp-turn"), (cut(-0.2, -0.0555), "lens-amber", "lamp-turn")],
                         0.040, 0.012)
    rig.add("Bumpers_Trim", lamp.rot("y", pi).move(0, 0.632, -0.878))
    # fender extension and flap
    path = spline_pts([(0, 0.590, -0.845), (0, 0.500, -0.890), (0, 0.400, -0.918), (0, 0.280, -0.940)], 14)
    w = curve([0, 0.4, 1.0], [0.070, 0.082, 0.066])
    sec = round_poly([(-0.003, -0.075), (0.003, -0.075), (0.003, 0.075), (-0.003, 0.075)], 0.002, 1)
    rig.add("Bumpers_Trim", sweep(path, sec, "abs", up=(0, 0, 1)))
    for s in (1, -1):                       # turned side flanges
        rig.add("Bumpers_Trim", sweep([p + V((s * 0.074, 0, 0.012)) for p in path], rect(-0.012, -0.002, 0.012, 0.002), "abs",
                                      up=(0, 0, 1)))
    f = look((0, 0.448, -0.9145), (0, 0.10, -1.0))
    rig.node("Plate_Rear", "Lean_Pivot", f.translation)
    rig.add("Plate_Rear", vp.license_plate(SPEC.plate, 0.200, 0.100, False, fonts).xf(f))
    hood = rbox(0.070, 0.020, 0.030, 0.006, 2, "abs").move(0, 0.512, -0.905)
    hood.add(rbox(0.050, 0.004, 0.018, 0.0015, 1, "lamp-head").move(0, 0.5015, -0.908))
    rig.add("Bumpers_Trim", hood)
    rig.add("Bumpers_Trim", extrude(rrect(0, 0, 0.050, 0.022, 0.005), 0.007, (), "reflex-red", 0.0015)
            .xf(look((0, 0.360, -0.931), (0, 0.10, -1.0))))


def clip_x(poly, x0, x1):
    """Clip a convex polygon to x0 <= x <= x1."""
    for lim, keep in ((x0, lambda x: x >= x0), (x1, lambda x: x <= x1)):
        out = []
        for i in range(len(poly)):
            a, b = poly[i - 1], poly[i]
            ka, kb = keep(a[0]), keep(b[0])
            if ka != kb:
                t = (lim - a[0]) / (b[0] - a[0])
                out.append((lim, a[1] + (b[1] - a[1]) * t))
            if kb:
                out.append(b)
        poly = out
    return poly


def build_power_unit(rig: Rig):
    ay, az = SPEC.wheel_r, SPEC.axle_r
    g = Geo()
    # CVT case on the left: hull of the crank and axle bosses
    c1, r1, c2, r2 = (-0.265, 0.262), 0.088, (az, ay), 0.074

    def hull(e=0.0, n=14):
        th = math.asin((r1 - r2) / math.dist(c1, c2))
        base = math.atan2(c1[1] - c2[1], c1[0] - c2[0])
        a = linspace(base - pi / 2 + th * -1, base + pi / 2 + th, n)
        front = [(c1[0] + (r1 - e) * math.cos(t), c1[1] + (r1 - e) * math.sin(t)) for t in a]
        rear = [(c2[0] + (r2 - e) * math.cos(t), c2[1] + (r2 - e) * math.sin(t)) for t in
                linspace(base + pi / 2 + th, base + 3 * pi / 2 - th, n)]
        return front + rear
    g.add(vp.side_profile(hull(), 0.050, "cast", 0.006).move(x=0.096))
    g.add(vp.side_profile(hull(0.012), 0.020, "cast", 0.009).move(x=0.124))
    for i in range(3):                      # cast ribs
        z = lerp(-0.36, -0.52, i / 2)
        g.add(rbox(0.008, 0.075 - 0.01 * i, 0.007, 0.003, 1, "cast").move(0.136, lerp(0.255, 0.232, i / 2), z))
    g.add(lathe([(0.034, 0), (0.034, 0.006), (0.028, 0.010), (0.0, 0.010)], 24, "abs", "x", crease=30).move(0.133, *c1[::-1]))
    rim = resample(hull(0.007), math.pi * 0.03)
    k = [rim[int(i * len(rim) / 10)] for i in range(10)]
    g.add(bolts([((0.121, y, z), (1, 0, 0)) for z, y in k], 0.0055, 0.005))
    # crankcase, inclined finned barrel, intake
    g.add(rbox(0.150, 0.150, 0.170, 0.030, 3, "cast").move(0.0, 0.262, -0.235))
    for i in range(8):
        g.add(rbox(0.125, 0.105, 0.0040, 0.0015, 1, "cast", 1).move(0.0, 0.250, -0.140 + 0.0115 * i))
    g.add(rbox(0.085, 0.075, 0.110, 0.016, 2, "cast").move(0, 0.250, -0.095))
    g.add(tube([(0.0, 0.31, -0.10), (0.01, 0.37, -0.14), (0.05, 0.395, -0.25)], 0.018, 12, "rubber", smooth_n=8))
    g.add(rbox(0.070, 0.105, 0.250, 0.022, 3, "abs").move(0.110, 0.380, -0.420))
    # axle carrier on the right with drum plate
    g.add(vp.brake_drum(0.066, 0.040).move(0.052, ay, az))
    g.add(bar((-0.085, ay, az), (0.090, ay, az), 0.009, 10, "bolt"))
    g.add(sweep(spline_pts([(-0.050, 0.262, -0.300), (-0.070, 0.250, -0.450), (-0.070, ay, az)], 8),
                round_poly(rect(-0.018, -0.009, 0.018, 0.009), 0.005, 2), "cast", up=(0, 1, 0)))
    g.add(vp.coilover((0.112, 0.262, -0.690), (0.098, 0.520, -0.600), 0.022, 0.0050, 8))
    # kick starter
    kp = V((0.140, 0.300, -0.420))
    arm = fillet_path([kp, (0.156, 0.300, -0.420), (0.158, 0.262, -0.535), (0.160, 0.268, -0.588)], 0.015)
    g.add(tube(arm, 0.0068, 10, "chrome"))
    g.add(vp.grip((0.156, 0.270, -0.590), (0.215, 0.272, -0.596), 0.0085, 5))
    g.add(lathe([(0.014, 0), (0.014, 0.018), (0.010, 0.020), (0, 0.020)], 14, "chrome", "x").move(0.136, 0.300, -0.420))
    rig.add("Chassis_Underbody", g)
    # exhaust on the right
    e = Geo()
    e.add(tube([(-0.020, 0.215, -0.110), (-0.080, 0.188, -0.150), (-0.140, 0.190, -0.250), (-0.160, 0.215, -0.360)], 0.0125, 12,
               "exhaust", smooth_n=18))
    a, b = V((-0.160, 0.212, -0.350)), V((-0.166, 0.305, -0.782))
    L = (b - a).length
    pr = [(0.014, 0), (0.034, 0.020), (0.046, 0.055), (0.050, 0.10), (0.050, L - 0.07), (0.044, L - 0.02), (0.030, L)]
    m = align_xf(a, b)
    e.add(lathe(pr, 26, "abs-plastic-textured", "y", crease=50).scale(0.86, 1, 1.12).xf(m))
    e.add(lathe([(0.044, L - 0.021), (0.030, L), (0.0135, L + 0.003)], 24, "chrome", "y").scale(0.86, 1, 1.12).xf(m))
    e.add(lathe([(0.0135, L - 0.03), (0.0135, L + 0.018)], 16, "exhaust", "y").xf(m))
    e.add(lathe([(0.0112, L + 0.019), (0.0112, L - 0.03)], 16, "soot", "y").xf(m))
    e.add(lathe([(0.0135, L + 0.018), (0.0112, L + 0.019)], 16, "soot", "y").xf(m))
    # stainless heat shield, standing 8 mm proud on two bosses
    sh = lathe([(0.0560, 0.075), (0.0595, 0.085), (0.0595, L - 0.12), (0.0560, L - 0.11)], 16, "aluminum-anodized", "y",
               a0=pi + 0.35, a1=2 * pi - 0.35, crease=40)
    from .vehicle_geometry import thicken
    e.add(thicken(sh, 0.0012).scale(0.90, 1, 1.12).xf(m))
    for y in (0.115, L - 0.16):
        p = m @ V((-0.0535, y, 0))
        e.add(bolts([(p, (m.to_3x3() @ V((-1, 0, 0))))], 0.0065, 0.005))
        e.add(bar(m @ V((-0.040, y, 0)), m @ V((-0.054, y, 0)), 0.006, 8, "bolt"))
    e.add(rbox(0.012, 0.075, 0.030, 0.004, 1, "chassis").move(-0.122, 0.300, -0.560))
    rig.add("Chassis_Underbody", e)


def align_xf(a, b):
    from .vehicle_geometry import align
    return align(a, b)


def build_front(rig: Rig, B: str):
    ay, az = SPEC.wheel_r, SPEC.axle_f
    piv = V((0, 0.840, 0.400))
    rot = Matrix.Rotation(-CASTER, 3, "X")
    rig.node("Steer_Front", "Lean_Pivot", piv, rot)
    rig.node("Fork_Assembly", "Steer_Front", piv, rot)
    rig.node("Wheel_Front", "Steer_Front", (0, ay, az))
    ax = V((0, math.cos(CASTER), -math.sin(CASTER)))
    f = Geo()
    axle = V((0, ay, az))
    for s in (1, -1):
        o = V((s * 0.0735, 0, 0))
        f.add(bar(axle + o + ax * -0.018, axle + o + ax * 0.125, 0.0165, 14, "cast"))
        f.add(vp.gaiter(axle + o + ax * 0.120, axle + o + ax * 0.225, 0.0215, 0.0185, 5))
        f.add(bar(axle + o + ax * 0.22, axle + o + ax * 0.285, 0.0125, 12, "chrome"))
        f.add(lathe([(0.013, -0.010), (0.019, -0.008), (0.019, 0.008), (0.013, 0.010)], 14, "cast", "x").move(*(axle + o)))
        f.add(bolts([(axle + V((s * 0.083, 0, 0)), (s, 0, 0))], 0.010, 0.007))
    f.add(bar(axle - V((0.082, 0, 0)), axle + V((0.082, 0, 0)), 0.0075, 10, "bolt"))
    f.add(rbox(0.185, 0.026, 0.040, 0.010, 2, "chassis").rot("x", -CASTER).move(*(axle + ax * 0.292)))
    f.add(bar(axle + ax * 0.28, axle + ax * 0.74, 0.0145, 12, "chassis"))
    f.add(vp.brake_drum(0.062, 0.036).move(0.050, ay, az))
    f.add(tube([axle + V((0.062, 0.05, -0.04)), axle + V((0.090, 0.13, -0.075)), axle + V((0.050, 0.26, -0.115)), (0.02, 0.62, 0.44)],
               0.0038, 6, "cable", smooth_n=14))
    mg = vp.mudguard(0.243, 0.124, 0.030, 82, 74, (ay, az), B, segs=30)
    # duck-bill tip
    def ring(a, r, x):
        a = math.radians(a)
        return V((x, ay + r * math.cos(a), az + r * math.sin(a)))
    f.add(mg)
    for s in (1, -1):
        f.add(rbox(0.010, 0.050, 0.030, 0.004, 1, B).rot("x", -CASTER).move(*(axle + V((s * 0.0665, 0, 0)) + ax * 0.205)))
    flap = extrude(round_poly(rect(-0.056, -0.050, 0.056, 0.030), 0.012), 0.004, (), "abs", 0.0012)
    f.add(flap.rot("x", 0.10).move(0, 0.262, az - 0.244))
    rig.add("Fork_Assembly", f)
    rig.add("Wheel_Front", vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "steel-dish", 1, 40, 0.012, 4).move(0, ay, az))

    # ---- handlebar cowl -------------------------------------------------
    xs = [0.0, 0.05, 0.10, 0.145, 0.185, 0.215]
    cy, cz = curve(xs, [0.985, 0.985, 0.985, 0.986, 0.990, 0.992]), curve(xs, [0.395, 0.394, 0.386, 0.370, 0.350, 0.338])
    ry, rz = curve(xs, [0.072, 0.071, 0.064, 0.046, 0.030, 0.021]), curve(xs, [0.092, 0.090, 0.079, 0.056, 0.034, 0.022])
    k = 0.08

    def C(u, x):
        a, w = u / k, abs(x)
        c, s = math.cos(a), math.sin(a)
        n = 2.5
        z = math.copysign(abs(c) ** (2 / n), c) * rz(w)
        y = math.copysign(abs(s) ** (2 / n), s) * ry(w)
        return V((x, cy(w) + y + 0.010 * max(0, c) * 0, cz(w) + z))
    sg = 1.0 if surf_normal(C, 0.0, 0.0).z > 0 else -1.0

    def au(x, y):                            # front-face angle for height y
        return bisect(lambda u: C(u, x).y - y, -1.45 * k, 1.45 * k, 30)
    lampxy = [(-0.082, 1.012), (0.082, 1.012), (0.096, 0.985), (0.062, 0.940), (-0.062, 0.940), (-0.096, 0.985)]
    lamp = round_poly([(au(x, y), x) for x, y in lampxy], 0.012, 4)
    brow = [(au(x, 1.022), x) for x in linspace(-0.105, 0.105, 15)]
    L = math.tau * k
    skin = trim_patch(C, [(-L / 2, -0.215), (L / 2, -0.215), (L / 2, 0.215), (-L / 2, 0.215)], [lamp], step=(0.026, 0.024),
                      mat=B, sign=sg, edge_step=0.016, flange=lambda i: (0.008, B) if i == 0 else None,
                      mat_fn=lambda u, x: "abs" if abs(u / k) > 1.95 else None,
                      lines=[[(s * 1.95 * k, -0.215), (s * 1.95 * k, 0.215)] for s in (1, -1)])
    h = Geo()
    h.add(skin)
    h.add(vp.lamp_pod(C, lamp, 0.052, sg, "lens", [(au(0, 0.978), 0.0, 0.034, "lamp-head")], "reflector", "abs", 0.001,
                      step=0.03))
    h.add(tube([C(u, x) + surf_normal(C, u, x, sg) * 0.001 for u, x in brow], 0.0035, 6, "piano-black"))
    # LED strips beside the main bowl
    for s in (1, -1):
        p = [C(au(x, 0.985 - 0.012 * t), x) - surf_normal(C, au(x, 0.985), x, sg) * 0.014
             for t, x in zip(linspace(0, 1, 5), linspace(s * 0.047, s * 0.082, 5))]
        h.add(tube(p, 0.0030, 6, "lamp-drl"))
    # instrument
    binn = extrude(rrect(0, 0, 0.140, 0.092, 0.030, 5), 0.016, (), "abs", 0.005)
    binn.add(vp.dial(0.036, 100, 5).move(z=0.0085))
    for i, m in enumerate(("lens-amber", "acrylic-lightbar-blue")):
        for s in (1, -1):
            binn.add(ellipsoid(0.004, 0.004, 0.0025, 8, 5, m).move(s * 0.052, 0.014 - 0.028 * i, 0.0085))
    n = V((0, 0.80, -0.60))
    h.add(binn.xf(look((0, 1.046, 0.352), n, (0, 0.6, 0.8))))
    # bar ends, grips, levers, switches
    for s in (1, -1):
        a, b = V((s * 0.200, 0.991, 0.344)), V((s * 0.3455, 0.985, 0.300))
        d = (b - a).normalized()
        h.add(bar(a - d * 0.02, b, 0.011, 10, "chassis"))
        h.add(rbox(0.050, 0.042, 0.040, 0.010, 2, "abs").xf(look(a + d * 0.012, d)))
        h.add(vp.grip(a + d * 0.032, b, 0.0165, 9))
        h.add(vp.lever(a + d * 0.006 + V((0, -0.004, 0.030)), a + d * 0.142 + V((0, -0.012, 0.060)), (0, 0, 0.016)))
        h.add(rbox(0.010, 0.008, 0.012, 0.002, 1, "dial-red" if s < 0 else "abs-grey").move(*(a + d * 0.014 + V((0, 0.020, -0.012)))))
        h.add(tube([a + V((0, -0.01, 0.03)), (s * 0.13, 0.945, 0.41), (s * 0.06, 0.88, 0.42), (s * 0.03, 0.80, 0.415)], 0.0036, 6,
                   "cable", smooth_n=12))
    h.add(lathe([(0.046, 0.86), (0.052, 0.885), (0.060, 0.925)], 20, "abs", "y").move(0, 0, 0.392))
    rig.add("Fork_Assembly", h)
    # mirrors
    for name, s in (("Mirror_L", 1), ("Mirror_R", -1)):
        root = V((s * 0.165, 1.012, 0.352))
        rig.node(name, "Steer_Front", root)
        head = V((s * 0.310, 1.106, 0.345))
        g = tube(fillet_path([root, (s * 0.185, 1.055, 0.350), (s * 0.245, 1.085, 0.352), head + V((-s * 0.02, -0.01, 0.014))], 0.03),
                 0.0052, 8, "chrome")
        g.add(vp.gaiter(root, root + V((s * 0.006, 0.026, 0)), 0.012, 0.0085, 2, segs=12))
        g.add(vp.mirror_head(0.122, 0.082, 0.030, 2.7).rot("y", s * 0.10).rot("z", -s * 0.10).rot("x", -0.05).move(*head))
        lift = SPEC.height - g.bounds()[1].y
        rig.add(name, g.scale(1, 1, 1) if abs(lift) > 0.02 else g.move(y=lift))


def build_stands(rig: Rig, opts: BuildOptions):
    lean_on = opts.kickstand and not opts.center_stand
    wheels = ("Wheel_Front", "Wheel_Rear")
    M = vp.lean_matrix(rig, wheels, LEAN)
    vp.side_stand(rig, "Lean_Pivot", (0.145, 0.195, -0.035), (0.265, -0.060), M, lean_on)
    rig.nodes["Lean_Pivot"].geo = Geo()
    if lean_on:
        rig.pose_matrix("Lean_Pivot", M)
    # twin-leg centre stand; deployed it lifts the rear tyre 12 mm
    pv = V((0, 0.170, -0.160))
    lift = math.asin(0.012 / SPEC.wheelbase)
    tip = Matrix.Translation((0, 0, SPEC.axle_f)) @ Matrix.Rotation(lift, 4, "X") @ Matrix.Translation((0, 0, -SPEC.axle_f))
    g = Geo()
    inv = tip.inverted()
    for s in (1, -1):
        foot = inv @ V((s * 0.175, 0.006, -0.180))
        g.add(tube([(s * 0.070, pv.y, pv.z), (s * 0.110, 0.110, -0.165), foot], 0.0095, 10, "chassis", smooth_n=8))
        g.add(rbox(0.030, 0.012, 0.044, 0.004, 1, "chassis").move(s * 0.175, 0.006, -0.180).xf(inv))
    g.add(bar((-0.092, 0.115, -0.164), (0.092, 0.115, -0.164), 0.008, 8, "chassis"))
    rig.node("Center_Stand", "Lean_Pivot", pv)
    rig.add("Center_Stand", g)
    if opts.center_stand:
        rig.pose_matrix("Lean_Pivot", tip)
    else:
        rig.pose("Center_Stand", "x", math.radians(82))


def make_rig(opts: BuildOptions) -> Rig:
    rig = Rig(KEY, opts.detail)
    rig.node("Lean_Pivot")
    for n in ("Chassis_Underbody", "Body_Shell", "Bumpers_Trim", "Interior_Cabin", "Seats_Front"):
        rig.node(n, "Lean_Pivot")
    fonts = font_dir()
    build_apron(rig, PAINT)
    build_floor(rig, PAINT)
    build_rear(rig, PAINT)
    build_seat(rig)
    build_tail(rig, fonts)
    build_power_unit(rig)
    build_front(rig, PAINT)
    ay, az = SPEC.wheel_r, SPEC.axle_r
    rig.node("Wheel_Rear", "Lean_Pivot", (0, ay, az))
    rig.add("Wheel_Rear", vp.wheel(SPEC.wheel_r, SPEC.tire_w, SPEC.rim_r, "steel-dish", -1, 40, 0.012, 4).move(0, ay, az))
    build_stands(rig, opts)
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
