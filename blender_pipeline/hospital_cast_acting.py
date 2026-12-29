"""The hospital cast at work: silent acting for the opening corridor and the serene cutaway, keyed at 30 fps.

    blender -b --factory-startup --python-exit-code 1 -P blender_pipeline/hospital_cast_acting.py -- \
        [--stills 2.5,8.4,11,15.5,18] [--tier 1] [--bake-cloth] [--save-blend] [--locale en]

    --check --standins      build and assert everything with the stand-in bodies, render nothing
    --frame-start A --frame-end B --render-format OPEN_EXR_MULTILAYER --tier 3 --approved     final frames, resumable

One 20 s timeline (prompt 15.7, whose 24 fps frames are converted to seconds):
  B1 0-4 s waiting | B2 4-7 the nurse passes | B3 7-10 a hinge creaks | B4 10-13 held silence | B5 13-16 the doctor | B6 16-20 mother
The first 12 s are the shot of src/lifeInMotion/stages/hospital/layout.ts. Its positions are read from that file at
run time, and the sound cues from AUDIO/spatial_manifest.json, so the three can never drift apart.

Taste rules (prompt 15.5): no birth imagery, no blood, no distress played big. There is no voice: visemes stay at 0.
Everything is a pure function of time. Stage frame: +Y up, -Z into the building; a figure faces its own +Z.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import sys
import time

if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = "blender_pipeline"

import bpy  # type: ignore
import numpy as np
from mathutils import Matrix, Quaternion, Vector  # type: ignore
from mathutils.bvhtree import BVHTree  # type: ignore

from . import colab_mpfb2_hero as hero
from . import hospital_set_build as hospital
from . import people_standins as people
from .character_mpfb2_rig import FPS, MpfbMissing
from .colab_render_runner import is_valid_frame
from .hospital_set_build import C4, F, at, hash_float01, kelvin
from .vehicles import script_args
from .vehicles.vehicle_config import drive_root, output_dir
from .vehicles.vehicle_materials import srgb

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
pi = math.pi
q = lambda axis, a: Quaternion(axis, a)
ease = people._smooth
SECONDS, OPENING = 20.0, 12.0
BEATS = {"B1": (0, 4), "B2": (4, 7), "B3": (7, 10), "B4": (10, 13), "B5": (13, 16), "B6": (16, 20)}
WINDOW = {"father": (0, 16), "nurse": (0, 16), "bench_elder": (0, 16), "bench_aunt": (0, 16), "doctor": (13, 16), "mother": (16, 20)}
SUITE = V((40.0, 0.0, 0.0))                     # the quiet room stands far from the corridor and shares no light with it
DOCTOR_SPEED, SOCIAL_GAP = 1.05, 1.20
RATE = {"father": 0.36, "nurse": 0.30, "bench_elder": 0.24, "bench_aunt": 0.27, "doctor": 0.22, "mother": 0.18}      # breaths per second


def frame_of(t):
    return int(round(t * FPS))


# --------------------------------------------------------------------------
# Positions and sound cues, read from their owners
# --------------------------------------------------------------------------
def layout():
    path = os.path.join(REPO, "src", "lifeInMotion", "stages", "hospital", "layout.ts")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()

    def grab(pattern):
        m = re.search(pattern, text)
        if not m:
            raise AssertionError("layout.ts no longer matches %r; the cast cannot be placed" % pattern)
        return m.groups()
    n = r"(-?[\d.]+)"
    floor_ = float(grab(r"\bFLOOR = " + n)[0])
    spot = lambda name: V((float(a) if a != "FLOOR" else floor_ for a in grab(r"\b" + name + r"(?:: V3)? = \[" + n + r", (FLOOR), " + n + r"\]")))
    speed = float(grab(r"NURSE_SPEED = " + n)[0])
    x, z = (float(v) for v in grab(r"nurseAt = \(time: number\): V3 => \[" + n + r", FLOOR, " + n + r" - NURSE_SPEED \* nurseWalk\(time\)\]"))
    stop, brake = (float(v) for v in grab(r"NURSE_STOP = " + n + r", NURSE_BRAKE = " + n))
    if WINDOW["nurse"][1] > stop - brake / 2:   # act_nurse() knows the steady walk only
        raise AssertionError("In layout.ts the nurse slows down at %.2f s, inside her window here" % (stop - brake / 2))
    return dict(floor=floor_, bench_a=spot("BENCH_A"), bench_b=spot("BENCH_B"), father=spot("FATHER"), nurse=(x, z), nurse_speed=speed,
                seat=float(grab(r"seat: " + n)[0]), wing=float(grab(r"WING = \{[^}]*z: " + n)[0]))


def cues():
    """Seconds of the sounds that the acting answers (prompt 15.6)."""
    with open(os.path.join(REPO, "AUDIO", "spatial_manifest.json"), encoding="utf-8") as fh:
        seq = json.load(fh)["sequences"]["stage01_hospital_opening"]
    src = {s["id"]: s for s in seq["sources"]}
    gate = seq["tensionAutomation"]["silenceGate"]
    return dict(beep=src["distant_ecg_monitor_beep"]["startSec"], creak=src["wing_door_hinge_creak"]["events"]["at"][0],
                thump=src["HELD_SILENCE_BEAT"]["events"]["at"][0], silence=(gate["startSec"], gate["endSec"]), length=seq["durationSec"])


# --------------------------------------------------------------------------
# Pose solver: the pieces of people_standins.solve_pose that need free feet, hands and gaze
# --------------------------------------------------------------------------
SPINE = ("spine05", "spine04", "spine03", "spine02", "spine01")


class Rig:
    """Rotations and joints of one frame, in the figure's own frame."""

    def __init__(self, body, pose=None):
        self.b, self.at, self.rest, self.k = body, body.at, body.p.heads, body.k
        self.parents = people._data()["parents"]
        n = len(self.rest)
        self.rot, self.joint = pose or ([Quaternion() for _ in range(n)], [v.copy() for v in self.rest])

    def place(self, i):
        k = self.parents[i]
        self.joint[i] = self.rot[k] @ (self.rest[i] - self.rest[k]) + self.joint[k]

    def fk(self, bone, r):
        i = self.at[bone]
        self.place(i)
        self.rot[i] = r

    def pose(self):
        return self.rot, self.joint

    def trunk(self, hip, rootq, chestq, headq):
        """Spine as an even bend from pelvis to chest, neck as an even bend from chest to head."""
        r = self.at["root"]
        self.joint[r] = self.rest[r] + (V(hip) - self.rest[self.at["upperleg01.L"]] * 0.5 - self.rest[self.at["upperleg01.R"]] * 0.5)
        self.rot[r] = rootq
        for i, b in enumerate(SPINE):
            self.fk(b, rootq.slerp(chestq, (i + 1) / 5))
        self.head(headq)

    def head(self, headq):
        chest = self.rot[self.at["spine01"]]
        for i, b in enumerate(("neck01", "neck02", "neck03")):
            self.fk(b, chest.slerp(headq, 0.2 + i * 0.25))
        for b in ("head", "jaw", "eye.L", "eye.R", "orbicularis03.L", "orbicularis03.R"):
            self.fk(b, headq)

    def eyes(self, direction, meet):
        """Both eyes on one point `meet` metres away: they converge."""
        half = 0.0315 * self.b.face / max(0.25, meet)
        for s, sg in (("L", 1), ("R", -1)):
            self.fk("eye." + s, q(Y, -sg * half) @ direction)

    def leg(self, s, ankle, footq, toeq=None, pole=(0.1, 0.0, 1.0)):
        sg = 1 if s == "L" else -1
        u1, u2, l1, l2, foot, toe = (self.at[n + s] for n in ("upperleg01.", "upperleg02.", "lowerleg01.", "lowerleg02.", "foot.", "toe3-1."))
        rest, rot, joint = self.rest, self.rot, self.joint
        self.place(u1)
        hip, pole = joint[u1], V((sg * pole[0], *pole[1:])).normalized()
        mid, end = people._two_bone(hip, V(ankle), (rest[u1] - rest[l1]).length, (rest[l1] - rest[foot]).length, pole)
        s0 = (rest[foot] - rest[u1]).cross(V((sg * 0.12, 0, 1))).normalized()
        s1 = (end - hip).cross(pole).normalized()
        rot[u1] = people._align(rest[l1] - rest[u1], s0, mid - hip, s1)
        self.place(u2)
        rot[u2] = rot[u1]
        joint[l1], rot[l1] = mid, people._align(rest[foot] - rest[l1], s0, end - mid, s1)
        self.place(l2)
        rot[l2] = rot[l1]
        joint[foot], rot[foot] = end, footq
        self.place(toe)
        rot[toe] = toeq or footq

    def arm(self, s, wrist, pole, along=None, palm=None, curl=0.35, thumb=0.2, lift=0.0):
        """Two-bone arm to `wrist`. `along` and `palm` turn the hand; without them it continues the forearm."""
        sg = 1 if s == "L" else -1
        cl, sh, u1, u2, l1, l2, wr = (self.at[n + s] for n in ("clavicle.", "shoulder01.", "upperarm01.", "upperarm02.", "lowerarm01.", "lowerarm02.", "wrist."))
        rest, rot, joint = self.rest, self.rot, self.joint
        self.place(cl)
        rot[cl] = rot[self.at["spine01"]] @ q(Z, sg * (lift - 0.09))
        self.place(sh)
        rot[sh] = rot[cl] @ q(Z, -sg * 0.17)
        self.place(u1)
        pole = V(pole)
        mid, end = people._two_bone(joint[u1], V(wrist), (rest[u1] - rest[l1]).length, (rest[l1] - rest[wr]).length, pole)
        s0 = (rest[wr] - rest[u1]).cross(rest[l1] - rest[u1]).normalized()
        s1 = (end - joint[u1]).cross(pole).normalized()
        rot[u1] = people._align(rest[l1] - rest[u1], s0, mid - joint[u1], s1)
        self.place(u2)
        rot[u2] = rot[u1]
        fore = people._align(rest[wr] - rest[l1], s0, end - mid, s1)
        joint[l1], rot[l1] = mid, fore
        a0, p0 = hand_axes(self.b, s)
        hand = people._align(a0, p0, V(along), V(palm)) if along is not None else fore.copy()
        # the lower half of the forearm takes most of the turn of the hand, as radius and ulna do
        rel, axis = fore.inverted() @ hand, (rest[wr] - rest[l1]).normalized()
        twist = 2 * math.atan2(V((rel.x, rel.y, rel.z)).dot(axis), rel.w)
        twist = (twist + pi) % math.tau - pi
        self.place(l2)
        rot[l2] = fore @ q(axis, twist * 0.65)
        joint[wr], rot[wr] = end, hand
        self.fingers(s, curl, thumb)

    def fingers(self, s, curl, thumb):
        sg = 1 if s == "L" else -1
        rest, hand = self.rest, self.rot[self.at["wrist." + s]]
        across = rest[self.at["finger5-1." + s]] - rest[self.at["finger2-1." + s]]
        for f in range(1, 6):
            bones = [self.at["finger%d-%d.%s" % (f, j, s)] for j in (1, 2, 3)]
            along = (rest[bones[1]] - rest[bones[0]]).normalized()
            if f == 1:
                hinge = (-across.normalized()).cross(along).cross(along).normalized()
            else:
                hinge = along.cross(across.cross(along) * sg).normalized()
            turn = thumb if f == 1 else curl
            parts = turn if isinstance(turn, (tuple, list)) else (turn * 0.7, turn * (1 + 0.05 * f), turn * 0.7)
            r = hand.copy()
            for i, a in zip(bones, parts):
                r = r @ q(hinge, a)
                self.place(i)
                self.rot[i] = r


