"""Mesh generation for the hero vehicles.

Geometry is authored in the *spec frame* (+Y up, +Z forward, +X = driver's
left, metres) as `Geo` buffers with explicit per-corner normals, then converted
to Blender's Z-up frame when a `Rig` is built: blender = (x, -z, y).

The main tool is `trim_patch`: a smooth parametric surface S(u, v) is meshed
with a constrained Delaunay triangulation of its *parameter domain*. Outlines,
wheel arches, window openings, lamp apertures and shut-lines are 2D polygons in
that domain, so every opening is a true hole with a returned sheet-metal edge,
and shading normals come from the surface itself. That avoids the pinching and
faceting mesh booleans leave behind.
"""
from __future__ import annotations

import math
from typing import Callable, Dict, Iterable, List, Optional, Sequence, Tuple

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

V = Vector
P2 = Tuple[float, float]
Surface = Callable[[float, float], Vector]

TAU = math.tau
pi = math.pi


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(x, lo, hi):
    return lo if x < lo else hi if x > hi else x


def smooth(a, b, x):
    """Smoothstep from 0 at `a` to 1 at `b` (a may exceed b)."""
    t = clamp((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def linspace(a, b, n):
    return [a + (b - a) * i / (n - 1) for i in range(n)] if n > 1 else [a]


# ==========================================================================
# Tessellation level
# ==========================================================================
DETAIL_LEVELS = {"hero": 1.0, "web": 0.45}
_K = 1.0


def set_detail(level: str) -> None:
    """"hero" for Cycles close-ups, "web" for real-time GLB budgets.

    Only sampling changes: control points, node names, pivots and dimensions
    are the same at both levels.
    """
    global _K
    _K = DETAIL_LEVELS[level]


def _segs(n: int, low: int = 8) -> int:
    """Scaled segment count; stays a multiple of 4 so rims keep their extremes."""
    if _K >= 1 or n <= low:
        return n
    return max(low, 4 * int(round(n * _K / 4)))


def rolling_segs(n: int) -> int:
    """Request count for tyres: at least 28 facets, so contact varies < 2 mm."""
    return n if _K >= 1 else max(n, int(28 / _K) + 1)


def _thin(p, closed: bool, tol: float):
    """Drop polyline points that lie within tol of their neighbours' chord."""
    n = len(p)
    if n < 5:
        return list(p)

    def dp(i, j, keep):
        a, b = p[i % n], p[j % n]
        best, at = 0.0, None
        for k in range(i + 1, j):
            d = seg_dist(p[k % n][0], p[k % n][1], a, b)
            if d > best:
                best, at = d, k
        if at is not None and best > tol:
            dp(i, at, keep)
            keep.add(at % n)
            dp(at, j, keep)
    if closed:
        keep = {0, n // 2}
        dp(0, n // 2, keep)
        dp(n // 2, n, keep)
    else:
        keep = {0, n - 1}
        dp(0, n - 1, keep)
    return [p[i] for i in sorted(keep)]


def _thin3(p, tol: float):
    """Douglas-Peucker for an open 3D polyline."""
    keep = {0, len(p) - 1}

    def dp(i, j):
        d = p[j] - p[i]
        ln = max(1e-12, d.length_squared)
        best, at = 0.0, None
        for k in range(i + 1, j):
            e = p[k] - p[i]
            q = (e - d * clamp(e.dot(d) / ln, 0, 1)).length
            if q > best:
                best, at = q, k
        if at is not None and best > tol:
            keep.add(at)
            dp(i, at)
            dp(at, j)
    dp(0, len(p) - 1)
    return [p[i] for i in sorted(keep)]


# ==========================================================================
# Geometry buffer
# ==========================================================================
class Geo:
    __slots__ = ("v", "f", "m", "n", "uv")

    def __init__(self):
        self.v: List[Vector] = []
        self.f: List[Tuple[int, ...]] = []
        self.m: List[str] = []
        self.n: List[Optional[Tuple[Vector, ...]]] = []
        self.uv: List[Tuple[P2, ...]] = []

    def face(self, idx, mat, uv=None, n=None):
        self.f.append(tuple(idx))
        self.m.append(mat)
        self.uv.append(tuple(uv) if uv is not None else tuple((0.0, 0.0) for _ in idx))
        self.n.append(n)

    def add(self, *others: "Geo") -> "Geo":
        for g in others:
            o = len(self.v)
            self.v.extend(g.v)
            self.f.extend(tuple(i + o for i in f) for f in g.f)
            self.m.extend(g.m)
            self.n.extend(g.n)
            self.uv.extend(g.uv)
        return self

    def copy(self) -> "Geo":
        g = Geo()
        g.v = [v.copy() for v in self.v]
        g.f, g.m, g.n, g.uv = list(self.f), list(self.m), list(self.n), list(self.uv)
        return g

    def xf(self, mat: Matrix) -> "Geo":
        mat = mat.to_4x4()
        self.v = [mat @ v for v in self.v]
        nm = mat.to_3x3().inverted_safe().transposed()
        self.n = [None if n is None else tuple((nm @ x).normalized() for x in n) for n in self.n]
        if mat.to_3x3().determinant() < 0:
            self._reverse()
        return self

    def _reverse(self):
        self.f = [f[::-1] for f in self.f]
        self.uv = [u[::-1] for u in self.uv]
        self.n = [None if n is None else n[::-1] for n in self.n]

    def move(self, x=0.0, y=0.0, z=0.0) -> "Geo":
        d = V((x, y, z))
        self.v = [v + d for v in self.v]
        return self

    def rot(self, axis: str, ang: float, about=(0, 0, 0)) -> "Geo":
        c = V(about)
        return self.xf(Matrix.Translation(c) @ Matrix.Rotation(ang, 4, axis.upper()) @ Matrix.Translation(-c))

    def scale(self, x=1.0, y=1.0, z=1.0) -> "Geo":
        return self.xf(Matrix.Diagonal((x, y, z, 1.0)))

    def mirror_x(self) -> "Geo":
        return self.xf(Matrix.Diagonal((-1.0, 1.0, 1.0, 1.0)))

    def flip(self) -> "Geo":
        self._reverse()
        self.n = [None if n is None else tuple(-x for x in n) for n in self.n]
        return self

    def mat(self, key: str, only: Optional[str] = None) -> "Geo":
        self.m = [key if only is None or m == only else m for m in self.m]
        return self

    def both(self) -> "Geo":
        """This geometry plus its x-mirror."""
        return self.copy().add(self.copy().mirror_x())

    def bounds(self) -> Tuple[Vector, Vector]:
        lo = V((min(v[i] for v in self.v) for i in range(3)))
        hi = V((max(v[i] for v in self.v) for i in range(3)))
        return lo, hi

    def tris(self) -> int:
        return sum(len(f) - 2 for f in self.f)

    def shade(self, angle_deg: float = 38.0, keep: bool = True) -> "Geo":
        """Crease-angle split normals, welded by position."""
        cos_a = math.cos(math.radians(angle_deg))
        fn, area = [], []
        for f in self.f:
            a = V((0, 0, 0))
            p0 = self.v[f[0]]
            for i in range(1, len(f) - 1):
                a += (self.v[f[i]] - p0).cross(self.v[f[i + 1]] - p0)
            ln = a.length
            area.append(ln)
            fn.append(a / ln if ln > 1e-14 else V((0, 0, 0)))
        key = [(round(v.x * 2e4), round(v.y * 2e4), round(v.z * 2e4)) for v in self.v]
        at: Dict[tuple, List[int]] = {}
        for i, f in enumerate(self.f):
            for k in f:
                at.setdefault(key[k], []).append(i)
        for i, f in enumerate(self.f):
            if keep and self.n[i] is not None:
                continue
            out = []
            for k in f:
                s = V((0, 0, 0))
                for j in at[key[k]]:
                    if fn[j].dot(fn[i]) >= cos_a:
                        s += fn[j] * (area[j] + 1e-9)
                out.append(s.normalized() if s.length > 1e-12 else fn[i].copy())
            self.n[i] = tuple(out)
        return self

    def bvh(self) -> BVHTree:
        return BVHTree.FromPolygons([tuple(v) for v in self.v], self.f)


def merge(*geos: Geo) -> Geo:
    g = Geo()
    for x in geos:
        g.add(x)
    return g


# ==========================================================================
# 2D polygon helpers (parameter domains and profiles)
# ==========================================================================
def poly_area(p: Sequence[P2]) -> float:
    return 0.5 * sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))


def ccw(p: Sequence[P2]) -> List[P2]:
    p = [tuple(q) for q in p]
    return p if poly_area(p) > 0 else p[::-1]


def inside(p: Sequence[P2], x: float, y: float) -> bool:
    r, j = False, len(p) - 1
    for i in range(len(p)):
        xi, yi = p[i]
        xj, yj = p[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            r = not r
        j = i
    return r


def resample(p: Sequence[P2], step: float, closed: bool = True) -> List[P2]:
    out: List[P2] = []
    n = len(p)
    for i in range(n if closed else n - 1):
        a, b = p[i], p[(i + 1) % n]
        k = max(1, int(math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step - 1e-6)))
        out.extend((lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)) for j in range(k))
    if not closed:
        out.append(tuple(p[-1]))
    return out


def round_poly(p: Sequence[P2], r, segs: int = 5) -> List[P2]:
    """Fillet polygon corners. `r` is one radius or one per vertex."""
    n = len(p)
    rr = [r] * n if isinstance(r, (int, float)) else list(r)
    out: List[P2] = []
    for i in range(n):
        a, b, c = V(p[i - 1]), V(p[i]), V(p[(i + 1) % n])
        u, w = a - b, c - b
        lu, lw = u.length, w.length
        if rr[i] <= 1e-6 or lu < 1e-9 or lw < 1e-9:
            out.append(tuple(b))
            continue
        u, w = u / lu, w / lw
        ang = math.acos(clamp(u.dot(w), -1, 1))
        if ang > pi - 1e-3:
            out.append(tuple(b))
            continue
        t = min(rr[i] / math.tan(ang / 2), 0.48 * lu, 0.48 * lw)
        rad = t * math.tan(ang / 2)
        ctr = b + (u + w).normalized() * (rad / math.sin(ang / 2))
        s, e = b + u * t - ctr, b + w * t - ctr
        a0 = math.atan2(s.y, s.x)
        da = (math.atan2(e.y, e.x) - a0 + pi) % TAU - pi
        for k in range(segs + 1):
            q = a0 + da * k / segs
            out.append((ctr.x + rad * math.cos(q), ctr.y + rad * math.sin(q)))
    return out


def offset_poly(p: Sequence[P2], d: float, closed: bool = True) -> List[P2]:
    """Offset to the left of travel (inward for CCW polygons) with miter limit."""
    n, out = len(p), []
    for i in range(n):
        b = V(p[i])
        a = V(p[i - 1]) if closed or i > 0 else None
        c = V(p[(i + 1) % n]) if closed or i < n - 1 else None
        t1 = (b - a).normalized() if a is not None else (c - b).normalized()
        t2 = (c - b).normalized() if c is not None else t1
        n1, n2 = V((-t1.y, t1.x)), V((-t2.y, t2.x))
        m = n1 + n2
        if m.length < 1e-6:
            m = n1
        m.normalize()
        k = max(0.45, m.dot(n1))
        out.append((b.x + m.x * d / k, b.y + m.y * d / k))
    return out


def circle(cx, cy, r, n=24, a0=0.0, a1=TAU, ry=None) -> List[P2]:
    ry = r if ry is None else ry
    full = abs(a1 - a0 - TAU) < 1e-9
    k = n if full else n - 1
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / k), cy + ry * math.sin(a0 + (a1 - a0) * i / k))
            for i in range(n)]


