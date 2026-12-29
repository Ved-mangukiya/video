"""Minimal OpenType text shaper (Latin, Devanagari, Gujarati) in pure Python.

Why this exists: Blender's text objects map characters to glyphs one-to-one.
They do not run GSUB/GPOS, so Devanagari and Gujarati come out with visible
halants, unformed conjuncts and misplaced matras. This module does what is
needed for short signage strings:

  * syllable segmentation, reph and pre-base matra reordering,
  * GSUB lookups 1, 2, 4, 5, 6 and 7 in the Indic feature order,
  * GPOS lookups 1, 2, 4, 5, 6 and 9 (kerning and mark attachment),
  * TrueType glyf outlines, flattened to polylines.

It is not a general replacement for HarfBuzz: split matras, below-base forms of
southern scripts and right-to-left text are out of scope.

Fonts (all SIL Open Font License 1.1) come from the bundled `public/fonts/`. When a
file is missing there, the three Noto Sans faces are fetched once into the Drive cache
(`vehicle_config.font_dir()`). Every file must match its SHA-256.

`scripts/generate_signage_textures.py --check` draws the same words with Chromium
(HarfBuzz) and with this module and compares the pictures.
"""
from __future__ import annotations

import hashlib
import os
import struct
import urllib.request
from typing import Dict, List, Optional, Sequence, Tuple

Point = Tuple[float, float]

_FONT_BASE = "https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts"
FONTS = {
    "latin": ("NotoSans", "NotoSans-Bold.ttf",
              "87cb2d84472a7d66da659ee47b6cdb9552326e8c128245231f191b6ac72529d9"),
    "devanagari": ("NotoSansDevanagari", "NotoSansDevanagari-Bold.ttf",
                   "ff2f76a23aad41e0608c2d7dbc4bacd247ff3bec78f0ec2a8fb106b561636e58"),
    "gujarati": ("NotoSansGujarati", "NotoSansGujarati-Bold.ttf",
                 "3ce0cf6e1d0bfe2ef5823772eeb2f25da28ec0c2c1d99c0fce529025723e61a1"),
    # other faces: bundled only, chosen with `face=`; a variable font gives its default instance (regular)
    "latin-regular": (None, "NotoSans-VF.ttf",
        "fb53504de62e767a54695416123d68d67f71c9b69722175184ad56e7dd13547b"),
    "latin-serif": (None, "NotoSerif-VF.ttf",
        "9374c4d81d2e21b03ac03fbc165458e8cf63e434a44c82193aa0305d20dc1037"),
    "devanagari-regular": (None, "NotoSansDevanagari-VF.ttf",
        "bf99bf762743ff3259e73196852520ab0ffe8d384238bff3e4806a84b981e972"),
    "devanagari-serif": (None, "NotoSerifDevanagari-VF.ttf",
        "3f197f51f354630db0011cd191f5eb48ab814a9af62b97e8c32aace82bc0de3c"),
    "gujarati-civic": (None, "HindVadodara-Bold.ttf",
        "756fbdd4d4cbed464b148eda63b7008e4f2e06d8aa140d2b594402ee70aeba8c"),
    "gujarati-civic-regular": (None, "HindVadodara-Medium.ttf",
        "56da99a97ead900a1c4e260724637fcd8b20e8d7acfeb7045a246c8217f34bc1"),
    "gujarati-serif": (None, "NotoSerifGujarati-Bold.ttf",
        "85e32eec27cb59cb92e006f0d244241835cc341d51c87405c4796f4fe929c35c"),
    "gujarati-serif-regular": (None, "NotoSerifGujarati-Regular.ttf",
        "b8961ff6faf8e5561e3d0109953c4a9798e9bb8e8d48f66c3d1ef038fe45c940"),
    "gujarati-retro": (None, "Shrikhand-Regular.ttf",
        "8ba32f6d6a96fb8dbc92fc1acfbc4d2123d5348063d89b2c3dd784e7afcb81af"),
}
# the bundled Noto Sans files are another build of the same fonts
BUNDLED_SHA = {
    "NotoSans-Bold.ttf": "1df075a380fc7cb898acf64c1f7b3b4dd780de3caa860178bf929de35817a913",
    "NotoSansDevanagari-Bold.ttf": "6a09c8d797cfc803d32cdc731e809424d74cbaff59f503de34ade421a08e5bc2",
    "NotoSansGujarati-Bold.ttf": "7c1da9cad53f83804a330bad413b015987f4b6520da54263b0e39b7b8736525b",
}
BUNDLED = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "fonts")


