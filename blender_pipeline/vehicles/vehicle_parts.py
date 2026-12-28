"""Shared sub-assemblies: wheels, brakes, suspension, lamps, seats, controls, plates.

All builders return `Geo` in the spec frame (+Y up, +Z forward, +X left), built
around a documented local origin. Wheels roll about +X; `side=+1` puts the
visible outer face on +X (left wheels), `side=-1` mirrors it.
"""
from __future__ import annotations

import math
from typing import List, Optional, Sequence, Tuple

from mathutils import Matrix, Vector

from .vehicle_geometry import (
    Geo, P2, TAU, V, align, bar, bolts, circle, clamp, curve, ellipsoid, extrude, fill, fillet_path, grid,
    helix, hexbolt, lathe, lerp, linspace, look, loop_on, merge, offset_poly, pi, plin, rbox, rect, resample, rolling_segs,
    round_poly, rrect, smooth, spline_pts, surf_frame, surf_normal, sweep, StationLoft, ccw, text_geo, thicken, trim_patch, tube,
)


# ==========================================================================
# Wheels
# ==========================================================================
def tire(R: float, w: float, rb: float, segs=40, round_crown=0.0) -> Geo:
    """19-point section with both sidewalls; tread UV v = 0 at the crown."""
    hw, s = w / 2, R - rb
    side = [(rb - 0.004, 0.72), (rb + 0.008, 0.79), (rb + s * 0.28, 0.94), (rb + s * 0.56, 1.00),
            (rb + s * 0.80, 0.94), (rb + s * 0.93, 0.84)]
    if round_crown:                    # two-wheeler: tread follows an arc
        side = side[:4] + [(rb + s * 0.70, 0.97), (R - round_crown, 0.80)]
        tread = [(R - round_crown * 0.62, 0.66), (R - round_crown * 0.30, 0.46)]
        groove = (R - round_crown * 0.06 - 0.006, 0.20)
    else:
        tread = [(R - 0.006, 0.74), (R - 0.001, 0.52)]
        groove = (R - 0.007, 0.26)
    dg = 0.030                         # half-width of the groove trough (fraction)
    half = side + tread
    edge = lambda f: R - round_crown * f * f if round_crown else R - 0.0006
    prof = [(r, -f * hw) for r, f in half]
    prof += [(edge(groove[1] + 2 * dg), -(groove[1] + 2 * dg) * hw), (groove[0], -(groove[1] + dg) * hw),
             (groove[0], -(groove[1] - dg) * hw), (edge(groove[1] - 2 * dg), -(groove[1] - 2 * dg) * hw), (R, 0.0)]
    full = prof + [(r, -x) for r, x in reversed(prof[:-1])]
    k = len(side) - 1
    n = len(full) - 1
    mats = ["sidewall" if i < k or i >= n - k else "tread" for i in range(n)]
    g = lathe(full, rolling_segs(segs), "tread", "x", crease=32, mats=mats)
    # sidewall shoulder ribs
    for sx in (-1, 1):
        for f, rr in ((0.40, 0.0016), (0.70, 0.0014)):
            r0 = rb + s * f
            x0 = sx * hw * (0.975 if f < 0.5 else 0.975)
            prof2 = [(r0 - 0.004, x0), (r0, x0 + sx * rr), (r0 + 0.004, x0)]
            g.add(lathe(prof2 if sx < 0 else prof2[::-1], segs, "sidewall", "x", crease=80))
    total = 0.0
    acc = [0.0]
    for a, b in zip(full, full[1:]):
        total += math.dist(a, b)
        acc.append(total)
    g.uv = [tuple((u, v - total / 2) for u, v in uv) for uv in g.uv]
    # put one tread vertex exactly under the axle so the contact point is R
    return g.rot("x", 0.0 if segs % 4 == 0 else pi / segs)


def _barrel(rb, hw, segs, mat, lip=0.010, drop=0.020, inner_mat=None) -> Geo:
    """Rim well: rolled flanges plus drop centre, visible from both sides."""
    e = hw * 0.80
    outer = [(rb + lip, -e), (rb + lip * 0.4, -e + 0.004), (rb - 0.003, -e + 0.010), (rb - 0.004, -e * 0.45),
             (rb - drop, -e * 0.22), (rb - drop, e * 0.30), (rb - 0.004, e * 0.55), (rb - 0.003, e - 0.010),
             (rb + lip * 0.4, e - 0.004), (rb + lip, e)]
    t = 0.0035
    under = [(r - t, x) for r, x in outer]
    g = lathe(under[::-1], segs, inner_mat or mat, "x", crease=50)       # faces the axle
    # rolled bead lips closing both edges
    for sx in (-1, 1):
        g.add(tube([V((sx * e, (rb + lip - t / 2) * math.cos(a), (rb + lip - t / 2) * math.sin(a)))
                    for a in linspace(0, TAU, segs + 1)[:-1]], 0.0042, 6, mat, closed=True))
    return g


def _polar_face(prof, r0, r1, segs, holes, mat, flange_mat, depth, rm, step_r) -> Geo:
    """Disc face x = prof(r) over (angle*rm, r) with cut-outs."""
    def S(u, r):
        a = u / rm
        return V((prof(r), r * math.cos(a), r * math.sin(a)))
    L = TAU * rm
    outer = [(0, r0), (L, r0), (L, r1), (0, r1)]
    return trim_patch(S, outer, holes, step=(L / segs, step_r), us=linspace(0, L, segs + 1), mat=mat,
                      flange=lambda i: (depth, flange_mat) if i >= 0 else None, sign=-1.0,
                      edge_step=min(L / segs, step_r) * 0.8)