def rect(x0, y0, x1, y1) -> List[P2]:
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def mirror_poly(p: Sequence[P2]) -> List[P2]:
    return [(-x, y) for x, y in reversed(list(p))]


def rrect(cx, cy, w, h, r, segs=5) -> List[P2]:
    return round_poly(rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), r, segs)


def seg_dist(px, py, a: P2, b: P2) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    d2 = dx * dx + dy * dy
    t = 0.0 if d2 < 1e-18 else clamp(((px - a[0]) * dx + (py - a[1]) * dy) / d2, 0, 1)
    return math.hypot(px - a[0] - t * dx, py - a[1] - t * dy)


class _SegGrid:
    """Spatial hash over segments for fast near-line queries."""

    def __init__(self, cell: float):
        self.c = cell
        self.h: Dict[Tuple[int, int], List[Tuple[P2, P2]]] = {}

    def add(self, a: P2, b: P2):
        c = self.c
        for i in range(int(math.floor(min(a[0], b[0]) / c)) - 1, int(math.floor(max(a[0], b[0]) / c)) + 2):
            for j in range(int(math.floor(min(a[1], b[1]) / c)) - 1, int(math.floor(max(a[1], b[1]) / c)) + 2):
                self.h.setdefault((i, j), []).append((a, b))

    def dist(self, x, y) -> float:
        segs = self.h.get((int(math.floor(x / self.c)), int(math.floor(y / self.c))), ())
        return min((seg_dist(x, y, a, b) for a, b in segs), default=1e9)


# ==========================================================================
# Splines
# ==========================================================================
class Spline:
    """Centripetal Catmull-Rom through points of any dimension.

    `breaks` lists control indices where the tangent may jump (creases).
    """

    def __init__(self, pts, knots=None, breaks=(), closed=False, alpha=0.5):
        pts = [tuple(p) if hasattr(p, "__len__") else (p,) for p in pts]
        self.closed = closed
        if closed:
            pts = [pts[-1]] + pts + [pts[0], pts[1]]
        self.p = pts
        n = len(pts)
        if knots is None:
            k = [0.0]
            for a, b in zip(pts, pts[1:]):
                k.append(k[-1] + max(1e-6, math.dist(a, b)) ** alpha)
            knots = k
        self.k = list(knots)
        self.dim = len(pts[0])
        br = {b + (1 if closed else 0) for b in breaks}
        self.ml, self.mr = [], []

        def slope(i, j):
            h = self.k[j] - self.k[i]
            return [(b - a) / h for a, b in zip(pts[i], pts[j])]

        for i in range(n):
            if n == 1:
                m = [0.0] * self.dim
                self.ml.append(m)
                self.mr.append(m)
                continue
            if 0 < i < n - 1 and i not in br:
                h0, h1 = self.k[i] - self.k[i - 1], self.k[i + 1] - self.k[i]
                s0, s1 = slope(i - 1, i), slope(i, i + 1)
                m = [(a * h1 + b * h0) / (h0 + h1) for a, b in zip(s0, s1)]
                self.ml.append(m)
                self.mr.append(m)
            else:
                self.ml.append(slope(i - 1, i) if i > 0 else slope(i, i + 1))
                self.mr.append(slope(i, i + 1) if i < n - 1 else slope(i - 1, i))
        self.k0 = self.k[1] if closed else self.k[0]
        self.k1 = self.k[n - 2] if closed else self.k[-1]

    def __call__(self, t: float):
        k = self.k
        lo, hi = 0, len(k) - 2
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if k[mid] <= t:
                lo = mid
            else:
                hi = mid - 1
        i = max(0, lo)
        h = k[i + 1] - k[i]
        s = (t - k[i]) / h
        if s < 0 or s > 1:                       # linear extrapolation
            s = clamp(s, 0, 1)
            j, m = (i, self.mr[i]) if s == 0 else (i + 1, self.ml[i + 1])
            d = t - k[j]
            return tuple(a + b * d for a, b in zip(self.p[j], m))
        s2, s3 = s * s, s * s * s
        a, b = 2 * s3 - 3 * s2 + 1, (s3 - 2 * s2 + s) * h
        c, d = -2 * s3 + 3 * s2, (s3 - s2) * h
        return tuple(a * p0 + b * m0 + c * p1 + d * m1 for p0, m0, p1, m1 in
                     zip(self.p[i], self.mr[i], self.p[i + 1], self.ml[i + 1]))

    def points(self, n: int) -> List[Vector]:
        m = n if self.closed else n - 1
        return [V(self(self.k0 + (self.k1 - self.k0) * i / m)) for i in range(n)]


def curve(xs: Sequence[float], ys: Sequence[float], breaks=()) -> Callable[[float], float]:
    """1D interpolant y(x); xs ascending; clamps outside the range."""
    sp = Spline([(y,) for y in ys], knots=list(xs), breaks=breaks)
    lo, hi = xs[0], xs[-1]
    return lambda x: sp(clamp(x, lo, hi))[0]


