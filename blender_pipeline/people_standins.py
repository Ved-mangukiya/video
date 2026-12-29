"""Posed, clothed people for Blender sets, from the CC0 MakeHuman data in src/humans/humanData.json.

They are stand-ins: the same bodies the Three.js previz uses, on a real armature, so blocking, scale and
eyelines match. For final frames replace them with MPFB2 heroes (`character_mpfb2_rig.py`); every object
made here carries the custom property `mk_standin`.

`solve_pose` ports the parts of src/humans/pose.ts needed here: walking with locked feet, and waiting on a
seat with the forearms on the knees. Everything is a pure function of time.
"""
from __future__ import annotations

import base64
import json
import math
import os
import random
from array import array

import bpy  # type: ignore
from mathutils import Matrix, Quaternion, Vector  # type: ignore

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "humans", "humanData.json")
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
TO_BL = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))      # (x, y, z) -> (x, -z, y)
_cache: dict = {}


def _ints(text, code):
    a = array(code)
    a.frombytes(base64.b64decode(text))
    return a


def _data():
    if not _cache:
        with open(DATA, encoding="utf-8") as fh:
            d = json.load(fh)
        _cache.update(
            bones=d["bones"], parents=d["parents"], raw=d, at={b: i for i, b in enumerate(d["bones"])},
            index=_ints(d["skinIndex"], "B"), weight=_ints(d["skinWeight"], "B"),
            tights=_ints(d["groups"]["tights"]["quads"], "H"))
        for name in ("body", "eyes"):
            g = d["groups"][name]
            corner = _ints(g["cornerVert"], "H")
            _cache[name] = [corner[c] for c in _ints(g["quads"], "H")]
    return _cache


class Person:
    def __init__(self, name):
        d = _data()
        raw = d["raw"]["cast"][name]
        p = _ints(raw["positions"], "h")
        q = d["raw"]["quant"]
        self.name, self.height, self._sole = name, raw["height"], {}
        self.rest = [V((p[i] / q, p[i + 1] / q, p[i + 2] / q)) for i in range(0, len(p), 3)]
        self.heads = [V(raw["heads"][i:i + 3]) for i in range(0, len(raw["heads"]), 3)]
        self.tails = [V(raw["tails"][i:i + 3]) for i in range(0, len(raw["tails"]), 3)]

    def head(self, bone):
        return self.heads[_data()["at"][bone]]

    def sole(self, side):
        """Lowest point of the foot in each centimetre from heel to toe."""
        if side not in self._sole:
            sg, low = 1 if side == "L" else -1, {}
            for v in self.rest:
                if v.x * sg > 0 and v.y < 0.05 and (round(v.z * 100) not in low or v.y < low[round(v.z * 100)].y):
                    low[round(v.z * 100)] = v
            self._sole[side] = list(low.values())
        return self._sole[side]


# --------------------------------------------------------------------------
# Pose
# --------------------------------------------------------------------------
def lerp(a, b, t):
    return a + (b - a) * t


def _smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def _frame(d, side):
    d = d.normalized()
    n = (side - d * side.dot(d)).normalized()
    return Matrix((d, n, d.cross(n))).transposed()


def _align(d0, n0, d1, n1):
    return (_frame(d1, n1) @ _frame(d0, n0).transposed()).to_quaternion()


def _two_bone(root, target, a, b, pole):
    line = target - root
    dist = min(max(line.length, abs(a - b) + 1e-3), (a + b) * 0.9995)
    line.normalize()
    out = line.cross(pole).normalized().cross(line).normalized()
    c = (a * a + dist * dist - b * b) / (2 * a * dist)
    return root + line * (a * c) + out * (a * math.sqrt(max(0.0, 1 - c * c))), root + line * dist


def _leg(p):
    return (p.head("upperleg01.L") - p.head("lowerleg01.L")).length + (p.head("lowerleg01.L") - p.head("foot.L")).length


