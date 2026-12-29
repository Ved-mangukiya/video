#!/usr/bin/env python3
"""Sign boards as 2K PNG textures for Blender, with real Devanagari and Gujarati shaping (HarfBuzz inside Chromium).

    python3 scripts/generate_signage_textures.py --locale hi                 all boards of the street and the hospital
    python3 scripts/generate_signage_textures.py --locale en --only hospital_main_fascia --config client.json
    python3 scripts/generate_signage_textures.py --check                     conjunct test and contact sheet

Words come from SIGNS in src/surat/world/localizedSignage.ts, plus `branding.signboards` of a config JSON when one is
given. Each board gives <id>.png (painted board) and <id>_mask.png (letters white on black, for lit signs). They go to
${MK_DRIVE_ROOT}/assets/signage_<locale>/; paths inside the repository are refused.

The Blender sets draw most lettering as geometry through `blender_pipeline/vehicles/indic_text.py`. `--check` draws the
same words both ways and compares the pictures, so that small shaper is held to HarfBuzz. It also proves that every
conjunct really joins (no visible halant is left in the shaped glyphs) and that nothing is clipped.

Needs a headless Chromium: the one Remotion downloads into node_modules, or any Chrome/Chromium on the machine
(`--browser` or CHROME_BIN). Python standard library only; fonts are the bundled OFL files in public/fonts.
"""
import argparse
import base64
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "blender_pipeline", "vehicles"))
sys.dont_write_bytecode = True
import indic_text  # noqa: E402
from vehicle_config import audit_text, output_dir  # noqa: E402

SIGNS_TS = os.path.join(ROOT, "src", "surat", "world", "localizedSignage.ts")
# css family: (file, weights)
FAMILIES = {
    "Noto Sans": ("NotoSans-Bold.ttf", "700"), "Noto Sans Devanagari": ("NotoSansDevanagari-Bold.ttf", "700"),
    "Noto Sans Gujarati": ("NotoSansGujarati-Bold.ttf", "700"), "Noto Serif Gujarati": ("NotoSerifGujarati-Bold.ttf", "700"),
    "Anek Gujarati": ("AnekGujarati-VF.ttf", "100 800"), "Hind Vadodara": ("HindVadodara-Bold.ttf", "700"), "Shrikhand": ("Shrikhand-Regular.ttf", "400"),
    "Noto Serif": ("NotoSerif-VF.ttf", "400"), "Noto Serif Devanagari": ("NotoSerifDevanagari-VF.ttf", "400"),
}
# which Gujarati face a board uses: civic for hospital and road, modern for most shops, retro for tea and sweets
GUJARATI = lambda i: "Hind Vadodara" if i.startswith("hospital") else "Shrikhand" if re.search("chai|tea|sweets", i) else "Anek Gujarati"
CLUSTERS_GU = ["શ્વ", "પ્ર", "જ્વ", "ત્ર", "દ્ગ", "ર્ક", "ક્ષ", "સ્પિ", "કિ", "કી", "કુ", "કૂ"]
CLUSTERS_HI = ["स्प", "प्र", "क्ष", "त्र", "र्व", "श्र", "द्ध", "कि", "की", "कु", "कू"]
# families of --check: (css family, script, face name in indic_text or None when that file is variable)
TESTS = [("Noto Sans Gujarati", "gujarati", "gujarati"), ("Noto Serif Gujarati", "gujarati", "gujarati-serif"), ("Anek Gujarati", "gujarati", None),
         ("Hind Vadodara", "gujarati", "gujarati-civic"), ("Shrikhand", "gujarati", "gujarati-retro"), ("Noto Sans Devanagari", "devanagari", "devanagari"),
         ("Noto Serif Devanagari", "devanagari", "devanagari-serif")]
# Two display faces have no joined form of this cluster and show the halant, by design. Words with it need another face.
NO_LIGATURE = {("Hind Vadodara", "દ્ગ"), ("Shrikhand", "દ્ગ")}
MAX_STRAY = 0.001                               # share of the ink that lies more than 2 of 160 px away from the other drawing



def open_halant(text, family, script="gujarati"):
    """True when this font leaves a visible halant in the text instead of joining the letters."""
    if any(family == f and cluster in text for f, cluster in NO_LIGATURE):
        return True
    font = _FONTS.setdefault(family, indic_text.Font(os.path.join(ROOT, "public", "fonts", FAMILIES[family][0])))
    gid = font.cmap.get(0x0ACD if script == "gujarati" else 0x094D)
    return any(g.gid == gid for part in re.findall(r"[\u0900-\u0aff]+", text) for g in indic_text.shape(part, script, font))


