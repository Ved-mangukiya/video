#!/usr/bin/env python3
"""Ready-made MakeHuman clothes (CC0 1.0) for the people in humanData.json.

python3 -I scripts/humans/build_clothes.py <makehuman>/data <system assets>/clothes src/humans/readyClothes.json [--list]

Both folders are data only: base.obj, default.mhskel and default_weights.mhw from the MakeHuman repository, and the
clothes of the official "MakeHuman system assets" pack. Every garment point is stored the way MakeHuman stores it:
three points of the body mesh, their weights and a small offset, so one garment fits every person.
"""
import importlib.util
import json
import os
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('build_humans', os.path.join(HERE, 'build_humans.py'))
humans = importlib.util.module_from_spec(spec)
spec.loader.exec_module(humans)

# name: (asset folder, how a connected part is picked by its lowest and highest point in metres on the base body)
PIECES = {
    'dressShoes': ('shoes04', 'all'),
    'sneakers': ('shoes05', 'all'),
    'shirt': ('male_casualsuit03', 'upper'),
    'jacket': ('male_elegantsuit01', 'jacket'),
}


def png_rgb(path):
    """Minimal reader for 8-bit truecolour PNG files."""
    raw = open(path, 'rb').read()
    pos, data, w, h, ch = 8, b'', 0, 0, 3
    while pos < len(raw):
        n, kind = struct.unpack('>I4s', raw[pos:pos + 8])
        body = raw[pos + 8:pos + 8 + n]
        if kind == b'IHDR':
            w, h, depth, colour, _, _, lace = struct.unpack('>IIBBBBB', body)
            if depth != 8 or colour not in (2, 6) or lace:
                raise ValueError('unsupported PNG: ' + path)
            ch = 3 if colour == 2 else 4
        elif kind == b'IDAT':
            data += body
        pos += 12 + n
    flat, stride, prev, rows = zlib.decompress(data), w * ch, bytearray(w * ch), []
    for y in range(h):
        kind, line = flat[y * (stride + 1)], bytearray(flat[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - ch] if i >= ch else 0
            b = prev[i]
            c = prev[i - ch] if i >= ch else 0
            if kind == 1:
                line[i] = (line[i] + a) & 255
            elif kind == 2:
                line[i] = (line[i] + b) & 255
            elif kind == 3:
                line[i] = (line[i] + ((a + b) >> 1)) & 255
            elif kind == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line)
        prev = line
    return w, h, ch, rows


def read_mhclo(path):
    head, rows, on = {}, [], False
    for line in open(path, encoding='utf-8'):
        p = line.split()
        if not p or p[0].startswith('#'):
            if on and rows and not p:
                break
            continue
        if p[0] == 'verts':
            on = True
        elif on:
            if not p[0].isdigit():
                if rows:
                    break
                head[p[0]] = p[1:]
                continue
            rows.append(([int(p[0])] * 3, [1.0, 0.0, 0.0], [0.0] * 3) if len(p) < 9 else ([int(x) for x in p[:3]], [float(x) for x in p[3:6]], [float(x) for x in p[6:9]]))
        else:
            head[p[0]] = p[1:]
    return head, rows