def stride_period(p, speed):
    leg = _leg(p)
    return 1.55 * leg * math.sqrt(speed / (1.32 * math.sqrt(leg / 0.85))) / speed


def solve_pose(p, action, time, speed=0.8, seat=0.44, stoop=0.0, look=(0.0, 0.0), phase=0.0, sole=0.0):
    """`sole` is the thickness of the shoe under the skin. (world delta rotation, joint position) per bone, in the figure's own +Y-up, +Z-forward frame."""
    d = _data()
    at, parents, rest = d["at"], d["parents"], p.heads
    n = len(rest)
    rot = [Quaternion() for _ in range(n)]
    joint = [v.copy() for v in rest]
    q = lambda axis, a: Quaternion(axis, a)

    def place(i):
        k = parents[i]
        joint[i] = rot[k] @ (rest[i] - rest[k]) + joint[k]

    def fk(b, r):
        i = at[b]
        place(i)
        rot[i] = r
    walk = action == "walk"
    leg, k = _leg(p), p.height / 1.75
    T = stride_period(p, speed) if walk else 1.0
    cyc = (time / T + phase) % 1.0
    breath = math.sin(time * 1.55 + phase * math.tau)
    drop = (-0.028 * leg - 0.012 * k * math.cos(cyc * 4 * math.pi)) if walk else seat + 0.085 * k - p.head("upperleg01.L").y
    root = at["root"]
    joint[root] = joint[root] + V((0.016 * k * math.sin(cyc * math.tau + 0.6) if walk else 0.0, drop, 0.0))
    yaw = 0.09 * math.cos(cyc * math.tau) if walk else 0.0
    rot[root] = q(Y, yaw) @ (q(Z, 0.03 * math.sin(cyc * math.tau)) if walk else q(X, stoop * 0.25))
    lean = stoop + (0.035 if walk else 0.10) + breath * (0.006 if walk else 0.010)
    for i, b in enumerate(("spine05", "spine04", "spine03", "spine02", "spine01")):
        t = (i + 1) / 5
        fk(b, q(Y, yaw * (1 - 1.9 * t)) @ q(X, lean * t))
    chest = rot[at["spine01"]]
    headq = q(Y, look[1]) @ q(X, look[0])
    for i, b in enumerate(("neck01", "neck02", "neck03")):
        fk(b, chest.slerp(headq, 0.2 + i * 0.25))
    fk("head", headq)
    fk("jaw", headq)

    duty, stride = 0.62, speed * T
    for s, sg in (("L", 1), ("R", -1)):
        u1, u2, l1, l2, foot, toe = (at[b + s] for b in ("upperleg01.", "upperleg02.", "lowerleg01.", "lowerleg02.", "foot.", "toe3-1."))
        place(u1)
        hip, ball0 = joint[u1], rest[toe]
        ball = V((sg * (0.055 if walk else 0.13) * k, ball0.y, ball0.z - rest[foot].z + rest[root].z))
        pitch = bend = lift = 0.0
        if walk:
            f, push = (cyc + (0 if s == "L" else 0.5)) % 1.0, 0.95 * min(1.0, speed + 0.25)
            if f < duty:
                ball.z += stride * duty * (0.5 - f / duty)
                pitch = -0.3 * (1 - _smooth(f / 0.09)) if f < 0.09 else push * _smooth((f - 0.36) / (duty - 0.36)) if f > 0.36 else 0.0
            else:
                g = (f - duty) / (1 - duty)
                ball.z += stride * duty * (-0.5 + _smooth(g))
                pitch = push + (-0.3 - push) * _smooth(g * 1.15)
                lift = 0.055 * k * math.sin(math.pi * g)
            if pitch > 0:
                bend = -pitch * lerp(0.95, 0.4, _smooth((f - duty) / 0.12))       # the toes let go after they leave the floor
        else:
            ball.z += (rest[u1] - rest[l1]).length * 0.98 + (0.05 * k if s == "R" else 0.0)
        footq = q(Y, sg * (0.09 if walk else 0.2) - sg * 0.12) @ q(X, pitch)
        ankle = footq @ (rest[foot] - ball0) + ball
        ankle.y += lift
        if pitch < 0:
            ankle.y = lift + rest[foot].y + math.sin(-pitch) * 0.05 * k * 0.6
        if walk and hasattr(p, "sole"):          # neither heel nor toe may go through the floor
            toeq = footq @ q(X, bend)
            tip = ankle + footq @ (ball0 - rest[foot])
            low = min((tip + toeq @ (v - ball0) if v.z > ball0.z else ankle + footq @ (v - rest[foot])).y for v in p.sole(s)) - sole
            ankle.y -= min(0.0, low)
        pole = V((sg * 0.1, 0.0 if walk else 0.6, 1)).normalized()
        mid, end = _two_bone(hip, ankle, (rest[u1] - rest[l1]).length, (rest[l1] - rest[foot]).length, pole)
        s0 = (rest[foot] - rest[u1]).cross(V((sg * 0.12, 0, 1))).normalized()
        s1 = (end - hip).cross(pole).normalized()
        thigh = _align(rest[l1] - rest[u1], s0, mid - hip, s1)
        shin = _align(rest[foot] - rest[l1], s0, end - mid, s1)
        rot[u1] = thigh
        place(u2)
        rot[u2] = thigh
        joint[l1], rot[l1] = mid, shin
        place(l2)
        rot[l2] = shin
        joint[foot], rot[foot] = end, footq
        place(toe)
        rot[toe] = footq @ q(X, bend)

    swing = math.cos(cyc * math.tau) * min(0.42, 0.16 + speed * 0.2) if walk else 0.0
    knee = joint[at["lowerleg01.L"]]
    for s, sg in (("L", 1), ("R", -1)):
        cl, sh, u1, u2, l1, l2, wr = (at[b + s] for b in ("clavicle.", "shoulder01.", "upperarm01.", "upperarm02.", "lowerarm01.", "lowerarm02.", "wrist."))
        place(cl)
        rot[cl] = chest @ q(Z, sg * (0.012 * breath - 0.09))
        place(sh)
        rot[sh] = rot[cl] @ q(Z, -sg * 0.17)
        place(u1)
        A, B = (rest[u1] - rest[l1]).length, (rest[l1] - rest[wr]).length
        if walk:
            fwd = -0.05 + (-swing if s == "L" else swing)
            flex = fwd + 0.24 + max(0.0, fwd + 0.05) * 0.7
            target = joint[u1] + chest @ V((sg * 0.12, -math.cos(fwd), math.sin(fwd))).normalized() * A \
                + chest @ V((sg * 0.04, -math.cos(flex), math.sin(flex))).normalized() * B
            pole, grip = chest @ V((sg * 0.45, 0, -1)), 0.42
        else:                                   # forearms on the knees, hands loosely together
            target = V((sg * 0.042 * k, knee.y + 0.075 * k, knee.z + 0.055 * k + (0.012 if s == "L" else 0.0)))
            pole, grip = V((sg * 1.0, -0.35, -0.25)), 0.75
        mid, end = _two_bone(joint[u1], target, A, B, pole)
        s0 = (rest[wr] - rest[u1]).cross(rest[l1] - rest[u1]).normalized()
        s1 = (end - joint[u1]).cross(pole).normalized()
        up = _align(rest[l1] - rest[u1], s0, mid - joint[u1], s1)
        fore = _align(rest[wr] - rest[l1], s0, end - mid, s1)
        rot[u1] = up
        place(u2)
        rot[u2] = up
        joint[l1], rot[l1] = mid, fore
        hand = fore.copy()
        place(l2)
        rot[l2] = fore
        joint[wr], rot[wr] = end, hand
        across = rest[at["finger5-1." + s]] - rest[at["finger2-1." + s]]
        for f in range(1, 6):
            bones = [at["finger%d-%d.%s" % (f, j, s)] for j in (1, 2, 3)]
            along = (rest[bones[1]] - rest[bones[0]]).normalized()
            if f == 1:
                hinge = (-across.normalized()).cross(along).cross(along).normalized()
            else:
                hinge = along.cross(across.cross(along) * sg).normalized()
            turn, r = (0.35 if f == 1 else 0.85 + 0.08 * f) * grip, hand.copy()
            for j, i in enumerate(bones):
                r = r @ q(hinge, turn * (1.0 if j == 1 else 0.7))
                place(i)
                rot[i] = r
    for s in ("L", "R"):
        fk("eye." + s, headq)
        fk("orbicularis03." + s, headq)
    return rot, joint