def plin(xs: Sequence[float], ys: Sequence[float]) -> Callable[[float], float]:
    def f(x):
        if x <= xs[0]:
            return ys[0]
        for i in range(1, len(xs)):
            if x <= xs[i]:
                return lerp(ys[i - 1], ys[i], (x - xs[i - 1]) / (xs[i] - xs[i - 1]))
        return ys[-1]
    return f


def spline_pts(pts, n: int, closed=False, breaks=()) -> List[Vector]:
    return Spline(pts, closed=closed, breaks=breaks).points(n)


# ==========================================================================
# Parametric surfaces
# ==========================================================================
class StationLoft:
    """Smooth surface through rings of 3D points (all rings same count).

    u runs across stations (metres along the loft), v along the ring (metres,
    averaged). `crease` marks ring indices with a hard tangent break. With
    `mirror`, rings are half profiles starting OR ending on x = 0 and v spans
    [-vmax, vmax] with v = 0 on the centre line.
    """

    def __init__(self, rings, crease=(), mirror=False, u_breaks=()):
        rings = [[V(p) for p in r] for r in rings]
        crease = list(crease)
        n = len(rings[0])
        if mirror:
            if abs(rings[0][0].x) > 1e-6:        # open at centre end instead
                rings = [r[::-1] for r in rings]
                crease = [n - 1 - c for c in crease]
            assert abs(rings[0][0].x) < 1e-6, "mirror rings must touch x=0"
            rings = [[V((-p.x, p.y, p.z)) for p in r[:0:-1]] + r for r in rings]
            crease = [n - 1 + c for c in crease] + [n - 1 - c for c in crease]
        self.n = len(rings[0])
        kv = [0.0]
        for i in range(1, self.n):
            kv.append(kv[-1] + max(1e-4, sum((r[i] - r[i - 1]).length for r in rings) / len(rings)))
        off = kv[n - 1] if mirror else 0.0
        self.kv = [k - off for k in kv]
        ku = [0.0]
        for a, b in zip(rings, rings[1:]):
            ku.append(ku[-1] + max(1e-4, sum((p - q).length for p, q in zip(a, b)) / self.n))
        self.ku = ku
        # tangents across stations, evaluated at control points
        cols = [Spline([tuple(r[i]) for r in rings], knots=ku, breaks=u_breaks) for i in range(self.n)]
        self.rows = []
        for s in range(len(rings)):
            left = [tuple(rings[s][i]) + tuple(cols[i].ml[s]) for i in range(self.n)]
            right = [tuple(rings[s][i]) + tuple(cols[i].mr[s]) for i in range(self.n)]
            self.rows.append((Spline(left, knots=self.kv, breaks=crease),
                              Spline(right, knots=self.kv, breaks=crease)))
        self.crease_v = [self.kv[c] for c in crease]
        self.u0, self.u1 = 0.0, ku[-1]
        self.v0, self.v1 = self.kv[0], self.kv[-1]

    def __call__(self, u: float, v: float) -> Vector:
        ku = self.ku
        i = 0
        while i < len(ku) - 2 and u > ku[i + 1]:
            i += 1
        h = ku[i + 1] - ku[i]
        s = (u - ku[i]) / h
        a, b = self.rows[i][1](v), self.rows[i + 1][0](v)
        if s < 0:
            return V((a[k] + a[3 + k] * (u - ku[i]) for k in range(3)))
        if s > 1:
            return V((b[k] + b[3 + k] * (u - ku[i + 1]) for k in range(3)))
        s2, s3 = s * s, s * s * s
        h0, h1, h2, h3 = 2 * s3 - 3 * s2 + 1, (s3 - 2 * s2 + s) * h, 3 * s2 - 2 * s3, (s3 - s2) * h
        return V((h0 * a[k] + h1 * a[3 + k] + h2 * b[k] + h3 * b[3 + k] for k in range(3)))

    def u_at(self, axis: int, value: float, v: float = 0.0) -> float:
        """u where the given coordinate (0=x, 1=y, 2=z) reaches `value`."""
        return bisect(lambda u: self(u, v)[axis] - value, self.u0, self.u1)


class PlanCurve:
    """Half plan outline from front centre to rear centre, arc-length `q`.

    Negative q mirrors to -x, so the full perimeter is one continuous domain.
    """

    def __init__(self, pts: Sequence[P2], breaks=(), samples: int = 600, open_start: bool = False):
        # mirrored phantom ends keep the centre-line tangent square to x = 0
        head = (2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]) if open_start else (-pts[1][0], pts[1][1])
        ext = [head] + list(pts) + [(-pts[-2][0], pts[-2][1])]
        sp = Spline(ext, breaks=[b + 1 for b in breaks])
        k0, k1 = sp.k[1], sp.k[-2]
        raw = [sp(k0 + (k1 - k0) * i / samples) for i in range(samples + 1)]
        acc = [0.0]
        for a, b in zip(raw, raw[1:]):
            acc.append(acc[-1] + math.dist(a, b))
        self.Q = acc[-1]
        self.N = samples
        self.tab = []
        j = 0
        for i in range(samples + 1):
            s = self.Q * i / samples
            while j < samples - 1 and acc[j + 1] < s:
                j += 1
            t = (s - acc[j]) / max(1e-12, acc[j + 1] - acc[j])
            self.tab.append((lerp(raw[j][0], raw[j + 1][0], t), lerp(raw[j][1], raw[j + 1][1], t)))
        self.nrm = []
        for i in range(samples + 1):
            a = self.tab[max(0, i - 1)]
            b = self.tab[min(samples, i + 1)]
            tx, tz = b[0] - a[0], b[1] - a[1]
            ln = math.hypot(tx, tz)
            self.nrm.append((-tz / ln, tx / ln))
        self.nrm[-1] = (0.0, -1.0)
        if not open_start:
            self.nrm[0] = (0.0, 1.0)

    def at(self, q: float):
        """(x, z, nx, nz) for q >= 0."""
        s = clamp(q / self.Q, 0, 1) * self.N
        i = min(self.N - 1, int(s))
        t = s - i
        a, b, m, n = self.tab[i], self.tab[i + 1], self.nrm[i], self.nrm[i + 1]
        return lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(m[0], n[0], t), lerp(m[1], n[1], t)


class HoopLoft:
    """Smooth tube through closed horizontal hoops (greenhouse, van body).

    Each hoop is a half outline of (x, y, z) points from the front centre to
    the rear centre (both on x = 0) and is mirrored into a closed loop.
    S(w, u): w runs around the loop in metres with w = 0 at the front centre,
    positive toward +X, and may cross +/-Q (rear centre) freely; u climbs from
    hoop to hoop.
    """

    def __init__(self, rings):
        self.n_half = len(rings[0])
        full = []
        for r in rings:
            r = [V(p) for p in r]
            full.append(r + [V((-p.x, p.y, p.z)) for p in r[-2:0:-1]])
        n = self.n = len(full[0])
        kw = [0.0]
        for i in range(n):
            j = (i + 1) % n
            kw.append(kw[-1] + max(1e-4, sum((r[j] - r[i]).length for r in full) / len(full)))
        self.kw, self.W, self.Q = kw, kw[-1], kw[self.n_half - 1]
        ku = [0.0]
        for a, b in zip(full, full[1:]):
            ku.append(ku[-1] + max(1e-4, sum((p - q).length for p, q in zip(a, b)) / n))
        self.ku = ku
        cols = [Spline([tuple(r[i]) for r in full], knots=ku) for i in range(n)]
        self.P = [[tuple(full[s][i]) + tuple(cols[i].ml[s]) for i in range(n)] for s in range(len(full))]
        self.M = []
        for row in self.P:
            m = []
            for i in range(n):
                h0, h1 = kw[i] - kw[i - 1] if i else kw[n] - kw[n - 1], kw[i + 1] - kw[i]
                a, b, c = row[i - 1], row[i], row[(i + 1) % n]
                m.append(tuple(((y - x) / h0 * h1 + (z - y) / h1 * h0) / (h0 + h1) for x, y, z in zip(a, b, c)))
            self.M.append(m)

    def w(self, i: float) -> float:
        """Loop parameter at fractional control index i of the half outline."""
        k = min(int(i), self.n - 1)
        return lerp(self.kw[k], self.kw[k + 1], i - k)

    def _row(self, s, i, t, h):
        j = (i + 1) % self.n
        t2, t3 = t * t, t * t * t
        a, b, c, d = 2 * t3 - 3 * t2 + 1, (t3 - 2 * t2 + t) * h, 3 * t2 - 2 * t3, (t3 - t2) * h
        return [a * p + b * m + c * q + d * k for p, m, q, k in
                zip(self.P[s][i], self.M[s][i], self.P[s][j], self.M[s][j])]

    def __call__(self, w: float, u: float) -> Vector:
        w %= self.W
        i, hi = 0, self.n - 1
        while i < hi:
            mid = (i + hi + 1) // 2
            if self.kw[mid] <= w:
                i = mid
            else:
                hi = mid - 1
        hw = self.kw[i + 1] - self.kw[i]
        t = (w - self.kw[i]) / hw
        ku, s = self.ku, 0
        while s < len(ku) - 2 and u > ku[s + 1]:
            s += 1
        h = ku[s + 1] - ku[s]
        a, b = self._row(s, i, t, hw), self._row(s + 1, i, t, hw)
        r = (u - ku[s]) / h
        if r < 0:
            return V((a[k] + a[3 + k] * (u - ku[s]) for k in range(3)))
        if r > 1:
            return V((b[k] + b[3 + k] * (u - ku[s + 1]) for k in range(3)))
        r2, r3 = r * r, r * r * r
        h0, h1, h2, h3 = 2 * r3 - 3 * r2 + 1, (r3 - 2 * r2 + r) * h, 3 * r2 - 2 * r3, (r3 - r2) * h
        return V((h0 * a[k] + h1 * a[3 + k] + h2 * b[k] + h3 * b[3 + k] for k in range(3)))