_FONTS = {}
PAGE = r"""<!doctype html><meta charset="utf-8"><style>%(faces)s body{margin:0}</style><pre id="out"></pre><script>
const JOB = %(job)s, out = { boards: [], tests: [], sheet: null };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const stack = (f) => `"Noto Sans","Noto Sans Devanagari","${f}","Noto Sans Gujarati"`;
const fit = (x, t, weight, want, room, fam) => { x.font = `${weight} ${want}px ${fam}`; const w = x.measureText(t).width, s = Math.floor(w > room ? want * room / w : want); x.font = `${weight} ${s}px ${fam}`; return s; };
// Same proportions as paintBoard() in localizedSignage.ts
const board = (b, W, H, mask) => {
  const [c, x] = canvas(W, H), fade = mask ? 0 : b.weathering;
  x.fillStyle = mask ? '#000' : b.bg; x.fillRect(0, 0, W, H);
  if (!mask) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(240,228,204,${0.55 * fade})`); g.addColorStop(0.5, 'rgba(240,228,204,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.strokeStyle = b.accent; x.lineWidth = H * 0.018; x.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1); }
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const big = b.lines[1] ? 0.36 : 0.44, bad = [];
  const line = (t, share, room, base, colour) => { fit(x, t, 700, H * share, room, stack(b.gujarati)); const m = x.measureText(t); if (base - m.actualBoundingBoxAscent < 0 || base + m.actualBoundingBoxDescent > H) bad.push(t); x.fillStyle = mask ? '#fff' : colour; x.fillText(t, W / 2, base); };
  line(b.lines[0], big, W - H * 0.36, b.lines[1] ? H * 0.5 : H * 0.63, b.ink); if (b.lines[1]) line(b.lines[1], 0.2, W - H * 0.4, H * 0.79, b.accent);
  if (fade) for (const q of [0.08, 0.36, 0.64, 0.92]) { const g = x.createLinearGradient(0, H * 0.04, 0, H * 0.55); g.addColorStop(0, `rgba(66,44,28,${1.1 * fade})`); g.addColorStop(1, 'rgba(66,44,28,0)'); x.fillStyle = g; x.fillRect(q * W, H * 0.04, H * 0.035, H * 0.5); }
  return { url: c.toDataURL('image/png'), clipped: bad };
};
const S = 160, ink = (x, w, h) => { const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 127; return a; };
const drawn = (t, fam, weight, w, h) => { const [, x] = canvas(w, h); x.font = `${weight} ${S}px "${fam}"`; x.fillText(t, S / 2, S * 1.5); return ink(x, w, h); };
// Ink of a that has no ink of b within 2 px: edges may differ by antialiasing, a misplaced sign may not.
const stray = (a, b, w, h) => { let n = 0, all = 0; for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) if (a[j * w + i]) { all++; let near = 0; for (let v = -2; v <= 2 && !near; v++) for (let u = -2; u <= 2 && !near; u++) near = b[(j + v) * w + i + u]; if (!near) n++; } return all ? n / all : 1; };
const test = (t) => {
  const [, m] = canvas(8, 8); m.font = `${t.weight} ${S}px "${t.family}"`; const w = Math.ceil(m.measureText(t.text).width + S * 1.4), h = Math.round(S * 2.6), a = drawn(t.text, t.family, t.weight, w, h), r = { family: t.family, text: t.text };
  let border = 0; for (let i = 0; i < w; i++) border += a[i] + a[(h - 1) * w + i]; for (let j = 0; j < h; j++) border += a[j * w] + a[j * w + w - 1];
  r.clipped = border > 0; r.empty = !a.includes(1);
  if (t.contours) { const [, x] = canvas(w, h); x.beginPath(); for (const c of t.contours) { c.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](S / 2 + u * S, S * 1.5 - v * S)); x.closePath(); } x.fill('nonzero'); const c = ink(x, w, h); r.stray = Math.max(stray(a, c, w, h), stray(c, a, w, h)); }
  return r;
};
const sheet = (rows) => {
  const W = 1800, RH = 150, [c, x] = canvas(W, RH * rows.length + 40); x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, W, c.height);
  rows.forEach((r, i) => { const y = 40 + i * RH; x.fillStyle = '#8a8371'; x.font = '400 20px "Noto Sans"'; x.fillText(r.family, 24, y + 4); x.fillStyle = '#1d2a2a'; fit(x, r.text, r.weight, 72, W - 60, `"${r.family}"`); x.fillText(r.text, 30, y + 92); });
  return c.toDataURL('image/png');
};
(async () => {
  try {
    for (const f of JOB.families) { const got = await document.fonts.load(`${f.weight} 40px "${f.name}"`, f.sample); if (!got.length) throw new Error('font did not load: ' + f.name); }
    for (const b of JOB.boards) out.boards.push({ id: b.id, colour: board(b, JOB.W, b.H, false), mask: board(b, JOB.W, b.H, true) });
    for (const t of JOB.tests) out.tests.push(test(t));
    if (JOB.sheet.length) out.sheet = sheet(JOB.sheet);
  } catch (e) { out.error = String(e && e.stack || e); }
  document.getElementById('out').textContent = 'RESULT' + btoa(unescape(encodeURIComponent(JSON.stringify(out)))) + 'END';
})();
</script>"""