def hand_axes(body, s):
    """Rest directions of a hand in the figure frame: along the fingers, out of the palm."""
    if not hasattr(body, "_hands"):
        body._hands = {}
        for side in "LR":
            a, n = hero.hand_frame(body, side)
            body._hands[side] = hero.FROM_BL @ V(a), hero.FROM_BL @ V(n)
    return body._hands[s]


def sole(body, s, x, z, yaw=0.0, pitch=0.0):
    """Ankle position and foot rotation for a ball of the foot planted at (x, z) on the floor."""
    rest, a = body.p.heads, body.at
    ball0, foot = rest[a["toe3-1." + s]], rest[a["foot." + s]]
    fq = q(Y, yaw) @ q(X, pitch)
    return fq @ (foot - ball0) + V((x, ball0.y, z)), fq


def write(body, take, world, first=0, step=1):
    """Store a list of poses as F-curves. The upper lids are left out: a driver turns them with the blink keys."""
    arm, p, d = body.arm, body.p, people._data()
    c, ci, names = people.TO_BL.to_4x4(), people.TO_BL.transposed().to_4x4(), d["bones"]
    rest = [arm.data.bones[b].matrix_local for b in names]
    local = [None if k < 0 else (rest[k].inverted() @ rest[i]).inverted() for i, k in enumerate(d["parents"])]
    quat, loc = np.zeros((len(take), len(names), 4)), np.zeros((len(take), len(names), 3))
    for f, (rot, joint) in enumerate(take):
        w = [c @ Matrix.Translation(joint[i]) @ rot[i].to_matrix().to_4x4() @ Matrix.Translation(-p.heads[i]) @ ci @ rest[i] for i in range(len(names))]
        for i, k in enumerate(d["parents"]):
            basis = rest[i].inverted() @ w[i] if k < 0 else local[i] @ w[k].inverted() @ w[i]
            quat[f, i], loc[f, i] = basis.to_quaternion(), basis.to_translation()
    for f in range(1, len(take)):
        quat[f] *= np.where((quat[f] * quat[f - 1]).sum(1) < 0, -1, 1)[:, None]
    frames = np.arange(len(take)) * step + first
    keyed = [i for i, b in enumerate(names) if not b.startswith("orbicularis")]
    for i in keyed:
        pb = arm.pose.bones[names[i]]
        pb.rotation_mode, pb.rotation_quaternion, pb.location = "QUATERNION", quat[0, i], loc[0, i]
    if len(take) > 1:
        for i in keyed:
            path = 'pose.bones["%s"].' % names[i]
            curves(arm, path + "rotation_quaternion", frames, quat[:, i])
            if names[i] == "root" or np.abs(loc[:, i]).max() > 1e-4:
                curves(arm, path + "location", frames, loc[:, i])
        m = [C4 @ w @ C4.inverted() for w in world]
        curves(arm, "location", frames, np.array([x.to_translation() for x in m]))
        turn = np.unwrap([x.to_euler().z for x in m])
        curves(arm, "rotation_euler", frames, np.stack([0 * turn, 0 * turn, turn], 1))
    arm.matrix_world = C4 @ world[0] @ C4.inverted()


def curves(owner, path, frames, values, flat=False):
    """Fast keyframes for one property: foreach_set is a hundred times quicker than keyframe_insert."""
    values = np.asarray(values, float).reshape(len(frames), -1)
    ad = owner.animation_data or owner.animation_data_create()
    single = values.shape[1] == 1
    if ad.action is None or ad.action_slot is None:         # the first key also makes the action and its slot
        owner.keyframe_insert(path, frame=int(frames[0]))
    for i in range(values.shape[1]):
        mine = hero.channels(owner)
        fc = mine.find(path, index=0 if single else i) or mine.new(path, index=0 if single else i)
        fc.keyframe_points.clear()
        fc.keyframe_points.add(len(frames))
        fc.keyframe_points.foreach_set("co", np.stack([frames, values[:, i]], 1).astype("f").ravel())
        kind = "CONSTANT" if flat else "LINEAR"
        fc.keyframe_points.foreach_set("interpolation", [bpy.types.Keyframe.bl_rna.properties["interpolation"].enum_items[kind].value] * len(frames))
        fc.update()


# --------------------------------------------------------------------------
# Faces
# --------------------------------------------------------------------------
def track(keys):
    """Piecewise smooth value: [(second, value), ...]."""
    def f(t):
        if t <= keys[0][0]:
            return keys[0][1]
        for (a, u), (b, v) in zip(keys, keys[1:]):
            if t <= b:
                return u + (v - u) * ease((t - a) / (b - a))
        return keys[-1][1]
    return f


def blinks(who, t0, t1, gap, extra=()):
    """Blink times with a natural, repeatable spread between gap[0] and gap[1] seconds."""
    salt, t, out = 300 + sum(map(ord, who)), t0 + 0.6, []
    while t < t1:
        out.append(t)
        t += gap[0] + (gap[1] - gap[0]) * hash_float01(len(out), salt)
    out = [b for b in out if all(abs(b - e) > 0.7 for e in extra)] + list(extra)
    return sorted(out)


def lid(t, times):
    """0 open, 1 shut: 70 ms down, 40 ms shut, 150 ms up."""
    v = 0.0
    for b in times:
        d = t - b
        if -0.07 < d < 0.19:
            v = max(v, ease((d + 0.07) / 0.07) if d < 0 else 1.0 if d < 0.04 else 1 - ease((d - 0.04) / 0.15))
    return v


class Gaze:
    """Looks from point to point. Eyes jump first; the head follows 120 ms later and covers part of the way."""
    LEAD = 0.12

    def __init__(self, targets, share=0.7, turn=0.45):
        self.targets, self.share, self.turn = targets, share, turn

    def _blend(self, t, lag, dur, angle):
        i = max((j for j, (s, _) in enumerate(self.targets) if s <= t), default=0)
        now = angle(self.targets[i][1], t)
        if i == 0:
            return now
        u = ease((t - self.targets[i][0] - lag) / dur)
        old = angle(self.targets[i - 1][1], t)
        return tuple(a + (b - a) * u for a, b in zip(old, now))

    def at(self, t, rig, world):
        eye = (rig.joint[rig.at["eye.L"]] + rig.joint[rig.at["eye.R"]]) / 2
        inv = world.inverted()

        def angle(target, when):
            p = inv @ V(target(when) if callable(target) else target)
            d = p - eye
            return math.atan2(-d.y, math.hypot(d.x, d.z)), math.atan2(d.x, d.z), d.length
        pitch, yaw, far = self._blend(t, 0.0, 0.05, angle)
        hp, hy, _ = self._blend(t, self.LEAD, self.turn, angle)
        hp, hy = max(-0.5, min(0.75, hp * self.share)), max(-1.05, min(1.05, hy * self.share))
        return (pitch, yaw, far), (hp, hy)


def look(rig, gaze, t, world, base=None, nod=0.0):
    """Turn head and eyes. `base` is the head rotation at rest; returns the eye pitch for the lids."""
    (pitch, yaw, far), (hp, hy) = gaze.at(t, rig, world)
    headq = q(Y, hy) @ q(X, hp + nod)
    if base is not None:
        headq = base.slerp(headq, 0.8)
    rig.head(headq)
    fwd = headq @ Z                             # keep the eyes inside a comfortable range of the head
    h_yaw, h_pitch = math.atan2(fwd.x, fwd.z), math.atan2(-fwd.y, math.hypot(fwd.x, fwd.z))
    ey, ep = max(-0.60, min(0.60, yaw - h_yaw)), max(-0.42, min(0.50, pitch - h_pitch))
    rig.eyes(headq @ q(Y, ey) @ q(X, ep), far)
    return ep


def face(body, times, frames, tracks, blink, eye_pitch, sweat=None, wrinkle=None, pupil=0.0):
    """Key expression, lids, sweat, frown lines and pupils."""
    blocks = body.skin.data.shape_keys
    owner = blocks

    def key(name, values):
        for n in ((name,) if name in blocks.key_blocks else (name + "Left", name + "Right")):
            if n.startswith("viseme"):
                raise ValueError("Visemes stay dormant until there is an approved voice")
            side = 0.93 if n.endswith("Right") and "Blink" not in n and "Look" not in n else 1.0        # never mirrored exactly
            curves(owner, 'key_blocks["%s"].value' % n, frames, np.asarray(values) * side)
            blocks.key_blocks[n].value = float(values[0] * side)
    for name, f in tracks.items():
        key(name, [f(t) if callable(f) else f for t in times])
    key("eyeBlink", [lid(t, blink) for t in times])
    pitch = np.asarray(eye_pitch)
    key("eyeLookDown", np.clip(pitch / 0.45, 0, 1))
    key("eyeLookUp", np.clip(-pitch / 0.40, 0, 1))
    tree = body.skin.data.materials[0].node_tree
    for name, f in (("stress_sweat_factor", sweat), ("wrinkle_tension", wrinkle)):
        if f is not None:
            tree.nodes[name].outputs[0].default_value = f(times[0])
            curves(tree, 'nodes["%s"].outputs[0].default_value' % name, frames, [f(t) for t in times])
    for s in "LR":
        k = body.objects["iris_" + s].data.shape_keys
        k.key_blocks["pupil_dilate"].value = pupil(times[0]) if callable(pupil) else pupil
        if callable(pupil):
            curves(k, 'key_blocks["pupil_dilate"].value', frames, [pupil(t) for t in times])


# --------------------------------------------------------------------------
# Contact: hands against hands and props
# --------------------------------------------------------------------------
def hand_mesh(body, s):
    """Vertex ids and faces of the skin of one hand."""
    if not hasattr(body, "_handmesh"):
        body._handmesh = {}
    if s not in body._handmesh:
        names = np.array(body.names)[body.w.argmax(1)]
        on = np.array([n.endswith("." + s) and n.startswith(("wrist", "finger")) for n in names])
        f = body.faces[on[body.faces].all(1)]
        ids, inv = np.unique(f, return_inverse=True)
        body._handmesh[s] = ids, inv.reshape(-1, 4)
    return body._handmesh[s]


