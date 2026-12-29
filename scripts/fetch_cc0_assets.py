#!/usr/bin/env python3
"""Fetch the CC0 surface scans and sky panoramas listed in config/cc0_assets_manifest.json.

  python3 -I scripts/fetch_cc0_assets.py --list              what is listed, what is cached
  python3 -I scripts/fetch_cc0_assets.py --dry-run           what would be downloaded, and how much
  python3 -I scripts/fetch_cc0_assets.py --verify            HEAD request for every listed package
  python3 -I scripts/fetch_cc0_assets.py                     download the packages of this profile
  python3 -I scripts/fetch_cc0_assets.py --slot asphalt      only some slots
  python3 -I scripts/fetch_cc0_assets.py --check             re-hash the cached files, no network
  python3 -I scripts/fetch_cc0_assets.py --rows              Markdown rows for ASSET_MANIFEST.md

Profiles: `local` keeps small 1K/2K packages in .cache/cc0_assets (gitignored); `colab` keeps the
2K-8K packages in the Drive cache. `auto` picks colab when Google Drive is mounted there. Files land in
<cache>/ambientcg/<AssetID>_<PACKAGE>/, the folder names blender_pipeline/vehicles already looks for.

AmbientCG publishes no checksums. Files whose SHA-256 is in the manifest must match it; for the rest the
first download is recorded in <cache>/cc0_index.json and every later one must match that record.

Python standard library only. Nothing here is needed to render: scenes fall back to generated textures.
"""
import argparse
import concurrent.futures
import hashlib
import json
import os
import pathlib
import re
import shutil
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "config" / "cc0_assets_manifest.json"
GET = "https://ambientcg.com/get?file="
AGENT = "asset-cache/1.0"
LICENSE = "CC0-1.0"
DRIVE = "/content/drive/MyDrive"

ASSET = re.compile(r"[A-Za-z0-9]{3,60}")
PACKAGE = re.compile(r"(1|2|4|8|12|16)K(-(JPG|PNG))?")
MEMBER = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.\-]{0,120}")
MAX_MEMBER = 2_000_000_000
# channel -> end of the file stem inside the archive. NormalDX is never taken.
CHANNELS = {
    "Color": "_Color", "NormalGL": "_NormalGL", "Roughness": "_Roughness", "Metalness": "_Metalness",
    "AmbientOcclusion": "_AmbientOcclusion", "Displacement": "_Displacement", "Radiance": "_HDR",
}
# Skies that only the Blender night needs. A slot of the same name in the manifest takes over.
BLENDER_ONLY = [{
    "slot": "hdri_night", "provider": "ambientcg", "assetId": "NightSkyHDRI016A", "license": LICENSE,
    "targetResolution": "4K", "localDevResolution": "1K", "channels": ["Radiance"], "targetMaterialId": "sky-night-overcast",
    "packages": {"1K": 3496939, "2K": 9936740, "4K": 36476804, "8K": 147870831},
    "sha256": {
        "1K": {"Radiance": "af15ead869112344ef3fcb619c0e42ae04eb9ee9a040172d25a8bd290c69f56c"},
        "4K": {"Radiance": "96c6b22c68b3c8e3e2d70821ba7af51b5ae9d60860e45344681b3a923bf88181"},
    },
}]
MAGIC = {".jpg": b"\xff\xd8\xff", ".png": b"\x89PNG\r\n\x1a\n", ".exr": b"\x76\x2f\x31\x01"}