def wheel(R, w, rb, style="steel-dish", side=1, segs=40, round_crown=0.0, lugs=5, hero=True) -> Geo:
    """Tyre + rim + hub, axle on the origin."""
    hw = w / 2
    g = tire(R, w, rb, segs, round_crown)
    rm = rb * 0.6
    if style in ("steel-dish", "commercial-steel"):
        com = style == "commercial-steel"
        mat = "steel-commercial-rim" if com else "steel"
        g.add(_barrel(rb, hw, segs, mat, 0.012 if com else 0.009, 0.018))
        rh = rb * (0.47 if com else 0.34)
        x_edge = hw * (0.30 if com else 0.42)
        dome = hw * (0.66 if com else 0.60)
        r1 = rb - 0.007
        prof = curve([0.0, rh * 0.8, rh * 1.12, lerp(rh, r1, 0.45), lerp(rh, r1, 0.80), r1],
                     [dome * 0.94, dome * 0.94, dome, dome * 0.72, x_edge * 1.05, x_edge])
        n = 6 if com else 8
        holes = []
        rc = lerp(rh, r1, 0.62)
        for i in range(n):
            a = TAU * (i + 0.5) / n * rm
            k = rm / rc
            if com:                    # D-shaped vents, flat side toward the hub
                hh, ww = (r1 - rh) * 0.40, rc * TAU / n * 0.50
                d = [(-ww / 2, -hh * 0.45), (ww / 2, -hh * 0.45), (ww * 0.42, hh * 0.25), (0, hh * 0.62),
                     (-ww * 0.42, hh * 0.25)]
                holes.append([(a + x * k, rc + y) for x, y in round_poly(d, hh * 0.22, 3)])
            else:
                holes.append(circle(a, rc, rc * TAU / n * 0.27 * k, 14, ry=(r1 - rh) * 0.20))
        g.add(_polar_face(prof, 0.0015, r1, 48 if hero else 24, holes, mat, mat, 0.0045, rm, (r1 - rh) * 0.16))
        # back of the disc, so vents read as holes in sheet metal
        back = _polar_face(lambda r: prof(r) - 0.0045, 0.0015, r1, 32, holes, mat, mat, 0.0005, rm, (r1 - rh) * 0.3)
        g.add(back.flip())
        rl = rh * 0.80
        x0 = prof(rl)
        cap_r = rh * (0.46 if com else 0.50)
        cap = [(cap_r * 1.05, x0 - 0.004), (cap_r, x0 + 0.010), (cap_r * 0.94, x0 + (0.034 if com else 0.016)),
               (cap_r * 0.72, x0 + (0.044 if com else 0.021)), (0.0, x0 + (0.046 if com else 0.022))]
        g.add(lathe(cap, 24, "chassis" if com else "chrome", "x", crease=32))
        nl = 6 if com else lugs
        for i in range(nl):
            a = TAU * i / nl + 0.2
            p = (x0, rl * math.cos(a), rl * math.sin(a))
            if com:                    # conical nuts over studs
                nut = merge(lathe([(0.0165, 0.0), (0.0165, 0.004), (0.0125, 0.010)], 12, "bolt", "z", crease=30),
                            lathe([(0.0125, 0.010), (0.0122, 0.022), (0.0095, 0.026), (0.0, 0.026)], 6, "bolt", "z",
                                  crease=25),
                            lathe([(0.0058, 0.024), (0.0056, 0.034), (0.0, 0.035)], 10, "bolt", "z"))
                g.add(nut.xf(look(p, (1, 0, 0))))
            else:
                g.add(hexbolt(0.0085, 0.010).xf(look(p, (1, 0, 0))))
    elif style == "alloy-5-twin":
        g.add(_barrel(rb, hw, segs, "alloy-dark", 0.010, 0.016))
        g.add(lathe([(rb + 0.0095, hw * 0.80 - 0.002), (rb + 0.004, hw * 0.80 + 0.002), (rb - 0.012, hw * 0.74)][::1],
                    segs, "machined", "x", crease=60))
        rh, r1 = rb * 0.30, rb - 0.006
        prof = curve([0, rh * 0.8, rh * 1.3, lerp(rh, r1, 0.6), r1],
                     [hw * 0.36, hw * 0.36, hw * 0.42, hw * 0.60, hw * 0.74])
        holes = []
        for i in range(5):
            c = TAU * i / 5 + 0.125          # keeps the domain seam inside a spoke

            def pol(pts):
                return [((c + a) * rm, r) for a, r in pts]
            hub = rh * 1.30
            # slim window between the twin spokes
            t1 = 0.040
            holes.append(pol(round_poly([(-0.060, hub * 1.42), (0.060, hub * 1.42), (t1 + 0.045, r1 - 0.012),
                                         (-t1 - 0.045, r1 - 0.012)], [0.03, 0.03, 0.02, 0.02], 3)))
            # main opening between spoke pairs, centred half a pitch away
            h = TAU / 10
            big = [(h - 0.20, hub * 1.10), (h + 0.20, hub * 1.10), (h + 0.425, r1 - 0.010), (h - 0.425, r1 - 0.010)]
            holes.append(pol(round_poly(big, 0.02, 3)))
        g.add(_polar_face(prof, 0.0015, r1, 60, holes, "machined", "alloy-dark", 0.026, rm, (r1 - rh) * 0.16))
        x0 = prof(0)
        g.add(lathe([(rh * 0.62, x0 - 0.002), (rh * 0.60, x0 + 0.004), (rh * 0.50, x0 + 0.006), (0.0, x0 + 0.007)],
                    24, "aluminum-anodized", "x", crease=40))
        for i in range(4):
            a = TAU * i / 4 + pi / 4
            r = rh * 0.92
            p = (prof(r) - 0.002, r * math.cos(a), r * math.sin(a))
            g.add(lathe([(0.0125, 0.0), (0.0125, 0.0015), (0.0105, 0.0016)], 14, "alloy-dark", "z").xf(look(p, (1, 0, 0))))
            g.add(hexbolt(0.0088, 0.007, "chrome").xf(look(p, (1, 0, 0))))
    elif style == "spoke-wire":
        g.add(_barrel(rb, hw, segs, "chrome", 0.008, 0.012))
        hub_r, hub_w = 0.060, hw * 1.55
        # finned hub drum
        pr = [(0.020, -hub_w * 0.62), (0.030, -hub_w * 0.55), (0.034, -hub_w * 0.5)]
        x = -hub_w * 0.46
        for _ in range(6):
            pr += [(hub_r * 0.86, x), (hub_r, x + 0.002), (hub_r, x + 0.0045), (hub_r * 0.86, x + 0.0065)]
            x += hub_w * 0.145
        pr += [(0.034, hub_w * 0.48), (0.030, hub_w * 0.55), (0.020, hub_w * 0.62)]
        g.add(lathe(pr, 28, "cast", "x", crease=30))
        fr = hub_r * 0.98
        for sx in (-1, 1):
            xf = sx * hub_w * 0.50
            ring = [(fr * 0.6, -0.0025), (fr, -0.0022), (fr, 0.0022), (fr * 0.6, 0.0025)]
            g.add(lathe(ring, 28, "cast", "x", crease=30).move(xf))
            for i in range(18):
                base = TAU * i / 18 + (0.0 if sx > 0 else TAU / 36)
                lean = 0.62 if i % 2 else -0.62       # tangential cross lacing
                a = V((xf + sx * (0.003 if i % 2 else -0.001), fr * 0.93 * math.cos(base), fr * 0.93 * math.sin(base)))
                b = V((sx * 0.004, (rb - 0.013) * math.cos(base + lean), (rb - 0.013) * math.sin(base + lean)))
                g.add(bar(a, b, 0.0014, 5, "chrome", cap=False))
                d = (b - a).normalized()
                g.add(bar(b - d * 0.016, b + d * 0.002, 0.0026, 6, "brass"))
        for sx in (-1, 1):
            g.add(hexbolt(0.011, 0.012).xf(look((sx * hub_w * 0.62, 0, 0), (sx, 0, 0))))
    # valve stem
    if style != "spoke-wire" and hero:
        a = 0.35
        vr = rb - 0.012
        p = V((hw * 0.60, vr * math.cos(a), vr * math.sin(a)))
        g.add(bar(p, p + V((0.028, -0.012 * math.cos(a), -0.012 * math.sin(a))), 0.004, 8, "rubber"))
    return g if side > 0 else g.mirror_x()