def posed_hand(body, rig, s):
    ids, f = hand_mesh(body, s)
    return body.skinned(rig.pose(), body.co[ids], body.w[ids]), f


def clearance(a, b):
    """Smallest distance in metres between two (points, faces) shapes; 0 when they cross."""
    ta, tb = (BVHTree.FromPolygons([V(c) for c in m[0]], [tuple(map(int, f)) for f in m[1]]) for m in (a, b))
    if ta.overlap(tb):
        return 0.0
    return min(min(tb.find_nearest(V(c))[3] for c in a[0]), min(ta.find_nearest(V(c))[3] for c in b[0]))


def rest_on(make, room=0.0022, reach=0.09):
    """Smallest lift for which make(lift) -> (shape, shape) leaves `room` between the two."""
    lo, hi = 0.0, reach
    if clearance(*make(hi)) < room:
        raise AssertionError("A hand cannot be laid down without cutting into what it rests on")
    for _ in range(8):
        m = (lo + hi) / 2
        lo, hi = (lo, m) if clearance(*make(m)) >= room else (m, hi)
    return hi


# --------------------------------------------------------------------------
# Seated, waiting: forearms on the thighs, one hand laid over the other
# --------------------------------------------------------------------------
class Seated:
    def __init__(self, body, spot, seat, lean, yaw=pi / 2, spread=0.13):
        self.b, self.seat, self.lean, self.spread = body, seat, lean, spread
        self.world = at(spot.x, spot.y, spot.z, yaw)
        self.lift = max(rest_on(lambda g, th=th: self._pair(g, th)) for th in (0.07, 0.19))       # both ends of the thumb rub

    def _pair(self, g, thumb):
        self.lift = g
        r = self.rig(0.0, 0.0, thumb)
        return posed_hand(self.b, r, "L"), posed_hand(self.b, r, "R")

    def rig(self, breath, clav, thumb, tap=0.0, lean=0.0, headq=None):
        b, k = self.b, self.b.k
        r, rest = Rig(b), b.p.heads
        lean += self.lean + 0.012 * breath
        r.trunk((0, self.seat + 0.088 * k, 0), q(X, lean * 0.35), q(X, lean), headq or q(X, 0.3))
        hip = r.rest[b.at["upperleg01.L"]]
        thigh = (hip - rest[b.at["lowerleg01.L"]]).length
        for s, sg in (("L", 1), ("R", -1)):
            a0, fq = sole(b, s, 0, 0, sg * 0.14, 0.0)
            ball = V((sg * self.spread * k, 0, thigh * 0.94 + (0.05 * k if s == "R" else 0) - a0.z))
            if s == "R" and tap:                # heel stays, ball lifts a centimetre
                fq = q(Y, sg * 0.14) @ q(X, -tap)
            r.leg(s, a0 + ball, fq, pole=(0.12, 0.6, 1.0))
        knee = (r.joint[b.at["lowerleg01.L"]] + r.joint[b.at["lowerleg01.R"]]) / 2
        down = V((0, -0.90, 0.10)).normalized()
        centre = V((0, knee.y + 0.085 * k, knee.z + 0.035 * k))
        for s, sg in (("R", -1), ("L", 1)):
            along = V((-sg * 0.62, -0.30, 0.72)).normalized()
            palm = (down - along * down.dot(along)).normalized()
            wrist = centre - along * 0.088 * k - palm * (self.lift if s == "L" else 0.0)
            r.arm(s, wrist, V((sg * 0.9, -0.55, -0.35)), along, palm, 0.42 if s == "R" else 0.20, (thumb - 0.75, 0.06, 0.12) if s == "L" else (-0.15, 0.1, 0.2), clav)
        return r


# --------------------------------------------------------------------------
# On their feet
# --------------------------------------------------------------------------
def hang(rig, s, swing=0.0, out=0.10, lift=0.0, curl=0.42):
    """An arm at the side, clear of the coat."""
    b, sg = rig.b, 1 if s == "L" else -1
    chest = rig.rot[b.at["spine01"]]
    chest = q(Y, 0) @ chest
    rest = rig.rest
    A = (rest[b.at["upperarm01." + s]] - rest[b.at["lowerarm01." + s]]).length
    B = (rest[b.at["lowerarm01." + s]] - rest[b.at["wrist." + s]]).length
    rig.arm(s, rig.joint[b.at["upperarm01." + s]] - Y * A, -Z, lift=lift)       # places the shoulder
    fwd = -0.04 + swing
    flex = fwd + 0.22 + max(0.0, fwd + 0.05) * 0.7
    target = rig.joint[b.at["upperarm01." + s]] + V((sg * (out + 0.06), -math.cos(fwd), math.sin(fwd))).normalized() * A \
        + V((sg * out * 0.6, -math.cos(flex), math.sin(flex))).normalized() * B
    rig.arm(s, target, chest @ V((sg * 0.45, 0, -1)), curl=curl, thumb=0.18, lift=lift)


def stand(body, breath=0.0, weight=0.0, clav=0.0):
    r, k = Rig(body), body.k
    hip = (r.rest[body.at["upperleg01.L"]] + r.rest[body.at["upperleg01.R"]]) / 2
    r.trunk(hip + V((0.012 * weight * k, -0.012 * k, 0)), q(Z, 0.018 * weight), q(Z, -0.014 * weight) @ q(X, 0.03 + 0.008 * breath), Quaternion())
    for s, sg in (("L", 1), ("R", -1)):
        ankle, fq = sole(body, s, sg * 0.085 * k, r.rest[body.at["toe3-1." + s]].z + (0.012 if s == "L" else -0.012), sg * 0.10)
        r.leg(s, ankle, fq)
    for s in "LR":
        hang(r, s, lift=clav)
    return r


def stand_clipboard(body, r):
    """Left forearm carries the board, fingers over its far edge, page toward the face."""
    k, a = body.k, body.at
    chest = r.joint[a["spine01"]]
    along = V((-0.93, 0.08, 0.36)).normalized()
    up = V((0, 0.88, -0.47))
    n = (up - along * up.dot(along)).normalized()
    wrist = V((0.055 * k, chest.y - 0.25 * k, chest.z + (0.25 + getattr(body, "board_out", 0.0)) * k))
    r.arm("L", wrist, V((0.75, -0.8, -0.45)), along, n, (0.10, 0.95, 0.55), 0.05, 0.02)
    return along, n


def board_matrix(body, r, along, n, gap):
    """Board in the figure frame: page up toward the face, its far edge in the crook of the fingers."""
    w, k = r.joint[body.at["wrist.L"]], body.k
    z = along.cross(-n)
    centre = w + along * (0.086 * k - 0.1125) + n * gap + z * 0.085
    m = Matrix((along, -n, z)).transposed().to_4x4()
    m.translation = centre
    return m


