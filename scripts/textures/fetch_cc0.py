#!/usr/bin/env python3
"""Download the CC0 surface scans listed in config/cc0_textures.json into public/cc0/ (gitignored).

  python3 -I scripts/textures/fetch_cc0.py          download what is missing and check every file
  python3 -I scripts/textures/fetch_cc0.py --check  only check, no network
  python3 -I scripts/textures/fetch_cc0.py --pin    record checksums after changing an asset id

Python standard library only. Scenes fall back to generated textures when the files are absent.
"""
import concurrent.futures, hashlib, io, json, pathlib, sys, urllib.request, zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
LIST = ROOT / "config" / "cc0_textures.json"
OUT = ROOT / "public" / "cc0"
MAPS = {"color": "_Color.jpg", "normal": "_NormalGL.jpg", "rough": "_Roughness.jpg", "ao": "_AmbientOcclusion.jpg"}
LIMIT = 40_000_000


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


def main():
    pin, check = "--pin" in sys.argv, "--check" in sys.argv
    spec = json.loads(LIST.read_text())
    if check:
        bad = [n for n, i in spec["textures"].items() if not complete(n, i)]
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
    if pin:
        LIST.write_text(json.dumps(spec, indent=2) + "\n")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
