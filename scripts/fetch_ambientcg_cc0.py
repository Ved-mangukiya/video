#!/usr/bin/env python3
"""The Colab name for the CC0 cache (Prompt 5, cell 5). All the work is done by fetch_cc0_assets.py.

    python3 -I scripts/fetch_ambientcg_cc0.py --cache-dir "$DRIVE_ROOT/cc0_cache" --manifest DOCUMENTATION/ASSET_MANIFEST.md --tier 4K
    python3 -I scripts/fetch_ambientcg_cc0.py --tier 2K --slot wet_asphalt --slot hdri_night

`--tier` picks one resolution for every slot (scans as PNG when there is one, skies without a suffix). There is no
download cap. A package that is on disk with the right SHA-256 is skipped. Afterwards `download_manifest.json` in the
cache lists id, address, licence, resolution and SHA-256 of every file. With `--manifest`, assets that the Markdown
register does not name yet are reported, so no licence goes unrecorded.
"""
import argparse
import json
import os
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fetch_cc0_assets as store  # noqa: E402


def package_for(asset, tier):
    """Best package of this tier: PNG scan, JPG scan, or the plain name a sky uses."""
    return next((p for p in (f"{tier}-PNG", f"{tier}-JPG", tier) if p in asset["packages"]), None)


def write_manifest(cache):
    """download_manifest.json, rebuilt from the index of the cache."""
    rows = []
    for name, e in sorted(store.read_index(cache).items()):
        for f, sha in sorted(e["files"].items()):
            rows.append({"assetId": e["assetId"], "url": e["source"], "license": e["license"], "resolution": e["package"],
                         "file": f"ambientcg/{name}/{f}", "sha256": sha})
    part = cache / "download_manifest.json.part"
    part.write_text(json.dumps({"schemaVersion": 1, "files": rows}, indent=1) + "\n", encoding="utf-8")
    os.replace(part, cache / "download_manifest.json")
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache-dir", help="cache folder; default as in fetch_cc0_assets.py")
    ap.add_argument("--tier", default="4K", choices=("1K", "2K", "4K", "8K"))
    ap.add_argument("--slot", action="append", default=[], help="only this slot (repeatable)")
    ap.add_argument("--manifest", help="Markdown register that should name every asset")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    data = store.load_manifest()
    slots = {x["slot"]: x for x in data["assets"]}
    unknown = set(a.slot) - set(slots)
    if unknown:
        ap.error(f"unknown slot {sorted(unknown)}; choose from {', '.join(slots)}")
    chosen = a.slot or list(slots)
    groups, failed = {}, 0
    for s in chosen:
        package = package_for(slots[s], a.tier)
        if package:
            groups.setdefault(package, []).append(s)
        else:
            failed += 1
            print(f"{s}: no {a.tier} package")
    where = ["--cache-dir", a.cache_dir] if a.cache_dir else []
    for package, names in groups.items():
        failed += store.main(where + ["--package", package] + ["--dry-run"] * a.dry_run + [v for s in names for v in ("--slot", s)])
    if a.manifest:
        register = pathlib.Path(a.manifest).read_text(encoding="utf-8")
        absent = sorted({slots[s]["assetId"] for s in chosen if slots[s]["assetId"] not in register})
        print("register: " + ("every asset is named" if not absent else "not named yet: " + ", ".join(absent)))
    if not a.dry_run:
        profile = "colab" if os.path.isdir(store.DRIVE) else "local"
        cache = store.cache_dir(data, profile, a.cache_dir)
        if (cache / "cc0_index.json").is_file():
            print(f"download_manifest.json: {len(write_manifest(cache))} files")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