# --------------------------------------------------------------------------
# Meshes
# --------------------------------------------------------------------------
def _region(p, v):
    d = _data()
    w = {"arm": 0, "leg": 0, "foot": 0, "head": 0, "torso": 0}
    for j in range(4):
        b = d["bones"][d["index"][v * 4 + j]]
        kind = ("arm" if b.startswith(("upperarm", "lowerarm", "wrist", "finger")) else
                "foot" if b.startswith(("foot", "toe")) else "leg" if b.startswith(("upperleg", "lowerleg")) else
                "head" if b.startswith(("head", "jaw", "eye", "orb", "neck")) else "torso")
        w[kind] += d["weight"][v * 4 + j]
    return max(w, key=w.get)


def _normals(pos, quads):
    out = {}
    for f in quads:
        a, b, c, e = (pos[i] for i in f)
        n = (c - a).cross(e - b)
        for i in f:
            out[i] = out.get(i, V((0, 0, 0))) + n
    return {i: n.normalized() for i, n in out.items()}


def _relax(pos, quads, passes, keep=0.0):
    near = {}
    for f in quads:
        for a, b in zip(f, f[1:] + f[:1]):
            near.setdefault(a, set()).add(b)
            near.setdefault(b, set()).add(a)
    for _ in range(passes):
        pos = {i: pos[i].lerp(sum((pos[j] for j in sorted(near[i])), V((0, 0, 0))) / len(near[i]), 0.5 * (1 - keep)) for i in pos}
    return pos