def edge_tables(pts: Sequence[Vector]):
    """(half width, height) as functions of z along a half rim curve whose z
    falls monotonically; used to cap a rim with y = ye(z) + crown."""
    p = sorted(((q[2], abs(q[0]), q[1]) for q in pts), key=lambda t: t[0])
    zs = [p[0][0]]
    keep = [p[0]]
    for t in p[1:]:
        if t[0] > zs[-1] + 1e-6:
            zs.append(t[0])
            keep.append(t)
    fx, fy = plin(zs, [t[1] for t in keep]), plin(zs, [t[2] for t in keep])
    # re-knot sparsely: a raw polyline would show as ripples in reflections
    kz = [lerp(zs[0], zs[-1], 0.5 - 0.5 * math.cos(pi * i / 30)) for i in range(31)]
    return curve(kz, [fx(z) for z in kz]), curve(kz, [fy(z) for z in kz]), zs[0], zs[-1]


def cap_surface(rim: Sequence[Vector], crown: Callable[[float], float], fade: float = 0.25) -> Surface:
    """S(x, z) closing a mirrored rim with a crowned sheet (sign = -1)."""
    xe, ye, z0, z1 = edge_tables(rim)

    def S(x, z):
        w = max(1e-3, xe(z))
        k = crown(z) * smooth(z0, z0 + fade, z) * smooth(z1, z1 - fade, z)
        return V((x, ye(z) + k * (1 - min(1.05, abs(x) / w) ** 2), z))
    return S


def half_ring(poly: Sequence[P2], Q: float) -> List[P2]:
    """Half of a hole centred on the rear seam (w = Q), listed from its bottom
    centre round the +X side to its top centre: a notch for the domain outline."""
    ring = [p for p in ccw(poly) if p[0] < Q - 1e-6]
    k = max(range(len(ring)), key=lambda i: math.dist(ring[i], ring[(i + 1) % len(ring)]))
    ring = ring[k + 1:] + ring[:k + 1]
    if ring[0][1] > ring[-1][1]:
        ring = ring[::-1]
    return [(Q, ring[0][1])] + ring + [(Q, ring[-1][1])]


def rim_poly(rim: Sequence[Vector]) -> List[P2]:
    """Closed (x, z) polygon of a half rim running front centre -> rear centre."""
    r = [(p[0], p[2]) for p in rim]
    return ccw(r + [(-x, z) for x, z in r[-2:0:-1]])


def wrap_surface(plan: PlanCurve, warp) -> Surface:
    """S(q, v) from warp(x, z, nx, nz, v) -> (x, y, z), mirrored for q < 0."""
    def S(q, v):
        a = abs(q)
        neg = q < 0
        if a > plan.Q:                      # past the rear centre line
            a, neg = 2 * plan.Q - a, not neg
        x, z, nx, nz = plan.at(a)
        p = warp(x, z, nx, nz, v)
        return V((-p[0] if neg else p[0], p[1], p[2]))
    return S


def bisect(fn, a, b, it=44) -> float:
    fa = fn(a)
    for _ in range(it):
        m = 0.5 * (a + b)
        fm = fn(m)
        if (fm > 0) == (fa > 0):
            a, fa = m, fm
        else:
            b = m
    return 0.5 * (a + b)


def q_at_z(S: Surface, z: float, v: float, lo: float, hi: float) -> float:
    """Positive q on the left flank where S(q, v).z == z."""
    return bisect(lambda q: S(q, v).z - z, lo, hi)


def q_at_x(S: Surface, x: float, v: float, lo: float, hi: float) -> float:
    return bisect(lambda q: S(q, v).x - x, lo, hi)


def surf_normal(S: Surface, u, v, sign=1.0, e=4e-4) -> Vector:
    n = (S(u + e, v) - S(u - e, v)).cross(S(u, v + e) - S(u, v - e))
    return n.normalized() * sign if n.length > 1e-16 else V((0, 1, 0))


def surf_frame(S: Surface, u, v, sign=1.0) -> Matrix:
    """4x4 with +Z = outward normal, +Y = v direction, origin on the surface."""
    n = surf_normal(S, u, v, sign)
    t = S(u, v + 4e-4) - S(u, v - 4e-4)
    y = (t - n * t.dot(n)).normalized()
    x = y.cross(n)
    m = Matrix((x, y, n)).transposed().to_4x4()
    m.translation = S(u, v)
    return m


# ==========================================================================
# Trimmed patch
# ==========================================================================
class Groove:
    """Recessed shut-line along a polyline in the parameter domain."""

    def __init__(self, pts, width=0.005, depth=0.007, closed=False, mat="gap"):
        self.pts, self.w, self.d, self.closed, self.mat = [tuple(p) for p in pts], width, depth, closed, mat