def brake_drum(r, w, side=1, arm=True) -> Geo:
    """Non-rotating backing plate, on the inner side of the wheel (local -X)."""
    pr = [(0.018, -w * 0.55), (r * 0.55, -w * 0.55), (r * 0.80, -w * 0.42), (r * 0.97, -w * 0.38), (r, -w * 0.20),
          (r, w * 0.0)]
    g = lathe(pr, 32, "cast", "x", crease=32)
    if arm:
        g.add(bar((-w * 0.70, 0.0, -r * 0.55), (-w * 0.70, 0.085, -r * 0.75), 0.006, 6, "chassis"))
        g.add(bar((-w * 0.45, 0.0, -r * 0.55), (-w * 0.76, 0.0, -r * 0.55), 0.008, 8, "bolt"))
    return g if side > 0 else g.mirror_x()


def brake_rotor(r, thick, hat_r, hat_d, side=1, vented=True) -> Geo:
    """Rotating disc centred on x=0 with its hat extending outward."""
    t = thick / 2
    g = lathe([(hat_r, -t), (r, -t), (r, -t * 0.25)] if vented else [(hat_r, -t), (r, -t), (r, t)], 48, "disc", "x",
              crease=25, mats=["disc", "rust-iron"])
    if vented:
        g.add(lathe([(r, -t * 0.25), (r * 0.985, -t * 0.25), (r * 0.985, t * 0.25), (r, t * 0.25), (r, t), (hat_r, t)],
                    48, "disc", "x", crease=25, mats=["rust-iron", "gap", "rust-iron", "rust-iron", "disc"]))
    else:
        g.add(lathe([(r, t), (hat_r, t)], 48, "disc", "x"))
    g.add(lathe([(hat_r, t), (hat_r * 0.97, t + hat_d), (0.0, t + hat_d)], 32, "rust-iron", "x", crease=30))
    return g if side > 0 else g.mirror_x()


def brake_caliper(r, thick, clock=math.radians(35), side=1) -> Geo:
    """Floating caliper at `clock` behind top dead centre."""
    arc = [(rad * math.cos(a), rad * math.sin(a)) for rad, seq in
           ((r + 0.016, linspace(-0.36, 0.36, 9)), (r - 0.052, linspace(0.34, -0.34, 7))) for a in seq]
    w = thick + 0.052
    g = extrude(arc, w, mat="cast", bevel=0.006)
    # local polygon x = radial (up), y = circumferential; extrusion along z -> axle
    g.xf(Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))))
    for s in (-1, 1):
        c = V((-(w / 2 + 0.006), (r - 0.020) * math.cos(0.16 * s), (r - 0.020) * math.sin(0.16 * s)))
        g.add(lathe([(0.021, 0), (0.021, 0.010), (0.017, 0.013), (0, 0.013)], 16, "cast", "z")
              .xf(look(c + V((0.004, 0, 0)), (-1, 0, 0))))
    g.add(bar((-(w / 2 + 0.004), r + 0.004, -0.030), (-(w / 2 + 0.018), r + 0.012, -0.034), 0.0035, 8, "brass"))
    hose = [(-(w / 2), r - 0.01, 0.0), (-(w / 2 + 0.05), r + 0.01, -0.02), (-(w / 2 + 0.11), r + 0.06, -0.03),
            (-(w / 2 + 0.16), r + 0.10, 0.0)]
    g.add(tube(hose, 0.005, 8, "cable", smooth_n=12))
    g.rot("x", -clock)                 # behind TDC = toward -Z
    return g if side > 0 else g.mirror_x()


# ==========================================================================
# Suspension
# ==========================================================================
def coilover(a, b, coil_r=0.024, wire=0.0048, turns=8, body_r=None, prog=0.0, sleeve=0.45, mat="spring") -> Geo:
    """Shock absorber from lower eye `a` to upper eye `b`."""
    a, b = V(a), V(b)
    L = (b - a).length
    br = body_r or coil_r * 0.55
    g = Geo()
    for y in (0.0, L):                  # eyelets
        g.add(lathe([(0.008, -0.013), (0.014, -0.013), (0.014, 0.013), (0.008, 0.013)], 16, "chassis", "x", crease=30)
              .move(y=y))
    g.add(lathe([(br, 0.012), (br, L * sleeve), (br * 0.7, L * sleeve + 0.004)], 18, "chassis", "y", crease=30))
    g.add(lathe([(br * 0.45, L * sleeve), (br * 0.45, L * 0.93)], 14, "chrome", "y"))
    g.add(lathe([(coil_r * 1.12, L * 0.90), (coil_r * 1.16, L * 0.915), (coil_r * 0.9, L * 0.95), (0.008, L - 0.010)],
                20, "chassis", "y", crease=30))
    g.add(lathe([(br, L * 0.10), (coil_r * 1.16, L * 0.12), (coil_r * 1.16, L * 0.145), (br, L * 0.15)], 12, "chrome",
                "y", crease=20))
    g.add(helix(coil_r, wire, L * 0.76, turns, mat, prog=prog).move(y=L * 0.143))
    return g.xf(align(a, b))


def gaiter(a, b, r0, r1, rings=5, mat="rubber", segs=20) -> Geo:
    """Pleated rubber boot from a (radius r0) to b (radius r1)."""
    a, b = V(a), V(b)
    L = (b - a).length
    pr = []
    for i in range(rings):
        y0, y1 = L * i / rings, L * (i + 1) / rings
        r = lerp(r0, r1, (i + 0.5) / rings)
        pr += [(r * 0.82, y0 + 1e-4), (r, lerp(y0, y1, 0.35)), (r, lerp(y0, y1, 0.65))]
    pr.append((r1 * 0.82, L))
    return lathe(pr, segs, mat, "y", crease=60).xf(align(a, b))


def leaf_spring(span, arch, leaves=5, width=0.060, thick=0.008, mat="chassis") -> Geo:
    """Leaf pack along Z, centre bottom at the origin, main leaf on top."""
    g = Geo()
    for i in range(leaves):
        half = span / 2 * (1 - 0.155 * i)
        zs = linspace(-half, half, 15)
        y0 = -i * (thick + 0.0012)
        pts = [V((0, y0 + arch * (z / (span / 2)) ** 2, z)) for z in zs]
        # section axes are (up, x)
        g.add(sweep(pts, rect(-thick / 2, -width / 2, thick / 2, width / 2), mat, up=(0, 1, 0), crease=30))
    for s in (-1, 1):
        g.add(lathe([(0.016, -width / 2), (0.016, width / 2)], 14, mat, "x").move(0, arch + 0.010, s * span / 2))
        g.add(bar((-width / 2 - 0.012, arch + 0.010, s * span / 2), (width / 2 + 0.012, arch + 0.010, s * span / 2),
                  0.009, 8, "bolt"))
        for dx in (-1, 1):              # U-bolts around the axle seat
            g.add(bar((dx * (width / 2 + 0.006), -leaves * thick - 0.09, s * 0.055),
                      (dx * (width / 2 + 0.006), thick + 0.014, s * 0.055), 0.006, 6, "bolt"))
    g.add(rbox(width + 0.03, 0.012, 0.15, 0.003, 1, mat).move(y=thick + 0.004))
    return g