def font_path(face: str, cache_dir: str) -> str:
    """Return a verified font path: the bundled file, else the cache (downloaded once)."""
    family, filename, sha = FONTS[face]
    path = os.path.join(BUNDLED, filename)
    if not os.path.exists(path):
        path = os.path.join(cache_dir, filename)
    if not os.path.exists(path):
        if family is None:
            raise RuntimeError("Bundled font public/fonts/%s is missing" % filename)
        os.makedirs(cache_dir, exist_ok=True)
        url = "%s/%s/unhinted/ttf/%s" % (_FONT_BASE, family, filename)
        req = urllib.request.Request(url, headers={"User-Agent": "asset-cache/1.0"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read(4_000_000)
        with open(path + ".part", "wb") as fh:
            fh.write(data)
        os.replace(path + ".part", path)
    with open(path, "rb") as fh:
        digest = hashlib.sha256(fh.read()).hexdigest()
    if digest not in (sha, BUNDLED_SHA.get(filename)):
        raise RuntimeError("Font checksum mismatch for %s (got %s)" % (filename, digest))
    return path


class _Glyph:
    __slots__ = ("gid", "feats", "lig", "comp", "x", "y", "adv", "mark_of")

    def __init__(self, gid: int, feats=frozenset()):
        self.gid = gid
        self.feats = feats       # syllable-position masks this glyph accepts
        self.lig = 0             # ligature id
        self.comp = 0            # ligature component index (marks)
        self.x = self.y = self.adv = 0.0
        self.mark_of = None


class Font:
    def __init__(self, path: str):
        with open(path, "rb") as fh:
            self.d = fh.read()
        d = self.d
        num = struct.unpack(">H", d[4:6])[0]
        self.t: Dict[str, int] = {}
        for i in range(num):
            tag, _c, off, _l = struct.unpack(">4sLLL", d[12 + 16 * i:28 + 16 * i])
            self.t[tag.decode("latin1")] = off
        self.upm = self.u16(self.t["head"] + 18)
        self.long_loca = self.u16(self.t["head"] + 50) == 1
        self.nhm = self.u16(self.t["hhea"] + 34)
        self.cmap = self._read_cmap()
        self.classes = {}
        self.mark_attach = {}
        self.mark_sets: List[set] = []
        if "GDEF" in self.t:
            g = self.t["GDEF"]
            if self.u16(g + 4):
                self.classes = self._classdef(g + self.u16(g + 4))
            if self.u16(g + 10):
                self.mark_attach = self._classdef(g + self.u16(g + 10))
            if self.u16(g + 2) >= 2 and self.u16(g + 12):
                m = g + self.u16(g + 12)
                for i in range(self.u16(m + 2)):
                    self.mark_sets.append(set(self._coverage(m + self.u32(m + 4 + 4 * i))))
        self._ligid = 0

    # -- raw access --------------------------------------------------------
    def u16(self, o: int) -> int:
        return (self.d[o] << 8) | self.d[o + 1]

    def s16(self, o: int) -> int:
        v = self.u16(o)
        return v - 65536 if v & 0x8000 else v

    def u32(self, o: int) -> int:
        return struct.unpack(">L", self.d[o:o + 4])[0]

    def _read_cmap(self) -> Dict[int, int]:
        base = self.t["cmap"]
        best, score = None, -1
        for i in range(self.u16(base + 2)):
            o = base + 4 + 8 * i
            sub = base + self.u32(o + 4)
            fmt = self.u16(sub)
            s = {12: 2, 4: 1}.get(fmt, -1)
            if s > score:
                best, score = sub, s
        out: Dict[int, int] = {}
        if best is None:
            return out
        if self.u16(best) == 12:
            for i in range(self.u32(best + 12)):
                a, b, g = struct.unpack(">LLL", self.d[best + 16 + 12 * i:best + 28 + 12 * i])
                for c in range(a, b + 1):
                    out[c] = g + c - a
            return out
        n = self.u16(best + 6) // 2
        ends, starts = best + 14, best + 16 + 2 * n
        deltas, ranges = starts + 2 * n, starts + 4 * n
        for i in range(n):
            a, b = self.u16(starts + 2 * i), self.u16(ends + 2 * i)
            delta, ro = self.u16(deltas + 2 * i), self.u16(ranges + 2 * i)
            for c in range(a, min(b, 0xFFFE) + 1):
                if ro == 0:
                    g = (c + delta) & 0xFFFF
                else:
                    g = self.u16(ranges + 2 * i + ro + 2 * (c - a))
                    if g:
                        g = (g + delta) & 0xFFFF
                if g:
                    out[c] = g
        return out

    def advance(self, gid: int) -> int:
        return self.u16(self.t["hmtx"] + 4 * min(gid, self.nhm - 1))

    # -- layout common -----------------------------------------------------
    def _coverage(self, o: int) -> Dict[int, int]:
        out: Dict[int, int] = {}
        if self.u16(o) == 1:
            for i in range(self.u16(o + 2)):
                out[self.u16(o + 4 + 2 * i)] = i
        else:
            for i in range(self.u16(o + 2)):
                r = o + 4 + 6 * i
                a, b, s = self.u16(r), self.u16(r + 2), self.u16(r + 4)
                for g in range(a, b + 1):
                    out[g] = s + g - a
        return out

    def _classdef(self, o: int) -> Dict[int, int]:
        out: Dict[int, int] = {}
        if self.u16(o) == 1:
            s = self.u16(o + 2)
            for i in range(self.u16(o + 4)):
                out[s + i] = self.u16(o + 6 + 2 * i)
        else:
            for i in range(self.u16(o + 2)):
                r = o + 4 + 6 * i
                for g in range(self.u16(r), self.u16(r + 2) + 1):
                    out[g] = self.u16(r + 4)
        return out

    def feature_lookups(self, table: str, scripts: Sequence[str]) -> Dict[str, List[int]]:
        if table not in self.t:
            return {}
        base = self.t[table]
        slist, flist = base + self.u16(base + 4), base + self.u16(base + 6)
        table_scripts = {}
        for i in range(self.u16(slist)):
            o = slist + 2 + 6 * i
            table_scripts[self.d[o:o + 4].decode("latin1")] = slist + self.u16(o + 4)
        chosen = next((table_scripts[s] for s in scripts if s in table_scripts), None)
        if chosen is None:
            return {}
        lang = chosen + self.u16(chosen)
        out: Dict[str, List[int]] = {}
        idx = [self.u16(lang + 6 + 2 * i) for i in range(self.u16(lang + 4))]
        if self.u16(lang + 2) != 0xFFFF:
            idx.append(self.u16(lang + 2))
        for i in idx:
            r = flist + 2 + 6 * i
            tag = self.d[r:r + 4].decode("latin1")
            f = flist + self.u16(r + 4)
            out.setdefault(tag, []).extend(self.u16(f + 4 + 2 * k) for k in range(self.u16(f + 2)))
        return {k: sorted(set(v)) for k, v in out.items()}

    def lookup(self, table: str, index: int):
        base = self.t[table]
        ll = base + self.u16(base + 8)
        lo = ll + self.u16(ll + 2 + 2 * index)
        ltype, flag, cnt = self.u16(lo), self.u16(lo + 2), self.u16(lo + 4)
        subs = [lo + self.u16(lo + 6 + 2 * i) for i in range(cnt)]
        mset = self.u16(lo + 6 + 2 * cnt) if flag & 0x10 else None
        ext = 7 if table == "GSUB" else 9
        if ltype == ext:
            ltype = self.u16(subs[0] + 2)
            subs = [s + self.u32(s + 4) for s in subs]
        return ltype, flag, mset, subs

    def _skipped(self, gid: int, flag: int, mset) -> bool:
        c = self.classes.get(gid, 0)
        if (c == 1 and flag & 2) or (c == 2 and flag & 4) or (c == 3 and flag & 8):
            return True
        if c == 3:
            if mset is not None and gid not in self.mark_sets[mset]:
                return True
            if flag >> 8 and self.mark_attach.get(gid, 0) != flag >> 8:
                return True
        return False

    def _next(self, gl, i, flag, mset, step=1) -> Optional[int]:
        i += step
        while 0 <= i < len(gl):
            if not self._skipped(gl[i].gid, flag, mset):
                return i
            i += step
        return None

    # -- GSUB --------------------------------------------------------------
    def apply_gsub(self, index: int, gl: List[_Glyph], feat: Optional[str]) -> None:
        ltype, flag, mset, subs = self.lookup("GSUB", index)
        i = 0
        while i < len(gl):
            g = gl[i]
            if (feat and feat not in g.feats) or self._skipped(g.gid, flag, mset):
                i += 1
                continue
            step = self._gsub_at(ltype, flag, mset, subs, gl, i, feat)
            i += step if step else 1

    def _gsub_at(self, ltype, flag, mset, subs, gl, i, feat, depth=0) -> int:
        """Try every subtable at glyph i. Returns glyphs consumed (0 = no match)."""
        gid = gl[i].gid
        for s in subs:
            fmt = self.u16(s)
            if ltype == 1:
                ci = self._coverage(s + self.u16(s + 2)).get(gid)
                if ci is None:
                    continue
                gl[i].gid = ((gid + self.u16(s + 4)) & 0xFFFF) if fmt == 1 else self.u16(s + 6 + 2 * ci)
                return 1
            if ltype == 2:
                ci = self._coverage(s + self.u16(s + 2)).get(gid)
                if ci is None:
                    continue
                q = s + self.u16(s + 6 + 2 * ci)
                new = []
                for k in range(self.u16(q)):
                    n = _Glyph(self.u16(q + 2 + 2 * k), gl[i].feats)
                    new.append(n)
                gl[i:i + 1] = new
                return max(1, len(new))
            if ltype == 4:
                ci = self._coverage(s + self.u16(s + 2)).get(gid)
                if ci is None:
                    continue
                ls = s + self.u16(s + 6 + 2 * ci)
                for k in range(self.u16(ls)):
                    lig = ls + self.u16(ls + 2 + 2 * k)
                    n = self.u16(lig + 2)
                    pos, ok, j = [i], True, i
                    for c in range(1, n):
                        j = self._next(gl, j, flag, mset)
                        if j is None or gl[j].gid != self.u16(lig + 4 + 2 * (c - 1)) or \
                                (feat and feat not in gl[j].feats):
                            ok = False
                            break
                        pos.append(j)
                    if not ok:
                        continue
                    self._ligid += 1
                    gl[i].gid = self.u16(lig)
                    gl[i].lig = self._ligid
                    for a, b in zip(pos, pos[1:] + [None]):
                        stop = b if b is not None else a + 1
                        for m in range(a + 1, stop):
                            gl[m].lig, gl[m].comp = self._ligid, pos.index(a) + 1
                    for p in reversed(pos[1:]):
                        del gl[p]
                    return 1
                continue
            if ltype in (5, 6):
                hit = self._context(ltype, fmt, s, flag, mset, gl, i)
                if hit is None:
                    continue
                positions, records = hit
                if depth < 4:
                    for seq, lk in records:
                        if seq >= len(positions):
                            continue
                        lt, lf, lm, lsub = self.lookup("GSUB", lk)
                        before = len(gl)
                        if positions[seq] < len(gl):
                            self._gsub_at(lt, lf, lm, lsub, gl, positions[seq], None, depth + 1)
                        delta = len(gl) - before
                        if delta:
                            positions = [p + delta if p > positions[seq] else p for p in positions]
                return max(1, positions[-1] - i + 1)
        return 0

    def _match_seq(self, gl, start, tests, flag, mset, step) -> Optional[List[int]]:
        out, j = [], start
        for t in tests:
            j = self._next(gl, j, flag, mset, step)
            if j is None or not t(gl[j].gid):
                return None
            out.append(j)
        return out

    def _context(self, ltype, fmt, s, flag, mset, gl, i):
        gid = gl[i].gid
        chain = ltype == 6

        def recs(o, n):
            return [(self.u16(o + 4 * k), self.u16(o + 4 * k + 2)) for k in range(n)]

        if fmt == 3:
            o = s + 2
            if chain:
                nb = self.u16(o)
                back = [self._coverage(s + self.u16(o + 2 + 2 * k)) for k in range(nb)]
                o += 2 + 2 * nb
                ni = self.u16(o)
                inp = [self._coverage(s + self.u16(o + 2 + 2 * k)) for k in range(ni)]
                o += 2 + 2 * ni
                na = self.u16(o)
                ahead = [self._coverage(s + self.u16(o + 2 + 2 * k)) for k in range(na)]
                o += 2 + 2 * na
                rec = recs(o + 2, self.u16(o))
            else:
                ni, nr = self.u16(o), self.u16(o + 2)
                inp = [self._coverage(s + self.u16(o + 4 + 2 * k)) for k in range(ni)]
                back, ahead = [], []
                rec = recs(o + 4 + 2 * ni, nr)
            if gid not in inp[0]:
                return None
            rest = self._match_seq(gl, i, [c.__contains__ for c in inp[1:]], flag, mset, 1)
            if rest is None:
                return None
            pos = [i] + rest
            if self._match_seq(gl, i, [c.__contains__ for c in back], flag, mset, -1) is None:
                return None
            if self._match_seq(gl, pos[-1], [c.__contains__ for c in ahead], flag, mset, 1) is None:
                return None
            return pos, rec

        ci = self._coverage(s + self.u16(s + 2)).get(gid)
        if ci is None:
            return None
        if fmt == 1:
            cb = ci_ = ca = None
            set_o, base = self.u16(s + 6 + 2 * ci), s + 6
            key = lambda table: (lambda v: (lambda g: g == v))
        else:
            if chain:
                cb = self._classdef(s + self.u16(s + 4)) if self.u16(s + 4) else {}
                ci_ = self._classdef(s + self.u16(s + 6))
                ca = self._classdef(s + self.u16(s + 8)) if self.u16(s + 8) else {}
                base = s + 12
            else:
                cb = ca = {}
                ci_ = self._classdef(s + self.u16(s + 4))
                base = s + 8
            k = ci_.get(gid, 0)
            if k >= self.u16(base - 2):
                return None
            set_o = self.u16(base + 2 * k)
            key = lambda table: (lambda v: (lambda g: table.get(g, 0) == v))
        if not set_o:
            return None
        rs = s + set_o
        for r in range(self.u16(rs)):
            o = rs + self.u16(rs + 2 + 2 * r)
            back, ahead = [], []
            if chain:
                nb = self.u16(o)
                back = [self.u16(o + 2 + 2 * k) for k in range(nb)]
                o += 2 + 2 * nb
                ni = self.u16(o)
                inp = [self.u16(o + 2 + 2 * k) for k in range(ni - 1)]
                o += 2 + 2 * (ni - 1)
                na = self.u16(o)
                ahead = [self.u16(o + 2 + 2 * k) for k in range(na)]
                o += 2 + 2 * na
                rec = recs(o + 2, self.u16(o))
            else:
                ni, nr = self.u16(o), self.u16(o + 2)
                inp = [self.u16(o + 4 + 2 * k) for k in range(ni - 1)]
                rec = recs(o + 4 + 2 * (ni - 1), nr)
            rest = self._match_seq(gl, i, [key(ci_)(v) for v in inp], flag, mset, 1)
            if rest is None:
                continue
            pos = [i] + rest
            if self._match_seq(gl, i, [key(cb)(v) for v in back], flag, mset, -1) is None:
                continue
            if self._match_seq(gl, pos[-1], [key(ca)(v) for v in ahead], flag, mset, 1) is None:
                continue
            return pos, rec
        return None

    # -- GPOS --------------------------------------------------------------
    def _value(self, o: int, fmt: int) -> Tuple[int, int, int, int]:
        out, k = [0, 0, 0, 0], 0
        for bit in range(8):
            if fmt & (1 << bit):
                if bit < 4:
                    out[bit] = self.s16(o + 2 * k)
                k += 1
        return tuple(out)  # x, y placement, x, y advance

    def _anchor(self, o: int) -> Point:
        return self.s16(o + 2), self.s16(o + 4)

    def apply_gpos(self, index: int, gl: List[_Glyph]) -> None:
        ltype, flag, mset, subs = self.lookup("GPOS", index)
        for i in range(len(gl)):
            if self._skipped(gl[i].gid, flag, mset):
                continue
            for s in subs:
                if self._gpos_at(ltype, flag, mset, s, gl, i):
                    break

    def _gpos_at(self, ltype, flag, mset, s, gl, i) -> bool:
        gid, fmt = gl[i].gid, self.u16(s)
        if ltype == 1:
            ci = self._coverage(s + self.u16(s + 2)).get(gid)
            if ci is None:
                return False
            vf = self.u16(s + 4)
            o = s + 6 if fmt == 1 else s + 8 + 2 * bin(vf).count("1") * ci
            v = self._value(o, vf)
            gl[i].x += v[0]
            gl[i].y += v[1]
            gl[i].adv += v[2]
            return True
        if ltype == 2:
            ci = self._coverage(s + self.u16(s + 2)).get(gid)
            j = self._next(gl, i, flag, mset)
            if ci is None or j is None:
                return False
            f1, f2 = self.u16(s + 4), self.u16(s + 6)
            n1, n2 = 2 * bin(f1).count("1"), 2 * bin(f2).count("1")
            if fmt == 1:
                ps = s + self.u16(s + 10 + 2 * ci)
                for k in range(self.u16(ps)):
                    r = ps + 2 + k * (2 + n1 + n2)
                    if self.u16(r) == gl[j].gid:
                        gl[i].adv += self._value(r + 2, f1)[2]
                        return True
                return False
            c1 = self._classdef(s + self.u16(s + 8)).get(gid, 0)
            c2 = self._classdef(s + self.u16(s + 10)).get(gl[j].gid, 0)
            r = s + 16 + (c1 * self.u16(s + 14) + c2) * (n1 + n2)
            gl[i].adv += self._value(r, f1)[2]
            return True
        if ltype in (4, 5, 6):
            mi = self._coverage(s + self.u16(s + 2)).get(gid)
            if mi is None:
                return False
            j = i - 1
            while j >= 0:
                is_mark = self.classes.get(gl[j].gid, 0) == 3
                if ltype == 6 and not self._skipped(gl[j].gid, flag, mset):
                    if not is_mark:
                        return False
                    break
                if ltype != 6 and not is_mark:
                    break
                j -= 1
            if j < 0:
                return False
            bi = self._coverage(s + self.u16(s + 4)).get(gl[j].gid)
            if bi is None:
                return False
            ncls = self.u16(s + 6)
            ma = s + self.u16(s + 8)
            cls, mo = self.u16(ma + 2 + 4 * mi), ma + self.u16(ma + 4 + 4 * mi)
            ba = s + self.u16(s + 10)
            if ltype == 5:
                la = ba + self.u16(ba + 2 + 2 * bi)
                nc = self.u16(la)
                same = gl[i].lig and gl[i].lig == gl[j].lig
                comp = min(gl[i].comp, nc) - 1 if same and gl[i].comp else nc - 1
                rel = self.u16(la + 2 + 2 * (comp * ncls + cls))
                bo = la + rel
            else:
                rel = self.u16(ba + 2 + 2 * (bi * ncls + cls))
                bo = ba + rel
            if not rel:
                return False
            bx, by = self._anchor(bo)
            mx, my = self._anchor(mo)
            gl[i].mark_of = (j, bx - mx, by - my)
            return True
        return False

    # -- outlines ----------------------------------------------------------
    def outline(self, gid: int, depth: int = 0) -> List[List[Tuple[float, float, bool]]]:
        loca, glyf = self.t["loca"], self.t["glyf"]
        if self.long_loca:
            a, b = self.u32(loca + 4 * gid), self.u32(loca + 4 * gid + 4)
        else:
            a, b = 2 * self.u16(loca + 2 * gid), 2 * self.u16(loca + 2 * gid + 2)
        if a == b:
            return []
        o = glyf + a
        nc = self.s16(o)
        p = o + 10
        if nc < 0:
            out = []
            while depth < 6:
                fl, sub = self.u16(p), self.u16(p + 2)
                p += 4
                if fl & 1:
                    dx, dy = self.s16(p), self.s16(p + 2)
                    p += 4
                else:
                    dx, dy = struct.unpack(">bb", self.d[p:p + 2])
                    p += 2
                m = [1.0, 0.0, 0.0, 1.0]
                if fl & 8:
                    m[0] = m[3] = self.s16(p) / 16384.0
                    p += 2
                elif fl & 0x40:
                    m[0], m[3] = self.s16(p) / 16384.0, self.s16(p + 2) / 16384.0
                    p += 4
                elif fl & 0x80:
                    m = [self.s16(p + 2 * k) / 16384.0 for k in range(4)]
                    p += 8
                if not fl & 2:
                    dx = dy = 0
                for c in self.outline(sub, depth + 1):
                    out.append([(x * m[0] + y * m[2] + dx, x * m[1] + y * m[3] + dy, on)
                                for x, y, on in c])
                if not fl & 0x20:
                    break
            return out
        ends = [self.u16(p + 2 * k) for k in range(nc)]
        p += 2 * nc
        p += 2 + self.u16(p)
        n = ends[-1] + 1
        flags: List[int] = []
        while len(flags) < n:
            f = self.d[p]
            p += 1
            flags.append(f)
            if f & 8:
                flags.extend([f] * self.d[p])
                p += 1

        def coords(short, same):
            nonlocal p
            v, out = 0, []
            for f in flags:
                if f & short:
                    v += self.d[p] if f & same else -self.d[p]
                    p += 1
                elif not f & same:
                    v += self.s16(p)
                    p += 2
                out.append(v)
            return out

        xs, ys = coords(2, 16), coords(4, 32)
        out, s = [], 0
        for e in ends:
            out.append([(xs[k], ys[k], bool(flags[k] & 1)) for k in range(s, e + 1)])
            s = e + 1
        return out


def _flatten(contour, steps: int) -> List[Point]:
    n = len(contour)
    if n < 3:
        return []
    pts = []
    for k in range(n):                       # insert implied on-curve points
        x, y, on = contour[k]
        px, py, pon = contour[k - 1]
        if not on and not pon:
            pts.append(((x + px) / 2, (y + py) / 2, True))
        pts.append((x, y, on))
    first = next((k for k, q in enumerate(pts) if q[2]), 0)
    pts = pts[first:] + pts[:first]
    out: List[Point] = []
    k, m = 0, len(pts)
    while k < m:
        x, y, on = pts[k]
        if on:
            out.append((x, y))
            k += 1
        else:
            x0, y0 = out[-1]
            x2, y2, _ = pts[(k + 1) % m]
            for s in range(1, steps):
                t = s / steps
                a, b, c = (1 - t) ** 2, 2 * t * (1 - t), t * t
                out.append((a * x0 + b * x + c * x2, a * y0 + b * y + c * y2))
            k += 1
    return out


# --------------------------------------------------------------------------
# Shaping
# --------------------------------------------------------------------------
_SCRIPTS = {
    "latin": {"tags": ("latn", "DFLT")},
    "devanagari": {"tags": ("dev2", "deva", "DFLT"), "base": 0x0900},
    "gujarati": {"tags": ("gjr2", "gujr", "DFLT"), "base": 0x0A80},
}
_SYL_FEATS = ("locl", "ccmp", "nukt", "akhn", "rphf", "rkrf", "pref", "blwf", "abvf",
              "half", "pstf", "vatu", "cjct")
_MASKED = ("rphf", "half", "blwf", "pstf", "pref")
_LATE_FEATS = ("init", "pres", "abvs", "blws", "psts", "haln", "calt", "clig", "liga", "rlig")


def _syllables(cps: List[int], base: int) -> List[List[int]]:
    """Split into (consonant (nukta)? halant)* consonant marks* clusters."""
    def off(c):
        return c - base if 0 <= c - base < 0x80 else -1

    out: List[List[int]] = []
    for c in cps:
        o = off(c)
        cons = 0x15 <= o <= 0x39
        mark = o in (0x01, 0x02, 0x03, 0x3C) or 0x3E <= o <= 0x4D
        joins = out and (mark or (cons and off(out[-1][-1]) == 0x4D))
        if joins and off(out[-1][0]) >= 0:
            out[-1].append(c)
        else:
            out.append([c])
    return out


def _shape_syllable(font: Font, syl: List[int], base: int, feats) -> List[_Glyph]:
    ra, halant, i_matra = base + 0x30, base + 0x4D, base + 0x3F
    is_cons = [0x15 <= c - base <= 0x39 for c in syl]
    has_reph = len(syl) > 2 and syl[0] == ra and syl[1] == halant and is_cons[2]
    cons_idx = [k for k, c in enumerate(is_cons) if c]
    base_i = cons_idx[-1] if cons_idx else 0
    items = []
    for k, c in enumerate(syl):
        mask = {"_all"}
        if has_reph and k < 2:
            mask.add("rphf")
        elif k < base_i:
            mask.add("half")
        elif k > base_i:
            mask.update(("blwf", "pstf", "pref"))
        items.append((c, _Glyph(font.cmap.get(c, 0), frozenset(mask))))
    pre = [g for c, g in items if c == i_matra]
    reph = [g for g in items[:2]] if has_reph else []
    body = [g for c, g in (items[2:] if has_reph else items) if c != i_matra]
    glyphs = body
    if reph:
        rg = [g for _, g in reph]
        for li in feats.get("rphf", []):
            font.apply_gsub(li, rg, "rphf")
        # reph goes after the matras, before anusvara/candrabindu marks
        tail = sum(1 for c in syl if c - base in (0x01, 0x02, 0x03))
        cut = len(glyphs) - tail
        glyphs = glyphs[:cut] + rg + glyphs[cut:]
    for tag in _SYL_FEATS:
        for li in feats.get(tag, []):
            if tag == "rphf":
                continue
            font.apply_gsub(li, glyphs, tag if tag in _MASKED else None)
    if pre:
        # after the last explicit halant that survived before the base
        hal = font.cmap.get(halant, -1)
        at = 0
        for k, g in enumerate(glyphs[:-1]):
            if g.gid == hal and "half" in g.feats:
                at = k + 1
        glyphs = glyphs[:at] + pre + glyphs[at:]
    return glyphs


def shape(text: str, script: str, font: Font) -> List[_Glyph]:
    info = _SCRIPTS[script]
    feats = font.feature_lookups("GSUB", info["tags"])
    glyphs: List[_Glyph] = []
    if script == "latin":
        glyphs = [_Glyph(font.cmap.get(ord(c), 0)) for c in text]
        for tag in ("ccmp", "locl", "rlig", "calt", "liga", "clig"):
            for li in feats.get(tag, []):
                font.apply_gsub(li, glyphs, None)
    else:
        for syl in _syllables([ord(c) for c in text], info["base"]):
            g = _shape_syllable(font, syl, info["base"], feats)
            for tag in _LATE_FEATS:
                for li in feats.get(tag, []):
                    font.apply_gsub(li, g, None)
            glyphs.extend(g)
    pos = font.feature_lookups("GPOS", info["tags"])
    wanted = sorted({li for t in ("kern", "dist", "abvm", "blwm", "mark", "mkmk") for li in pos.get(t, [])})
    for li in wanted:
        font.apply_gpos(li, glyphs)
    return glyphs


_FONT_CACHE: Dict[str, Font] = {}


def glyph_contours(text: str, script: str, cache_dir: str, steps: int = 4, face: str = ""):
    """Shape `text`; returns (contours of each glyph in em units, in visual order, advance width in em).

    Contours use the non-zero winding rule and may overlap.
    """
    path = font_path(face or script, cache_dir)
    font = _FONT_CACHE.get(path) or _FONT_CACHE.setdefault(path, Font(path))
    glyphs = shape(text, script, font)
    if any(g.gid == 0 for g in glyphs):
        raise ValueError("Font for %s has no glyph for part of %r" % (script, text))
    pen, origin = 0.0, []
    for g in glyphs:
        is_mark = font.classes.get(g.gid, 0) == 3
        if g.mark_of:
            j, dx, dy = g.mark_of
            origin.append((origin[j][0] + dx, origin[j][1] + dy))
            if not is_mark:
                pen += font.advance(g.gid) + g.adv
            continue
        origin.append((pen + g.x, g.y))
        if not (is_mark and font.advance(g.gid) == 0):
            pen += font.advance(g.gid) + g.adv
    out, k = [], 1.0 / font.upm
    for g, (ox, oy) in zip(glyphs, origin):
        flats = [_flatten(c, steps) for c in font.outline(g.gid)]
        out.append([[((x + ox) * k, (y + oy) * k) for x, y in flat] for flat in flats if len(flat) >= 3])
    return out, pen * k


def text_contours(text: str, script: str, cache_dir: str, steps: int = 4, face: str = ""):
    """All contours of the shaped line and its advance width, in em units."""
    glyphs, width = glyph_contours(text, script, cache_dir, steps, face)
    return [c for g in glyphs for c in g], width


if __name__ == "__main__":
    import sys

    cache, dest = sys.argv[1], sys.argv[2]
    rows = [("AMBULANCE EMERGENCY", "latin"), ("एम्बुलेंस आपातकालीन", "devanagari"),
            ("એમ્બ્યુલન્સ તાત્કાલિક", "gujarati"),
            ("धर्म क्षत्रिय किर्ति हिन्दी श्रद्धा", "devanagari"),
            ("ગુજરાતી કર્મ ક્ષમા દ્વારા શ્રી", "gujarati")]
    svg = []
    for r, (t, s) in enumerate(rows):
        cs, w = text_contours(t, s, cache)
        d = "".join("M" + "L".join("%.4f %.4f" % (x, -y) for x, y in c) + "Z" for c in cs)
        svg.append('<path transform="translate(20 %d) scale(60)" fill-rule="nonzero" d="%s"/>' % (80 + 100 * r, d))
    with open(dest, "w", encoding="utf-8") as fh:
        fh.write('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="%d">'
                 '<rect width="100%%" height="100%%" fill="#fff"/>%s</svg>' % (100 * len(rows) + 20, "".join(svg)))