def _quads(flat):
    return [tuple(flat[i:i + 4]) for i in range(0, len(flat), 4)]


def _skinned(name, p, pos, quads, mats, face_mat, arm, col, subsurf=1, thick=0.0):
    d = _data()
    ids = sorted(pos)
    at = {v: i for i, v in enumerate(ids)}
    me = bpy.data.meshes.new(name)
    me.from_pydata([TO_BL @ pos[v] for v in ids], [], [tuple(at[i] for i in f) for f in quads])
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", face_mat or [0] * len(quads))
    me.polygons.foreach_set("use_smooth", [True] * len(quads))
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    groups = [ob.vertex_groups.new(name=b) for b in d["bones"]]
    for v in ids:
        for j in range(4):
            w = d["weight"][v * 4 + j]
            if w:
                groups[d["index"][v * 4 + j]].add([at[v]], w / 255, "ADD")
    ob.modifiers.new("Armature", "ARMATURE").object = arm
    if thick:
        s = ob.modifiers.new("Thickness", "SOLIDIFY")
        s.thickness, s.offset = thick, -1.0
    if subsurf:
        s = ob.modifiers.new("Subdivision", "SUBSURF")
        s.levels = s.render_levels = subsurf
    ob.parent = arm
    ob["mk_standin"] = True
    return ob


