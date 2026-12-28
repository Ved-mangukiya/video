#!/usr/bin/env python3
"""
Renders AUDIO/scene_cues.json with the 7.1 engine in scripts/spatial_audio_71.py.

  python3 -I scripts/audio/render_mixes.py                 # every mix
  python3 -I scripts/audio/render_mixes.py street hospital # only these
  options: --jobs 2   --report (per-cue levels)   --out DIR (default: the project folder)

For each mix:
  public/audio/<mix>.m4a        stereo, played by the Remotion compositions
  renders/audio/<mix>_71.flac   8 channels, 48 kHz 16-bit, FL FR FC LFE BL BR SL SR
  renders/audio/<mix>.wav       the stereo mix before compression
"""
import argparse
import glob
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import tempfile
import wave
from array import array
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import hero_stems  # noqa: E402
from hero_stems import ROOT, SR  # noqa: E402
from spatial_audio_71 import fold_to_stereo, load_wav_mono, render_cue_scene  # noqa: E402

CUES = os.path.join(ROOT, "AUDIO", "scene_cues.json")
ROOMS = os.path.join(ROOT, "AUDIO", "spatial_manifest.json")
PAD = 0.5  # half of the longest cross-fade
CEILING = {"stereo": -2.0, "71": -3.0}  # sample-peak ceiling, dBFS; leaves room for inter-sample and codec overshoot
LUFS_71 = -24.0


def stem_path(stem):
    """Recording first, then the designed stem, then the 540-sound library."""
    for p in (os.path.join(ROOT, "AUDIO", "10_PROCESSED", f"{stem}.wav"), hero_stems.path_of(stem)):
        if os.path.exists(p):
            return p
    found = sorted(glob.glob(os.path.join(ROOT, "AUDIO", "0[1-7]_*", "**", f"{stem}_*.wav"), recursive=True))
    if not found:
        raise SystemExit(f"No stem called {stem}. Run scripts/audio/build_all.sh once to make them.")
    return found[0]


_stems = {}


def load_stem(stem):
    if stem not in _stems:
        _stems[stem] = load_wav_mono(stem_path(stem))
    return _stems[stem]


