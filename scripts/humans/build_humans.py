#!/usr/bin/env python3
"""Build src/humans/humanData.json from the MakeHuman CC0 base mesh and targets.

    git clone --depth 1 https://github.com/makehumancommunity/makehuman <dir>
    python3 -I scripts/humans/build_humans.py <dir>/makehuman/data src/humans/humanData.json

Standard library only; no Blender and no MakeHuman program code (that part is
AGPL, the mesh/targets/rig read here are CC0). Every age comes from MakeHuman's
own baby/child/young/old shapes, so a child is never a scaled-down adult.
Torso and hip skin is left out of the output: figures only exist clothed.
"""
import base64
import json
import os
import struct
import sys

AGE_KEYS = [(1.0, 'baby'), (11.0, 'child'), (25.0, 'young'), (88.0, 'old')]
SOUTH_ASIAN = {'caucasian': 0.55, 'asian': 0.2, 'african': 0.25}
QUANT = 15000.0  # int16 units per metre

# Arjun keeps one face from infancy to old age.
ARJUN = {'nose/nose-width1-decr': 0.2, 'nose/nose-hump-incr': 0.25, 'chin/chin-width-incr': 0.2,
         'head/head-oval': 0.45, 'eyebrows/eyebrows-trans-down': 0.25, 'mouth/mouth-lowerlip-volume-incr': 0.25}

# name, gender, years, height (m), muscle, weight, face details
CAST = [
    ('arjun_infant', 'male', 1.0, 0.76, 0.5, 0.55, ARJUN),
    ('arjun_child', 'male', 4.5, 1.06, 0.5, 0.5, ARJUN),
    ('arjun_school', 'male', 10.0, 1.40, 0.5, 0.45, ARJUN),
    ('arjun_teen', 'male', 16.0, 1.67, 0.38, 0.42, ARJUN),
    ('arjun_young', 'male', 26.0, 1.75, 0.46, 0.46, ARJUN),
    ('arjun_family', 'male', 41.0, 1.74, 0.44, 0.62, ARJUN),
    ('arjun_old', 'male', 76.0, 1.66, 0.38, 0.5, ARJUN),
    ('mother', 'female', 29.0, 1.60, 0.45, 0.52, {'head/head-oval': 0.7, 'nose/nose-width1-decr': 0.35, 'mouth/mouth-lowerlip-volume-incr': 0.3}),
    ('father', 'male', 33.0, 1.76, 0.48, 0.55, {'head/head-square': 0.45, 'nose/nose-hump-incr': 0.45, 'chin/chin-prominent-incr': 0.3}),
    ('nurse', 'female', 34.0, 1.62, 0.5, 0.56, {'head/head-round': 0.5, 'chin/chin-width-decr': 0.2, 'eyebrows/eyebrows-angle-up': 0.2}),
    ('daughter', 'female', 7.0, 1.20, 0.5, 0.48, {'head/head-oval': 0.4, 'nose/nose-width1-decr': 0.3}),
    ('man_broad', 'male', 47.0, 1.70, 0.5, 0.78, {'head/head-round': 0.6, 'nose/nose-width1-incr': 0.5, 'neck/neck-double-incr': 0.3}),
    ('man_slim', 'male', 30.0, 1.72, 0.4, 0.34, {'head/head-rectangular': 0.5, 'nose/nose-scale-vert-incr': 0.4, 'cheek/@-cheek-bones-incr': 0.4}),
    ('man_elder', 'male', 66.0, 1.64, 0.42, 0.55, {'head/head-diamond': 0.5, 'nose/nose-hump-incr': 0.5, 'ears/@-ear-scale-incr': 0.4}),
    ('woman_mid', 'female', 45.0, 1.57, 0.45, 0.66, {'head/head-round': 0.6, 'nose/nose-width1-incr': 0.2}),
    ('woman_young', 'female', 23.0, 1.61, 0.5, 0.42, {'head/head-invertedtriangular': 0.4, 'mouth/mouth-scale-horiz-incr': 0.2}),
]

SIDE_BONES = ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist',
              'finger1-1', 'finger1-2', 'finger1-3', 'finger2-1', 'finger2-2', 'finger2-3', 'finger3-1', 'finger3-2', 'finger3-3',
              'finger4-1', 'finger4-2', 'finger4-3', 'finger5-1', 'finger5-2', 'finger5-3',
              'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe3-1', 'eye', 'orbicularis03']
BONES = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'jaw'] + \
        [b + s for s in ('.L', '.R') for b in SIDE_BONES]
HIDDEN = {'root', 'spine05', 'spine04', 'spine03', 'spine02', 'upperleg01.L', 'upperleg01.R', 'upperleg02.L', 'upperleg02.R'}