# ==========================================================================
# Lamps
# ==========================================================================
def round_lamp(r, depth=0.06, bezel="chrome", emitter="lamp-head", bucket=None, bulge=0.16, flutes=0, segs=36) -> Geo:
    """Round headlamp facing +Z with the lens rim at z = 0."""
    g = Geo()
    bowl = [(r * 0.95 * math.sin(t * pi / 2) + r * 0.05, -depth * math.cos(t * pi / 2) ** 1.5) for t in
            linspace(0.10, 1.0, 9)]
    g.add(lathe(bowl[::-1], segs, "reflector", "z", crease=60))
    z0 = bowl[0][1]
    g.add(lathe([(r * 0.24, z0 - 0.004), (r * 0.24, z0 + 0.004), (r * 0.12, z0 + 0.010)], 16, "abs", "z"))
    g.add(ellipsoid(r * 0.11, r * 0.11, r * 0.20, 12, 8, emitter).move(z=z0 + r * 0.24))
    g.add(ellipsoid(r * 0.13, r * 0.13, r * 0.08, 12, 5, "reflector", t1=pi / 2).move(z=z0 + r * 0.40))
    # closed lens: outer dome, inner dome, rim
    dome = [(r * math.sin(t), r * bulge * math.cos(t)) for t in linspace(pi / 2, 0, 9)]
    inner = [(p[0] * 0.985, p[1] * 0.93 - 0.003) for p in dome]
    lens = lathe(dome, segs, "lens", "z", crease=80)
    lens.add(lathe(inner, segs, "lens", "z", crease=80).flip())
    lens.add(lathe([inner[0], dome[0]], segs, "lens", "z"))
    g.add(lens.move(z=0.001))
    if flutes:
        for i in range(flutes):
            x = lerp(-r * 0.78, r * 0.78, i / (flutes - 1))
            h = math.sqrt(max(0.0, (r * 0.9) ** 2 - x * x))
            g.add(bar((x, -h, -0.004), (x, h, -0.004), 0.0014, 4, "lens", cap=False))
    g.add(lathe([(r * 1.09, -0.016), (r * 1.10, -0.004), (r * 1.06, 0.006), (r * 1.00, 0.007), (r * 0.975, 0.001)],
                segs, bezel, "z", crease=60))
    if bucket:
        b = [(0.004, -depth * 1.55), (r * 0.42, -depth * 1.50), (r * 0.80, -depth * 1.10), (r * 1.02, -depth * 0.45),
             (r * 1.07, -0.014)]
        g.add(lathe(b, segs, bucket, "z", crease=60))
    return g