def read(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def db(v):
    return 10.0 ** (v / 20.0)


def write_wav(path, channels, gains=None, scale=1.0):
    """Writes 16-bit PCM; `gains` is one gain per sample from the limiter."""
    n, c = len(channels[0]), len(channels)
    pcm = array("h", bytes(2 * n * c))
    for k, x in enumerate(channels):
        y = [v * scale for v in x] if gains is None else [v * scale * g for v, g in zip(x, gains)]
        pcm[k::c] = array("h", [32767 if v > 1 else -32767 if v < -1 else round(v * 32767) for v in y])
    if sys.byteorder == "big":
        pcm.byteswap()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as w:
        w.setnchannels(c); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def loudness(path):
    """Integrated LUFS, true peak dBTP and loudness range, measured by ffmpeg's EBU R128 meter."""
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-i", path, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    tail = out[out.rindex("Summary:"):]
    return tuple(float(re.search(p, tail).group(1)) for p in (r"I:\s+(-?[\d.]+|-inf) LUFS", r"Peak:\s+(-?[\d.]+|-inf) dBFS", r"LRA:\s+(-?[\d.]+) LU"))


def limiter(channels, scale, ceiling):
    """Look-ahead peak limiter: one gain for all channels, never above `ceiling`. None when it has nothing to do."""
    n, size = len(channels[0]), 64
    blocks = (n + size - 1) // size
    peak = [0.0] * blocks
    for x in channels:
        for b in range(blocks):
            part = x[b * size:(b + 1) * size]
            p = max(max(part), -min(part)) * scale
            if p > peak[b]:
                peak[b] = p
    need = [min(1.0, ceiling / p) if p > 0 else 1.0 for p in peak]
    if min(need) >= 1.0:
        return None, 0.0
    hold, look = 30, 4  # 40 ms release side, 5 ms attack side
    held = [min(need[max(0, b - hold):b + look + 2]) for b in range(blocks)]
    span = look + 1
    smooth = [sum(held[max(0, b - span + 1):b + 1]) / len(held[max(0, b - span + 1):b + 1]) for b in range(blocks)]
    smooth = [min(s, need[b]) for b, s in enumerate(smooth)] + [1.0]
    smooth[-1] = smooth[-2]
    gains = []
    for b in range(blocks):
        # Meet the lower of two neighbours inside each block so a ramp can never rise above what is needed.
        a, c = min(smooth[max(0, b - 1)], smooth[b]), min(smooth[b], smooth[b + 1])
        gains.extend([a + (c - a) * i / size for i in range(size)])
    return gains[:n], -20.0 * math.log10(min(smooth))


def master(channels, target, ceiling_db, path):
    """Brings a mix to `target` LUFS under a peak ceiling and writes it. Returns the measurements."""
    top = max(max(max(x), -min(x)) for x in channels) or 1.0
    with tempfile.TemporaryDirectory() as tmp:
        probe = os.path.join(tmp, "probe.wav")
        scale = 0.5 / top
        write_wav(probe, channels, None, scale)
        scale *= db(target - loudness(probe)[0])
    reduction = 0.0
    for _ in range(4):
        gains, reduction = limiter(channels, scale, db(ceiling_db))
        write_wav(path, channels, gains, scale)
        got = loudness(path)
        if abs(got[0] - target) <= 0.15:
            break
        scale *= db(max(-3.0, min(3.0, target - got[0])))
    return {"lufs": got[0], "truePeakDb": got[1], "lra": got[2], "limiterDb": round(reduction, 1)}


def scene_job(job):
    """Renders one scene once; the raw 8 channels go to a cache keyed by everything that affects them."""
    name, folder = job
    sheet, rooms = read(CUES), read(ROOMS)["reverbProfiles"]
    scene = sheet["scenes"][name]
    stems = sorted({h["stem"] for c in scene["cues"] for h in c.get("hits", [c])})
    key = hashlib.sha256(json.dumps([scene["listener"], scene["cues"], scene["reverb"], rooms, PAD], sort_keys=True).encode())
    for p in [stem_path(s) for s in stems] + [os.path.join(ROOT, "scripts", "spatial_audio_71.py")]:
        with open(p, "rb") as f:
            key.update(hashlib.sha256(f.read()).digest())
    cache = os.path.join(folder, f"{name}-{key.hexdigest()[:20]}")
    if not (os.path.exists(cache + ".f32") and os.path.exists(cache + ".json")):
        out, levels = render_cue_scene(scene, load_stem, rooms, pad=PAD)
        os.makedirs(folder, exist_ok=True)
        for old in glob.glob(os.path.join(folder, f"{name}-" + "?" * 20 + ".*")):
            os.remove(old)
        with open(cache + ".f32", "wb") as f:
            for x in out:
                array("f", x).tofile(f)
        with open(cache + ".json", "w", encoding="utf-8") as f:
            json.dump(levels, f)
    return name, cache


def load_scene(cache):
    data = array("f")
    with open(cache + ".f32", "rb") as f:
        data.frombytes(f.read())
    n = len(data) // 8
    return [data[c * n:(c + 1) * n] for c in range(8)]


def trim(channels, seconds, fade_in, fade_out):
    a, n = round(PAD * SR), round(seconds * SR)
    fi, fo = max(1, round(fade_in * SR)), max(1, round(fade_out * SR))
    out = []
    for x in channels:
        y = array("d", x[a:a + n])
        for i in range(min(fi, n)): y[i] *= math.sin(math.pi / 2 * i / fi)
        for i in range(min(fo, n)): y[-1 - i] *= math.sin(math.pi / 2 * i / fo)
        out.append(y)
    return out


def join(sheet, mix, caches):
    """Lays the scenes end to end with equal-power cross-fades centred on each cut."""
    scenes = [sheet["scenes"][s] for s in mix["scenes"]]
    half = mix["crossfadeSec"] / 2
    total = round(sum(s["durationSec"] for s in scenes) * SR)
    out = [array("d", bytes(8 * total)) for _ in range(8)]
    start = 0.0
    for k, (name, scene) in enumerate(zip(mix["scenes"], scenes)):
        raw = load_scene(caches[name])
        # Every stage is first set to the same loudness, then moved by its own trim.
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "stage.wav")
            flat = stereo(trim(raw, scene["durationSec"], 0.01, 0.01))
            g = 0.5 / (max(max(max(x), -min(x)) for x in flat) or 1.0)
            write_wav(p, flat, None, g)
            g *= db(-23.0 + scene.get("filmTrimDb", 0.0) - loudness(p)[0])
        first, last = k == 0, k == len(scenes) - 1
        a = round((PAD - (0 if first else half)) * SR)
        n = round((scene["durationSec"] + (0 if first else half) + (0 if last else half)) * SR)
        base = round((start - (0 if first else half)) * SR)
        ramp = round(2 * half * SR)
        fi, fo = (round(0.4 * SR) if first else ramp), (round(1.4 * SR) if last else ramp)
        env = [g] * n
        for i in range(fi): env[i] *= math.sin(math.pi / 2 * i / fi)
        for i in range(fo): env[-1 - i] *= math.sin(math.pi / 2 * i / fo)
        for c in range(8):
            src, dst = raw[c], out[c]
            for i in range(n):
                j = base + i
                if j < total:
                    dst[j] += src[a + i] * env[i]
        start += scene["durationSec"]
    return out