def _strands(name, faces, pos, nor, count, comb, mat, arm, col, seed, width=0.00055, segs=4):
    """Combed hair as thin ribbons rooted on `faces`, bound to the head bone. comb(p, n, rnd) -> direction, length, lift."""
    rnd = random.Random(seed)
    area = [((pos[f[2]] - pos[f[0]]).cross(pos[f[3]] - pos[f[1]])).length for f in faces]
    vs, fs = [], []
    for f in rnd.choices(faces, area, k=count):
        u, v = rnd.random(), rnd.random()
        mix = lambda q: (q[f[0]] * (1 - u) + q[f[1]] * u) * (1 - v) + (q[f[3]] * (1 - u) + q[f[2]] * u) * v
        root, n = mix(pos), mix(nor).normalized()
        d, length, lift = comb(root, n, rnd)
        d = (d - n * d.dot(n)).normalized()
        d = (d + V((rnd.gauss(0, 0.16), rnd.gauss(0, 0.10), rnd.gauss(0, 0.16)))).normalized()
        side = d.cross(n).normalized()
        length *= rnd.uniform(0.7, 1.15)
        base = len(vs)
        for i in range(segs + 1):
            t = i / segs
            # rises off the scalp, then lies along it and follows the curve of the skull
            q = root + d * (length * t) + n * (lift * math.sin(min(1.0, t * 1.7) * math.pi / 2) - length * length * t * t * 4.2)
            w = side * (width * (1 - 0.75 * t) / 2)
            vs += [TO_BL @ (q - w), TO_BL @ (q + w)]
        fs += [(base + 2 * i, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2) for i in range(segs)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.materials.append(mat)
    me.polygons.foreach_set("use_smooth", [True] * len(fs))
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    ob.vertex_groups.new(name="head").add(list(range(len(vs))), 1.0, "ADD")
    ob.modifiers.new("Armature", "ARMATURE").object = arm
    ob.parent = arm
    ob["mk_standin"] = True
    return ob


def make_person(name, who, col, mats, sleeve=0.75, tunic=False, bun=False):
    """Armature plus skin, eyes, hair, top, trousers. mats: skin, eye, hair, top, trousers, shoe."""
    d, p = _data(), Person(who)
    data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, data)
    col.objects.link(arm)
    arm["mk_standin"] = True
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for i, b in enumerate(d["bones"]):
        e = data.edit_bones.new(b)
        e.head, e.tail = TO_BL @ p.heads[i], TO_BL @ p.tails[i]
        if (e.tail - e.head).length < 0.004:
            e.tail = e.head + V((0, 0, 0.02))
        if d["parents"][i] >= 0:
            e.parent = data.edit_bones[d["parents"][i]]
    bpy.ops.object.mode_set(mode="OBJECT")
    data.display_type = "STICK"

    body = _quads(d["body"])
    region = {v: _region(p, v) for v in sorted(set(d["body"]) | set(d["tights"]))}
    used = sorted({i for f in body for i in f})
    nor = _normals(p.rest, body)
    pos = {v: p.rest[v] + (nor[v] * 0.007 if region[v] == "foot" else V((0, 0, 0))) for v in used}
    neck, ankle = p.head("neck01").y, p.head("foot.L").y

    def arm_t(c):
        """0 to 1 along the upper arm, 1 to 2 along the forearm."""
        s = "L" if c.x > 0 else "R"
        a, b, e = p.head("upperarm01." + s), p.head("lowerarm01." + s), p.head("wrist." + s)
        lo = (c - b).dot(e - b) / (e - b).length_squared
        return 1 + lo if lo > 0 else (c - a).dot(b - a) / (b - a).length_squared

    def covered(v):
        """Skin well inside a garment is left out, so it can never show through."""
        q, r = p.rest[v], region[v]
        if r == "arm":
            return arm_t(q) < sleeve - 0.25
        return (r == "torso" and q.y < neck - 0.10 * p.height / 1.75) or (r == "leg" and q.y > ankle + 0.12 * p.height / 1.75)
    skin = [f for f in body if not all(covered(v) for v in f)]
    shoe = [1 if all(region[v] == "foot" for v in f) else 0 for f in skin]
    seen = {v for f in skin for v in f}
    _skinned(name + "_Skin", p, {v: q for v, q in pos.items() if v in seen}, skin, [mats["skin"], mats["shoe"]], shoe, arm, col)
    eyes = _quads(d["eyes"])
    iris = []
    for f in eyes:                               # dark iris around the forward axis of each eyeball
        c = sum((p.rest[v] for v in f), V((0, 0, 0))) / 4
        o = c - p.head("eye.L" if c.x > 0 else "eye.R")
        iris.append(1 if o.z > 0 and math.hypot(o.x, o.y) < 0.0068 * p.height / 1.75 else 0)
    _skinned(name + "_Eyes", p, {v: p.rest[v] for f in eyes for v in f}, eyes, [mats["eye"], mats["hair"]], iris, arm, col, 0)

    # hair: the scalp, lifted off the skull, with a short nape
    k = p.height / 1.75
    ey, crown = p.head("eye.L"), max(p.rest[v].y for v in used)
    ear = (p.head("neck03").z + ey.z) / 2 - 0.012 * k

    def scalp(c):
        t = (c.z - ear) / max(1e-6, ey.z - ear)     # 0 at the ear, 1 at the eye
        line = ey.y + (0.052 * k if t > 0.6 else -0.030 * k + 0.082 * k * _smooth(t / 0.6) if t > 0 else -0.062 * k)
        return c.y > line and region_head
    cap = []
    for f in body:
        region_head = all(region[v] == "head" for v in f)
        c = sum((p.rest[v] for v in f), V((0, 0, 0))) / 4
        if scalp(c) and not (abs(c.x) > 0.071 * k and c.y < ey.y + 0.03 * k):
            cap.append(f)
    hpos = {v: p.rest[v] + nor[v] * (0.0035 * k + 0.003 * _smooth((p.rest[v].y - ey.y) / (crown - ey.y))) for f in cap for v in f}
    hpos = _relax(hpos, cap, 3, 0.3)
    _skinned(name + "_Hair", p, hpos, cap, [mats["hair"]], None, arm, col, 1, 0.003)
    top_of = lambda q: _smooth((q.y - ey.y - 0.02 * k) / (0.075 * k))

    def comb(q, n, rnd):
        t = top_of(q)
        if bun:                                  # drawn back over the ears to the knot
            return V((-q.x * 1.6, ey.y - 0.005 * k - q.y, -0.16 * k)), 0.040 * k, 0.0035 * k
        s = -1 if q.x < -0.022 * k else 1        # side parting
        return V((s * t * 0.9, -0.75 * (1 - t), -0.40 + 0.25 * t)), (0.012 + 0.024 * t) * k, (0.002 + 0.007 * t) * k
    _strands(name + "_Hair_Strands", cap, hpos, nor, 15000, comb, mats["hair"], arm, col, 7 + len(who))
    brow = []
    for f in body:
        c = sum((p.rest[v] for v in f), V((0, 0, 0))) / 4
        a = abs(c.x) / k
        if 0.012 < a < 0.050 and abs(c.y - ey.y - (0.0175 + 0.004 * math.sin((a - 0.012) / 0.038 * 2.4)) * k) < 0.0042 * k and nor[f[0]].z > 0.25:
            brow.append(f)
    if brow:
        _strands(name + "_Brows", brow, p.rest, nor, 700, lambda q, n, r: (V((math.copysign(1, q.x), 0.18, 0)), 0.0065 * k, 0.0008 * k), mats["hair"], arm, col, 23, 0.00040, 2)
    if bun:
        back = min(p.rest[v].z for f in cap for v in f)
        me = bpy.data.meshes.new(name + "_Bun")
        n, m, vs, fs = 20, 12, [], []
        for i in range(m + 1):
            a = math.pi * i / m
            vs += [TO_BL @ (V((0.040 * math.sin(a) * math.cos(math.tau * j / n), 0.036 * math.sin(a) * math.sin(math.tau * j / n), 0.026 * math.cos(a))) * k
                            + V((0, ey.y - 0.005 * k, back - 0.016 * k))) for j in range(n)]
        fs = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(m) for j in range(n)]
        me.from_pydata(vs, [], fs)
        me.materials.append(mats["hair"])
        me.polygons.foreach_set("use_smooth", [True] * len(fs))
        ob = bpy.data.objects.new(name + "_Bun", me)
        col.objects.link(ob)
        ob.vertex_groups.new(name="head").add(list(range(len(vs))), 1.0, "ADD")
        ob.modifiers.new("Armature", "ARMATURE").object = arm
        ob.parent = arm
        ob["mk_standin"] = True

    # clothes: cut from the body-hugging "tights" hull, pushed out and relaxed so anatomy disappears
    hull = _quads(d["tights"])
    hn = _normals(p.rest, hull)
    hip = p.head("upperleg01.L").y
    waist = hip + (neck - hip) * 0.17
    top, legs = [], []
    hem = hip - (0.16 if tunic else 0.045) * k
    for f in hull:
        c = sum((p.rest[v] for v in f), V((0, 0, 0))) / 4
        kinds = {region[v] for v in f}
        if "arm" in kinds:
            if arm_t(c) < sleeve:
                top.append(f)
            continue
        if "head" not in kinds and c.y > hem and c.y < neck + 0.012 * k:
            top.append(f)
        if c.y < waist and c.y > ankle + 0.012 * k and "foot" not in kinds:
            legs.append(f)

    def cloth(faces, gap):
        ps = {v: p.rest[v] + hn[v] * gap(p.rest[v], region[v]) for f in faces for v in f}
        out = _relax(ps, faces, 7, 0.1)
        more = _relax(ps, faces, 18, 0.1)        # loose over the torso, while sleeves and legs keep their width
        out = {v: more[v] if region[v] == "torso" else q for v, q in out.items()}
        # Smoothing narrows a tube, so a sleeve can sink into the arm: push it back out to most of its gap.
        for v, q in out.items():
            short = 0.7 * gap(p.rest[v], region[v]) - (q - p.rest[v]).dot(hn[v])
            if short > 0:
                out[v] = q + hn[v] * short
        return out
    low = lambda y: _smooth((waist - y) / max(1e-6, waist - hem))
    tp = cloth(top, lambda v, r: (0.020 if r == "arm" else 0.017 + 0.020 * low(v.y)) * k)
    _skinned(name + "_Top", p, tp, top, [mats["top"]], None, arm, col, 1, 0.003)
    lp = cloth(legs, lambda v, r: (0.012 + 0.020 * _smooth((hip - v.y) / (hip - ankle))) * k)
    _skinned(name + "_Trousers", p, lp, legs, [mats["trousers"]], None, arm, col, 1, 0.003)
    return arm, p