def panel_lamp(poly: Sequence[P2], zones, depth=0.035, bulge=0.006, housing="abs", gasket=0.004) -> Geo:
    """Flat-backed cluster facing +Z. zones: [(polygon, lens material, emitter)]."""
    g = Geo()
    poly = [tuple(p) for p in poly]
    n = extrude(offset_poly(poly, -gasket), depth, [offset_poly(poly, 0.0005)], housing, 0.0015)
    g.add(n.move(z=-depth / 2))
    g.add(fill(poly, (), housing, z=-depth + 0.0005))
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    rx, ry = (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2

    def S(x, y):
        return V((x, y, bulge * (1 - 0.6 * ((x - cx) / rx) ** 2 - 0.4 * ((y - cy) / ry) ** 2)))
    for zp, lens, emitter in zones:
        g.add(trim_patch(S, offset_poly(zp, 0.0006), mat=lens, step=(0.02, 0.02), solid=0.003, edge_step=0.012))
        zx, zy = [p[0] for p in zp], [p[1] for p in zp]
        w, h = max(zx) - min(zx), max(zy) - min(zy)
        mx, my = (max(zx) + min(zx)) / 2, (max(zy) + min(zy)) / 2
        r = min(w, h) * 0.40
        bowl = [(r * math.sin(t), -r * 0.7 * math.cos(t)) for t in linspace(pi / 2, 0.16, 6)]
        k = max(1, int(round(max(w, h) / max(1e-6, min(w, h)))))
        for i in range(k):              # a bowl and bulb per roughly square cell
            f = (i + 0.5) / k - 0.5
            px, py = (mx + f * w, my) if w > h else (mx, my + f * h)
            c = lathe(bowl, 16, "reflector", "z", crease=60).add(
                ellipsoid(r * 0.20, r * 0.20, r * 0.30, 8, 6, emitter).move(z=-r * 0.40))
            zf = min(-0.004, -depth + r * 0.72)
            g.add(c.move(px, py, zf))
    return g


def lamp_pod(S, poly, depth, sign=1.0, lens="lens", bowls=(), wall="abs", back="abs", lens_off=0.0012,
             step=0.05, shrink=0.80, thick=0.003) -> Geo:
    """Recessed lamp in a parametric body surface.

    `poly` is the aperture in the surface domain (cut the same hole in the
    skin). bowls: [(u, v, radius, emitter)] reflector bowls inside the tub.
    """
    poly = ccw(poly)
    st = min(step, 0.03)
    ring = resample(poly, st)
    cu, cv = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    g = Geo()
    n = len(ring)
    nrm = surf_normal(S, cu, cv, sign)
    inner = [(cu + (u - cu) * shrink, cv + (v - cv) * shrink) for u, v in ring]
    for (u, v), (iu, iv) in zip(ring, inner):
        g.v.append(S(u, v) - surf_normal(S, u, v, sign) * 0.002)
        g.v.append(S(iu, iv) - nrm * depth)
    for i in range(n):
        j = (i + 1) % n
        q = (2 * i, 2 * j, 2 * j + 1, 2 * i + 1)
        g.face(q if sign > 0 else q[::-1], wall)
    g.shade(35)
    g.add(trim_patch(lambda u, v: S(u, v) - nrm * depth, inner, step=(step, step), mat=back, sign=sign))
    g.add(trim_patch(S, offset_poly(poly, 0.0012), step=(step, step), mat=lens, sign=sign, solid=thick,
                     offset=lens_off, edge_step=st))
    for u, v, r, emitter in bowls:
        bowl = [(r * (0.06 + 0.94 * math.sin(t)), -r * 0.62 * math.cos(t)) for t in linspace(pi / 2, 0.12, 7)]
        b = lathe(bowl[::-1], 24, "reflector", "z", crease=60)
        b.add(lathe([(r * 0.99, 0.0), (r * 1.06, 0.002), (r * 1.07, -0.004)], 24, "chrome", "z", crease=60))
        b.add(ellipsoid(r * 0.20, r * 0.20, r * 0.24, 10, 7, emitter).move(z=-r * 0.34))
        f = surf_frame(S, u, v, sign)
        z = -min(depth * 0.45, max(0.012, depth - r * 0.66))
        g.add(b.xf(f @ Matrix.Translation((0, 0, z))))
    return g


# ==========================================================================
# Seats
# ==========================================================================
def saddle(zs, half_w, top, base, crown=0.014, mat="vinyl", ribs=0, rib_range=None, piping="piping",
           roll=0.036, rib_depth=0.004) -> Geo:
    """Two-wheeler seat along Z. half_w, top, base are functions of z."""
    z0, z1 = zs[0], zs[-1]
    rings = []

    def ring(z, k=1.0, dz=0.0):
        w, t, b = half_w(z) * k, top(z), base(z)
        t = lerp(b, t, 0.35 + 0.65 * k)
        return [(0.0, t + crown * k, z + dz), (w * 0.45, t + crown * 0.80 * k, z + dz), (w * 0.80, t, z + dz),
                (w * 0.965, t - roll * 0.45, z + dz), (w, t - roll, z + dz), (w * 0.955, b, z + dz)]
    s = 1.0 if z1 > z0 else -1.0
    rings.append(ring(z0, 0.10, -s * 0.034))
    rings.append(ring(z0, 0.62, -s * 0.029))
    rings.append(ring(z0, 0.90, -s * 0.014))
    rings += [ring(z) for z in zs]
    rings.append(ring(z1, 0.90, s * 0.014))
    rings.append(ring(z1, 0.62, s * 0.029))
    rings.append(ring(z1, 0.10, s * 0.034))
    S = StationLoft(rings, mirror=True)
    sign = 1.0 if surf_normal(S, S.u1 / 2, 0).y > 0 else -1.0
    vr = S.kv[len(S.kv) // 2 + 2]
    rel, us = None, linspace(0.002, S.u1 - 0.002, max(12, int(S.u1 / 0.035)))
    if ribs:
        a, b = (S.u_at(2, rib_range[0]), S.u_at(2, rib_range[1]))

        def rel(u, v):
            if not a < u < b:
                return 0.0
            f = smooth(vr * 1.02, vr * 0.90, abs(v))
            return -rib_depth * f * (1 - abs(math.sin((u - a) / (b - a) * ribs * pi)) ** 0.5)
        us = sorted([u for u in us if not a < u < b] + linspace(a, b, ribs * 4 + 1))
    g = trim_patch(S, rect(0.002, S.v0, S.u1 - 0.002, S.v1), us=us, vs=linspace(S.v0, S.v1, 21), step=(0.03, 0.03),
                   mat=mat, sign=sign, relief=rel, edge_step=0.03)
    if piping:
        ve = S.kv[len(S.kv) // 2 + 4]
        for sx in (1, -1):
            g.add(tube([S(u, sx * ve) for u in linspace(0.055, S.u1 - 0.055, 36)], 0.0045, 6, piping))
    return g


def pad(w, d, h, r=0.03, crown=0.012, pleats=0, pleat_axis="z", pleat_depth=0.005, mat="vinyl",
        corner=0.05, piping: Optional[str] = "piping", sag=0.0, skirt=0.35, border=0.10, step=None) -> Geo:
    """Upholstered pad: rounded rectangle w (x) by d (z), top crown at y = h.

    Pleats run along `pleat_axis` inside a stitched border.
    """
    hx, hz = w / 2, d / 2
    corner = min(corner, hx * 0.95, hz * 0.95)

    def edge_dist(x, z):
        qx, qz = abs(x) - hx + corner, abs(z) - hz + corner
        return corner - math.hypot(max(qx, 0), max(qz, 0)) - min(max(qx, qz), 0.0)

    bx, bz = hx - border * min(w, d) - 0.012, hz - border * min(w, d) - 0.012

    def S(x, z):
        e = clamp(edge_dist(x, z) / r, 0.0, 1.0)
        y = h - r + r * math.sqrt(max(0.0, 1 - (1 - e) ** 2))
        y += crown * (1 - (x / hx) ** 2) * (1 - (z / hz) ** 2) - sag * math.exp(-(x / (hx * 0.6)) ** 2)
        if pleats and abs(x) < bx and abs(z) < bz:
            t = (x + bx) / (2 * bx) if pleat_axis == "z" else (z + bz) / (2 * bz)
            fade = min(1.0, (bz - abs(z)) / 0.012) if pleat_axis == "z" else min(1.0, (bx - abs(x)) / 0.012)
            y -= pleat_depth * (1 - abs(math.sin(t * pleats * pi)) ** 0.55) * fade
        return V((x, y, z))

    outline = rrect(0, 0, w, d, corner, 6)
    st = step or min(0.05, w / 8, d / 8)
    lines = [offset_poly(outline, r * f) + [offset_poly(outline, r * f)[0]] for f in (0.12, 0.45, 1.0) if r * f < corner]
    us, vs = linspace(-hx, hx, max(3, int(w / st) + 1)), linspace(-hz, hz, max(3, int(d / st) + 1))
    if pleats:
        n = pleats * 4
        seq = [lerp(-1, 1, i / n) for i in range(n + 1)]
        if pleat_axis == "z":
            us = sorted(set([-hx, hx] + [s * bx for s in seq]))
        else:
            vs = sorted(set([-hz, hz] + [s * bz for s in seq]))
    g = trim_patch(S, outline, lines=lines, step=(st, st), us=us, vs=vs, mat=mat, sign=-1.0, edge_step=st * 0.8)
    y0 = h - r
    base = h * skirt * 0.0
    n = len(outline)
    o = len(g.v)
    tuck = offset_poly(outline, 0.010)
    for (x, z), (tx, tz) in zip(outline, tuck):
        g.v.extend((V((x, y0, z)), V((x, base + 0.006, z)), V((tx, base, tz))))
    for i in range(n):
        j = (i + 1) % n
        for k in range(2):
            a, b = o + 3 * i + k, o + 3 * j + k
            g.face((a, b, b + 1, a + 1), mat, [(i * 0.03, k * h), (i * 0.03 + 0.03, k * h),
                                               (i * 0.03 + 0.03, (k + 1) * h), (i * 0.03, (k + 1) * h)])
    g.face([o + 3 * i + 2 for i in range(n)], "abs")
    g.shade(45)
    if piping:
        g.add(tube([V((x, y0 + 0.002, z)) for x, z in offset_poly(outline, -0.0015)], 0.0050, 6, piping, closed=True))
    return g


def bucket_seat(w=0.50, mat="fabric-seat-grey", side_mat="vinyl", height=0.0) -> Geo:
    """Car front seat facing +Z; origin = floor point below the cushion centre."""
    g = Geo()
    y0 = 0.17 + height
    base = pad(w, 0.50, 0.13, 0.045, 0.010, 0, "z", 0.004, mat, 0.08, None, step=0.045)
    for v in base.v:                    # thigh bolsters and nose-up tilt
        if v.y > 0.05:
            v.y += 0.030 * smooth(0.16, 0.24, abs(v.x)) * smooth(0.24, 0.10, v.z)
        v.y += 0.10 * (v.z + 0.25) * 0.5
    base.n = [None] * len(base.n)
    g.add(base.shade(45).move(0, y0, 0))
    back = pad(w * 0.94, 0.62, 0.11, 0.045, 0.008, 0, "z", 0.004, mat, 0.10, None, step=0.045)
    for v in back.v:                    # z of the pad becomes height
        t = (v.z + 0.31) / 0.62
        if v.y > 0.05:
            v.y += 0.040 * smooth(0.15, 0.23, abs(v.x)) * smooth(1.0, 0.75, t) + 0.018 * math.sin(t * pi)
        v.x *= lerp(1.0, 0.80, smooth(0.55, 1.0, t))
    back.n = [None] * len(back.n)
    back.shade(45)
    # pad +Y (thickness) -> +Z forward, pad +Z -> up
    back.xf(Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))))
    g.add(back.move(0, 0.31, 0).rot("x", -math.radians(18)).move(0, y0 + 0.07, -0.27))
    head = pad(0.25, 0.17, 0.085, 0.035, 0.006, 0, "z", 0, mat, 0.06, None, step=0.04)
    head.xf(Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))))
    g.add(head.move(0, 0.75, 0.02).rot("x", -math.radians(18)).move(0, y0 + 0.07, -0.27))
    for sx in (-0.05, 0.05):
        g.add(bar((sx, 0.60, 0.05), (sx, 0.70, 0.055), 0.006, 8, "chrome").rot("x", -math.radians(18))
              .move(0, y0 + 0.07, -0.27))
    g.add(rbox(w * 0.9, 0.05, 0.44, 0.012, 1, "abs").move(0, y0 - 0.02, -0.01))
    for sx in (-1, 1):                  # runners
        g.add(rbox(0.035, 0.10 + height, 0.46, 0.006, 1, "chassis").move(sx * w * 0.36, (0.10 + height) / 2 + 0.03, -0.01))
    g.add(rbox(0.045, 0.09, 0.30, 0.018, 2, "abs").move(w * 0.50, y0 + 0.03, -0.10))
    return g