def stereo(channels):
    left, right = array("d"), array("d")
    for f in zip(*channels):
        l, r = fold_to_stereo(f)
        left.append(l); right.append(r)
    return [left, right]


def encode(args, src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    part = dst + ".part"
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", src, "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", *args, part], check=True)
    os.replace(part, dst)


def mix_job(job):
    name, caches, out_dir = job
    sheet = read(CUES)
    mix = sheet["mixes"][name]
    if "crossfadeSec" in mix:
        full = join(sheet, mix, caches)
    else:
        only = mix["scenes"][0]
        full = trim(load_scene(caches[only]), sheet["scenes"][only]["durationSec"], 0.25, 0.6)
    renders, public = os.path.join(out_dir, "renders", "audio"), os.path.join(out_dir, "public", "audio")
    wav, wav71 = os.path.join(renders, f"{name}.wav"), os.path.join(renders, f"{name}_71.wav")
    result = {"stereo": master(stereo(full), mix["targetLufs"], CEILING["stereo"], wav), "71": master(full, LUFS_71, CEILING["71"], wav71)}
    encode(["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-f", "ipod"], wav, os.path.join(public, f"{name}.m4a"))
    encode(["-c:a", "flac", "-compression_level", "8", "-channel_layout", "7.1", "-f", "flac"], wav71, os.path.join(renders, f"{name}_71.flac"))
    os.remove(wav71)
    result["encoded"] = dict(zip(("lufs", "truePeakDb", "lra"), loudness(os.path.join(public, f"{name}.m4a"))))
    return name, result


def main():
    p = argparse.ArgumentParser()
    p.add_argument("mixes", nargs="*")
    p.add_argument("--jobs", type=int, default=2)
    p.add_argument("--report", action="store_true")
    p.add_argument("--out", default=ROOT)
    args = p.parse_args()
    sheet = read(CUES)
    names = args.mixes or list(sheet["mixes"])
    for n in names:
        if n not in sheet["mixes"]:
            raise SystemExit(f"No mix called {n}. Known: {', '.join(sheet['mixes'])}")
    scenes = list(dict.fromkeys(s for n in names for s in sheet["mixes"][n]["scenes"]))
    with ProcessPoolExecutor(max(1, args.jobs)) as pool:
        caches = dict(pool.map(scene_job, [(s, os.path.join(args.out, "renders", "audio", "cache")) for s in scenes]))
        if args.report:
            for s in scenes:
                print(f"\n{s}")
                for cue, level in sorted(read(caches[s] + ".json").items(), key=lambda kv: -kv[1]):
                    print(f"  {level:7.1f} dB  {cue.split('/', 1)[1]}")
        results = dict(pool.map(mix_job, [(n, caches, args.out) for n in names]))
    print(f"\n{'mix':<20}{'LUFS':>7}{'dBTP':>7}{'LRA':>6}{'limit':>7}   {'m4a LUFS':>8}{'dBTP':>7}   {'7.1 LUFS':>8}{'dBTP':>7}")
    for n in names:
        s, e, m = results[n]["stereo"], results[n]["encoded"], results[n]["71"]
        print(f"{n:<20}{s['lufs']:7.1f}{s['truePeakDb']:7.1f}{s['lra']:6.1f}{s['limiterDb']:7.1f}   {e['lufs']:8.1f}{e['truePeakDb']:7.1f}   {m['lufs']:8.1f}{m['truePeakDb']:7.1f}")
    os.makedirs(os.path.join(args.out, "renders", "audio"), exist_ok=True)
    with open(os.path.join(args.out, "renders", "audio", "levels.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, indent=1, sort_keys=True)


if __name__ == "__main__":
    main()
