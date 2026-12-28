"""CC0 AmbientCG texture cache for the vehicle materials (standard library only).

Downloads go to `${MK_DRIVE_ROOT}/cc0_cache/ambientcg/<AssetID>_<RES>-PNG/`, or
to AMBIENTCG_CACHE_DIR. They never go into the repository. Archives are treated
as untrusted: flat image files only, no absolute or parent paths, size limits.

AmbientCG publishes no checksums, so SHA-256 is trust-on-first-use: the digest
of the first download is stored in `cache_index.json` and later downloads of
the same package must match it. The byte size is checked against the API.

CLI:
    python3 -m blender_pipeline.vehicles.ambientcg_cache --verify-ids
    python3 -m blender_pipeline.vehicles.ambientcg_cache --fetch all --res 2K
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import urllib.parse
import urllib.request
import zipfile
from typing import Dict, Iterable, List, Optional

try:
    from .vehicle_config import cc0_dir
except ImportError:  # executed as a plain script
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from vehicle_config import cc0_dir  # type: ignore

API = "https://ambientcg.com/api/v2/full_json"
GET = "https://ambientcg.com/get?file="
USER_AGENT = "asset-cache/1.0"
LICENSE = "CC0 1.0"
MAX_ZIP = 3_000_000_000
MAX_MEMBER = 900_000_000
_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.\-]{0,120}\.(png|jpg|jpeg)$", re.I)
_ID = re.compile(r"^[A-Za-z0-9]{3,60}$")

# slot -> asset ids in order of preference. IDs were checked against the live
# API. Two IDs named in the brief do not exist there and were replaced:
#   Leather034 -> Leather034C (stitched dark leather, same family)
#   Dirt001    -> SurfaceImperfections017 (dirt detail mask)
SLOTS: Dict[str, List[str]] = {
    "canvas": ["Fabric030", "Fabric051"],
    "vinyl": ["Leather026", "Leather034C"],
    "brushed_metal": ["Metal009", "Metal032"],
    "cast_iron": ["Metal041A", "Metal038"],
    "diamond_plate": ["DiamondPlate001", "MetalPlates006"],
    "rubber": ["Rubber004", "Plastic013A"],
    "cast_aluminium": ["Metal007"],
    "road_dirt": ["Ground037", "SurfaceImperfections017"],
    "asphalt": ["Asphalt012", "Asphalt026C"],
}

# map role -> filename suffixes (OpenGL normals only, never NormalDX)
MAP_SUFFIX = {
    "color": ("_Color",),
    "normal": ("_NormalGL",),
    "roughness": ("_Roughness",),
    "metalness": ("_Metalness",),
    "ao": ("_AmbientOcclusion",),
    "displacement": ("_Displacement",),
}
_WANTED = tuple(x for v in MAP_SUFFIX.values() for x in v)


def _open(url: str, timeout: int = 60):
    return urllib.request.urlopen(
        urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=timeout)


def query_assets(ids: Iterable[str]) -> Dict[str, dict]:
    ids = [i for i in ids if _ID.match(i)]
    url = API + "?" + urllib.parse.urlencode({"id": ",".join(ids), "include": "downloadData", "limit": 100})
    with _open(url) as resp:
        data = json.load(resp)
    out = {}
    for asset in data.get("foundAssets", []):
        packs = {}
        for folder in asset.get("downloadFolders", {}).values():
            cats = folder.get("downloadFiletypeCategories", {})
            for item in cats.get("zip", {}).get("downloads", []):
                packs[item["attribute"]] = int(item["size"])
        out[asset["assetId"]] = {"packs": packs, "tags": asset.get("tags", [])}
    return out


def verify_ids() -> Dict[str, bool]:
    ids = sorted({i for v in SLOTS.values() for i in v})
    found = query_assets(ids)
    return {i: i in found for i in ids}


def _index_path() -> str:
    return os.path.join(cc0_dir(), "cache_index.json")


def load_index() -> Dict[str, dict]:
    try:
        with open(_index_path(), "r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def _save_index(index: Dict[str, dict]) -> None:
    tmp = _index_path() + ".part"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=1, sort_keys=True)
    os.replace(tmp, _index_path())


def safe_extract(zip_path: str, dest: str) -> List[str]:
    """Extract flat image members only; raise on any suspicious entry."""
    os.makedirs(dest, exist_ok=True)
    names = []
    with zipfile.ZipFile(zip_path) as zf:
        infos = zf.infolist()
        for info in infos:
            n = info.filename.replace("\\", "/")
            if n.startswith("/") or re.match(r"^[A-Za-z]:", n) or ".." in n.split("/"):
                raise RuntimeError("Unsafe path in archive: %r" % info.filename)
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise RuntimeError("Symlink in archive: %r" % info.filename)
        for info in infos:
            stem = os.path.splitext(info.filename)[0]
            if info.is_dir() or not _NAME.match(info.filename) or not stem.endswith(_WANTED):
                continue            # previews, NormalDX, .blend, .usdc, .mtlx are ignored
            if info.file_size > MAX_MEMBER:
                raise RuntimeError("Archive member too large: %r" % info.filename)
            target = os.path.join(dest, info.filename)
            with zf.open(info) as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst, 1 << 20)
            names.append(info.filename)
    if not names:
        raise RuntimeError("No usable image maps in %s" % os.path.basename(zip_path))
    return sorted(names)


def fetch(asset_id: str, res: str = "2K", fmt: str = "PNG", log=print) -> str:
    """Ensure one package is cached; returns its directory."""
    if not _ID.match(asset_id) or res not in ("1K", "2K", "4K", "8K") or fmt not in ("PNG", "JPG"):
        raise ValueError("Bad asset request: %s %s %s" % (asset_id, res, fmt))
    pack = "%s_%s-%s" % (asset_id, res, fmt)
    dest = os.path.join(cc0_dir(), pack)
    index = load_index()
    if pack in index and all(os.path.exists(os.path.join(dest, f)) for f in index[pack]["files"]):
        return dest
    info = query_assets([asset_id]).get(asset_id)
    if info is None:
        raise RuntimeError("AmbientCG has no asset %s" % asset_id)
    size = info["packs"].get("%s-%s" % (res, fmt))
    if size is None:
        raise RuntimeError("%s has no %s-%s package" % (asset_id, res, fmt))
    if size > MAX_ZIP:
        raise RuntimeError("%s is unexpectedly large (%d bytes)" % (pack, size))
    url = GET + urllib.parse.quote(pack + ".zip")
    part = os.path.join(cc0_dir(), pack + ".zip.part")
    digest, got = hashlib.sha256(), 0
    log("[ambientcg] %s (%.1f MB)" % (pack, size / 1e6))
    with _open(url, 120) as resp, open(part, "wb") as fh:
        while True:
            block = resp.read(1 << 20)
            if not block:
                break
            got += len(block)
            if got > size + 1024:
                raise RuntimeError("%s: more data than announced" % pack)
            digest.update(block)
            fh.write(block)
    try:
        if got != size:
            raise RuntimeError("%s: got %d bytes, API says %d" % (pack, got, size))
        sha = digest.hexdigest()
        if pack in index and index[pack]["sha256"] != sha:
            raise RuntimeError("%s: SHA-256 differs from the first download" % pack)
        files = safe_extract(part, dest)
    finally:
        os.remove(part)
    index[pack] = {
        "asset_id": asset_id, "resolution": res, "format": fmt, "sha256": sha, "bytes": size,
        "source": "https://ambientcg.com/view?id=" + asset_id, "license": LICENSE, "files": files,
        "slots": sorted(k for k, v in SLOTS.items() if asset_id in v),
    }
    _save_index(index)
    return dest


def maps_in(directory: str) -> Dict[str, str]:
    out: Dict[str, str] = {}
    try:
        files = sorted(os.listdir(directory))
    except OSError:
        return out
    for role, suffixes in MAP_SUFFIX.items():
        for f in files:
            stem, ext = os.path.splitext(f)
            if ext.lower() in (".png", ".jpg", ".jpeg") and stem.endswith(suffixes):
                out[role] = os.path.join(directory, f)
                break
    return out


def find_slot(slot: str, res: str = "2K") -> Optional[Dict[str, str]]:
    """Cached maps for a material slot, preferring `res`; None when absent."""
    order = [res] + [r for r in ("4K", "2K", "1K") if r != res]
    for asset in SLOTS[slot]:
        for r in order:
            for fmt in ("PNG", "JPG"):
                m = maps_in(os.path.join(cc0_dir(), "%s_%s-%s" % (asset, r, fmt)))
                if "color" in m:
                    m["asset_id"], m["resolution"] = asset, r
                    return m
    return None


def fetch_slots(slots: Iterable[str], res: str = "2K", fmt: str = "PNG", every: bool = False, log=print) -> None:
    """Download the first (or `every`) asset of each slot."""
    for slot in slots:
        for asset in SLOTS[slot] if every else SLOTS[slot][:1]:
            fetch(asset, res, fmt, log)


def manifest_rows() -> List[str]:
    """Markdown rows for DOCUMENTATION/ASSET_MANIFEST.md (printed, not written)."""
    rows = []
    for pack, e in sorted(load_index().items()):
        rows.append("| `%s` | %s | %s-%s | %s | %s | `%s` |" % (
            e["asset_id"], e["source"], e["resolution"], e["format"], e["license"],
            ", ".join(e["slots"]), e["sha256"][:16]))
    return rows


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--verify-ids", action="store_true", help="check every ID against the live API")
    ap.add_argument("--fetch", help="'all', a slot name, or an AssetID")
    ap.add_argument("--every", action="store_true", help="fetch alternates too")
    ap.add_argument("--res", default="2K", choices=("1K", "2K", "4K", "8K"))
    ap.add_argument("--format", default="PNG", choices=("PNG", "JPG"))
    ap.add_argument("--manifest", action="store_true", help="print manifest rows")
    a = ap.parse_args(argv)
    status = 0
    if a.verify_ids:
        for k, ok in verify_ids().items():
            print("%-26s %s" % (k, "ok" if ok else "MISSING"))
            status |= 0 if ok else 1
    if a.fetch:
        if a.fetch == "all":
            fetch_slots(SLOTS, a.res, a.format, a.every)
        elif a.fetch in SLOTS:
            fetch_slots([a.fetch], a.res, a.format, a.every)
        else:
            print(fetch(a.fetch, a.res, a.format))
    if a.manifest:
        print("\n".join(manifest_rows()))
    return status


if __name__ == "__main__":
    raise SystemExit(main())