BOARD = (np.array([(a, b, c) for a in (-0.1125, 0.1125) for b in (-0.004, 0.002) for c in (-0.1575, 0.1575)]),
         np.array([(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]))


def carry_clipboard(body):
    """Constant offset of the board from the left wrist, laid on the hand once."""
    trunk, hull, w = hero.used(body.hull_faces[(body.hull_region == "torso")[body.hull_faces].all(1)], body.hull + body.hull_nor * 0.030, body.hull_w)
    for body.board_out in np.arange(0.0, 0.16, 0.015):      # hold it far enough out to clear the tunic
        r = stand(body)
        along, n = stand_clipboard(body, r)
        chest = body.skinned(r.pose(), hull, w), trunk
        m = board_matrix(body, r, along, n, 0.040)
        if clearance((dense_box(np.array([people.TO_BL @ (m @ V(c)) for c in BOARD[0]]))), chest) > 0.004:
            break
    else:
        raise AssertionError("The clipboard cuts into the tunic")
    hand = posed_hand(body, r, "L")
    bl_ = np.array(people.TO_BL)

    def shapes(g):
        m = board_matrix(body, r, along, n, g)
        pts = np.array([m @ V(c) for c in BOARD[0]]) @ bl_.T
        # thin quads would let small fingers slip between vertices, so compare against a dense copy
        return dense_box(pts), hand
    gap = rest_on(shapes, 0.0012, 0.12)
    wr = body.at["wrist.L"]
    hand_m = Matrix.Translation(r.joint[wr]) @ r.rot[wr].to_matrix().to_4x4()
    body.board = hand_m.inverted() @ board_matrix(body, r, along, n, gap)
    return gap


def dense_box(corners, n=9):
    vs, fs = [], []
    for f in BOARD[1]:
        a, b, c, d = corners[f]
        base = len(vs)
        for i in range(n):
            for j in range(n):
                u, v = i / (n - 1), j / (n - 1)
                vs.append((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v)
        fs += [(base + i * n + j, base + (i + 1) * n + j, base + (i + 1) * n + j + 1, base + i * n + j + 1) for i in range(n - 1) for j in range(n - 1)]
    return np.array(vs), np.array(fs)


def board_keys(body, take, frames):
    wr, c, ci = body.at["wrist.L"], people.TO_BL.to_4x4(), people.TO_BL.transposed().to_4x4()
    ms = [c @ Matrix.Translation(j[wr]) @ r[wr].to_matrix().to_4x4() @ body.board @ ci for r, j in take]
    s = body.clipboard
    s.rotation_mode = "QUATERNION"
    qs = np.array([m.to_quaternion() for m in ms])
    for i in range(1, len(qs)):
        if qs[i] @ qs[i - 1] < 0:
            qs[i] *= -1
    s.location, s.rotation_quaternion = ms[0].to_translation(), qs[0]
    if len(ms) > 1:
        curves(s, "location", frames, np.array([m.to_translation() for m in ms]))
        curves(s, "rotation_quaternion", frames, qs)


def hero_idle(body, frames=1):
    """Neutral standing life for the review pictures: breathing, small weight shift, blinks, one glance."""
    who, times = body.spec.key, [i / FPS for i in range(frames)]
    board = carry_clipboard(body) if "clipboard" in body.spec.props else None
    take, pitch, world = [], [], [Matrix.Identity(4)] * frames
    gaze = Gaze([(-1.0, V((0.02, body.spec.height * 0.93, 3.0))), (0.7, V((0.7, body.spec.height * 0.9, 2.6))), (1.2, V((0.02, body.spec.height * 0.93, 3.0)))], 0.55)
    for t in times:
        breath = math.sin(math.tau * RATE.get(who, 0.25) * t)
        r = stand(body, breath, 0.5 + 0.3 * math.sin(t * 0.9))
        if board is not None:
            stand_clipboard(body, r)
        pitch.append(look(r, gaze, t, world[0]))
        take.append(r.pose())
    f = np.arange(frames) + 1
    write(body, take, world, 1)
    if board is not None:
        board_keys(body, take, f)
    bl = [0.45, 1.3] if frames > 1 else []
    if frames > 1:
        calm = {"father": {"browInnerUp": 0.22, "browDown": 0.12, "mouthPress": 0.15}, "mother": {"mouthSmile": 0.14}}.get(who, {"eyeSquint": 0.05})
        face(body, times, f, calm, bl, pitch)
    if hasattr(body, "garments"):
        preroll(body, take[0], world[0], 1)
    bpy.context.view_layer.update()
    return {"clipboard_gap_mm": None if board is None else round(board * 1000, 1), "frames": frames}


def preroll(body, pose, world, start):
    """Cloth starts in the modelled A-pose and is led into the first pose, then rests for 12 frames."""
    if not any(o.modifiers.get("Cloth") for o in body.garments.values()):
        return
    arm, first = body.arm, start - hero.PREROLL
    ad = arm.animation_data
    if ad is None or ad.action is None:
        for b in body.names:
            if not b.startswith("orbicularis"):
                pb = arm.pose.bones[b]
                for path in ("rotation_quaternion", "location"):
                    pb.keyframe_insert(path, frame=start)
        ad = arm.animation_data
    for fc in hero.channels(arm):
        if fc.data_path.startswith("pose") and "orbicularis" not in fc.data_path:
            v0 = fc.evaluate(start)
            rest = 1.0 if fc.data_path.endswith("quaternion") and fc.array_index == 0 else 0.0
            if fc.data_path == 'pose.bones["root"].location':
                rest = v0                       # fold the figure in place: it never falls through the seat
            for f, v in ((first, rest), (start - 12, v0)):
                k = fc.keyframe_points.insert(f, v, options={"FAST"})
                k.interpolation = "BEZIER" if f == first else "CONSTANT"
            fc.update()


# --------------------------------------------------------------------------
# The six people
# --------------------------------------------------------------------------
def times_of(who):
    a, b = WINDOW[who]
    return [f / FPS for f in range(frame_of(a), frame_of(b) + 1)]


def head_of(world, body, y=0.92):
    return lambda t: world(t) @ V((0, body.spec.height * y, 0.05))


def act_father(body, L, C, nurse_head, doctor_head):
    """Seated on bench B, exactly where the previz has him. Clasped hands, thumb rub, controlled fear."""
    seat = Seated(body, L["father"], L["seat"] + 0.004, 0.26)
    quiet, end = C["silence"]
    door = V((0.0, 1.5, L["wing"]))
    floor_ = V((L["father"].x + 1.1, F, L["father"].z - 0.4))
    monitor = V((1.96, 1.52, -14.2))
    pass_ = (L["nurse"][1] - L["father"].z) / L["nurse_speed"]          # when the nurse is abreast of him
    watch = lambda t: seat.world @ seat.rig(0, 0, 0).joint[body.at["wrist.L"]]
    gaze = Gaze([(-1, floor_), (C["beep"] - 0.75, watch), (C["beep"] + 0.15, monitor), (max(C["beep"] + 0.8, pass_ - 0.7), nurse_head), (pass_ + 1.6, floor_), (6.9, watch), (7.6, floor_),
                 (C["creak"] + 0.08, door), (12.95, doctor_head)], 0.72)
    held = lambda t: ease((t - quiet) / 0.5) * (1 - ease((t - 11.75) / 0.5))          # breath held through the silence
    freeze = lambda t: ease((t - C["creak"]) / 0.1) * (1 - ease((t - C["creak"] - 1.0) / 0.6))
    ts, take, pitch, phase = times_of("father"), [], [], 0.0
    lift = track([(0, 0.055), (6.8, 0.060), (C["creak"], 0.062), (C["creak"] + 0.25, 0.088), (10, 0.080), (13.6, 0.080), (14.6, 0.030)])      # +12 mm of clavicle is 0.08 rad
    for t in ts:
        still = max(held(t), freeze(t))
        phase += RATE["father"] * (1 - 0.95 * still) / FPS
        breath = 1.25 * math.sin(math.tau * phase) + 0.9 * freeze(t)
        rub = 0.13 + 0.05 * math.sin(math.tau * 0.7 * t) * (1 - held(t))                       # never closer than the pose the gap was solved for
        r = seat.rig(breath, lift(t), rub, lean=-0.05 * ease((t - 13.1) / 0.9))
        pitch.append(look(r, gaze, t, seat.world))
        take.append(r.pose())
    frames = np.array([frame_of(t) for t in ts])
    write(body, take, [seat.world] * len(ts), int(frames[0]))
    swallow = lambda t: math.sin(pi * max(0.0, min(1.0, (t - 11.05) / 0.35))) + 0.8 * math.sin(pi * max(0.0, min(1.0, (t - 3.55) / 0.35)))
    face(body, ts, frames, {
        "browInnerUp": track([(0, 0.32), (4, 0.36), (8.2, 0.36), (8.4, 0.45), (10, 0.42), (13.2, 0.42), (14.8, 0.20)]),
        "browDown": track([(0, 0.18), (7, 0.22), (8.4, 0.28), (13.2, 0.26), (14.8, 0.10)]),
        "mouthPress": track([(0, 0.22), (8, 0.25), (10.5, 0.25), (13.6, 0.22), (15, 0.08)]),
        "eyeWide": track([(8.2, 0.0), (8.35, 0.16), (9.4, 0.04), (13, 0.05), (14.5, 0.0)]),
        "noseSneer": track([(10.2, 0.0), (10.9, 0.07), (12.2, 0.0)]), "swallow": swallow,
        "mouthSmile": track([(15.2, 0.0), (16, 0.05)]),
    }, blinks("father", 0, 16, (2.0, 3.2), (C["beep"] + 0.12, C["beep"] + 0.42, 12.6)), pitch,
        track([(0, 0.35), (4, 0.45), (7, 0.50), (10, 0.55), (13, 0.55), (15.5, 0.35)]), track([(0, 0.45), (8.4, 0.75), (13.2, 0.7), (15, 0.25)]),
        track([(0, 0.0), (10, 0.0), (11, 0.17), (13.5, 0.10)]))                # 4.2 mm, 4.6 mm in the silence
    preroll(body, take[0], seat.world, int(frames[0]))
    body.seat_pose = seat
    return seat


def act_nurse(body, L):
    """Straight down the corridor on the path of layout.ts. She reaches no door: the wing stays shut."""
    speed, (x, z0) = L["nurse_speed"], L["nurse"]
    path = lambda t: at(x, F, z0 - speed * t, pi)
    body.board_gap = carry_clipboard(body)
    door = lambda t: V((0.0, 1.5, L["wing"]))
    chart = lambda t: path(t) @ V((0.0, 1.06 * body.k, 0.30 * body.k))
    gaze = Gaze([(-1, door), (2.1, chart), (2.9, door), (6.6, chart), (7.4, door), (11.8, chart), (12.6, door)], 0.62, 0.35)
    ts, take, pitch, world = times_of("nurse"), [], [], []
    for t in ts:
        w = path(t)
        r = Rig(body, people.solve_pose(body.p, "walk", t, speed=speed, stoop=0.035, phase=0.08))
        stand_clipboard(body, r)
        pitch.append(look(r, gaze, t, w))
        take.append(r.pose())
        world.append(w)
    frames = np.array([frame_of(t) for t in ts])
    write(body, take, world, int(frames[0]))
    board_keys(body, take, frames)
    face(body, ts, frames, {"browDown": 0.08, "mouthPress": 0.06}, blinks("nurse", 0, 16, (2.8, 4.6)), pitch, wrinkle=lambda t: 0.1)
    return path


def act_bench(body, who, spot, L, C, nurse_head):
    """Forward lean, elbows on the thighs. Heads lift 12 degrees when the steps pass and when the hinge creaks."""
    seat = Seated(body, spot, L["seat"] + 0.004, 0.37 if who == "bench_elder" else 0.33, spread=0.13 if who == "bench_elder" else 0.085)
    low = V((spot.x + 1.25, F, spot.z + (0.25 if who == "bench_elder" else -0.3)))
    door = V((0.0, 1.5, L["wing"]))
    late = 0.0 if who == "bench_elder" else 0.22
    steps = max(0.25, (L["nurse"][1] - spot.z) / L["nurse_speed"] - 0.9) + late
    gaze = Gaze([(-1, low), (steps, nurse_head), (steps + 2.1, low), (C["creak"] + 0.1 + late, door), (C["creak"] + 3.0 + late, low)], 0.55, 0.5)
    ts, take, pitch = times_of(who), [], []
    for t in ts:
        breath = math.sin(math.tau * RATE[who] * t + late * 9)
        up = 0.21 * (ease((t - steps - 0.12) / 0.5) * (1 - ease((t - steps - 2.2) / 0.7)) + ease((t - C["creak"] - 0.22 - late) / 0.5) * (1 - ease((t - C["creak"] - 3.1) / 0.8)))
        tap = max(0.0, math.sin(math.tau * 0.5 * t)) * 0.05 if who == "bench_elder" and t < C["silence"][0] else 0.0
        r = seat.rig(breath, 0.02, 0.12 + 0.03 * math.sin(math.tau * 0.4 * t + late), tap)
        pitch.append(look(r, gaze, t, seat.world, nod=-up))
        take.append(r.pose())
    frames = np.array([frame_of(t) for t in ts])
    write(body, take, [seat.world] * len(ts), int(frames[0]))
    face(body, ts, frames, {"browInnerUp": track([(0, 0.18), (8.3, 0.18), (8.6, 0.30), (12, 0.24)]), "browDown": 0.08, "mouthPress": 0.12},
         blinks(who, 0, 16, (2.6, 4.4)), pitch, lambda t: 0.2, lambda t: 0.3)
    preroll(body, take[0], seat.world, int(frames[0]))
    body.seat_pose = seat
    return seat


class Doctor:
    """Walks up at 1.05 m/s, slows, sets the feet together 1.2 m from Father, and nods once."""
    T0, SLOW, SETTLE = 13.0, 0.45, 0.55

    def __init__(self, body, father):
        self.b, k = body, body.k
        way = V((0.64, 0, -0.77)).normalized()  # from Father toward the open middle of the corridor
        self.end = V((father.x, F, father.z)) + way * SOCIAL_GAP
        self.yaw = math.atan2(-way.x, -way.z)
        self.way = way
        stride = DOCTOR_SPEED * people.stride_period(body.p, DOCTOR_SPEED)
        self.walk = 1.60
        self.phase = -self.walk / stride        # the walk ends on a left heel strike
        end = Rig(body, self._walk(self.walk, 0.0))
        self.last = end
        self.advance = end.joint[body.at["toe3-1.L"]].z - end.rest[body.at["toe3-1.L"]].z
        self.brake = 2 * self.SLOW / DOCTOR_SPEED
        self.t_stop = self.T0 + (self.walk - self.SLOW) / DOCTOR_SPEED + self.brake
        self.k = k

    def _walk(self, s, _):
        return people.solve_pose(self.b.p, "walk", s / DOCTOR_SPEED, speed=DOCTOR_SPEED, phase=self.phase)

    def distance(self, t):
        t = max(0.0, t - self.T0)
        cruise = (self.walk - self.SLOW) / DOCTOR_SPEED
        if t < cruise:
            return DOCTOR_SPEED * t, 1.0
        u = min(1.0, (t - cruise) / self.brake)
        return self.walk - self.SLOW + self.SLOW * (2 * u - u * u), 1 - u

    def world(self, t):
        s, _ = self.distance(t)
        left = self.walk - s + self.advance * (1 - ease((t - self.t_stop) / self.SETTLE))
        p = self.end + self.way * left
        return at(p.x, p.y, p.z, self.yaw)

    def rig(self, t, breath):
        b, a = self.b, self.b.at
        s, pace = self.distance(t)
        u = ease((t - self.t_stop) / self.SETTLE)
        r = Rig(b, self._walk(s, 0))
        if t > self.t_stop:
            z = Rig(b, self._walk(self.walk, 0))
            goal = stand(b)
            root = a["root"]
            hip = (goal.rest[a["upperleg01.L"]] + goal.rest[a["upperleg01.R"]]) / 2 + z.joint[root].lerp(goal.joint[root], u) - goal.rest[root]
            r = Rig(b)
            r.trunk(hip, z.rot[root].slerp(goal.rot[root], u), z.rot[a["spine01"]].slerp(goal.rot[a["spine01"]], u) @ q(X, 0.008 * breath * u), Quaternion())
            for side in "LR":
                foot, toe = a["foot." + side], a["toe3-1." + side]
                start = z.joint[foot] - Z * self.advance * u
                if side == "L":                 # planted: only rolls flat
                    flat, fq = sole(b, "L", z.joint[toe].x, z.joint[toe].z, 0.10)
                    v = ease(u * 2.2)
                    r.leg(side, start.lerp(flat - Z * self.advance * u, v), z.rot[foot].slerp(fq, v))
                else:
                    flat, fq = sole(b, "R", -0.085 * b.k, z.joint[a["toe3-1.L"]].z - 0.02)
                    p = start.lerp(flat - Z * self.advance * u, u) + Y * 0.035 * b.k * math.sin(pi * u)
                    r.leg(side, p, z.rot[foot].slerp(fq, u), z.rot[toe].slerp(fq, u))
        cyc = (s / DOCTOR_SPEED / people.stride_period(b.p, DOCTOR_SPEED) + self.phase) % 1.0
        swing = 0.26 * math.cos(cyc * math.tau) * pace
        for side, sg in (("L", -1), ("R", 1)):
            hang(r, side, sg * swing, 0.15, 0.0)
        return r


def act_doctor(body, walk, father_head):
    ts, take, pitch, world = times_of("doctor"), [], [], []
    nod_at = walk.t_stop + 0.30
    gaze = Gaze([(-1, father_head)], 0.75)
    for t in ts:
        w = walk.world(t)
        r = walk.rig(t, math.sin(math.tau * RATE["doctor"] * t))
        nod = math.radians(8) * math.sin(pi * max(0.0, min(1.0, (t - nod_at) / 0.6))) ** 1.3
        pitch.append(look(r, gaze, t, w, nod=nod))
        take.append(r.pose())
        world.append(w)
    frames = np.array([frame_of(t) for t in ts])
    write(body, take, world, int(frames[0]))
    face(body, ts, frames, {"eyeSquint": 0.08, "browInnerUp": track([(13, 0.06), (15.2, 0.12)]), "mouthSmile": track([(14.8, 0.0), (15.7, 0.09)])},
         blinks("doctor", 13, 16, (2.4, 3.6)), pitch, wrinkle=lambda t: 0.12)
    preroll(body, take[0], world[0], int(frames[0]))
    return nod_at


# --------------------------------------------------------------------------
# B6: the quiet room. Rest, window light, a wrapped bundle. Nothing medical in view.
# --------------------------------------------------------------------------
BED, RECLINE = 0.56, 0.72                       # top of the mattress, radians back from upright


class Mother:
    def __init__(self, body, col):
        self.b, k = body, body.k
        self.world = Matrix.Translation(SUITE)
        self.hip = V((0, BED + 0.088 * k, 0))
        self.bundle = None
        self.press = {"L": 0.0, "R": 0.0}
        r = self.rig(0.0)
        self.bundle, self.shape = bundle(body, r, col)
        for s in "LR":
            def pair(g, s=s):
                self.press[s] = g
                return posed_hand(body, self.rig(0.0), s), self.shape
            self.press[s] = rest_on(pair, 0.0012, 0.16)
        suite(self, r, col)

    def rig(self, breath, headq=None):
        b, k = self.b, self.b.k
        r = Rig(b)
        r.trunk(self.hip, q(X, -RECLINE), q(X, -RECLINE + 0.10 + 0.010 * breath), headq or q(X, -0.15))
        for s, sg in (("L", 1), ("R", -1)):
            ankle = V((sg * 0.095 * k, BED + 0.055, (0.80 if s == "L" else 0.74) * k))
            r.leg(s, ankle, q(Y, sg * 0.25) @ q(X, -1.15), pole=(0.25, 1.0, 0.1))
        c = r.joint[b.at["spine01"]]
        # bundle lies across the lower chest, its head in the crook of the left arm
        self.lie = V((0.045 * k, 0, 0)) + c + V((0, 0.66, 0.75)) * 0.225 * k - V((0, 0.75, -0.66)) * 0.115 * k
        self.dir = V((0.86, 0.34, -0.05)).normalized()                       # toward the head of the bundle
        for s, sg, out, way, from_, curl in (("L", 1, V((0, -0.62, 0.78)), -1, 0.05, 0.40), ("R", -1, V((-0.05, 0.86, 0.52)), 1, -0.15, 0.30)):
            # left hand under the bundle, right hand resting along the top of it: both follow its length
            along = self.dir * way
            out = (out - along * out.dot(along)).normalized()
            wrist = self.lie + self.dir * from_ * k + out * (0.070 * k + self.press[s])
            r.arm(s, wrist, V((sg * 0.9, -0.65, -0.15)), along, -out, curl, 0.05, -0.03)
        return r


def bundle(body, r, col):
    """A sleeping bundle: soft cotton wound round and closed, head end turned to the mother. No face, no detail."""
    m = Mother.__new__(Mother)
    m.b, m.hip, m.press = body, V((0, BED + 0.088 * body.k, 0)), {"L": 0.0, "R": 0.0}
    m.rig(0.0)
    turns, n = 46, 40
    axis = m.dir
    up = (V((0, 0.62, 0.78)) - axis * axis.dot(V((0, 0.62, 0.78)))).normalized()
    side = axis.cross(up)
    vs = []
    for i in range(turns):
        t = i / (turns - 1)
        # feet narrow, shoulders full, a softer round for the head
        rad = 0.079 * (1 - abs(2 * t - 1) ** 3.2) ** 0.5 * (0.74 + 0.36 * math.sin(pi * min(1, t * 1.15)) ** 1.0) * (1 - 0.10 * math.exp(-((t - 0.70) / 0.05) ** 2))
        for j in range(n):
            a = j * math.tau / n
            wrap = 0.0030 * abs(math.sin(a * 0.5 + t * 9.0)) + 0.0016 * math.sin(a * 3 + t * 21)
            p = m.lie + axis * (t - 0.52) * 0.47 + (up * math.cos(a) * 0.90 + side * math.sin(a)) * (max(0.002, rad) + wrap * min(1.0, rad * 20))
            vs.append(people.TO_BL @ p)
    fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(turns - 1) for j in range(n)]
    fs += [tuple(range(n))[::-1], tuple(range((turns - 1) * n, turns * n))]
    ob = hero.mesh_object("Swaddled_Bundle", [tuple(v) for v in vs], fs, col, [hero.fabric_material("cotton", "#E2DACB", "swaddle")])
    uv = ob.data.uv_layers.new(name="UVMap")
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            v = ob.data.loops[li].vertex_index
            uv.data[li].uv = ((v // n) * 0.0102, (v % n) * 0.0125)
    ob.modifiers.new("Subdivision", "SUBSURF").render_levels = 1
    return ob, (np.array([tuple(v) for v in vs]), np.array([f for f in fs if len(f) == 4]))


def suite(m, r, col):
    """Bed, blanket, pillow, plaster and one warm window. Built around the pose, so everything touches."""
    body, k = m.b, m.b.k
    before = set(col.objects)
    T = people.TO_BL
    cloth = {n: hero.fabric_material(f, h, "suite_" + n) for n, f, h in (("sheet", "cotton", "#DAD5C9"), ("blanket", "wool", "#B9A98E"), ("curtain", "cotton", "#E5D8C7"))}

    def slab(name, w, h, d, m4, mat, bevel):
        """Box w (across) x h (thick) x d (long) with m4 in the figure frame."""
        ob = hero.solid(name, w, d, h, col, mat, bevel)     # solid(): X, Z, Y
        ob.data.transform(Matrix.Rotation(-pi / 2, 4, "X"))
        ob.matrix_world = T.to_4x4() @ m4 @ T.transposed().to_4x4()
        ob.modifiers["Bevel"].segments = 4
        return ob
    lean = pi / 2 - RECLINE                     # backrest above the horizontal
    n = V((0, math.cos(lean), math.sin(lean)))
    hinge = m.hip - n * 0.128 * k
    back = V((0, math.sin(lean), -math.cos(lean)))
    slab("Bed_Mattress", 0.98, 0.14, 1.62, Matrix.Translation((0, BED - 0.07, 0.68)), cloth["sheet"], 0.035)
    rot = Matrix.Rotation(lean, 4, "X")
    slab("Bed_Backrest", 0.98, 0.14, 0.86, Matrix.Translation(hinge + back * 0.40 - n * 0.07) @ rot, cloth["sheet"], 0.035)
    frame = hero.plain("Bed_Frame", "#8E9698", 0.42, 0.2)
    slab("Bed_Frame", 1.00, 0.05, 1.66, Matrix.Translation((0, BED - 0.175, 0.68)), frame, 0.012)
    for x in (-0.44, 0.44):
        for z in (-0.05, 1.42):
            slab("Bed_Leg", 0.045, BED - 0.19, 0.045, Matrix.Translation((x, (BED - 0.19) / 2, z)), frame, 0.008)
    # pillow: a soft lens behind neck and head, sunk where the head lies
    skull = body.skinned(r.pose(), body.co, body.w)[body.region == "head"]
    tree = BVHTree.FromPolygons([V(c) for c in body.skinned(r.pose(), body.co, body.w)], [tuple(map(int, f)) for f in body.faces[(body.region == "head")[body.faces].all(1)]])
    head = V(np.array(T).T @ skull.mean(0))
    centre = head - n * 0.100 * k - back * 0.02
    g, across = 34, X
    front, rear = [], []
    for i in range(g):
        for j in range(g):
            u, v = 2 * i / (g - 1) - 1, 2 * j / (g - 1) - 1
            edge = ((1 - abs(u) ** 5) * (1 - abs(v) ** 5)) ** 0.5
            p = centre + across * u * 0.33 + back * v * 0.21
            a, b = T @ (p + n * 0.075 * edge), T @ (p - n * 0.065 * edge)
            d = T @ n
            hit = tree.ray_cast(b, d, 0.40)
            if hit[0] is not None and (hit[0] - b).dot(d) < (a - b).dot(d) + 0.004:
                a = hit[0] - d * 0.004          # pressed in by the head
            front.append(a)
            rear.append(b)
    pil = np.array([tuple(v) for v in front + rear])
    q0 = np.array([(i * g + j, i * g + j + 1, (i + 1) * g + j + 1, (i + 1) * g + j) for i in range(g - 1) for j in range(g - 1)])
    f = np.concatenate([q0, q0[:, ::-1] + g * g])
    seam = np.zeros(g * g)
    seam[np.concatenate(hero.border(q0))] = 1   # both halves share this edge
    pil[:g * g] = hero.relax(pil[:g * g], q0, 3, hold=seam)
    ob = hero.mesh_object("Pillow", pil, f, col, [cloth["sheet"]])
    hero_uv(ob)
    # blanket: dropped on the legs from above
    legs = body.skinned(r.pose(), body.hull + body.hull_nor * 0.034, body.hull_w)
    keep = np.isin(body.hull_region, ("leg", "foot", "torso"))
    foot = body.skinned(r.pose(), body.co + body.nor * 0.012, body.w)
    fk = (body.region == "foot")[body.faces].all(1)
    under = BVHTree.FromPolygons([V(c) for c in legs] + [V(c) for c in foot], [tuple(map(int, q_)) for q_ in body.hull_faces[keep[body.hull_faces].all(1)]] + [tuple(int(i) + len(legs) for i in q_) for q_ in body.faces[fk]])
    us, zs = np.linspace(-0.60, 0.60, 64), np.linspace(0.03 * k, 1.44, 84)
    pts = []
    for z in zs:
        for x in us:
            top = BED + 0.010
            hit = under.ray_cast(T @ V((x, 1.6, z)), V((0, 0, -1)), 1.6)
            if hit[0] is not None:
                top = max(top, hit[0].z + 0.010)
            if abs(x) > 0.485:                  # hangs over the side of the bed
                top = BED - (abs(x) - 0.485) * 2.4
            pts.append((max(-0.505, min(0.505, x)), -z, top))
    pts = np.array(pts)
    w = len(us)
    q1 = np.array([(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(len(zs) - 1) for j in range(w - 1)])
    soft = hero.relax(pts, q1, 14)
    soft[:, 2] = np.maximum(soft[:, 2], pts[:, 2] - 0.002)
    soft = hero.relax(soft, q1, 3)
    folds = 0.006 * np.sin(soft[:, 0] * 19 + 5 * np.sin(soft[:, 1] * 3.1)) * hero.smooth(BED + 0.005, BED + 0.06, soft[:, 2])
    soft[:, 2] += np.maximum(folds, -0.002)
    ob = hero.mesh_object("Blanket", soft, q1, col, [cloth["blanket"]])
    ob.modifiers.new("Thickness", "SOLIDIFY").thickness = 0.004
    ob.modifiers["Thickness"].offset = 1.0
    ob.modifiers.new("Subdivision", "SUBSURF").render_levels = 1
    hero_uv(ob)
    # room: two plaster walls, floor, window with a gauze curtain on the mother's right
    wall, floor_ = hero.plain("Suite_Plaster", "#D2C7B8", 0.88), hero.plain("Suite_Floor", "#A79A88", 0.45)
    slab("Suite_Floor", 6, 0.05, 6, Matrix.Translation((0, -0.025, 0.4)), floor_, 0.001)
    slab("Suite_Ceiling", 6, 0.05, 6, Matrix.Translation((0, 2.90, 0.4)), wall, 0.001)
    slab("Suite_Wall_Head", 6, 2.95, 0.10, Matrix.Translation((0, 1.45, -1.35)), wall, 0.001)
    slab("Suite_Wall_Far", 0.10, 2.95, 6, Matrix.Translation((2.6, 1.45, 0.4)), wall, 0.001)
    for name, a, b, y0, y1 in (("Below", -0.7, 1.5, 0, 0.85), ("Above", -0.7, 1.5, 2.35, 2.92), ("Left", -2.6, -0.7, 0, 2.92), ("Right", 1.5, 3.4, 0, 2.92)):
        slab("Suite_Window_" + name, 0.14, y1 - y0, b - a, Matrix.Translation((-2.2, (y0 + y1) / 2, (a + b) / 2)), wall, 0.004)
    bar = hero.plain("Window_Frame", "#CFC8BB", 0.5)
    for z in (-0.68, 0.4, 1.48):
        slab("Window_Mullion", 0.05, 1.5, 0.05, Matrix.Translation((-2.2, 1.6, z)), bar, 0.006)
    for y in (0.875, 2.325):
        slab("Window_Rail", 0.07, 0.05, 2.2, Matrix.Translation((-2.2, y, 0.4)), bar, 0.006)
    a, b = np.meshgrid(np.linspace(0, 1, 90), np.linspace(0, 1, 12), indexing="ij")
    for name, z0, z1 in (("A", -0.95, -0.15), ("B", 1.0, 1.8)):
        x = -2.06 + 0.030 * np.sin(a * 44) * (0.6 + 0.4 * b)
        p = np.stack([x, -(z0 + (z1 - z0) * a), 0.55 + 1.95 * b], -1).reshape(-1, 3)
        ob = hero.mesh_object("Curtain_" + name, p, [(i * 12 + j, (i + 1) * 12 + j, (i + 1) * 12 + j + 1, i * 12 + j + 1) for i in range(89) for j in range(11)], col, [cloth["curtain"]])
        hero_uv(ob)
    hero.light("Suite_Window_Golden", "AREA", T @ V((-2.75, 1.85, 0.35)), T @ V((0, 0.95, 0.1)), 230, kelvin(3600), col, shape="RECTANGLE", size=2.0, size_y=1.4)
    hero.light("Suite_Curtain_Fill", "AREA", T @ V((1.9, 1.9, 1.7)), T @ V((0, 1.0, 0)), 34, srgb("#E5D8C7")[:3], col, shape="RECTANGLE", size=1.8, size_y=1.8)
    hero.light("Suite_Rim", "AREA", T @ V((-1.0, 2.3, -1.15)), T @ V((0, 1.15, -0.35)), 14, kelvin(3400), col, shape="RECTANGLE", size=0.5, size_y=0.5)
    bpy.context.view_layer.update()             # or new lamps still report the origin as their place
    for ob in [m.bundle] + [o for o in col.objects if o not in before]:
        ob.matrix_world = Matrix.Translation(T @ SUITE) @ ob.matrix_world
    for name in ("Bed_Mattress", "Bed_Backrest"):
        ob = bpy.data.objects[name]
        ob.modifiers.new("Collision", "COLLISION")
        hero.collider(ob)
        body.colliders.objects.link(ob)


def hero_uv(ob):
    """Metres on the dominant plane; good enough for a weave."""
    me = ob.data
    layer = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        i = max(range(3), key=lambda a: abs(p.normal[a]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            layer.data[li].uv = (c[(i + 1) % 3], c[(i + 2) % 3])


def act_mother(body, col):
    m = Mother(body, col)
    low = lambda t: SUITE + m.lie + m.dir * 0.13 * body.k
    window = SUITE + V((-2.2, 1.45, 1.1))
    gaze = Gaze([(-1, low), (18.0, window), (19.1, low)], 0.30, 0.9)
    ts, take, pitch = times_of("mother"), [], []
    for t in ts:
        r = m.rig(math.sin(math.tau * RATE["mother"] * (t - 16)))
        pitch.append(look(r, gaze, t, m.world, q(X, -RECLINE + 0.62)))
        take.append(r.pose())
    frames = np.array([frame_of(t) for t in ts])
    write(body, take, [m.world] * len(ts), int(frames[0]))
    face(body, ts, frames, {"mouthSmile": track([(16, 0.08), (17.2, 0.14), (20, 0.14)]), "browInnerUp": 0.05, "eyeSquint": 0.05},
         blinks("mother", 16, 20, (2.6, 3.8)), pitch, lambda t: 0.05, lambda t: 0.0, 0.05)
    preroll(body, take[0], m.world, int(frames[0]))
    return m


# --------------------------------------------------------------------------
# The whole scene
# --------------------------------------------------------------------------
def cut_to(scene, name, t, cam):
    m = scene.timeline_markers.new(name, frame=frame_of(t))
    m.camera = cam


def camera(name, eye, target, lens, fstop, focus, col):
    data = bpy.data.cameras.new(name)
    ob = bpy.data.objects.new(name, data)
    hospital.aim(ob, eye, target, lens)
    data.clip_start, data.clip_end = 0.03, 300
    data.dof.use_dof, data.dof.aperture_fstop, data.dof.focus_distance = True, fstop, (V(focus) - V(eye)).length
    col.objects.link(ob)
    return ob


def visible(objects, a, b):
    """Constant show and hide keys, so nobody stands in a shot before their entrance."""
    fr = [frame_of(0) - hero.PREROLL - 1, frame_of(a), frame_of(b)]
    for ob in objects:
        if ob.hide_render:
            continue
        curves(ob, "hide_render", np.array(fr if b < SECONDS else fr[:2]), [1, 0, 1][:3 if b < SECONDS else 2] if a > 0 else [0, 0, 1][:3 if b < SECONDS else 2], flat=True)


def build(args):
    """Set, cast, acting, cameras. Returns a namespace-like dict."""
    L, C = layout(), cues()
    if C["length"] != OPENING:
        raise AssertionError("The hospital cue sheet is %.1f s long, the shot is %.1f s" % (C["length"], OPENING))
    argv = ["--no-people", "--locale", args.locale, "--texture-res", args.texture_res, "--fps", str(FPS), "--seconds", "16"]
    argv += ["--no-scans"] * args.no_scans + ["--no-ambulance"] * args.no_ambulance + ["--no-volume"] * args.no_volume
    sargs = hospital.parse(argv)
    corridor = set(args.cast) - {"mother"}
    st = None
    scene = bpy.context.scene
    if corridor:
        st = hospital.build_set(sargs)
        hospital.animate(st, sargs)
        home = st.cols[hospital.CHR]
        for n in ("GangBench_West_A", "GangBench_West_B"):
            st.objects[n].modifiers.new("Collision", "COLLISION")
            hero.collider(st.objects[n])
    else:
        home = scene.collection
        hero.world_light((0.5, 0.45, 0.4), 0.05)
    scene.render.fps, scene.frame_start, scene.frame_end = FPS, 0, frame_of(SECONDS) - 1
    cast, tested = {}, {}
    for w in args.cast:
        cast[w] = hero.build_character(w, args.standins, args.locale, args.density, home)
        tested[w] = hero.check_character(cast[w])           # in the rest pose, before the acting moves anything
    out = dict(st=st, cast=cast, layout=L, cues=C, seats={}, cameras={}, tested=tested)
    nurse_path = lambda t: at(L["nurse"][0], F, L["nurse"][1] - L["nurse_speed"] * t, pi)
    nurse_head = lambda t: nurse_path(t) @ V((0, 1.62 * 0.93, 0))
    walk = Doctor(cast["doctor"], L["father"]) if "doctor" in cast else None
    doctor_head = (lambda t: walk.world(max(t, 13.0)) @ V((0, cast["doctor"].spec.height * 0.93, 0.06))) if walk else V((0, 1.5, L["wing"]))
    father_head = L["father"] + V((0.30, 1.08, 0))
    if "father" in cast:
        out["seats"]["father"] = act_father(cast["father"], L, C, nurse_head, doctor_head)
        cast["father"].colliders.objects.link(st.objects["GangBench_West_B"])
        p = out["seats"]["father"]
        father_head = p.world @ p.rig(0, 0.05, 0.1).joint[cast["father"].at["eye.L"]]
    if "nurse" in cast:
        act_nurse(cast["nurse"], L)
    for who, dz in (("bench_elder", -0.595), ("bench_aunt", 0.595)):      # the outer seats of bench A
        if who in cast:
            spot = L["bench_a"] + V((L["father"].x - L["bench_b"].x, 0, dz))
            out["seats"][who] = act_bench(cast[who], who, spot, L, C, nurse_head)
            cast[who].colliders.objects.link(st.objects["GangBench_West_A"])
    if walk:
        out["nod_at"], out["doctor"] = act_doctor(cast["doctor"], walk, father_head), walk
    cams = bpy.data.collections.new("HERO_Cameras")
    scene.collection.children.link(cams)
    if "mother" in cast:
        room = bpy.data.collections.new("SUITE_Serene_PostStory")
        scene.collection.children.link(room)
        out["mother"] = m = act_mother(cast["mother"], room)
        face_ = SUITE + m.rig(0).joint[cast["mother"].at["eye.R"]]
        out["cameras"]["B6"] = camera("CAM_B6_Mother_65mm", face_ + V((-0.85, 0.12, 1.55)), face_ + V((0.06, -0.17, 0.10)), 60, 2.4, face_, cams)
    if st:
        fh, end = V(father_head), walk.end if walk else L["father"] + V((0.9, 0, -0.9))
        out["cameras"]["B1"] = st.objects["CAM_Hosp_Portrait_9x16" if args.aspect == "portrait" else "CAM_Hosp_Landscape_16x9"]
        out["cameras"]["B4"] = camera("CAM_B4_Father_65mm", fh + V((1.35, 0.12, -1.05)), fh + V((0.02, -0.10, 0)), 65, 3.2, fh, cams)
        # over the doctor's shoulder: both faces of the relief beat
        out["cameras"]["B5"] = camera("CAM_B5_TwoShot_50mm", end + V((1.75, 1.42, 1.65)), (fh + end + V((0, 1.45, 0))) / 2 + V((0, -0.05, 0)), 50 if args.aspect == "landscape" else 35, 2.8, fh, cams)
        out["cameras"]["family"] = camera("CAM_Bench_Family_50mm", (-0.35, 1.25, -4.35), (-2.85, 0.90, -6.2), 50, 3.5, (-2.9, 1.0, -6.2), cams)
        out["cameras"]["nurse"] = camera("CAM_Nurse_65mm", (-0.35, 1.42, L["nurse"][1] - L["nurse_speed"] * 6.9 - 2.4), nurse_path(6.9) @ V((0, 1.30, 0)), 65, 4.0, nurse_path(6.9) @ V((0, 1.4, 0)), cams)
        warm = hospital.lamp(st, "AREA_Relief_Doorway", "AREA", (0.9, 2.3, -13.6), 0.0, kelvin(3900), (-1.0, 1.1, -11.2), shape="RECTANGLE", size=0.9, size_y=0.6)
        curves(warm.data, "energy", np.array([0, frame_of(13), frame_of(14.6)]), [0.0, 4.0, 13.0])       # B4 to B5: 4600 K eases toward 4200 K
        cut_to(scene, "B1_Opening", 0, out["cameras"]["B1"])
        if args.cut == "coverage":
            cut_to(scene, "B4_Silence", 10.0, out["cameras"]["B4"])
        if "doctor" in cast:
            cut_to(scene, "B5_Doctor", 13.0, out["cameras"]["B5"])
    if "B6" in out["cameras"]:
        cut_to(scene, "B6_Serene", 16.0, out["cameras"]["B6"])
    for who, b in cast.items():
        parts = [o for o in bpy.data.objects if o.get("mk_character") == who and o.type != "ARMATURE"]
        visible(parts, *WINDOW[who])
    bpy.context.view_layer.update()
    return out


# --------------------------------------------------------------------------
# Checks
# --------------------------------------------------------------------------
def lowest(body, name="shoes"):
    ob = body.objects.get(name) or body.skin
    co, _ = hero.evaluated(ob)
    return float(co[:, 2].min())


def check(out, args):
    scene, cast, L, C = bpy.context.scene, out["cast"], out["layout"], out["cues"]
    rep = {}
    if out["st"]:
        assert abs(L["floor"] - F) < 1e-9 and abs(L["wing"] - hospital.WING_Z) < 1e-6, "layout.ts and the Blender set disagree"
        assert (abs(L["bench_b"].x - hospital.BENCH_B[0]), abs(L["father"].x - hospital.FATHER_AT[0])) < (1e-6, 1e-6)
        set_report = hospital.check(out["st"])
        rep["set_props_mm"] = max(abs(v) for v in set_report["lowest_point_mm"].values())
    assert scene.render.fps == 30, "the project is 30 fps"
    assert not any(ord(c) > 0x2000 and c in "✚✛➕" for t in hospital.SIGNS[args.locale].values() for c in "".join(t))
    for who, body in cast.items():
        r = rep[who] = out["tested"][who]
        t0, t1 = WINDOW[who]
        assert len(hero.channels(body.arm)) > 200, who + " has no acting"
        keys = hero.channels(body.skin.data.shape_keys)
        assert len(keys) > 5, who + " has no face acting"
        assert not any("viseme" in f.data_path or "jawOpen" in f.data_path or "tongue" in f.data_path for f in keys), "a silent scene must not move lips"
        mid = 0.5 * (t0 + t1)
        scene.frame_set(frame_of(mid))
        if who != "mother":
            r["sole_mm"] = round((lowest(body) - F) * 1000, 1)
            assert abs(r["sole_mm"]) < (14 if who in ("nurse", "doctor") else 6), "%s floats or sinks: %s mm" % (who, r["sole_mm"])
        r["posed_clip_percent"] = hero.audit_clipping(body)
    for t in sorted({x for a, b in WINDOW.values() for x in (a, a - 1 / FPS, b, b - 1 / FPS) if 0 <= x < SECONDS}):
        scene.frame_set(frame_of(t))            # whole people only: nobody early, nobody late, no skin without clothes
        for who, body in cast.items():
            parts = [o for o in bpy.data.objects if o.get("mk_character") == who and o.type != "ARMATURE" and o.animation_data
                     and any(f.data_path == "hide_render" for f in hero.channels(o))]
            on = WINDOW[who][0] <= t + 1e-6 < WINDOW[who][1]
            wrong = [o.name for o in parts if o.hide_render == on]
            assert body.skin in parts and not wrong, "%s at %.2f s, %s: %s" % (who, t, "missing" if on else "still visible", wrong)
    if "father" in cast:
        body, seat = cast["father"], out["seats"]["father"]
        root = body.arm.matrix_world.to_translation()
        assert (root - hospital.bl(L["father"])).length < 1e-4, "Father is not where layout.ts puts him"
        pair = [posed_hand(body, seat.rig(0, 0.06, th), s) for th in (0.08, 0.18) for s in "LR"]
        gaps = [clearance(pair[0], pair[1]), clearance(pair[2], pair[3])]
        rep["father"]["hands_gap_mm"] = [round(g * 1000, 1) for g in gaps]
        assert min(gaps) >= 0.0015, "fingers cut into each other"
        if "nurse" in cast:
            side = abs(L["nurse"][0] - L["father"].x)
            rep["nurse_clearance_m"] = round(side, 2)
            assert side >= 0.80, "the nurse passes too close"
    if "nurse" in cast:
        body = cast["nurse"]
        errs = []
        for t in (0.0, 5.0, 12.0):
            scene.frame_set(frame_of(t))
            want = hospital.bl((L["nurse"][0], F, L["nurse"][1] - L["nurse_speed"] * t))
            errs.append((body.arm.matrix_world.to_translation() - want).length)
        assert max(errs) < 1e-3, "the nurse left the path of layout.ts"
        assert L["nurse"][1] - L["nurse_speed"] * WINDOW["nurse"][1] > L["wing"] + 0.6, "the nurse would walk through the shut doors"
        rep["nurse"]["foot_slip_mm"] = slip(body, 5.0, 6.2)
        assert rep["nurse"]["foot_slip_mm"] < 6, "sliding feet"
        rep["nurse"]["board_gap_mm"] = round(body.board_gap * 1000, 1)
    if "doctor" in out:
        d = out["doctor"]
        scene.frame_set(frame_of(15.9))
        gap = (cast["doctor"].arm.matrix_world.to_translation() - hospital.bl(L["father"])).length
        rep["doctor"].update(stops_at_m=round(gap, 3), stop_second=round(d.t_stop, 2), nod_second=round(out["nod_at"], 2), foot_slip_mm=slip(cast["doctor"], 13.1, 14.2))
        assert abs(gap - SOCIAL_GAP) < 0.03, "the doctor stops %.2f m from Father" % gap
        assert rep["doctor"]["foot_slip_mm"] < 8, "sliding feet: %s mm" % rep["doctor"]["foot_slip_mm"]
        assert out["nod_at"] + 0.6 < 16, "the nod runs into the cut"
    markers = {m.name: m.frame for m in scene.timeline_markers}
    rep["cuts"] = markers
    assert all(m.camera for m in scene.timeline_markers)
    scene.frame_set(0)
    return rep


def slip(body, t0, t1):
    """Largest drift, in mm, of a sole that is on the ground between two frames."""
    scene, last, worst = bpy.context.scene, {}, 0.0
    for f in range(frame_of(t0), frame_of(t1)):
        scene.frame_set(f)
        for s in "LR":
            p = body.arm.matrix_world @ body.arm.pose.bones["toe3-1." + s].head
            low = p.z - F < body.bone("toe3-1." + s).z + 0.004
            if low and s in last:
                worst = max(worst, (p.xy - last[s].xy).length * 1000)
            last[s] = p.copy()
            if not low:
                last.pop(s)
    return round(worst, 1)


# --------------------------------------------------------------------------
# Render
# --------------------------------------------------------------------------
def output_format(fmt):
    """PNG for looking at; half-float multilayer EXR with mattes for the grade."""
    scene = bpy.context.scene
    im = scene.render.image_settings
    im.file_format = fmt
    if fmt == "OPEN_EXR_MULTILAYER":
        im.color_depth, im.exr_codec = "16", "ZIP"
        for v in scene.view_layers:
            v.use_pass_z = v.use_pass_normal = v.use_pass_mist = True
            v.use_pass_diffuse_color = v.use_pass_glossy_direct = v.use_pass_subsurface_direct = v.use_pass_emit = True
            v.use_pass_cryptomatte_object = v.use_pass_cryptomatte_material = True
            v.cycles.denoising_store_passes = True
    return {"PNG": ".png", "OPEN_EXR_MULTILAYER": ".exr"}[fmt]


def render_range(args, folder, info):
    """Frames in batches: rendered to the fast local disk, checked, then moved to Drive. Finished frames are skipped."""
    scene, ext = bpy.context.scene, output_format(args.render_format)
    work = os.path.join(args.work, os.path.basename(folder)) if args.work else folder + "_part"
    os.makedirs(work, exist_ok=True)
    todo = [f for f in range(args.frame_start, args.frame_end + 1) if not is_valid_frame(os.path.join(folder, "frame_%04d%s" % (f, ext)), args.render_format)]
    print("[acting] %d frames to render, %d already done" % (len(todo), args.frame_end - args.frame_start + 1 - len(todo)))
    began, waiting, done = time.monotonic(), [], 0

    def sync():
        while waiting:
            f = waiting.pop(0)
            name = "frame_%04d%s" % (f, ext)
            if not is_valid_frame(os.path.join(work, name), args.render_format):
                raise RuntimeError("Frame %d did not render correctly" % f)
            shutil.copyfile(os.path.join(work, name), os.path.join(folder, name + ".part"))
            os.replace(os.path.join(folder, name + ".part"), os.path.join(folder, name))
            os.remove(os.path.join(work, name))
    for f in todo:
        if args.max_minutes and (time.monotonic() - began) / 60 > args.max_minutes:
            print("[acting] time limit reached; run the same command again to go on")
            break
        scene.frame_set(f)
        use_marker_camera(f)
        scene.render.filepath = os.path.join(work, "frame_%04d%s" % (f, ext))
        bpy.ops.render.render(write_still=True)
        waiting.append(f)
        done += 1
        if len(waiting) >= args.batch:
            sync()
    sync()
    if os.path.isdir(work) and not os.listdir(work):
        os.rmdir(work)
    per = (time.monotonic() - began) / max(1, done)
    print("[acting] %d frames, %.1f s per frame on %s" % (done, per, info["device"]))
    return done, per


def use_marker_camera(f):
    past = [m for m in bpy.context.scene.timeline_markers if m.frame <= f and m.camera]
    if past:
        bpy.context.scene.camera = max(past, key=lambda m: m.frame).camera


def parse(argv):
    ap = argparse.ArgumentParser(prog="hospital_cast_acting", description="Hospital cast: build, act, check, draft, final")
    ap.add_argument("--cast", default=",".join(WINDOW), help="comma separated; default everyone")
    ap.add_argument("--stills", default="2.6,8.6,11.0,15.4,18.2", help="seconds to render as draft pictures; empty for none")
    ap.add_argument("--camera", choices=("cut", "B4", "B5", "B6", "family", "nurse"), default="cut", help="camera for the stills")
    ap.add_argument("--cut", choices=("opening", "coverage"), default="opening", help="opening keeps the first 12 s as one move; coverage adds a close shot of Father in B4")
    ap.add_argument("--aspect", choices=("portrait", "landscape"), default="portrait")
    ap.add_argument("--tier", type=int, default=1, choices=sorted(hero.TIERS))
    ap.add_argument("--samples", type=int, help="default is the tier's; above 64 needs --approved")
    ap.add_argument("--size", help="WxH")
    ap.add_argument("--approved", action="store_true", help="a person has looked at the drafts of this build")
    ap.add_argument("--frame-start", type=int)
    ap.add_argument("--frame-end", type=int)
    ap.add_argument("--render-format", choices=("PNG", "OPEN_EXR_MULTILAYER"), default="PNG")
    ap.add_argument("--batch", type=int, default=24, help="frames between two copies to Drive")
    ap.add_argument("--work", default="/content/work" if os.path.isdir("/content") else "", help="fast local folder for unfinished frames")
    ap.add_argument("--max-minutes", type=float, default=0.0)
    ap.add_argument("--out", help="save the scene to this .blend instead of the default place on Drive")
    ap.add_argument("--shot", default="stage01_hospital")
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--density", type=float, default=1.0)
    ap.add_argument("--texture-res", default="2K", choices=("1K", "2K", "4K", "8K"))
    for flag, text in (("--no-scans", "procedural set surfaces"), ("--no-ambulance", "skip the ambulance"), ("--no-volume", "no dust in the air"), ("--standins", "stand-in bodies; tests only"),
                       ("--bake-cloth", "simulate and write Alembic to caches_abc/<shot>/"), ("--save-blend", "save the scene on Drive"), ("--check", "assertions only")):
        ap.add_argument(flag, action="store_true", help=text)
    a = ap.parse_args(argv)
    a.cast = [c for c in a.cast.split(",") if c]
    if not a.cast or set(a.cast) - set(WINDOW):
        ap.error("--cast takes %s" % ", ".join(WINDOW))
    a.stills = [float(s) for s in a.stills.split(",") if s]
    a.samples = a.samples or hero.TIERS[a.tier][2]
    if a.samples > 64 and not a.approved:
        ap.error("more than 64 samples needs --approved")
    if a.standins and a.tier > 2:
        ap.error("stand-ins are for tests; a final tier needs MPFB2 bodies")
    a.save_blend = a.save_blend or bool(a.out)
    if (a.frame_start is None) != (a.frame_end is None):
        ap.error("--frame-start and --frame-end go together")
    if a.frame_start is not None and not 0 <= a.frame_start <= a.frame_end < frame_of(SECONDS):
        ap.error("frames run from 0 to %d" % (frame_of(SECONDS) - 1))
    if a.tier > 2 and a.frame_start is None:
        ap.error("a final tier needs --frame-start and --frame-end")
    if not re.fullmatch(r"[\w-]+", a.shot):
        ap.error("--shot is a plain folder name")
    return a


def main():
    args = parse(script_args())
    hero.require_blender()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    info = hero.gpu_report()
    draft = output_dir("renders_draft", args.shot)
    review = os.path.join(draft, "REVIEW.json")
    cloth_id = hero.fingerprint([hero.asdict(hero.CAST[c]) for c in args.cast], args.density, args.standins)
    build_id = hero.fingerprint(cloth_id, args.locale, args.aspect, args.cut, args.bake_cloth)
    if not args.check:
        hero.gate(args.tier, args.samples, args.approved, review, build_id, info)
    t0 = time.monotonic()
    out = build(args)
    print("[acting] scene ready in %.0f s" % (time.monotonic() - t0))
    print("[acting] checks", json.dumps(check(out, args), ensure_ascii=False))
    if args.bake_cloth:
        for who, body in out["cast"].items():
            hero.bake_cloth(body, args.shot, frame_of(WINDOW[who][0]), min(frame_of(WINDOW[who][1]), frame_of(SECONDS) - 1), stamp=cloth_id)
            clip = {}
            for k in (0.1, 0.5, 0.9):           # inside the window: outside it there is no bake to compare with
                bpy.context.scene.frame_set(frame_of(WINDOW[who][0] + k * (WINDOW[who][1] - WINDOW[who][0])))
                for g, x in hero.audit_clipping(body).items():
                    clip[g] = max(clip.get(g, 0), x)
            print("[acting] %s after simulation, worst clipping percent %s" % (who, clip))
        bpy.context.scene.frame_set(0)
    if args.save_blend:
        path = args.out or os.path.join(output_dir("characters", "hospital_cast"), "%s_%s.blend" % (args.shot, args.locale))
        hero.check_out(path)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        print("[acting] saved", path)
    if args.check:
        print("[acting] check passed (%s bodies)" % ("stand-in" if args.standins else "MPFB2"))
        return
    if args.frame_start is None and not args.stills:
        return
    scene = bpy.context.scene
    w, h, _, threshold, _ = hero.TIERS[args.tier]
    if args.size:
        w, h = (int(x) for x in args.size.split("x"))
    w, h = (min(w, h), max(w, h)) if args.aspect == "portrait" else (max(w, h), min(w, h))
    hero.cycles(w, h, args.samples, threshold, info)
    scene.render.use_motion_blur = args.tier > 2                # 180 degrees, set in hero.cycles
    log, pictures = {"gpu": info, "tier": args.tier, "samples": args.samples}, []
    if args.frame_start is not None:
        # one folder per language, format, quality and build: a resumed render must never mix two of them
        run = "%s_%s_t%d_%dx%d_%dspp_%s" % (args.locale, args.aspect, args.tier, w, h, args.samples, build_id[:8])
        folder = os.path.join(output_dir("renders_exr", args.shot) if args.tier > 2 else os.path.join(draft, "clip"), run)
        os.makedirs(folder, exist_ok=True)
        print("[acting] frames go to", folder)
        done, per = render_range(args, folder, info)
        log["clip"] = {"frames": done, "sec_per_frame": round(per, 2)}
        if args.tier > 2:
            return
        ext = ".png" if args.render_format == "PNG" else ".exr"
        pictures += [name for name in ("clip/%s/frame_%04d%s" % (run, f, ext) for f in (args.frame_start, args.frame_end))
                     if os.path.isfile(os.path.join(draft, name))]           # a time limit may have stopped before the last one
    output_format("PNG")
    for t in args.stills:
        f = min(frame_of(t), frame_of(SECONDS) - 1)
        scene.frame_set(f)
        use_marker_camera(f)
        if args.camera != "cut":
            scene.timeline_markers.clear()      # a marker camera would win over this one
            scene.camera = out["cameras"][args.camera]
        name = "still_%05.2fs_%s" % (t, args.camera)
        pictures.append(hero.picture(os.path.join(draft, name + ".png"), scene.camera, log, name))
    hero.write_review(draft, build_id, pictures, log)


if __name__ == "__main__":
    try:
        main()
    except MpfbMissing as exc:
        print("[acting] ERROR:", exc)
        sys.exit(2)