def b64(fmt, values):
    return base64.b64encode(struct.pack('<%d%s' % (len(values), fmt), *values)).decode('ascii')


def load_obj(path):
    verts, uvs, faces, group = [], [], {}, None
    with open(path, encoding='utf-8') as handle:
        for line in handle:
            p = line.split()
            if not p:
                continue
            if p[0] == 'v':
                verts.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt':
                uvs.append((float(p[1]), float(p[2])))
            elif p[0] == 'g':
                group = p[1]
            elif p[0] == 'f':
                faces.setdefault(group, []).append([tuple(int(x) - 1 for x in c.split('/')[:2]) for c in p[1:]])
    return verts, uvs, faces


class Targets:
    def __init__(self, root):
        self.root, self.cache = root, {}

    def get(self, name):
        if name not in self.cache:
            rows = []
            with open(os.path.join(self.root, name + '.target'), encoding='utf-8') as handle:
                for line in handle:
                    if line.strip() and not line.startswith('#'):
                        i, x, y, z = line.split()[:4]
                        rows.append((int(i), float(x), float(y), float(z)))
            self.cache[name] = rows
        return self.cache[name]

    def add(self, verts, name, weight):
        if abs(weight) < 1e-4:
            return
        for i, x, y, z in self.get(name):
            v = verts[i]
            v[0] += x * weight
            v[1] += y * weight
            v[2] += z * weight


def age_mix(years):
    years = min(max(years, AGE_KEYS[0][0]), AGE_KEYS[-1][0])
    for (a, ka), (b, kb) in zip(AGE_KEYS, AGE_KEYS[1:]):
        if years <= b:
            t = (years - a) / (b - a)
            return {ka: 1 - t, kb: t}
    raise AssertionError


def tri(value, lo, mid, hi):
    return {lo: max(0.0, 1 - 2 * value), mid: 1 - abs(2 * value - 1), hi: max(0.0, 2 * value - 1)}