def find_browser(explicit=""):
    local = sorted(glob.glob(os.path.join(ROOT, "node_modules", ".remotion", "chrome-headless-shell", "**", "chrome-headless-shell"), recursive=True))
    names = [explicit, os.environ.get("CHROME_BIN", "")] + [p for p in local if os.path.isfile(p)]
    names += [shutil.which(n) or "" for n in ("chrome-headless-shell", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser")]
    for n in names:
        if n and os.path.isfile(n) and os.access(n, os.X_OK):
            return n
    raise SystemExit("No headless Chromium found. Run `npx remotion browser ensure`, install Chromium, or pass --browser.")


def run_page(browser, job):
    faces = ""
    for name, (filename, weights) in FAMILIES.items():
        with open(os.path.join(ROOT, "public", "fonts", filename), "rb") as fh:
            faces += '@font-face{font-family:"%s";font-weight:%s;src:url(data:font/ttf;base64,%s)}' % (name, weights, base64.b64encode(fh.read()).decode())
    sample = lambda n: "क" if "Devanagari" in n else "A" if n in ("Noto Sans", "Noto Serif") else "ક"
    job["families"] = [{"name": n, "weight": "400" if w == "400" else "700", "sample": sample(n)} for n, (_f, w) in FAMILIES.items()]
    with tempfile.TemporaryDirectory() as tmp:
        page = os.path.join(tmp, "page.html")
        with open(page, "w", encoding="utf-8") as fh:
            fh.write(PAGE % {"faces": faces, "job": json.dumps(job, ensure_ascii=False).replace("</", "<\\/")})
        cmd = [browser, "--headless", "--no-sandbox", "--disable-gpu", "--disable-extensions", "--user-data-dir=" + os.path.join(tmp, "profile"),
               "--virtual-time-budget=60000", "--dump-dom", "file://" + page]
        done = subprocess.run(cmd, capture_output=True, text=True, timeout=420)
    m = re.search(r"RESULT([A-Za-z0-9+/=]+)END", done.stdout)
    if not m:
        raise SystemExit("The browser gave no result:\n" + done.stderr[-1500:])
    out = json.loads(base64.b64decode(m.group(1)))
    if out.get("error"):
        raise SystemExit("The page failed: " + out["error"])
    return out


def boards(locale, config):
    """Every plate of localizedSignage.ts, then those of a config file; the file wins when an id is in both."""
    out = {}
    with open(SIGNS_TS, encoding="utf-8") as fh:
        source = fh.read()
    for m in re.finditer(r"^  (\w+): plate\('(\w+)', (\[.*?\]), (\[.*?\]), (\[.*?\]), '(#\w+)', '(#\w+)', '(#\w+)'(?:, ([\d.]+))?\)", source, re.M):
        en, hi, gu = [re.findall(r"'([^']*)'", m.group(i)) + [""] for i in (3, 4, 5)]
        lines = [en[0], en[1]] if locale == "en" else [hi[0], gu[0] or hi[1]]
        out[m.group(1)] = {"id": m.group(1), "lines": lines, "bg": m.group(6), "ink": m.group(7), "accent": m.group(8), "weathering": float(m.group(9) or 0.2)}
    if not out:
        raise SystemExit("No sign was found in localizedSignage.ts; its layout has changed")
    if config:
        with open(config, encoding="utf-8") as fh:
            slots = json.load(fh).get("branding", {}).get("signboards", {})
        for key, slot in slots.items():
            def said(text, language):
                return str(text if isinstance(text, str) else (text or {}).get(language) or "")
            name, text, was = slot.get("slotId") or key, slot.get("text"), out.get(slot.get("slotId") or key, {})
            # The same two lines as signLines() in localizedSignage.ts: English over trade, or Hindi over Gujarati.
            lines = [said(text, "en"), said(slot.get("subtext"), "en")] if locale == "en" else [said(text, "hi"), said(text, "gu") if isinstance(text, dict) and text.get("gu") else said(slot.get("subtext"), "hi")]
            ink = slot.get("fgColorHex")
            out[name] = {"id": name, "lines": lines, "bg": slot.get("bgColorHex") or was.get("bg", "#2f4a45"), "ink": ink or was.get("ink", "#e9e5d8"), "accent": ink or was.get("accent", "#b9a46a"), "weathering": was.get("weathering", 0.2)}
    for b in out.values():
        if not re.fullmatch(r"[A-Za-z0-9_\-]{1,60}", b["id"]):
            raise SystemExit("Bad sign id %r" % b["id"])
        b["lines"] = [audit_text(t) for t in b["lines"]]
        b["gujarati"] = GUJARATI(b["id"])
        if any(open_halant(t, b["gujarati"]) for t in b["lines"] if re.search("[\u0a80-\u0aff]", t)):
            b["gujarati"] = "Noto Sans Gujarati"
    return out


def save(url, path):
    data = base64.b64decode(url.split(",", 1)[1])
    if not data.startswith(b"\x89PNG"):
        raise SystemExit("Not a PNG: " + path)
    with open(path + ".part", "wb") as fh:
        fh.write(data)
    os.replace(path + ".part", path)


def check(browser, out_dir=""):
    tests, rows = [], []
    names = {"gujarati": ["તાપી મેમોરિયલ હોસ્પિટલ", "શિષ્યવૃત્તિ અરજી પત્ર", "મિલકત વિલેખ પત્ર"], "devanagari": ["तापी मेमोरियल अस्पताल", "आपातकालीन एवं प्रसूति विभाग", "छात्रवृत्ति आवेदन पत्र"]}
    for family, script, face in TESTS:
        weight = "400" if FAMILIES[family][1] == "400" else "700"
        clusters = CLUSTERS_GU if script == "gujarati" else CLUSTERS_HI
        for text in clusters + names[script]:
            t = {"family": family, "text": text, "weight": weight}
            if face:
                t["contours"] = indic_text.text_contours(text, script, "", 6, face)[0]
            tests.append(t)
        rows += [{"family": family, "weight": weight, "text": "  ".join(clusters)}, {"family": family, "weight": weight, "text": "   ".join(names[script])}]
    out = run_page(browser, {"W": 64, "boards": [], "tests": tests, "sheet": rows})
    bad = 0
    for family, script, face in TESTS:
        mine = [r for r in out["tests"] if r["family"] == family]
        wrong = [r["text"] for r in mine if r["clipped"] or r["empty"]]
        apart = [r["text"] for r in mine if open_halant(r["text"], family, script)]
        wrong += [t + " not joined" for t in apart if (family, t) not in NO_LIGATURE]
        low = [(r["text"], round(r["stray"], 4)) for r in mine if r.get("stray", 0) > MAX_STRAY]
        most = max((r["stray"] for r in mine if "stray" in r), default=0)
        bad += bool(wrong or low)
        print("%-22s %2d words  %s  Blender shaper: %s" % (family, len(mine), "ok  " if not wrong else "FAIL %s" % wrong,
              "variable font, not used there" if not face else "FAIL %s" % low if low else "same picture (stray ink %.3f %%)" % (100 * most)) + ("; no joined form of %s, boards with it use Noto Sans Gujarati" % " ".join(apart) if apart else ""))
    path = os.path.join(output_dir(os.path.abspath(out_dir)) if out_dir else output_dir("qa", "signage"), "conjuncts.png")
    save(out["sheet"], path)
    print("contact sheet:", path)
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--config", default="", help="config JSON with branding.signboards")
    ap.add_argument("--only", action="append", default=[], help="only this sign id (repeatable)")
    ap.add_argument("--width", type=int, default=2048)
    ap.add_argument("--aspect", type=float, default=4.0, help="width / height of a board")
    ap.add_argument("--out", default="", help="folder; default ${MK_DRIVE_ROOT}/assets/signage_<locale>")
    ap.add_argument("--browser", default="")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    browser = find_browser(a.browser)
    if a.check:
        return check(browser, a.out)
    todo = boards(a.locale, a.config)
    if set(a.only) - set(todo):
        ap.error("unknown sign %s; choose from %s" % (sorted(set(a.only) - set(todo)), ", ".join(todo)))
    todo = [todo[k] for k in (a.only or todo)]
    for b in todo:
        b["H"] = round(a.width / a.aspect)
    folder = output_dir(os.path.abspath(a.out)) if a.out else output_dir("assets", "signage_" + a.locale)
    out = run_page(browser, {"W": a.width, "boards": todo, "tests": [], "sheet": []})
    clipped = 0
    for b in out["boards"]:
        for kind, tail in (("colour", ""), ("mask", "_mask")):
            save(b[kind]["url"], os.path.join(folder, b["id"] + tail + ".png"))
        clipped += bool(b["colour"]["clipped"])
        print("%-30s %s" % (b["id"], "CLIPPED: %s" % b["colour"]["clipped"] if b["colour"]["clipped"] else "ok"))
    print("%d boards (%s, %d px wide) in %s" % (len(out["boards"]), a.locale, a.width, folder))
    return 1 if clipped else 0


if __name__ == "__main__":
    sys.exit(main())