def trim_patch(
    S: Surface,
    outer: Sequence[P2],
    holes: Sequence[Sequence[P2]] = (),
    lines: Sequence[Sequence[P2]] = (),
    grooves: Sequence[Groove] = (),
    step: Tuple[float, float] = (0.06, 0.06),
    us: Optional[Sequence[float]] = None,
    vs: Optional[Sequence[float]] = None,
    mat: str = "paint",
    mat_fn: Optional[Callable[[float, float], Optional[str]]] = None,
    flange: Optional[Callable[[int], Optional[Tuple[float, str]]]] = None,
    offset: float = 0.0,
    solid: float = 0.0,
    sign: float = 1.0,
    edge_step: Optional[float] = None,
    relief: Optional[Callable[[float, float], float]] = None,
    seam: Optional[float] = None,
) -> Geo:
    """Mesh S over `outer` minus `holes`.

    sign: +1 when dS/du x dS/dv points outward. flange(loop) returns
    (depth, material) for the returned edge of loop -1 (outer) or hole index.
    offset moves the skin along its normal; solid > 0 adds an inner skin and
    rim (used for glass). relief(u, v) adds extra displacement along the normal.
    seam: |u| value where a wrapped domain closes on itself (gets no flange).
    """
    if _K < 1:
        tol = 0.0016
        outer = _thin(outer, True, tol)
        holes = [_thin(h, True, tol) for h in holes]
        lines = [_thin(ln, False, tol) for ln in lines]
        grooves = [Groove(_thin(g.pts, g.closed, tol), g.w, g.d, g.closed, g.mat) for g in grooves]
        step = (step[0] / _K, step[1] / _K)
        edge_step = None if edge_step is None else edge_step / _K
        us, vs = (None if us else us), (None if vs else vs)
    outer = ccw(outer)
    holes = [ccw(h) for h in holes]
    es = edge_step or min(step) * 0.9
    pts: List[P2] = []
    edges: List[Tuple[int, int]] = []
    seg = _SegGrid(max(step) * 1.2)

    def add_line(p, closed):
        o = len(pts)
        pts.extend(p)
        n = len(p)
        for i in range(n if closed else n - 1):
            edges.append((o + i, o + (i + 1) % n))
            seg.add(p[i], p[(i + 1) % n])

    add_line(resample(outer, es), True)
    for h in holes:
        add_line(resample(h, es), True)
    for ln in lines:
        add_line(resample(ln, es, False), False)
    gsegs = []
    for g in grooves:
        p = resample(g.pts, es, g.closed)
        add_line(p, g.closed)
        for side in (g.w / 2, -g.w / 2):
            add_line(offset_poly(p, side, g.closed), g.closed)
        sg = _SegGrid(max(step))
        for i in range(len(p) if g.closed else len(p) - 1):
            sg.add(p[i], p[(i + 1) % len(p)])
        gsegs.append((g, sg))

    u0, u1 = min(p[0] for p in outer), max(p[0] for p in outer)
    v0, v1 = min(p[1] for p in outer), max(p[1] for p in outer)
    if us is None:
        us = linspace(u0, u1, max(2, int(round((u1 - u0) / step[0])) + 1))
    if vs is None:
        vs = linspace(v0, v1, max(2, int(round((v1 - v0) / step[1])) + 1))
    for i, u in enumerate(us):
        for j, v in enumerate(vs):
            su = min(abs(u - us[i - 1]) if i else 1e9, abs(us[i + 1] - u) if i + 1 < len(us) else 1e9)
            sv = min(abs(v - vs[j - 1]) if j else 1e9, abs(vs[j + 1] - v) if j + 1 < len(vs) else 1e9)
            if seg.dist(u, v) > 0.42 * min(su, sv) and inside(outer, u, v):
                pts.append((u, v))

    vc, _e, fc = delaunay_2d_cdt([V(p) for p in pts], edges, [], 0, 1e-6)[:3]
    geo = Geo()
    if not fc:
        return geo

    faces = []
    for f in fc:
        cu = sum(vc[i].x for i in f) / len(f)
        cv = sum(vc[i].y for i in f) / len(f)
        if not inside(outer, cu, cv) or any(inside(h, cu, cv) for h in holes):
            continue
        a, b, c = vc[f[0]], vc[f[1]], vc[f[2]]
        ar = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
        if abs(ar) < 1e-10:
            continue
        idx = tuple(f) if ar * sign > 0 else tuple(reversed(f))
        gr = None
        for g, sg in gsegs:
            if sg.dist(cu, cv) < g.w * 0.499:
                gr = (g, sg)
        faces.append((idx, cu, cv, gr))

    used = sorted({i for f in faces for i in f[0]})
    remap = {i: k for k, i in enumerate(used)}
    base_n = {}

    def nrm(i):
        if i not in base_n:
            base_n[i] = surf_normal(S, vc[i].x, vc[i].y, sign)
        return base_n[i]

    sunk: Dict[int, float] = {}
    for idx, _cu, _cv, gr in faces:
        if gr:
            for i in idx:
                if i not in sunk and gr[1].dist(vc[i].x, vc[i].y) < 2e-5:
                    sunk[i] = gr[0].d

    def place(i, extra=0.0):
        u, v = vc[i].x, vc[i].y
        p = S(u, v)
        d = offset + extra - sunk.get(i, 0.0) + (relief(u, v) if relief else 0.0)
        return p + nrm(i) * d if abs(d) > 1e-9 else p

    def surf(u, v):
        p = S(u, v)
        if relief:
            p = p + surf_normal(S, u, v, sign) * relief(u, v)
        return p

    geo.v = [place(i) for i in used]
    for idx, cu, cv, gr in faces:
        uv = [(vc[i].x, vc[i].y) for i in idx]
        fi = [remap[i] for i in idx]
        if gr:
            geo.face(fi, gr[0].mat, uv)
            continue
        m = (mat_fn(cu, cv) if mat_fn else None) or mat
        ns = []
        for u, v in uv:
            # nudging toward the face centre picks the correct side of creases
            nu, nv = lerp(u, cu, 0.05), lerp(v, cv, 0.05)
            ns.append(surf_normal(surf, nu, nv, sign))
        geo.face(fi, m, uv, tuple(ns))

    # boundary handling
    border: Dict[Tuple[int, int], Tuple[int, int]] = {}
    if flange or solid:
        cnt: Dict[Tuple[int, int], int] = {}
        for idx, *_ in faces:
            for a, b in zip(idx, idx[1:] + idx[:1]):
                cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
        for idx, *_ in faces:
            for a, b in zip(idx, idx[1:] + idx[:1]):
                if cnt[(min(a, b), max(a, b))] == 1:
                    border[(a, b)] = (a, b)
    if flange:
        loops = [(-1, outer)] + list(enumerate(holes))
        lips: Dict[Tuple[int, float], int] = {}
        for a, b in border:
            if seam is not None and min(abs(vc[a].x), abs(vc[b].x)) > seam - 1e-5:
                continue
            mu, mv = (vc[a].x + vc[b].x) / 2, (vc[a].y + vc[b].y) / 2
            best, bd = -1, 1e9
            for li, lp in loops:
                d = min(seg_dist(mu, mv, lp[i - 1], lp[i]) for i in range(len(lp)))
                if d < bd - 1e-7:
                    best, bd = li, d
            spec = flange(best)
            if not spec:
                continue
            depth, fm = spec
            row = []
            for i in (a, b):
                k = (i, depth)
                if k not in lips:
                    lips[k] = len(geo.v)
                    geo.v.append(place(i, -depth))
                row.append(lips[k])
            geo.face((remap[b], remap[a], row[0], row[1]), fm,
                     [(vc[b].x, vc[b].y), (vc[a].x, vc[a].y), (vc[a].x, vc[a].y - depth), (vc[b].x, vc[b].y - depth)])
    if solid:
        o = len(geo.v)
        geo.v.extend(place(i, -solid) for i in used)
        for k in range(len(faces)):
            geo.face([i + o for i in reversed(geo.f[k])], geo.m[k], geo.uv[k][::-1],
                     None if geo.n[k] is None else tuple(-x for x in reversed(geo.n[k])))
        for a, b in border:
            geo.face((remap[b], remap[a], remap[a] + o, remap[b] + o), geo.m[0])
    return geo.shade(40.0)


def loop_on(S: Surface, poly, offset=0.0, sign=1.0, step=0.05, closed=True) -> List[Vector]:
    """3D polyline of a domain polygon, offset along the surface normal."""
    return [S(u, v) + (surf_normal(S, u, v, sign) * offset if offset else V((0, 0, 0)))
            for u, v in resample(poly, step, closed)]


# ==========================================================================
# Swept, lathed, extruded and rounded primitives
# ==========================================================================
def frames(pts: Sequence[Vector], closed=False, up: Optional[Vector] = None):
    """Rotation-minimising frames (tangent, normal, binormal) per point."""
    n = len(pts)
    tan = []
    for i in range(n):
        a = pts[i - 1] if (closed or i > 0) else pts[i]
        b = pts[(i + 1) % n] if (closed or i < n - 1) else pts[i]
        tan.append((b - a).normalized())
    ref = V(up) if up is not None else (V((0, 1, 0)) if abs(tan[0].y) < 0.9 else V((1, 0, 0)))
    nr = (ref - tan[0] * ref.dot(tan[0])).normalized()
    out = [(tan[0], nr, tan[0].cross(nr))]
    for i in range(1, n):
        if up is not None:
            c = ref - tan[i] * ref.dot(tan[i])
            nr = c.normalized() if c.length > 1e-4 else nr
        else:
            axis = tan[i - 1].cross(tan[i])
            s = axis.length
            if s > 1e-9:
                nr = Matrix.Rotation(math.atan2(s, tan[i - 1].dot(tan[i])), 3, axis / s) @ nr
            nr = (nr - tan[i] * nr.dot(tan[i])).normalized()
        out.append((tan[i], nr, tan[i].cross(nr)))
    if closed and up is None:                    # spread residual twist
        t0, n0, _ = out[0]
        axis = tan[-1].cross(t0)
        end = nr
        if axis.length > 1e-9:
            end = Matrix.Rotation(math.atan2(axis.length, tan[-1].dot(t0)), 3, axis.normalized()) @ nr
        tw = math.atan2(end.cross(n0).dot(t0), end.dot(n0))
        fixed = []
        for i, (t, a, _b) in enumerate(out):
            a = Matrix.Rotation(tw * i / n, 3, t) @ a
            fixed.append((t, a, t.cross(a)))
        out = fixed
    return out


