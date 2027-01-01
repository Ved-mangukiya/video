#!/usr/bin/env python3
"""Download ready-made people with a skeleton from Microsoft Rocketbox (MIT licence) into public/cc0/rocketbox/ (gitignored).

  python3 -I scripts/humans/fetch_rocketbox.py          download what is missing
  python3 -I scripts/humans/fetch_rocketbox.py --check  only check, no network

People and movements are listed in config/rocketbox_people.json. Every file is pinned to one commit and checked
against the Git checksum of that commit. The 12 MB TGA pictures are saved as JPG or PNG with FFmpeg.
"""
import concurrent.futures, hashlib, json, pathlib, subprocess, sys, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
LIST = ROOT / "config" / "rocketbox_people.json"
OUT = ROOT / "public" / "cc0" / "rocketbox"


def target(path):
    """Where a repository file is saved: <person>/<file> or moves/<file>."""
    p = pathlib.PurePosixPath(path)
    folder = "moves" if p.parts[1] == "Animations" else p.parts[3]
    name = p.name.replace(" ", "_")
    if name.endswith(".tga"):
        name = name[:-4] + (".png" if "opacity" in name else ".jpg")
    return OUT / folder / name


def fetch(spec, path, blob):
    out = target(path)
    if out.is_file() and out.stat().st_size:
        return path, "ok"
    url = f"https://raw.githubusercontent.com/{spec['repository']}/{spec['commit']}/{urllib.parse.quote(path)}"
    with urllib.request.urlopen(url, timeout=120) as r:
        raw = r.read(40_000_000)
    if hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest() != blob:
        raise ValueError("does not match its recorded checksum")
    out.parent.mkdir(parents=True, exist_ok=True)
    if path.endswith(".tga"):
        # FFmpeg reads this format only from a file, not through a pipe.
        part = out.with_name("part_" + out.name)
        source = out.with_name("part_" + out.stem + ".tga")
        source.write_bytes(raw)
        cover = spec["covers"]["files"].get(path)
        paint = ["-vf", "drawbox=x={}:y={}:w={}:h={}:color={}:t=fill".format(*cover)] if cover else []
        try:
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-threads", "1", "-i", str(source), *paint, "-frames:v", "1", "-update", "1", "-q:v", "2", str(part)], check=True)
            part.replace(out)
        finally:
            source.unlink()
            part.unlink(missing_ok=True)
    else:
        out.write_bytes(raw)
    return path, "downloaded"


def main():
    spec = json.loads(LIST.read_text())
    files = {**{f: b for p in spec["people"].values() for f, b in p["files"].items()}, **{m["file"]: m["blob"] for m in spec["moves"].values()}}
    if "--check" in sys.argv:
        bad = [f for f in files if not target(f).is_file()]
        print(f"all {len(files)} present" if not bad else "missing: " + ", ".join(bad))
        return 1 if bad else 0
    failed = 0
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        jobs = {pool.submit(fetch, spec, f, b): f for f, b in files.items()}
        for job in concurrent.futures.as_completed(jobs):
            try:
                print("{} {}".format(*job.result()), flush=True)
            except Exception as error:  # report every failure, keep going
                failed += 1
                print(f"{jobs[job]} FAILED: {error}", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