def shape(base, targets, gender, years, muscle, weight, height_param, details):
    verts = [list(v) for v in base]
    ages = age_mix(years)
    for age, wa in ages.items():
        for race, wr in SOUTH_ASIAN.items():
            targets.add(verts, 'macrodetails/%s-%s-%s' % (race, gender, age), wa * wr)
        for m, wm in tri(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle').items():
            for w, ww in tri(weight, 'minweight', 'averageweight', 'maxweight').items():
                k = wa * wm * ww
                if k < 1e-4:
                    continue
                combo = '%s-%s-%s-%s' % (gender, age, m, w)
                targets.add(verts, 'macrodetails/universal-' + combo, k)
                end = 'maxheight' if height_param > 0 else 'minheight'
                targets.add(verts, 'macrodetails/height/%s-%s' % (combo, end), k * abs(height_param))
                if age != 'baby':
                    targets.add(verts, 'macrodetails/proportions/%s-idealproportions' % combo, k * 0.35)
    # Face details fade in from childhood so infants keep infant faces.
    strength = 0.35 if years < 2 else min(1.0, 0.5 + years / 40.0)
    # Everyday builds: MakeHuman's neutral adult is broad-shouldered.
    adult = ages.get('young', 0) + ages.get('old', 0)
    targets.add(verts, 'torso/torso-scale-horiz-decr', (0.42 if gender == 'male' else 0.3) * adult)
    targets.add(verts, 'torso/torso-muscle-dorsi-decr', 0.5 * adult)
    for name, value in details.items():
        for n in ([name.replace('@', s) for s in 'lr'] if '@' in name else [name]):
            targets.add(verts, n, value * strength)
    return verts


def read_mesh(data):
    base, uvs, faces = load_obj(os.path.join(data, '3dobjs', 'base.obj'))
    rig = json.load(open(os.path.join(data, 'rigs', 'default.mhskel'), encoding='utf-8'))
    weights = json.load(open(os.path.join(data, 'rigs', 'default_weights.mhw'), encoding='utf-8'))['weights']

    bone_index = {b: i for i, b in enumerate(BONES)}

    def retained(bone):
        if bone.startswith('toe'):
            return 'toe3-1' + bone[-2:]
        while bone not in bone_index:
            bone = rig['bones'][bone]['parent']
        return bone

    influence = [dict() for _ in base]
    for bone, rows in weights.items():
        target = bone_index[retained(bone)]
        for i, w in rows:
            influence[i][target] = influence[i].get(target, 0.0) + w
    parents = [-1 if b == 'root' else bone_index[retained(rig['bones'][b]['parent'])] for b in BONES]

    hidden = {bone_index[b] for b in HIDDEN}
    dominant = [max(d, key=d.get) if d else 0 for d in influence]
    groups = {
        'body': [f for f in faces['body'] if not all(dominant[c[0]] in hidden for c in f)],
        'tights': faces['helper-tights'],
        'skirt': faces['helper-skirt'],
        'hair': faces['helper-hair'],
        'eyes': faces['helper-l-eye'] + faces['helper-r-eye'],
        'lashes': [f for g, fs in faces.items() if g and 'eyelashes' in g for f in fs],
    }
    return base, uvs, faces, rig, influence, parents, groups


def vertex_order(data):
    """The points kept in humanData.json, in its order; build_clothes.py binds garments to them."""
    base, _, _, _, _, _, groups = read_mesh(data)
    return base, list(dict.fromkeys(v for fs in groups.values() for f in fs for v, _ in f))


def main(data, out):
    base, uvs, faces, rig, influence, parents, groups = read_mesh(data)
    targets = Targets(os.path.join(data, 'targets'))
    bone_index = {b: i for i, b in enumerate(BONES)}

    remap, order = {}, []
    out_groups = {}
    for name, fs in groups.items():
        idx = []
        corners, corner_order = {}, []
        for f in fs:
            for v, t in f:
                if v not in remap:
                    remap[v] = len(order)
                    order.append(v)
                if name in ('body', 'eyes', 'lashes'):
                    key = (v, t)
                    if key not in corners:
                        corners[key] = len(corner_order)
                        corner_order.append(key)
                    idx.append(corners[key])
                else:
                    idx.append(remap[v])
        entry = {'quads': b64('H', idx)}
        if corner_order:
            entry['cornerVert'] = b64('H', [remap[v] for v, _ in corner_order])
            entry['cornerUv'] = b64('H', [min(65535, max(0, round(c * 65535))) for _, t in corner_order for c in uvs[t]])
        out_groups[name] = entry

    skin_i, skin_w = [], []
    for v in order:
        top = sorted(influence[v].items(), key=lambda kv: (-kv[1], kv[0]))[:4]
        total = sum(w for _, w in top) or 1.0
        q = [round(255 * w / total) for _, w in top]
        q[0] += 255 - sum(q)
        skin_i += [b for b, _ in top] + [0] * (4 - len(top))
        skin_w += q + [0] * (4 - len(q))

    def joint(verts, name):
        ids = rig['joints'][name]
        return [sum(verts[i][k] for i in ids) / len(ids) for k in range(3)]

    body_ids = sorted({c[0] for f in faces['body'] for c in f})
    cast = {}
    for name, gender, years, height, muscle, weight, details in CAST:
        lo, hi, param = -1.6, 1.6, 0.0
        for _ in range(14):  # bisect MakeHuman's own height shape to the asked height
            param = (lo + hi) / 2
            verts = shape(base, targets, gender, years, muscle, weight, param, details)
            ys = [verts[i][1] for i in body_ids]
            tall = (max(ys) - min(ys)) * 0.1
            if tall < height:
                lo = param
            else:
                hi = param
        residual = height / tall
        ground = min(ys)
        s = 0.1 * residual

        def conv(p):
            return [p[0] * s, (p[1] - ground) * s, p[2] * s]

        positions = [max(-32767, min(32767, round(c * QUANT))) for v in order for c in conv(verts[v])]
        heads = [round(c, 5) for b in BONES for c in conv(joint(verts, rig['bones'][b]['head']))]
        tails = [round(c, 5) for b in BONES for c in conv(joint(verts, rig['bones'][b]['tail']))]
        cast[name] = {'gender': gender, 'years': years, 'height': height,
                      'positions': b64('h', positions), 'heads': heads, 'tails': tails}
        print('%-13s %4.1f y  height shape %+.2f  leftover scale %.3f' % (name, years, param, residual))
        if not 0.9 < residual < 1.1:
            sys.exit('%s: leftover scale is too large; pick another height' % name)

    result = {
        'source': 'MakeHuman base mesh hm08, targets and default rig (CC0 1.0)',
        'quant': QUANT, 'vertexCount': len(order), 'bones': BONES, 'parents': parents,
        'skinIndex': b64('B', skin_i), 'skinWeight': b64('B', skin_w), 'groups': out_groups, 'cast': cast,
    }
    with open(out, 'w', encoding='utf-8') as handle:
        json.dump(result, handle, separators=(',', ':'))
        handle.write('\n')
    print('%d vertices, %d body faces, %.2f MB' % (len(order), len(groups['body']), os.path.getsize(out) / 1e6))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