def apply_pose(arm, p, pose, frame=None):
    """Write a solved pose to the armature; keyframes it when `frame` is given."""
    d = _data()
    rot, joint = pose
    c, ci = TO_BL.to_4x4(), TO_BL.transposed().to_4x4()
    world = []
    for i, b in enumerate(d["bones"]):
        m = Matrix.Translation(joint[i]) @ rot[i].to_matrix().to_4x4() @ Matrix.Translation(-p.heads[i])
        world.append(c @ m @ ci @ arm.data.bones[b].matrix_local)
    for i, b in enumerate(d["bones"]):
        pb, k = arm.pose.bones[b], d["parents"][i]
        rest = arm.data.bones[b].matrix_local
        if k < 0:
            basis = rest.inverted() @ world[i]
        else:
            up = arm.data.bones[d["bones"][k]].matrix_local
            basis = (up.inverted() @ rest).inverted() @ world[k].inverted() @ world[i]
        q = basis.to_quaternion()
        if frame is not None and pb.rotation_quaternion.dot(q) < 0:
            q.negate()
        pb.rotation_mode = "QUATERNION"
        pb.location, pb.rotation_quaternion = basis.to_translation(), q
        if frame is not None:
            pb.keyframe_insert("rotation_quaternion", frame=frame)
            if k < 0 or basis.to_translation().length > 1e-4:
                pb.keyframe_insert("location", frame=frame)