# ==========================================================================
# Controls
# ==========================================================================
def steering_wheel(radius=0.185, rim=0.0155) -> Geo:
    """Three-spoke wheel facing +Z (toward the driver), hub at the origin."""
    path = [V((radius * math.cos(a), radius * math.sin(a), 0)) for a in linspace(0, TAU, 49)[:-1]]
    g = tube(path, rim, 12, "vinyl", closed=True)
    pr = [(0.004, 0.030), (0.045, 0.028), (0.066, 0.018), (0.072, 0.0), (0.066, -0.018), (0.030, -0.035)]
    g.add(lathe(pr[::-1], 28, "abs", "z", crease=60).scale(1.10, 0.92, 1))
    for ang, wid, m in ((pi, 0.046, "abs"), (0.0, 0.046, "abs"), (-pi / 2, 0.040, "aluminum-anodized")):
        pts = []
        for i in range(6):
            t = i / 5
            r = lerp(0.050, radius - 0.004, t)
            pts.append(V((r * math.cos(ang), r * math.sin(ang), lerp(0.012, 0.0, t))))
        sec = round_poly(rect(-0.005, -wid / 2, 0.005, wid / 2), 0.004, 2)
        g.add(sweep(pts, sec, m, up=(0, 0, 1), scale=lambda t: 1.0 - 0.18 * math.sin(t * pi)))
    g.add(lathe([(0.026, -0.16), (0.026, -0.03)], 16, "abs", "z"))
    for sx in (-1, 1):                  # column stalks
        g.add(tube([(0, 0, -0.055), (sx * 0.08, 0.006, -0.05), (sx * 0.155, 0.018, -0.035)], 0.0065, 8, "abs", smooth_n=6))
        g.add(rbox(0.045, 0.017, 0.012, 0.005, 1, "abs").move(sx * 0.150, 0.017, -0.036))
    return g


def dial(r, vmax=140, majors=7, value=0.0, red_from=0.82) -> Geo:
    """Analogue gauge facing +Z: face, bezel, ticks, needle, clear cover."""
    g = lathe([(r, 0.0), (0.0, 0.0)], 32, "dial-face", "z")
    g.add(lathe([(r * 1.10, -0.012), (r * 1.10, 0.006), (r * 1.03, 0.009), (r * 0.99, 0.002)], 32, "chrome", "z",
                crease=40))
    a0, a1 = math.radians(225), math.radians(-45)
    n = majors * 5
    for i in range(n + 1):
        a = lerp(a0, a1, i / n)
        maj = i % 5 == 0
        L, w = (0.17, 0.030) if maj else (0.09, 0.016)
        m = "dial-red" if i / n >= red_from else "dial-mark"
        t = fill(rect(r * (0.90 - L), -r * w / 2, r * 0.90, r * w / 2), (), m).rot("z", a).move(z=0.0006)
        g.add(t)
    a = lerp(a0, a1, clamp(value / vmax, 0, 1))
    g.add(extrude([(-r * 0.16, -r * 0.028), (r * 0.74, -r * 0.008), (r * 0.74, r * 0.008), (-r * 0.16, r * 0.028)],
                  0.0014, mat="dial-red").rot("z", a).move(z=0.0035))
    g.add(lathe([(r * 0.09, 0.0), (r * 0.09, 0.0045), (r * 0.06, 0.006), (0, 0.006)], 14, "abs", "z", crease=30))
    g.add(rbox(r * 0.46, r * 0.15, 0.0014, 0.0004, 1, "dial-mark").move(0, -r * 0.42, 0.0006))
    lens = [(r, 0.0045), (r * 0.7, 0.0065), (0.0, 0.0075)]
    g.add(lathe(lens, 24, "lens", "z", crease=80))
    g.add(lathe([(a_, b_ - 0.0012) for a_, b_ in lens], 24, "lens", "z", crease=80).flip())
    return g


def grip(a, b, r=0.016, rings=9, mat="rubber") -> Geo:
    """Ribbed handlebar grip with an end flange at b."""
    a, b = V(a), V(b)
    L = (b - a).length
    pr = [(r * 0.8, 0.0), (r * 1.35, 0.001), (r * 1.35, 0.005), (r, 0.007)]
    for i in range(rings):
        y = lerp(0.012, L - 0.012, i / rings)
        dy = (L - 0.024) / rings
        pr += [(r, y), (r * 1.08, y + dy * 0.25), (r * 1.08, y + dy * 0.65), (r, y + dy * 0.9)]
    pr += [(r, L - 0.007), (r * 1.15, L - 0.005), (r * 1.10, L), (0.0, L + 0.001)]
    return lathe(pr, 16, mat, "y", crease=40).xf(align(a, b))


def lever(pivot, tip, bow=(0, 0, 0.02), r=0.0050, mat="aluminum-anodized") -> Geo:
    """Ball-ended control lever."""
    p, t = V(pivot), V(tip)
    m = (p + t) / 2 + V(bow)
    path = spline_pts([p, m, t], 10)
    g = sweep(path, circle(0, 0, r, 8, ry=r * 1.5), mat, up=(0, 1, 0), crease=70)
    g.add(ellipsoid(r * 1.9, r * 1.9, r * 1.9, 10, 8, mat).move(*t))
    g.add(rbox(0.026, 0.022, 0.030, 0.006, 2, "abs").move(*p))
    return g


def superdome(w, h, depth, n=2.6, segs=28, rings=8, mat="abs", power=0.55) -> Geo:
    """Pillow shell: superellipse rim (w x h) at z = 0 bulging to z = depth."""
    def S(a, t):
        c, s = math.cos(a), math.sin(a)
        k = math.cos(t * pi / 2) ** power if t < 1 else 0.0
        x = math.copysign(abs(c) ** (2 / n), c) * w / 2 * k
        y = math.copysign(abs(s) ** (2 / n), s) * h / 2 * k
        return V((x, y, depth * math.sin(t * pi / 2)))
    return grid(S, linspace(0, TAU, segs + 1)[:-1], linspace(0, 1, rings + 1), mat, 1.0, 70, closed_u=True)