def sweep(path, section: Sequence[P2], mat="chrome", closed=False, up=None, cap=True,
          scale: Optional[Callable[[float], float]] = None, crease=38.0) -> Geo:
    """Sweep a closed CCW 2D section (normal, binormal axes) along a path."""
    path = [V(p) for p in path]
    if _K < 1:
        section = _thin(section, True, 0.0010)
        if not closed and scale is None:
            path = _thin3(path, 0.0010)
    fr = frames(path, closed, None if up is None else V(up))
    g, m, n = Geo(), len(section), len(path)
    acc, per = [0.0], [0.0]
    for a, b in zip(path, path[1:]):
        acc.append(acc[-1] + (b - a).length)
    for i in range(m):
        per.append(per[-1] + math.dist(section[i], section[(i + 1) % m]))
    for i, (p, (_t, nr, bn)) in enumerate(zip(path, fr)):
        k = scale(acc[i] / max(1e-9, acc[-1])) if scale else 1.0
        g.v.extend(p + nr * (a * k) + bn * (b * k) for a, b in section)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        la = acc[i]
        lb = acc[j] if j else acc[-1] + (path[0] - path[-1]).length
        for s in range(m):
            t = (s + 1) % m
            g.face((i * m + s, i * m + t, j * m + t, j * m + s), mat,
                   [(per[s], la), (per[s + 1], la), (per[s + 1], lb), (per[s], lb)])
    if cap and not closed:
        g.face(tuple(range(m - 1, -1, -1)), mat, [section[i] for i in range(m - 1, -1, -1)])
        g.face(tuple((n - 1) * m + s for s in range(m)), mat, list(section))
    return g.shade(crease)


def tube(path, r=0.01, segs=10, mat="chrome", closed=False, cap=True, smooth_n=0, taper=None) -> Geo:
    """Round tube. smooth_n > 0 first runs the path through a spline."""
    if _K < 1:
        segs = max(4 if r < 0.004 else 6, int(segs * _K + 0.5))
        smooth_n = max(5, int(smooth_n * _K)) if smooth_n else 0
        if closed and not smooth_n and len(path) > 24:
            path = list(path)[::2]
    if smooth_n:
        path = spline_pts(path, smooth_n, closed)
    return sweep(path, circle(0, 0, r, segs), mat, closed, None, cap, taper, 50.0)


def bar(a, b, r=0.01, segs=10, mat="chrome", cap=True) -> Geo:
    return tube([V(a), V(b)], r, segs, mat, cap=cap)


def fillet_path(pts, r: float, segs: int = 6) -> List[Vector]:
    """Round the corners of a 3D polyline: bent-tube centre lines."""
    pts = [V(p) for p in pts]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        u, w = (a - b), (c - b)
        ang = u.angle(w)
        if ang > pi - 0.02:
            out.append(b)
            continue
        t = min(r / math.tan(ang / 2), 0.48 * u.length, 0.48 * w.length)
        p0, p1 = b + u.normalized() * t, b + w.normalized() * t
        for k in range(segs + 1):                # quadratic arc: fine for tubes
            s = k / segs
            out.append(p0 * (1 - s) ** 2 + b * (2 * s * (1 - s)) + p1 * s * s)
    out.append(pts[-1])
    return out


def lathe(profile: Sequence[P2], segs=32, mat="steel", axis="x", a0=0.0, a1=TAU, crease=35.0,
          mats: Optional[Sequence[str]] = None) -> Geo:
    """Revolve (radius, height) pairs. Outward normal is to the RIGHT of travel
    along +height, i.e. list an outer wall in order of increasing height."""
    g = Geo()
    segs = _segs(segs)
    full = abs(a1 - a0 - TAU) < 1e-6
    k = segs if full else segs + 1
    prof = [(max(r, 0.0), h) for r, h in profile]
    m = len(prof)
    acc = [0.0]
    for a, b in zip(prof, prof[1:]):
        acc.append(acc[-1] + math.dist(a, b))
    for i in range(k):
        t = a0 + (a1 - a0) * i / segs
        c, s = math.cos(t), math.sin(t)
        for r, h in prof:
            if axis == "x":
                g.v.append(V((h, r * c, r * s)))
            elif axis == "y":
                g.v.append(V((r * s, h, r * c)))
            else:
                g.v.append(V((r * c, r * s, h)))
    rmax = max(r for r, _ in prof)
    for i in range(segs):
        j = (i + 1) % k if full else i + 1
        ua, ub = rmax * (a1 - a0) * i / segs, rmax * (a1 - a0) * (i + 1) / segs
        for p in range(m - 1):
            ra, rb = prof[p][0], prof[p + 1][0]
            if ra < 1e-7 and rb < 1e-7:
                continue
            mt = mats[p] if mats else mat
            a, b, c, d = i * m + p, j * m + p, j * m + p + 1, i * m + p + 1
            if ra < 1e-7:
                g.face((a, c, d), mt, [(ua, acc[p]), (ub, acc[p + 1]), (ua, acc[p + 1])])
            elif rb < 1e-7:
                g.face((a, b, d), mt, [(ua, acc[p]), (ub, acc[p]), (ua, acc[p + 1])])
            else:
                g.face((a, b, c, d), mt, [(ua, acc[p]), (ub, acc[p]), (ub, acc[p + 1]), (ua, acc[p + 1])])
    return g.shade(crease)


def fill(outer: Sequence[P2], holes=(), mat="steel", step: Optional[float] = None, z=0.0) -> Geo:
    """Flat polygon with holes in the XY plane, facing +Z."""
    st = step or 1e3
    return trim_patch(lambda u, v: V((u, v, z)), outer, holes, mat=mat, step=(st, st),
                      us=None if step else [], vs=None if step else [], edge_step=st)


def extrude(outer: Sequence[P2], depth: float, holes=(), mat="steel", bevel=0.0, side_mat=None,
            crease=35.0, back=True, bevel_segs=2) -> Geo:
    """Prism of a polygon from z=-depth/2 to +depth/2 with rounded bevels."""
    outer = ccw(outer)
    holes = [ccw(h)[::-1] for h in holes]
    sm = side_mat or mat
    g = Geo()
    h = depth / 2
    bevel = min(bevel, h * 0.98)
    if _K < 1:
        bevel_segs = 1
        if max(p[0] for p in outer) - min(p[0] for p in outer) < 0.06:
            bevel = 0.0
        outer, holes = _thin(outer, True, 0.0012), [_thin(x, True, 0.0012) for x in holes]
    steps = [(0.0, h)]
    if bevel > 0:
        steps = [(bevel * (1 - math.sin(a)), h - bevel * (1 - math.cos(a)))
                 for a in linspace(0, pi / 2, bevel_segs + 1)]
    rows = steps + [(d, -z) for d, z in reversed(steps)]
    if len(rows) > 1 and rows[len(steps) - 1] == rows[len(steps)]:
        rows.pop(len(steps))
    d0 = rows[0][0]
    front = fill(offset_poly(outer, d0) if d0 else outer,
                 [offset_poly(x, d0)[::-1] if d0 else x[::-1] for x in holes], mat, z=h)
    g.add(front)
    if back:
        g.add(front.copy().xf(Matrix.Diagonal((1, 1, -1, 1))))
    for loop in [outer] + holes:
        n, o = len(loop), len(g.v)
        per = [0.0]
        for i in range(n):
            per.append(per[-1] + math.dist(loop[i], loop[(i + 1) % n]))
        for d, z in rows:
            g.v.extend(V((x, y, z)) for x, y in (offset_poly(loop, d) if d else loop))
        for r in range(len(rows) - 1):
            for i in range(n):
                j = (i + 1) % n
                a, b = o + r * n + i, o + r * n + j
                g.face((a, a + n, b + n, b), sm,
                       [(per[i], rows[r][1]), (per[i], rows[r + 1][1]),
                        (per[i + 1], rows[r + 1][1]), (per[i + 1], rows[r][1])])
    for i in range(len(g.n)):
        g.n[i] = None
    return g.shade(crease)


