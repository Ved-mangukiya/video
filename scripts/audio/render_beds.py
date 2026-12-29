#!/usr/bin/env python3
"""
Sounds for the Master films, made after render_mixes.py from the same cue sheet and stems.

  python3 -I scripts/audio/render_beds.py              # everything
  python3 -I scripts/audio/render_beds.py street       # one bed; "sfx" for the short sounds only

  public/audio/beds/<scene>.m4a   BED_SEC of the place alone, as heard from the end of the scene: room, air, leaves,
                                  distant city. No steps, doors, vehicles or other events, so it can follow a scene's
                                  mix for as long as a stage lasts (MasterComposition.tsx cross-fades copies of it).
  public/audio/sfx/<ID>.m4a       library sounds named in src/paperWorld/paperCues.ts
"""
import math
import os
import re
import sys
from array import array
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE]
import render_mixes as mixes  # noqa: E402
from render_mixes import CUES, PAD, ROOMS, ROOT, SR, load_scene, load_stem, read, render_cue_scene, stereo, write_wav  # noqa: E402

BED_SEC = 24
OUT, WORK = os.path.join(ROOT, "public", "audio"), os.path.join(ROOT, "renders", "audio")
# Everything marked "steady" in the sheet belongs to the place. The hospital's own bed is marked "tension"; these parts of it hold on.
HOLDS = ("hospital_hvac_vent_bed", "hospital_hvac_vent_bed.room", "fluorescent_ballast_hum_crackle", "oppenheimer_quiet_drone", "oppenheimer_quiet_drone.sub")
AAC = ["-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-f", "ipod"]


def rms(channels, a, b):
    parts = [x[round(a * SR):round(b * SR)] for x in channels]
    return math.sqrt(sum(v * v for x in parts for v in x) / max(1, sum(len(x) for x in parts)))


def db(v):
    return 20 * math.log10(max(v, 1e-9))


def read_wav24(path, start, seconds):
    """Stereo 24-bit PCM as two float lists."""
    import wave
    with wave.open(path, "rb") as w:
        w.setpos(round(start * SR))
        raw, n = w.readframes(round(seconds * SR)), w.getnchannels()
    v = [int.from_bytes(raw[i:i + 3], "little", signed=True) / 8388608 for i in range(0, len(raw), 3)]
    return [v[c::n] for c in range(n)]


def held(cue):
    """A cue as it is at the end of the scene, standing still."""
    c = {k: v for k, v in cue.items() if k not in ("startSec", "endSec", "group")}
    for k in ("position", "occlusion", "envelopeDb", "bus"):
        if c.get(k):
            c[k] = [[0, *c[k][-1][1:]]]
    return c


def bed_job(name):
    sheet = read(CUES)
    scene, last = sheet["scenes"][name], sheet["scenes"][name]["durationSec"]
    cues = [held(c) for c in scene["cues"] if "hits" not in c and c.get("enabled", True) and (c.get("sync") == "steady" or c["id"].split("/", 1)[1] in HOLDS)]
    still = {"durationSec": BED_SEC, "listener": [[0, *scene["listener"][-1][1:]]], "reverb": scene["reverb"], "cues": cues}
    bed = stereo(render_cue_scene(still, load_stem, read(ROOMS)["reverbProfiles"])[0])

    # The finished mix is louder than the raw scene by one gain. Measure it, and give the bed the same.
    mix, start = next((m, sum(sheet["scenes"][s]["durationSec"] for s in v["scenes"][:v["scenes"].index(name)])) for m, v in sheet["mixes"].items() if name in v["scenes"])
    raw, tone = load_scene(mixes.scene_job((name, os.path.join(WORK, "cache")))[1], last)
    a, b = 1.0, min(last, 9.0) - 1.0
    gain = rms(read_wav24(os.path.join(WORK, f"{mix}.wav"), start + a, b - a), 0, b - a) / rms(stereo([x[round((PAD + a) * SR):round((PAD + b) * SR)] for x in raw]), 0, b - a)
    peak = max(max(max(x), -min(x)) for x in bed) * gain
    gain *= min(1.0, 0.5 / peak)
    out = [array("d", (v * gain for v in x)) for x in bed]
    wav = os.path.join(WORK, f"bed_{name}.wav")
    write_wav(wav, out)
    mixes.encode(AAC, wav, os.path.join(OUT, "beds", f"{name}.m4a"))
    os.remove(wav)
    seconds = [db(rms(out, t, t + 1)) for t in range(BED_SEC)]
    return name, len(cues), db(rms(out, 0, BED_SEC)), min(seconds), max(seconds)


def short_sounds():
    with open(os.path.join(ROOT, "src", "paperWorld", "paperCues.ts"), encoding="utf-8") as f:
        ids = sorted({i for line in re.findall(r"ids: \[([^\]]+)\]", f.read()) for i in re.findall(r"'([A-Z]{3}_[A-Z]{2}_\d{3})'", line)})
    if not ids:
        raise SystemExit("No sound ids found in src/paperWorld/paperCues.ts.")
    for i in ids:
        mixes.encode(AAC, mixes.stem_path(i), os.path.join(OUT, "sfx", f"{i}.m4a"))
    print(f"{len(ids)} short sounds in public/audio/sfx: {', '.join(ids)}")


def main():
    sheet, asked = read(CUES), [a for a in sys.argv[1:] if not a.startswith("--")]
    # The film's own hospital and old-age scenes have mixes of their own.
    names = [s for m in sheet["mixes"].values() for s in m["scenes"] if s not in ("01-birth-hospital", "08-old-age")]
    unknown = [a for a in asked if a not in names and a != "sfx"]
    if unknown:
        raise SystemExit(f"No bed called {', '.join(unknown)}. Known: sfx, {', '.join(names)}")
    if not asked or "sfx" in asked:
        short_sounds()
    quiet = []
    with ProcessPoolExecutor(2) as pool:
        for name, n, level, low, high in pool.map(bed_job, [n for n in names if not asked or n in asked]):
            print(f"{name:<20}{n:3} steady sounds  {level:6.1f} dBFS RMS, quietest second {low:6.1f}, loudest {high:6.1f}", flush=True)
            if low < -60:
                quiet.append(name)
    if quiet:
        raise SystemExit(f"Nearly silent: {', '.join(quiet)}")


if __name__ == "__main__":
    main()