def mirror_head(w, h, depth, n=3.0, shell="abs", glass_in=0.004) -> Geo:
    """Mirror housing: shell bulges toward +Z, silvered glass faces -Z."""
    g = superdome(w, h, depth, n, mat=shell)
    ring = [(math.copysign(abs(math.cos(a)) ** (2 / n), math.cos(a)) * w / 2,
             math.copysign(abs(math.sin(a)) ** (2 / n), math.sin(a)) * h / 2) for a in linspace(0, TAU, 29)[:-1]]
    rim = extrude(ring, 0.010, [offset_poly(ring, 0.006)], shell, 0.002)
    g.add(rim.move(z=-0.003))
    gl = offset_poly(ring, 0.0055)

    def S(x, y):                        # slightly convex toward the viewer (-Z)
        return V((x, y, -glass_in - 0.004 * (1 - (2 * x / w) ** 2) * (1 - (2 * y / h) ** 2)))
    g.add(trim_patch(S, gl, mat="mirror", sign=-1.0, step=(w / 6, h / 5)))
    return g


def wiper(pivot, tip, blade_len, normal, sweep_deg=0.0, arm_r=0.0055) -> Geo:
    """Arm from pivot to blade centre; blade lies in the glass plane."""
    p, t, n = V(pivot), V(tip), V(normal).normalized()
    g = Geo()
    mid = (p + t) / 2 + n * 0.018
    sec = round_poly(rect(-0.003, -arm_r, 0.003, arm_r), 0.002, 1)
    g.add(sweep(spline_pts([p + n * 0.010, mid, t + n * 0.014], 8), sec, "abs", up=n))
    g.add(lathe([(0.015, 0.0), (0.015, 0.012), (0.010, 0.019), (0, 0.020)], 14, "abs", "z").xf(look(p, n)))
    d = (t - p).normalized()
    d = (Matrix.Rotation(math.radians(sweep_deg), 3, n) @ d)
    a, b = t - d * blade_len / 2, t + d * blade_len / 2
    g.add(sweep(spline_pts([a + n * 0.007, t + n * 0.015, b + n * 0.007], 9),
                round_poly(rect(-0.0025, -0.005, 0.0025, 0.005), 0.001, 1), "abs", up=n))
    g.add(sweep([a + n * 0.003, t + n * 0.003, b + n * 0.003], rect(-0.004, -0.0022, 0.004, 0.0022), "rubber", up=n))
    return g


def license_plate(lines: Sequence[str], w, h, commercial, font_dir, bezel=True) -> Geo:
    """Embossed plate facing +Z, centred on the origin, back face at z = 0."""
    face = "plate-yellow" if commercial else "plate-white"
    out = rrect(0, 0, w, h, 0.010, 4)
    g = extrude(out, 0.0024, mat=face, bevel=0.0008).move(z=0.0012)
    rim = extrude(offset_poly(out, 0.004), 0.0012, [offset_poly(out, 0.0068)], "plate-ink", 0.0003)
    g.add(rim.move(z=0.0026))
    n = len(lines)
    rows = h * 0.78 / n
    for i, text in enumerate(lines):
        y = (n / 2 - i - 0.5) * rows
        t = text_geo(text, "latin", font_dir, rows * 0.74, w * 0.86, "plate-ink", steps=3)
        g.add(t.move(0, y, 0.0034))
    for sx in (-1, 1):
        g.add(hexbolt(0.0045, 0.002).move(sx * w * 0.43, h * 0.36, 0.0026))
        g.add(hexbolt(0.0045, 0.002).move(sx * w * 0.43, -h * 0.36, 0.0026))
    if bezel:
        g.add(extrude(offset_poly(out, -0.007), 0.007, [offset_poly(out, -0.0005)], "abs", 0.0015).move(z=0.0015))
        g.add(fill(offset_poly(out, -0.006), (), "abs", z=-0.0015).flip())
    return g


def louvers(count, w, h, pitch, mat, slant=0.55, depth=0.014) -> Geo:
    """Bank of pressed louvres facing +Z, stacked along Y, centred."""
    g = fill(rrect(0, 0, w + 0.012, count * pitch + 0.010, 0.006, 3), (), "gap", z=0.0006)
    sec = []
    for t in linspace(0, 1, 5):         # quarter-round scoop profile (z, y)
        a = t * pi / 2
        sec.append((depth * math.sin(a), h * (1 - math.cos(a))))
    for i in range(count):
        y = (i - count / 2) * pitch + (pitch - h) / 2

        def S(x, t, y=y):
            k = min(1.0, (w / 2 - abs(x)) / 0.012)
            k = math.sqrt(max(0.0, 1 - (1 - k) ** 2))
            a = t * pi / 2
            return V((x, y + h * (1 - math.sin(a)), 0.001 + depth * (1 - math.cos(a)) * k))
        xs = [-w / 2, -w / 2 + 0.003, -w / 2 + 0.007, -w / 2 + 0.012, 0.0, w / 2 - 0.012, w / 2 - 0.007, w / 2 - 0.003, w / 2]
        g.add(grid(S, xs, linspace(0, 1, 5), mat, -1.0, 60))
    return g


def liner(R, x0, x1, axle, a0=-0.30, a1=pi + 0.30, segs=24, mat="abs", ribs=True) -> Geo:
    """Wheel-well tunnel around an axle point plus an inner bulkhead at x0.

    Angles are measured in the (z, y) plane from +Z toward +Y.
    """
    ay, az = axle
    sg = 1.0 if x1 > x0 else -1.0
    xs = linspace(x0, x1, 7)

    def S(a, x):
        k = 0.004 if ribs and int(round((x - x0) / (x1 - x0) * 6)) % 2 else 0.0
        return V((x, ay + (R - k) * math.sin(a), az + (R - k) * math.cos(a)))
    g = grid(S, linspace(a0, a1, segs + 1), xs, mat, sg, 30)
    disc = [(az + R * math.cos(a), ay + R * math.sin(a)) for a in linspace(a0, a1, segs + 1)]
    wall = fill(ccw(disc), (), mat)
    # polygon (z, y) in XY plane -> spec: x' = x0, y' = y, z' = x
    m = Matrix(((0, 0, sg), (0, 1, 0), (1, 0, 0)))
    wall.xf(m)
    g.add(wall.move(x=x0))
    return g