class HttpsOnly(urllib.request.HTTPRedirectHandler):
    """Follow redirects over https only, and keep a HEAD request a HEAD request."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise urllib.error.URLError("redirect to a non-https address")
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None:
            new.method = req.get_method()
        return new


OPENER = urllib.request.build_opener(HttpsOnly)


def request(name, method="GET"):
    url = GET + urllib.parse.quote(name + ".zip")
    return OPENER.open(urllib.request.Request(url, headers={"User-Agent": AGENT}, method=method), timeout=120)


def head_size(name):
    """Size of a package in bytes, or None when the server does not have it."""
    try:
        with request(name, "HEAD") as r:
            return int(r.headers["Content-Length"])
    except urllib.error.HTTPError as error:
        if error.code in (404, 410):
            return None
        raise


def load_manifest(path=MANIFEST):
    data = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    listed = {a.get("slot") for a in data["assets"]}
    data["assets"] += [a for a in BLENDER_ONLY if a["slot"] not in listed]
    seen = set()
    for a in data["assets"]:
        where = a.get("slot", "?")
        if where in seen:
            raise ValueError(f"{where}: slot listed twice")
        seen.add(where)
        if a.get("license") != LICENSE or a.get("provider") != "ambientcg":
            raise ValueError(f"{where}: only {LICENSE} assets from ambientcg are allowed")
        if not ASSET.fullmatch(a["assetId"]):
            raise ValueError(f"{where}: bad asset id")
        for package in a["packages"]:
            if not PACKAGE.fullmatch(package):
                raise ValueError(f"{where}: bad package {package!r}")
        for key in ("localDevResolution", "targetResolution"):
            if a[key] not in a["packages"]:
                raise ValueError(f"{where}: {key} {a[key]} is not a listed package")
        if not set(a["channels"]) <= set(CHANNELS):
            raise ValueError(f"{where}: unknown channel")
    return data


def cache_dir(data, profile, override):
    path = pathlib.Path(override or os.environ.get("CC0_CACHE_DIR") or
                        (data["colabCacheDir"] if profile == "colab" else ROOT / data["localCacheDir"]))
    path = (path if path.is_absolute() else ROOT / path).resolve()
    # inside the repository only the gitignored .cache/ folder is acceptable
    if path.is_relative_to(ROOT) and not path.is_relative_to(ROOT / ".cache"):
        raise SystemExit("Refusing to put downloads in a tracked part of the repository; use .cache/ or another disk")
    return path


def read_index(cache):
    try:
        return json.loads((cache / "cc0_index.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def write_index(cache, index):
    part = cache / "cc0_index.json.part"
    part.write_text(json.dumps(index, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    os.replace(part, cache / "cc0_index.json")


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while block := fh.read(1 << 20):
            h.update(block)
    return h.hexdigest()


def problems(cache, name, entry):
    """Cached files that are missing or changed."""
    folder = cache / "ambientcg" / name
    return [f for f, sha in entry["files"].items() if not (folder / f).is_file() or digest(folder / f) != sha]


def channel_of(filename):
    stem, ext = os.path.splitext(filename)
    if ext.lower() in MAGIC:
        for channel, end in CHANNELS.items():
            if stem.endswith(end):
                return channel
    return None


def safe_extract(archive, folder, wanted):
    """Take only the wanted, flat image files. One suspicious entry rejects the whole archive."""
    sums, channels = {}, set()
    with zipfile.ZipFile(archive) as z:
        for info in z.infolist():
            n = info.filename.replace("\\", "/")
            if n.startswith("/") or re.match(r"[A-Za-z]:", n) or ".." in n.split("/"):
                raise ValueError(f"unsafe path in archive: {info.filename!r}")
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError(f"symbolic link in archive: {info.filename!r}")
        for info in z.infolist():
            channel = channel_of(info.filename)
            if channel not in wanted or not MEMBER.fullmatch(info.filename):
                continue  # previews, NormalDX, .blend, .usdc, .mtlx and anything in a subfolder
            if info.file_size > MAX_MEMBER:
                raise ValueError(f"{info.filename} is too large")
            magic, h, left = MAGIC[os.path.splitext(info.filename)[1].lower()], hashlib.sha256(), info.file_size
            with z.open(info) as src, open(folder / info.filename, "xb") as dst:
                block = src.read(1 << 20)
                if not block.startswith(magic):
                    raise ValueError(f"{info.filename} is not the image type its name says")
                while block:
                    left -= len(block)
                    if left < 0:
                        raise ValueError(f"{info.filename} is larger than announced")
                    h.update(block)
                    dst.write(block)
                    block = src.read(1 << 20)
            sums[info.filename] = h.hexdigest()
            channels.add(channel)
    missing = set(wanted) - channels
    if missing:
        raise ValueError("missing channels: " + ", ".join(sorted(missing)))
    return sums


def compare(sums, pins, what):
    """`pins` is keyed by channel (manifest) or by file name (earlier download)."""
    for filename, sha in sums.items():
        want = pins.get(channel_of(filename), pins.get(filename))
        if want is not None and want != sha:
            raise ValueError(f"{filename} does not match {what}")


def fetch(cache, asset, package, index):
    name = f"{asset['assetId']}_{package}"
    size = asset["packages"][package]
    store = cache / "ambientcg"
    store.mkdir(parents=True, exist_ok=True)
    # everything happens in a private folder; the finished one is moved into place at the end
    with tempfile.TemporaryDirectory(prefix=".part_", dir=store) as tmp:
        archive, images = pathlib.Path(tmp) / "package.zip", pathlib.Path(tmp) / "images"
        images.mkdir()
        h, got = hashlib.sha256(), 0
        with request(name) as r, open(archive, "wb") as fh:
            while block := r.read(1 << 20):
                got += len(block)
                if got > size:
                    break
                h.update(block)
                fh.write(block)
        if got != size:
            raise ValueError(f"size differs from the manifest ({size} bytes); run --verify")
        sums = safe_extract(archive, images, asset["channels"])
        compare(sums, asset.get("sha256", {}).get(package, {}), "the checksum in the manifest")
        compare(sums, index.get(name, {}).get("files", {}), "the first download")
        target = store / name
        if target.exists():
            shutil.rmtree(target)
        os.replace(images, target)
    index[name] = {
        "assetId": asset["assetId"], "package": package, "license": LICENSE, "slot": asset["slot"],
        "source": "https://ambientcg.com/view?id=" + asset["assetId"], "bytes": size,
        "zipSha256": h.hexdigest(), "files": sums, "targetMaterialId": asset["targetMaterialId"],
    }
    write_index(cache, index)


def mb(n):
    return f"{n / 1e6:.1f} MB"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    act = ap.add_mutually_exclusive_group()
    act.add_argument("--list", action="store_true", help="show every slot and whether it is cached")
    act.add_argument("--dry-run", action="store_true", help="show what would be downloaded")
    act.add_argument("--verify", action="store_true", help="HEAD request for every listed package")
    act.add_argument("--check", action="store_true", help="re-hash cached files, no network")
    act.add_argument("--rows", action="store_true", help="print Markdown rows for the cached files")
    ap.add_argument("--slot", action="append", default=[], help="limit to this slot (repeatable)")
    ap.add_argument("--profile", choices=("auto", "local", "colab"), default="auto")
    ap.add_argument("--package", help="use this package instead of the profile's, e.g. 2K-JPG (1K for skies)")
    ap.add_argument("--cache-dir", help="cache folder (also CC0_CACHE_DIR)")
    a = ap.parse_args(argv)

    data = load_manifest()
    known = {x["slot"]: x for x in data["assets"]}
    for s in a.slot:
        if s not in known:
            ap.error(f"unknown slot {s!r}; choose from {', '.join(known)}")
    assets = [known[s] for s in dict.fromkeys(a.slot)] or data["assets"]
    profile = a.profile if a.profile != "auto" else "colab" if os.path.isdir(DRIVE) else "local"
    cache = cache_dir(data, profile, a.cache_dir)
    index = read_index(cache)

    if a.verify:
        bad = 0
        jobs = [(x, package, size) for x in assets for package, size in x["packages"].items()]
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            sizes = pool.map(lambda j: head_size(f"{j[0]['assetId']}_{j[1]}"), jobs)
            for (x, package, size), got in zip(jobs, sizes):
                state = "ok" if got == size else "MISSING" if got is None else f"SIZE CHANGED to {got}"
                bad += state != "ok"
                print(f"{x['slot']:22} {x['assetId']}_{package:8} {mb(size):>10}  {state}")
        return 1 if bad else 0
    if a.check or a.rows:
        slots = {x["slot"] for x in assets}
        bad = 0
        for name, entry in sorted(index.items()):
            if entry["slot"] not in slots:
                continue
            if a.rows:
                for f, sha in entry["files"].items():
                    print(f"| `{entry['assetId']}` | {entry['source']} | {LICENSE} | {entry['package']} | {channel_of(f)} "
                          f"| `ambientcg/{name}/{f}` | `{sha}` | `{entry['targetMaterialId']}` |")
                continue
            wrong = problems(cache, name, entry)
            bad += bool(wrong)
            print(f"{name:32} {'ok' if not wrong else 'missing or changed: ' + ', '.join(wrong)}")
        if not index:
            print("nothing cached yet")
        return 1 if bad else 0

    if not a.list and not a.dry_run and profile == "colab" and not a.cache_dir and not os.path.isdir(DRIVE):
        ap.error("Google Drive is not mounted")
    print(f"profile {profile}, cache {os.path.relpath(cache, ROOT) if cache.is_relative_to(ROOT) else cache}")
    total = failed = 0
    for x in assets:
        package = a.package or x["targetResolution" if profile == "colab" else "localDevResolution"]
        if package not in x["packages"]:
            failed += 1
            print(f"{x['slot']:22} {x['assetId']}: no {package} package listed ({', '.join(x['packages'])})")
            continue
        name, size = f"{x['assetId']}_{package}", x["packages"][package]
        cached = name in index and not problems(cache, name, index[name])
        line = f"{x['slot']:22} {name:32} {mb(size):>10}"
        if cached or a.list or a.dry_run:
            print(f"{line}  {'cached' if cached else 'not cached' if a.list else 'would download'}"
                  + (f"  -> {x['targetMaterialId']}" if a.list else ""))
            total += 0 if cached else size
            continue
        try:
            fetch(cache, x, package, index)
            print(f"{line}  downloaded")
            total += size
        except (OSError, ValueError, zipfile.BadZipFile) as error:  # report every failure, keep going
            failed += 1
            print(f"{line}  FAILED: {error}")
    print(f"{mb(total)} {'not cached' if a.list else 'to download' if a.dry_run else 'downloaded'}"
          + (f", {failed} failed" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