def rbox(w, h, d, r=0.01, segs=2, mat="steel", flat=1) -> Geo:
    """Rounded box centred on the origin (x=w, y=h, z=d)."""
    hx, hy, hz = w / 2, h / 2, d / 2
    r = min(r, hx * 0.999, hy * 0.999, hz * 0.999)
    if _K < 1:
        segs = 1
        if max(w, h, d) < 0.13:                  # small hardware: plain box
            g = Geo()
            g.v = [V((x, y, z)) for x in (-hx, hx) for y in (-hy, hy) for z in (-hz, hz)]
            for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
                g.face(f, mat)
            return g.shade(30)

    def ticks(a):
        t = [(-a + r - r * math.tan(pi / 4 * (1 - i / segs))) for i in range(segs + 1)]
        inner = [lerp(-a + r, a - r, i / flat) for i in range(1, flat)]
        return t + inner + [-x for x in reversed(t)]

    g = Geo()
    axes = ((0, 1, 2), (1, 2, 0), (2, 0, 1))
    half = (hx, hy, hz)
    for ax, ay, az in axes:
        ta, tb = ticks(half[ax]), ticks(half[ay])
        for sgn in (1, -1):
            o = len(g.v)
            for b in tb:
                for a in ta:
                    p = [0.0] * 3
                    p[ax], p[ay], p[az] = a, b, sgn * half[az]
                    q = V((clamp(p[i], -half[i] + r, half[i] - r) for i in range(3)))
                    n = (V(p) - q)
                    n = n.normalized() if n.length > 1e-12 else V((0, 1, 0))
                    g.v.append(q + n * r)
            na = len(ta)
            for j in range(len(tb) - 1):
                for i in range(na - 1):
                    a, b, c, e = o + j * na + i, o + j * na + i + 1, o + (j + 1) * na + i + 1, o + (j + 1) * na + i
                    idx = (a, b, c, e) if sgn > 0 else (a, e, c, b)
                    g.face(idx, mat, [(g.v[k][ax], g.v[k][ay]) for k in idx])
    return g.shade(42.0)


def ellipsoid(rx, ry, rz, segs=16, rings=10, mat="steel", t0=0.0, t1=pi) -> Geo:
    """Axis +Z; t0..t1 is the polar range (t1 = pi/2 gives the +Z dome)."""
    rings = rings if _K >= 1 else max(3, int(rings * _K))
    prof = [(math.sin(t1 + (t0 - t1) * i / rings), math.cos(t1 + (t0 - t1) * i / rings)) for i in range(rings + 1)]
    return lathe(prof, segs, mat, "z", crease=80).scale(rx, ry, rz)


def helix(r, wire, length, turns, mat="spring", seg_per_turn=12, wsegs=6, prog=0.0) -> Geo:
    """Spring along +Y from 0 to length, with flat-ground end turns."""
    if _K < 1:
        seg_per_turn, wsegs = 7, 4
    n = int(turns * seg_per_turn)
    pts = []
    for i in range(n + 1):
        t = i / n
        a = t * turns * TAU
        y = wire + (length - 2 * wire) * (t + prog * math.sin(t * pi) * (t - 0.5) * 0.5)
        pts.append((r * math.cos(a), y, r * math.sin(a)))
    return sweep(pts, circle(0, 0, wire, wsegs), mat, up=(0, 1, 0), crease=70)


def hexbolt(r=0.006, h=0.005, mat="bolt") -> Geo:
    """Chamfered hex head sitting on z=0, facing +Z."""
    pr = [(r, 0.0), (r, h * 0.72), (r * 0.82, h), (0.0, h)] if _K >= 1 else [(r, 0.0), (r, h), (0.0, h)]
    return lathe(pr, 6, mat, "z", crease=25)


def bolts(places: Iterable[Tuple[Sequence[float], Sequence[float]]], r=0.006, h=0.005, mat="bolt") -> Geo:
    """Hex heads at (position, outward normal) pairs."""
    g, src = Geo(), hexbolt(r, h, mat)
    for p, n in places:
        g.add(src.copy().xf(look(p, n)))
    return g


def look(pos, normal, up=(0, 1, 0)) -> Matrix:
    """4x4 placing +Z along `normal` at `pos`, +Y toward `up`."""
    n = V(normal).normalized()
    u = V(up)
    if abs(n.dot(u.normalized())) > 0.98:
        u = V((0, 0, 1)) if abs(n.z) < 0.9 else V((1, 0, 0))
    y = (u - n * u.dot(n)).normalized()
    m = Matrix((y.cross(n), y, n)).transposed().to_4x4()
    m.translation = V(pos)
    return m


def align(a, b, up=(0, 0, 1)) -> Matrix:
    """4x4 mapping +Y from the origin along a -> b, placed at a."""
    a, b = V(a), V(b)
    y = (b - a).normalized()
    u = V(up)
    if abs(y.dot(u.normalized())) > 0.98:
        u = V((1, 0, 0))
    z = (u - y * u.dot(y)).normalized()
    m = Matrix((y.cross(z), y, z)).transposed().to_4x4()
    m.translation = a
    return m


def grid(S: Surface, us, vs, mat="paint", sign=1.0, crease=40.0, closed_u=False) -> Geo:
    """Plain structured patch for untrimmed surfaces."""
    g = Geo()
    nv = len(vs)
    for u in us:
        g.v.extend(S(u, v) for v in vs)
    nu = len(us)
    for i in range(nu if closed_u else nu - 1):
        j = (i + 1) % nu
        for k in range(nv - 1):
            idx = (i * nv + k, j * nv + k, j * nv + k + 1, i * nv + k + 1)
            uv = [(us[i], vs[k]), (us[j], vs[k]), (us[j], vs[k + 1]), (us[i], vs[k + 1])]
            if sign < 0:
                idx, uv = idx[::-1], uv[::-1]
            g.face(idx, mat, uv)
    return g.shade(crease)


def thicken(g: Geo, t: float, mat: Optional[str] = None) -> Geo:
    """Closed shell: inner copy offset by -t along averaged normals plus rim."""
    acc: Dict[int, Vector] = {}
    for f, n in zip(g.f, g.n):
        for i, x in zip(f, n):
            acc[i] = acc.get(i, V((0, 0, 0))) + x
    key = {i: tuple(round(c * 2e4) for c in g.v[i]) for i in acc}
    byp: Dict[tuple, Vector] = {}
    for i, n in acc.items():
        byp[key[i]] = byp.get(key[i], V((0, 0, 0))) + n
    inner = Geo()
    inner.v = [v - byp[key[i]].normalized() * t if i in key else v.copy() for i, v in enumerate(g.v)]
    for f, m, u, n in zip(g.f, g.m, g.uv, g.n):
        inner.face(f[::-1], mat or m, u[::-1], tuple(-x for x in reversed(n)))
    cnt: Dict[frozenset, int] = {}
    for f in g.f:
        for a, b in zip(f, f[1:] + f[:1]):
            k = frozenset((key[a], key[b]))
            cnt[k] = cnt.get(k, 0) + 1
    out = g.copy()
    o = len(out.v)
    out.add(inner)
    for f, m in zip(g.f, g.m):
        for a, b in zip(f, f[1:] + f[:1]):
            if key[a] != key[b] and cnt[frozenset((key[a], key[b]))] == 1:
                out.face((b, a, a + o, b + o), mat or m)
    return out.shade(38)


# ==========================================================================
# Text and draping
# ==========================================================================
def glyph_mesh(contours: Sequence[Sequence[P2]], mat="decal", step: Optional[float] = None) -> Geo:
    """Triangulate overlapping glyph contours with the non-zero rule (+Z up)."""
    pts, edges = [], []
    xs = [x for c in contours for x, _ in c]
    ys = [y for c in contours for _, y in c]
    for c in contours:
        c = resample(c, step) if step else list(c)
        o = len(pts)
        pts.extend(V(p) for p in c)
        edges.extend((o + i, o + (i + 1) % len(c)) for i in range(len(c)))
    if step:
        for x in linspace(min(xs), max(xs), max(2, int((max(xs) - min(xs)) / step))):
            pts.extend(V((x, y)) for y in linspace(min(ys), max(ys), max(2, int((max(ys) - min(ys)) / step))))
    vc, _e, fc = delaunay_2d_cdt(pts, edges, [], 0, 1e-7)[:3]
    boxes = [(min(p[0] for p in c), max(p[0] for p in c), min(p[1] for p in c), max(p[1] for p in c), c)
             for c in contours]
    g = Geo()
    g.v = [V((p.x, p.y, 0.0)) for p in vc]
    up = V((0, 0, 1))
    for f in fc:
        x = sum(vc[i].x for i in f) / 3
        y = sum(vc[i].y for i in f) / 3
        w = 0
        for x0, x1, y0, y1, c in boxes:
            if not (x0 <= x <= x1 and y0 <= y <= y1):
                continue
            for i in range(len(c)):
                (ax, ay), (bx, by) = c[i - 1], c[i]
                if (ay <= y) != (by <= y):
                    s = (bx - ax) * (y - ay) - (x - ax) * (by - ay)
                    if ay <= y and s > 0:
                        w += 1
                    elif ay > y and s < 0:
                        w -= 1
        if w == 0:
            continue
        a, b, c = (vc[i] for i in f)
        ar = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
        if abs(ar) < 1e-12:
            continue
        idx = f if ar > 0 else f[::-1]
        g.face(idx, mat, [(vc[i].x, vc[i].y) for i in idx], (up, up, up))
    return g


