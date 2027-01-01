#!/usr/bin/env python3
"""Download the CC0 surface scans (config/cc0_textures.json) and ready-made models (config/imported_models.json)
and the photographed places that light them (config/cc0_lights.json) into public/cc0/ (gitignored).

  python3 -I scripts/textures/fetch_cc0.py          download what is missing and check every file
  python3 -I scripts/textures/fetch_cc0.py --check  only check, no network
  python3 -I scripts/textures/fetch_cc0.py --pin    record checksums after changing an asset id

Python standard library only. Scenes fall back to generated textures when the files are absent.
"""
import concurrent.futures, hashlib, io, json, pathlib, sys, urllib.request, zipfile, zlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
LIST = ROOT / "config" / "cc0_textures.json"
OUT = ROOT / "public" / "cc0"
MAPS = {"color": "_Color.jpg", "normal": "_NormalGL.jpg", "rough": "_Roughness.jpg", "ao": "_AmbientOcclusion.jpg"}
LIMIT = 40_000_000
MODELS = ROOT / "config" / "imported_models.json"
LIGHTS = ROOT / "config" / "cc0_lights.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def complete(name, item):
    want = item.get("sha256", {})
    return bool(want) and all((OUT / name / f"{k}.jpg").is_file() and digest(OUT / name / f"{k}.jpg") == v for k, v in want.items())


def fetch(name, item, resolution, pin):
    if complete(name, item) and not pin:
        return name, "ok", item["sha256"]
    url = f"https://ambientcg.com/get?file={item['asset']}_{resolution}-JPG.zip"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=120) as r:
        raw = r.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("larger than expected")
    folder = OUT / name
    folder.mkdir(parents=True, exist_ok=True)
    found = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for info in z.infolist():
            for key, suffix in MAPS.items():
                # Only known image names are read, and they are saved under our own names.
                if info.filename.endswith(suffix) and info.file_size < LIMIT:
                    data = z.read(info)
                    if data[:3] != b"\xff\xd8\xff":
                        raise ValueError(f"{info.filename} is not a JPEG")
                    found[key] = hashlib.sha256(data).hexdigest()
                    if not pin and item.get("sha256", {}).get(key) != found[key]:
                        raise ValueError(f"{info.filename} does not match its recorded checksum")
                    (folder / f"{key}.jpg").write_bytes(data)
    if not {"color", "normal", "rough"} <= found.keys():
        raise ValueError("colour, normal or roughness map missing")
    return name, "downloaded", found


def model_path(name, file):
    path = (OUT / "models" / name / file).resolve()
    if not path.is_relative_to((OUT / "models" / name).resolve()):
        raise ValueError(f"{file} would leave its folder")
    return path


def model_complete(name, item):
    return all(model_path(name, f).is_file() and digest(model_path(name, f)) == i["sha256"] for f, i in item["files"].items())


def fetch_model(name, item):
    if model_complete(name, item):
        return name, "ok"
    for file, info in item["files"].items():
        path = model_path(name, file)
        if path.is_file() and digest(path) == info["sha256"]:
            continue
        if not info["url"].startswith("https://"):
            raise ValueError("only https addresses are allowed")
        with urllib.request.urlopen(urllib.request.Request(info["url"], headers={"User-Agent": "Mozilla/5.0"}), timeout=120) as r:
            raw = r.read(LIMIT + 1)
        if hashlib.sha256(raw).hexdigest() != info["sha256"]:
            raise ValueError(f"{file} does not match its recorded checksum")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    return name, "downloaded"


def light_ok(name, item):
    path = OUT / "lights" / f"{name}.hdr"
    return path.is_file() and digest(path) == item["file"]["sha256"]


def fetch_light(name, item):
    if light_ok(name, item):
        return name, "ok"
    with urllib.request.urlopen(urllib.request.Request(item["file"]["url"], headers={"User-Agent": "asset-fetch/1.0"}), timeout=180) as r:
        raw = r.read(LIMIT + 1)
    if hashlib.sha256(raw).hexdigest() != item["file"]["sha256"]:
        raise ValueError("does not match its recorded checksum")
    (OUT / "lights").mkdir(parents=True, exist_ok=True)
    (OUT / "lights" / f"{name}.hdr").write_bytes(raw)
    return name, "downloaded"


def skin_ok(name, item):
    path = OUT / "skins" / name
    return path.is_file() and digest(path) == item["sha256"]


def fetch_skin(archive, name, item):
    """One picture out of the large MakeHuman archive: only its own bytes are asked for."""
    if skin_ok(name, item):
        return name, "ok"
    head = {"User-Agent": "cc0-asset-fetch/1.0", "Range": f"bytes={item['start']}-{item['start'] + item['length'] - 1}"}
    with urllib.request.urlopen(urllib.request.Request(archive, headers=head), timeout=120) as r:
        if r.status != 206:
            raise ValueError("the server did not send a part of the archive")
        raw = r.read(LIMIT)
    if item["deflated"]:
        raw = zlib.decompressobj(-15).decompress(raw, LIMIT)
    if hashlib.sha256(raw).hexdigest() != item["sha256"]:
        raise ValueError("does not match its recorded checksum")
    (OUT / "skins").mkdir(parents=True, exist_ok=True)
    (OUT / "skins" / name).write_bytes(raw)
    return name, "downloaded"


def main():
    pin, check = "--pin" in sys.argv, "--check" in sys.argv
    spec = json.loads(LIST.read_text())
    imported = json.loads(MODELS.read_text())
    models, skins, lights = imported["models"], imported["skins"], json.loads(LIGHTS.read_text())["lights"]
    if check:
        bad = [n for n, i in spec["textures"].items() if not complete(n, i)]
        bad += [f"model {n}" for n, i in models.items() if not model_complete(n, i)]
        bad += [f"skin {n}" for n, i in skins["files"].items() if not skin_ok(n, i)]
        bad += [f"light {n}" for n, i in lights.items() if not light_ok(n, i)]
        print("all present" if not bad else "missing or changed: " + ", ".join(bad))
        return 1 if bad else 0
    failed = 0
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        jobs = {pool.submit(fetch, n, i, spec["resolution"], pin): n for n, i in spec["textures"].items()}
        for job in concurrent.futures.as_completed(jobs):
            try:
                name, state, sums = job.result()
                if pin:
                    spec["textures"][name]["sha256"] = sums
                print(f"{name:12} {state}")
            except Exception as error:  # report every failure, keep going
                failed += 1
                print(f"{jobs[job]:12} FAILED: {error}")
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        jobs = {pool.submit(fetch_model, n, i): n for n, i in models.items()}
        jobs |= {pool.submit(fetch_light, n, i): n for n, i in lights.items()}
        jobs |= {pool.submit(fetch_skin, skins["archive"], n, i): n for n, i in skins["files"].items()}
        for job in concurrent.futures.as_completed(jobs):
            try:
                print("{:12} {}".format(*job.result()))
            except Exception as error:
                failed += 1
                print(f"{jobs[job]:12} FAILED: {error}")
    if pin:
        LIST.write_text(json.dumps(spec, indent=2) + "\n")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