def read_obj(path):
    verts, uvs, faces = [], [], []
    for line in open(path, encoding='utf-8'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            verts.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            uvs.append([float(x) for x in p[1:3]])
        elif p[0] == 'f':
            faces.append([(int(c.split('/')[0]) - 1, int(c.split('/')[1]) - 1 if '/' in c and c.split('/')[1] else 0) for c in p[1:]])
    return verts, uvs, faces


def parts_of(count, faces):
    up = list(range(count))

    def root(a):
        while up[a] != a:
            up[a] = up[up[a]]
            a = up[a]
        return a
    for f in faces:
        for v, _ in f[1:]:
            up[root(v)] = root(f[0][0])
    out = {}
    for i, f in enumerate(faces):
        out.setdefault(root(f[0][0]), []).append(i)
    return sorted(out.values(), key=len, reverse=True)


def main():
    data, assets, out = sys.argv[1:4]
    listing = '--list' in sys.argv
    base, order = humans.vertex_order(data)
    index = {v: i for i, v in enumerate(order)}
    ground = min(v[1] for v in base[:13380])
    result = {'source': 'MakeHuman system assets, clothes (CC0 1.0)', 'pieces': {}}
    for name, (folder, pick) in PIECES.items():
        head, rows = read_mhclo(os.path.join(assets, folder, folder + '.mhclo'))
        verts, uvs, faces = read_obj(os.path.join(assets, folder, head['obj_file'][0]))
        assert len(rows) == len(verts), (name, len(rows), len(verts))
        size = [abs(base[int(head[a + '_scale'][0])][k] - base[int(head[a + '_scale'][1])][k]) / float(head[a + '_scale'][2]) for k, a in enumerate('xyz')]
        fitted = [[sum(w[j] * base[r[j]][k] for j in range(3)) + o[k] * size[k] for k in range(3)] for r, w, o in rows]
        keep = []
        for ids in parts_of(len(verts), faces):
            ys = [(fitted[v][1] - ground) * 0.1 for f in ids for v, _ in faces[f]]
            zs = [fitted[v][2] * 0.1 for f in ids for v, _ in faces[f]]
            xs = [fitted[v][0] * 0.1 for f in ids for v, _ in faces[f]]
            if listing:
                print('%-11s %5d faces  y %.2f..%.2f  x %.2f..%.2f  z %.2f..%.2f' % (name, len(ids), min(ys), max(ys), min(xs), max(xs), min(zs), max(zs)))
            if pick == 'all' or (pick == 'upper' and max(ys) > 1.15 * PICK_TOP) or (pick == 'jacket' and max(ys) > 1.0 and max(xs) > 0.35):
                keep += ids
        missing = {v for f in keep for c in faces[f] for v in rows[c[0]][0] if v not in index}
        if missing:
            sys.exit('%s needs %d body points that humanData.json leaves out' % (name, len(missing)))
        used = sorted({c[0] for f in keep for c in faces[f]})
        at = {v: i for i, v in enumerate(used)}
        quads = [at[c[0]] for f in keep for c in (faces[f] if len(faces[f]) == 4 else faces[f] + faces[f][-1:])]
        # Zones follow the islands of the garment's own picture; the shade keeps its seams and wear as light and dark.
        w, h, ch, px = png_rgb(os.path.join(assets, folder, folder + '_diffuse.png'))

        def grey(t):
            x, y = int(uvs[t][0] % 1 * (w - 1)), int((1 - uvs[t][1] % 1) * (h - 1))
            return sum(px[y][x * ch:x * ch + 3]) / 3
        zone, shade = {}, {}
        for island in parts_of(len(uvs), [[(t, 0) for _, t in faces[f]] for f in keep]):
            tones = [grey(t) for i in island for _, t in faces[keep[i]]]
            mean, low = sum(tones) / len(tones), min(verts[v][1] for i in island for v, _ in faces[keep[i]])
            high = max(verts[v][1] for i in island for v, _ in faces[keep[i]])
            if 'hoes' in name or name == 'sneakers':
                z = SOCK if high > -6.5 else SOLE if high < -8 else CLOTH
            elif name == 'jacket':
                z = CLOTH if len(island) >= 300 and mean < 60 else SHIRT if mean >= 100 else BUTTON
            else:
                z = CLOTH
            for i in island:
                for v, t in faces[keep[i]]:
                    x, y = verts[v][0], verts[v][1]
                    zone[v] = TIE if z == SHIRT and high - low > 2 and abs(x) < 0.17 + 0.09 * (7.0 - y) and y < 7.02 else max(z, zone.get(v, 0)) if z != CLOTH else zone.get(v, 0)
                    shade.setdefault(v, []).append(1.0 if name in ('shirt', 'tee') or z in (SHIRT, SOCK) else min(1.6, max(0.55, grey(t) / mean)))
        tint = [round(100 * sum(shade[v]) / len(shade[v])) for v in used]
        b64 = humans.b64
        result['pieces'][name] = {
            'refs': b64('H', [index[r] for v in used for r in rows[v][0]]),
            'weights': b64('h', [round(x * 8192) for v in used for x in (rows[v][1])]),
            'offsets': b64('h', [round(max(-32767, min(32767, x * 8192))) for v in used for x in rows[v][2]]),
            'scale': [[index[int(head[a + '_scale'][0])], index[int(head[a + '_scale'][1])], float(head[a + '_scale'][2])] for a in 'xyz'],
            'quads': b64('H', quads), 'shade': b64('B', tint), 'zone': b64('B', [zone[v] for v in used]),
        }
        print('%-11s %5d points %5d faces' % (name, len(used), len(quads) // 4))
    with open(out, 'w', encoding='utf-8') as handle:
        json.dump(result, handle, separators=(',', ':'))
        handle.write('\n')
    print('%.0f kB' % (os.path.getsize(out) / 1e3))


PICK_TOP = 1.0
CLOTH, SHIRT, BUTTON, SOCK, SOLE, TIE = range(6)
if __name__ == '__main__':
    main()