def text_geo(text: str, script: str, cache_dir: str, height=0.1, max_width=None, mat="decal",
             steps=4, step=None, mirrored=False) -> Geo:
    """Shaped text centred on the origin in the XY plane, facing +Z.

    `height` is the visible ink height of the whole string.
    """
    from . import indic_text

    steps = steps if _K >= 1 else 2
    cs, _w = indic_text.text_contours(text, script, cache_dir, steps)
    x0, x1 = min(p[0] for c in cs for p in c), max(p[0] for c in cs for p in c)
    y0, y1 = min(p[1] for c in cs for p in c), max(p[1] for c in cs for p in c)
    k = height / (y1 - y0)
    if max_width and (x1 - x0) * k > max_width:
        k = max_width / (x1 - x0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    cs = [[((x - cx) * k, (y - cy) * k) for x, y in c] for c in cs]
    g = glyph_mesh(cs, mat, step)
    return g.mirror_x() if mirrored else g


def drape(g: Geo, target: BVHTree, direction, lift=0.002, reach=3.0) -> Geo:
    """Project geometry onto a mesh along `direction`; misses are dropped."""
    d = V(direction).normalized()
    new: List[Optional[Vector]] = []
    nor: List[Optional[Vector]] = []
    for v in g.v:
        loc, n, _i, _dist = target.ray_cast(v - d * reach * 0.5, d, reach)
        if loc is None:
            new.append(None)
            nor.append(None)
            continue
        n = n if n.dot(d) < 0 else -n
        new.append(loc + n * lift)
        nor.append(n)
    out = Geo()
    out.v = [p if p is not None else V((0, 0, 0)) for p in new]
    for f, m, u in zip(g.f, g.m, g.uv):
        if all(new[i] is not None for i in f):
            out.face(f, m, u, tuple(nor[i] for i in f))
    return out


# ==========================================================================
# Rig: named nodes -> Blender objects
# ==========================================================================
SPEC_TO_BL = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))     # (x, y, z) -> (x, -z, y)


class Node:
    def __init__(self, name, parent, pivot, rot, accessory=False):
        self.name, self.parent, self.accessory = name, parent, accessory
        self.world = Matrix.Translation(V(pivot)) @ (rot.to_4x4() if rot is not None else Matrix.Identity(4))
        self.pose = Matrix.Identity(4)
        self.geo = Geo()


class Rig:
    """Vehicle hierarchy. Geometry is added in rest-pose world (spec) space."""

    def __init__(self, key: str, detail: str = "hero"):
        set_detail(detail)
        self.key = key
        self.nodes: Dict[str, Node] = {}
        self.node("Vehicle_Root", None)

    def node(self, name, parent: Optional[str] = "Vehicle_Root", pivot=(0, 0, 0), rot: Optional[Matrix] = None,
             accessory=False) -> Node:
        n = Node(name, parent, pivot, rot, accessory)
        self.nodes[name] = n
        return n

    def add(self, name: str, *geos: Geo) -> Node:
        if name not in self.nodes:
            self.node(name)
        self.nodes[name].geo.add(*geos)
        return self.nodes[name]

    def pose(self, name: str, axis: str, angle: float) -> None:
        """Extra rotation in the node's own axes (spec frame)."""
        n = self.nodes[name]
        n.pose = n.pose @ Matrix.Rotation(angle, 4, axis.upper())

    def pose_matrix(self, name: str, m: Matrix) -> None:
        self.nodes[name].pose = self.nodes[name].pose @ m.to_4x4()

    def world(self, name: str) -> Matrix:
        n = self.nodes[name]
        if n.parent is None:
            return n.world @ n.pose
        p = self.nodes[n.parent]
        return self.world(n.parent) @ p.world.inverted() @ n.world @ n.pose

    def posed_min_y(self, names: Sequence[str]) -> float:
        lo = 1e9
        for name in names:
            n = self.nodes[name]
            m = self.world(name) @ n.world.inverted()
            lo = min(lo, min((m @ v).y for v in n.geo.v))
        return lo

    def tris(self) -> int:
        return sum(n.geo.tris() for n in self.nodes.values())

    def build(self, material_of: Callable[[str], object], collection=None):
        """Create Blender objects; returns {node name: object}."""
        import bpy  # type: ignore

        col = collection or bpy.context.scene.collection
        c4 = SPEC_TO_BL.to_4x4()
        objs = {}
        for name, n in self.nodes.items():
            data = _mesh(name, n, material_of) if n.geo.f else None
            ob = bpy.data.objects.new(name, data)
            if data is None:
                ob.empty_display_size = 0.15
            ob["isAccessory"] = bool(n.accessory)
            col.objects.link(ob)
            objs[name] = ob
        for name, n in self.nodes.items():
            local = n.world @ n.pose
            if n.parent:
                objs[name].parent = objs[n.parent]
                local = self.nodes[n.parent].world.inverted() @ local
            objs[name].matrix_local = c4 @ local @ c4.inverted()
        root = objs["Vehicle_Root"]
        root["vehicle"] = self.key
        bpy.context.view_layer.update()
        return objs


def _mesh(name: str, node: Node, material_of):
    import bpy  # type: ignore

    g = node.geo
    inv = node.world.inverted()
    index: Dict[tuple, int] = {}
    verts, remap = [], []
    for v in g.v:
        p = inv @ v
        k = (round(p.x * 1e5), round(p.y * 1e5), round(p.z * 1e5))
        if k not in index:
            index[k] = len(verts)
            verts.append((p.x, -p.z, p.y))
        remap.append(index[k])
    rot = inv.to_3x3()
    faces, mats, uvs, nors = [], [], [], []
    seen = set()
    for f, m, u, n in zip(g.f, g.m, g.uv, g.n):
        idx, uu, nn = [], [], []
        for k, i in enumerate(f):
            j = remap[i]
            if j in idx:
                continue
            idx.append(j)
            uu.append(u[k])
            nn.append(n[k])
        if len(idx) < 3:
            continue
        a, b, c = (V(verts[idx[k]]) for k in (0, 1, 2))
        if len(idx) == 3 and (b - a).cross(c - a).length < 1e-11:
            continue
        ident = tuple(sorted(idx))
        if ident in seen:
            continue
        seen.add(ident)
        faces.append(idx)
        mats.append(m)
        uvs.extend(uu)
        for x in nn:
            r = rot @ x
            nors.append((r.x, -r.z, r.y))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    slots = sorted(set(mats))
    for s in slots:
        me.materials.append(material_of(s))
    order = {s: i for i, s in enumerate(slots)}
    me.polygons.foreach_set("material_index", [order[m] for m in mats])
    me.polygons.foreach_set("use_smooth", [True] * len(faces))
    layer = me.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", [c for uv in uvs for c in uv])
    me.update()
    me.normals_split_custom_set(nors)
    return me


def world_bounds(objs, exclude=()) -> Tuple[Vector, Vector]:
    """Spec-frame bounds of evaluated Blender objects, skipping named subtrees."""
    lo, hi = V((1e9,) * 3), V((-1e9,) * 3)
    for ob in objs:
        if ob.type != "MESH":
            continue
        p, skip = ob, False
        while p is not None:
            skip = skip or p.name in exclude
            p = p.parent
        if skip:
            continue
        mw = ob.matrix_world
        for vert in ob.data.vertices:
            w = mw @ vert.co
            s = (w.x, w.z, -w.y)
            for i in range(3):
                lo[i] = min(lo[i], s[i])
                hi[i] = max(hi[i], s[i])
    return lo, hi
