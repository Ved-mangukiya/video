#!/usr/bin/env python3
"""Writes the full asset table in DOCUMENTATION/ASSET_MANIFEST.md from the three lists the project downloads from.

  python3 -I scripts/write_asset_table.py           update the table
  python3 -I scripts/write_asset_table.py --check   fail when the table is out of date
"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DOC, START, END = ROOT / "DOCUMENTATION" / "ASSET_MANIFEST.md", "<!-- asset table: start -->", "<!-- asset table: end -->"
read = lambda name: json.loads((ROOT / "config" / name).read_text())
files = [f for f in subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "src"], cwd=ROOT, capture_output=True, text=True).stdout.split("\n") if f.endswith((".ts", ".tsx"))]
# "rust" is also the name of a painted stain; those words say nothing about the surface photos.
STAINS = re.compile(r"\bstain\('[a-z]+'|type Stain =[^;]*;|const STAINS[^;]*;")
code = {f: STAINS.sub("", (ROOT / f).read_text()) for f in files if (ROOT / f).is_file()}


def used(name, model=False):
    """Files that really load it: only those that know the model or scan lists, and only as a model or scan name."""
    say = rf"""['"]{re.escape(name)}['"]""" if model else rf"""(?:\bscan: |\bsurface\(|\bwrapScan\([^\n]*, ){"['" + chr(34) + "]"}{re.escape(name)}['"]"""
    hits = [pathlib.Path(f).name for f, t in code.items() if ("ModelName" if model else "ScanName") in t and re.search(say, t)]
    return ", ".join(sorted(hits)[:3]) + (f" and {len(hits) - 3} more" if len(hits) > 3 else "") if hits else "not used"


def sha(values):
    values = list(values)
    return f"`{values[0][:12]}…`" + (f" + {len(values) - 1}" if len(values) > 1 else "") if values else "not pinned yet"


rows = []
web = read("cc0_textures.json")
sets = web.get("textures") or web.get("assets") or {k: v for k, v in web.items() if isinstance(v, dict) and "asset" in v}
for name, v in sets.items():
    maps = v.get("sha256", {})
    rows.append((name, "Surface (web)", f"https://ambientcg.com/view?id={v['asset']}", v.get("resolution", web.get("resolution", "1K")) + " JPG", "/".join(maps) or "color/normal/rough", "CC0 1.0", f"`public/cc0/{name}/` (local)", sha(maps.values()), used(name)))
for name, v in read("imported_models.json")["models"].items():
    rows.append((name, "Model (web)", v["page"], "%.1f × %.1f × %.1f m" % tuple(v["size"]) if v.get("size") else "as published", "GLB", "CC0 1.0", "`public/cc0/models/` (local)", sha(f["sha256"] for f in v["files"].values()), used(name, True)))
for v in read("cc0_assets_manifest.json")["assets"]:
    page = v.get("page") or (f"https://ambientcg.com/view?id={v['assetId']}" if v["provider"] == "ambientcg" else f"https://polyhaven.com/a/{v['assetId']}")
    sums = [s for r in v.get("sha256", {}).values() for s in (r.values() if isinstance(r, dict) else [r])]
    rows.append((v["slot"], f"{v.get('category', 'Surface')} (Blender)", page, v["targetResolution"], "/".join(v.get("channels", [])) or "HDR", "CC0 1.0", f"`cc0_cache/{v['provider']}/{v['assetId']}/`", sha(sums), "Blender sets"))
table = "\n".join(["| Asset ID | Category | Source URL | Resolution | Maps (GL/Rough/Disp) | License | Drive Rel Path | SHA-256 | Used In |", "|---|---|---|---|---|---|---|---|---|", *("| " + " | ".join(str(c) for c in r) + " |" for r in rows)])
text = DOC.read_text()
if START not in text:
    at = text.index("## Ready-made MakeHuman Clothes")
    text = text[:at] + f"## Every downloaded asset in one table\nWritten by `python3 -I scripts/write_asset_table.py`; full checksums are in the lists under `config/`.\n\n{START}\n{END}\n\n" + text[at:]
new = text[: text.index(START) + len(START)] + "\n" + table + "\n" + text[text.index(END):]
if "--check" in sys.argv:
    ok = new == DOC.read_text()
    print(f"{len(rows)} assets, table is {'up to date' if ok else 'OUT OF DATE'}")
    sys.exit(not ok)
DOC.write_text(new)
print(f"{len(rows)} assets written")