def mudguard(r_out, width, valance, a_front, a_rear, axle, mat, t=0.0045, segs=26, crown=0.012, bead=True) -> Geo:
    """Arched fender around (y, z) = axle. Angles in degrees from the top:
    a_front toward +Z, a_rear toward -Z."""
    ay, az = axle
    hw = width / 2
    sec = [(-hw, r_out - valance)]          # (x, radius)
    for i in range(5):
        a = pi - i / 4 * pi / 2
        sec.append((-hw + 0.022 + 0.022 * math.cos(a), r_out - crown - 0.022 + 0.022 * math.sin(a)))
    for f in (-0.45, 0.0, 0.45):
        sec.append((f * hw, r_out - crown * abs(f) ** 2.2))
    sec += [(-x, r) for x, r in reversed(sec[:6])]
    angs = [math.radians(a) for a in linspace(a_front, -a_rear, segs + 1)]
    g = Geo()
    m = len(sec)
    for i, a in enumerate(angs):
        for x, r in sec:
            g.v.append(V((x, ay + r * math.cos(a), az + r * math.sin(a))))
    for i in range(segs):
        for k in range(m - 1):
            q = (i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k)
            g.face(q[::-1], mat, [(sec[(j % m)][0], (j // m) * r_out * 0.09) for j in q[::-1]])
    g.shade(50)
    mid = len(sec) // 2
    n = g.n[(m - 1) * (segs // 2) + mid][0]
    if n.dot(V((0, 1, 0))) < 0 and abs(angs[segs // 2]) < 1.2:
        g.flip()
    g = thicken(g, t)
    if bead:
        for a in (angs[0], angs[-1]):
            g.add(tube([V((x, ay + r * math.cos(a), az + r * math.sin(a))) for x, r in sec], t * 0.75, 6, mat))
    return g


def side_profile(poly_zy: Sequence[P2], width, mat="abs", bevel=0.004, holes=(), side_mat=None) -> Geo:
    """Extrude a (z, y) side-view polygon across X, centred on x = 0."""
    g = extrude(poly_zy, width, holes, mat, bevel, side_mat)
    return g.xf(Matrix(((0, 0, 1), (0, 1, 0), (1, 0, 0))))


def front_profile(poly_xy, depth, mat="abs", bevel=0.004, holes=()) -> Geo:
    """Extrude an (x, y) front-view polygon along Z, centred on z = 0."""
    return extrude(poly_xy, depth, holes, mat, bevel)


def medical_cross(size, mat="decal-blue", border="decal-ivory", pulse=True) -> Geo:
    """Generic bordered cross with an ECG trace, in the XY plane facing +Z."""
    a, b = size / 2, size * 0.165
    c = [(-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b)]
    st = 0.03
    c = round_poly(c, size * 0.035, 2)
    g = fill(offset_poly(c, -size * 0.045), [offset_poly(c, -size * 0.008)], mat, step=st)
    g.add(fill(c, (), mat, step=st))
    if pulse:
        t = size * 0.018
        pts = [(-a * 0.86, 0), (-a * 0.42, 0), (-a * 0.30, a * 0.16), (-a * 0.16, -a * 0.12), (0, a * 0.58),
               (a * 0.14, -a * 0.52), (a * 0.28, a * 0.10), (a * 0.40, 0), (a * 0.86, 0)]
        up = offset_poly(pts, t, closed=False)
        dn = offset_poly(pts, -t, closed=False)
        for i in range(len(pts) - 1):
            quad = [dn[i], dn[i + 1], up[i + 1], up[i]]
            g.add(fill(quad, (), border, step=st, z=0.0008))
    return g


def ecg_line(length, height, thick, mat="decal-crimson", step=0.04) -> Geo:
    """Long pulse line for flank liveries, XY plane, centred."""
    h, a = height, length / 2
    pts = [(-a, 0), (-0.12 * length, 0), (-0.09 * length, 0.18 * h), (-0.06 * length, -0.12 * h), (-0.03 * length, h * 0.5),
           (0.0, -h * 0.5), (0.03 * length, 0.10 * h), (0.055 * length, 0), (a, 0)]
    up, dn = offset_poly(pts, thick / 2, closed=False), offset_poly(pts, -thick / 2, closed=False)
    g = Geo()
    for i in range(len(pts) - 1):
        g.add(fill([dn[i], dn[i + 1], up[i + 1], up[i]], (), mat, step=step))
    return g


# ==========================================================================
# Two-wheeler lean
# ==========================================================================
def lean_matrix(rig, wheels, lean) -> Matrix:
    """Pose tipping the machine toward +X by `lean` with both tyres on y = 0.

    The drop is solved from the real tyre meshes, not from a nominal crown
    radius, so contact is exact whatever the tread profile.
    """
    rot = Matrix.Rotation(-lean, 4, "Z")
    low = min((rot @ v).y for w in wheels for v in rig.nodes[w].geo.v)
    return Matrix.Translation((0, -low, 0)) @ rot


def side_stand(rig, parent, pivot, foot_xz, lean_m: Matrix, deployed: bool, wheel_axis=(1, 0, 0)):
    """Adds node Kickstand_L. The pad lies flat on the ground when deployed."""
    pivot = V(pivot)
    foot = lean_m.inverted() @ V((foot_xz[0], 0.0, foot_xz[1]))
    g = Geo()
    ankle = foot + (pivot - foot).normalized() * 0.012
    g.add(tube(spline_pts([pivot, pivot.lerp(ankle, 0.55) + V((0.010, 0, 0.006)), ankle], 9), 0.0085, 10, "chassis"))
    shoe = extrude(rrect(0, 0, 0.040, 0.062, 0.014, 4), 0.007, (), "chassis", 0.002).rot("x", -pi / 2)
    g.add(shoe.move(foot_xz[0], 0.0035, foot_xz[1]).xf(lean_m.inverted()))
    g.add(rbox(0.030, 0.036, 0.040, 0.006, 1, "chassis").move(*pivot))
    g.add(bolts([(pivot + V((0.016, 0, 0)), (1, 0, 0))], 0.009, 0.007))
    g.add(helix(0.006, 0.0013, 0.085, 11, "chrome", 8, 4).xf(align(pivot + V((-0.012, 0.03, -0.075)), pivot + V((-0.004, -0.02, 0.0)))))
    rig.node("Kickstand_L", parent, pivot)
    rig.add("Kickstand_L", g)
    if not deployed:
        # swing back and up until it runs along the chassis rail
        rig.pose("Kickstand_L", "x", -math.radians(-78))
    return foot


# ==========================================================================
# Glazing
# ==========================================================================
def pane(S, poly, mat="glass", sink=0.006, frit=0.0, lines=(), mat_fn=None, step=(0.075, 0.065), rubber=0.007, thick=0.004):
    """(glass, rubber) for one window aperture in a parametric body surface.

    The glass runs slightly past the aperture, the gasket covers its edge and
    `frit` adds a black ceramic border visible from both sides.
    """
    poly = ccw(poly)
    glass = trim_patch(S, offset_poly(poly, -0.010), lines=lines, step=step, mat=mat, mat_fn=mat_fn, offset=-sink, solid=thick, edge_step=0.04)
    gasket = trim_patch(S, offset_poly(poly, -0.003), [offset_poly(poly, rubber)], step=(0.06, 0.03), mat="abs", offset=-0.0015,
                        flange=lambda i: (0.005, "abs"), edge_step=0.03)
    if frit:
        for off, flip in ((-sink - thick - 0.0008, False), (-sink - thick - 0.0016, True)):
            f = trim_patch(S, offset_poly(poly, -0.004), [offset_poly(poly, frit)], step=(0.06, 0.03), mat="frit", offset=off, edge_step=0.03)
            glass.add(f.flip() if flip else f)
    return glass, gasket
