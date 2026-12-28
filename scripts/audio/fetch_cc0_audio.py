#!/usr/bin/env python3
"""
Fetches the CC0 / public-domain recordings listed in AUDIO/cc0_recordings.json, checks their SHA-256, and
cuts them into stems under AUDIO/10_PROCESSED/. Both folders are gitignored.

  python3 -I scripts/audio/fetch_cc0_audio.py            # fetch what is missing, then cut
  python3 -I scripts/audio/fetch_cc0_audio.py --offline  # cut only what is already cached

A missing or altered file is reported and skipped: the matching synthetic stem is used instead.
"""
import hashlib
import json
import os
import struct
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from hero_stems import ROOT, SR, loopable, write_wav  # noqa: E402

LIST = os.path.join(ROOT, "AUDIO", "cc0_recordings.json")
CACHE = os.path.join(ROOT, "AUDIO", "00_CC0_CACHE")
CUT = os.path.join(ROOT, "AUDIO", "10_PROCESSED")
HOST = "https://upload.wikimedia.org/"


def sha256(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def fetch(name, info):
    path = os.path.join(CACHE, name)
    if os.path.exists(path) and sha256(path) == info["sha256"]:
        return True
    if "--offline" in sys.argv:
        return False
    if not info["url"].startswith(HOST):
        print(f"  skipped {name}: unexpected host"); return False
    for attempt in range(3):
        try:
            req = urllib.request.Request(info["url"], headers={"User-Agent": "Mozilla/5.0 (compatible; audio-fetch/1.0)"})
            data = urllib.request.urlopen(req, timeout=60).read(info["bytes"] + 1)
            break
        except OSError as e:
            print(f"  {name}: {e}"); time.sleep(15 * (attempt + 1))
    else:
        return False
    if hashlib.sha256(data).hexdigest() != info["sha256"]:
        print(f"  skipped {name}: SHA-256 does not match"); return False
    with open(path + ".part", "wb") as f:
        f.write(data)
    os.replace(path + ".part", path)
    time.sleep(3)
    return True


def cut(clip):
    af = [f"highpass=f={clip['highpassHz']}:p=2"] + ([f"lowpass=f={clip['lowpassHz']}:p=2"] if clip.get("lowpassHz") else [])
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", "-i", os.path.join(CACHE, clip["file"]), "-ac", "1", "-ar", str(SR), "-af", ",".join(af), "-f", "s16le", "-bitexact", "-"],
        check=True, capture_output=True).stdout
    a = round(clip["startSec"] * SR); n = round(clip["durationSec"] * SR)
    x = [v / 32768 for v in struct.unpack(f"<{len(raw) // 2}h", raw)[a:a + n]]
    if clip.get("loopFoldSec"):
        x = loopable(x, clip["loopFoldSec"])
    else:
        fi, fo = max(1, round(clip["fadeInSec"] * SR)), max(1, round(clip["fadeOutSec"] * SR))
        for i in range(min(fi, len(x))): x[i] *= i / fi
        for i in range(min(fo, len(x))): x[-1 - i] *= (i / fo) ** 1.5
    top = max(map(abs, x)) or 1
    write_wav(os.path.join(CUT, f"{clip['stem']}.wav"), [v * clip["peak"] / top for v in x])


def main():
    with open(LIST, encoding="utf-8") as f:
        book = json.load(f)
    os.makedirs(CACHE, exist_ok=True)
    have = {name for name, info in book["files"].items() if fetch(name, info)}
    done = 0
    for clip in book["clips"]:
        out = os.path.join(CUT, f"{clip['stem']}.wav")
        if clip["file"] in have:
            cut(clip); done += 1
        elif os.path.exists(out):
            os.remove(out)
    print(f"{len(have)}/{len(book['files'])} recordings verified, {done}/{len(book['clips'])} stems cut; the rest use synthesis")


if __name__ == "__main__":
    main()
