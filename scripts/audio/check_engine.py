#!/usr/bin/env python3
"""Engine checks used by check_audio.mjs. Prints one `ok|name|detail` or `bad|name|detail` line per check."""
import copy
import math
import os
import random
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import hero_stems  # noqa: E402
from hero_stems import ROOT, SR  # noqa: E402
from render_mixes import CUES, ROOMS, load_stem, read, stereo  # noqa: E402
from spatial_audio_71 import CH_ORDER, limiter, load_wav_mono, render_cue_scene  # noqa: E402

SHEET, ROOM = read(CUES), read(ROOMS)["reverbProfiles"]
DRY = {"profile": "open_street", "rt60Sec": 0.2, "wet": 0.0, "tail": 0.0}


def say(ok, name, detail):
    print(f"{'ok' if ok else 'bad'}|{name}|{detail}", flush=True)


def rms(x):
    return math.sqrt(sum(v * v for v in x) / max(1, len(x))) + 1e-12


def solo(scene, cue_id):
    s = copy.deepcopy(SHEET["scenes"][scene])
    s["cues"] = [c for c in s["cues"] if c["id"] == f"{scene}/{cue_id}"]
    s["reverb"] = DRY
    return s, render_cue_scene(s, load_stem, ROOM)[0]


def simple(cue, seconds=2.0, listener=None, stem=None):
    s = {"durationSec": seconds, "listener": listener or [[0, 0, 1.5, 0, 0]], "reverb": DRY, "cues": [{"id": "x", "levelDb": 0, "refDistM": 2, "rolloff": 1, **cue}]}
    return render_cue_scene(s, stem or load_stem, ROOM)[0]


def onsets_hold(scene, cue_id):
    """The rendered sound of a cue starts at the time on the sheet: quiet just before, loud just after."""
    s, out = solo(scene, cue_id)
    left, right = stereo(out)
    mono = [a + b for a, b in zip(left, right)]
    worst, times = 0.0, [h["t"] for h in s["cues"][0]["hits"]]
    for t in times:
        a = round(t * SR)
        seg = mono[a:a + round(0.12 * SR)]
        top = max(map(abs, seg))
        first = next(i for i, v in enumerate(seg) if abs(v) > top * 0.1) / SR
        lead = rms(mono[max(0, a - round(0.03 * SR)):a - 1]) / rms(seg) if a > 100 else 0
        worst = max(worst, first if lead < 0.35 else 1.0)
    return worst, len(times)


def main():
    worst, count = 0.0, 0
    for scene, cue in (("old-age", "cane"), ("old-age", "clock"), ("street", "NPC_WalkerWest.steps"), ("hospital", "corridor_footsteps_glazed_tile"), ("03-early-childhood", "Protagonist_early-childhood.steps")):
        w, n = onsets_hold(scene, cue)
        worst, count = max(worst, w), count + n
    say(worst < 0.017, "rendered steps, cane and clock start on their cue", f"{count} onsets, latest {worst * 1000:.1f} ms after the cue, limit half a frame")

    tone = [math.sin(math.tau * 1000 * i / SR) for i in range(SR)]
    pick = lambda _: tone
    out = simple({"kind": "loop", "stem": "t", "position": [[0, 5, 1.5, 0]]}, stem=pick)
    l, r = (rms(x) for x in stereo(out))
    turned = simple({"kind": "loop", "stem": "t", "position": [[0, 5, 1.5, 0]]}, listener=[[0, 0, 1.5, 0, math.pi / 2]], stem=pick)
    tl, tr = (rms(x) for x in stereo(turned))
    say(r > 4 * l and abs(tl / tr - 1) < 0.05, "a source on the right is louder on the right, and centred once the camera turns to it", f"right/left {r / l:.1f}, after turning {tr / tl:.2f}")

    # One source in front of each speaker in turn, so two swapped channels cannot go unnoticed.
    order = [(0, -2.5, -4.33), (1, 2.5, -4.33), (2, 0, -5), (4, -2.5, 4.33), (5, 2.5, 4.33), (6, -5, 0), (7, 5, 0)]
    wrong = []
    for ch, px, pz in order:
        out = simple({"kind": "loop", "stem": "t", "position": [[0, px, 1.5, pz]]}, seconds=0.5, stem=pick)
        level = [rms(x) for x in out]
        l, r = (rms(x) for x in stereo(out))
        if level.index(max(level)) != ch or (px and (r > l) != (px > 0)):
            wrong.append(CH_ORDER[ch])
    say(not wrong, "every speaker carries what is on its own side, in 7.1 and folded to stereo", ", ".join(wrong) or f"{len(order)} directions, order {' '.join(CH_ORDER)}")

    near, far = (rms(stereo(simple({"kind": "loop", "stem": "t", "position": [[0, 0, 1.5, -d]]}, stem=pick))[0]) for d in (2, 16))
    say(near > 3 * far, "level falls with distance", f"2 m is {20 * math.log10(near / far):.1f} dB louder than 16 m")

    rng = random.Random(5)
    hiss = [rng.uniform(-1, 1) for _ in range(SR)]
    bright = lambda x: rms([b - a for a, b in zip(x, x[1:])]) / rms(x)
    opened, closed = (stereo(simple({"kind": "loop", "stem": "n", "position": [[0, 0, 1.5, -4]], "occlusion": [[0, o]]}, stem=lambda _: hiss))[0] for o in (0, 0.9))
    say(rms(closed) < 0.4 * rms(opened) and bright(closed) < 0.4 * bright(opened), "a closed door makes sound quieter and duller", f"{20 * math.log10(rms(closed) / rms(opened)):.1f} dB")

    # 1 kHz moving past at 20 m/s: expect 1000 * 343 / (343 -/+ 20) well before and after the pass
    move = simple({"kind": "loop", "stem": "t", "doppler": True, "refDistM": 20, "position": [[0, 0.5, 1.5, -40], [4, 0.5, 1.5, 40]]}, seconds=4.0, stem=pick)
    mono = [a + b for a, b in zip(*stereo(move))]
    pitch = lambda a, b: sum(1 for i in range(int(a * SR), int(b * SR)) if mono[i] <= 0 < mono[i + 1]) / (b - a)
    came, went = pitch(0.5, 1.0), pitch(3.0, 3.5)
    say(abs(came - 1000 * 343 / 323) < 6 and abs(went - 1000 * 343 / 363) < 6, "a passing source shifts pitch by the Doppler formula", f"{came:.0f} then {went:.0f} Hz, expected 1062 then 945")

    loud = [[3 * v for v in tone], [2 * v for v in hiss]]
    gains, cut = limiter(loud, 1.0, 0.7)
    top = max(abs(v * g) for x in loud for v, g in zip(x, gains))
    say(top <= 0.7001, "the limiter never lets a sample over its ceiling", f"peak {top:.4f} of 0.7, {cut:.1f} dB reduction")

    names = sorted(hero_stems.HERO)
    names = names if "--full" in sys.argv else [n for i, n in enumerate(names) if i % 11 == 0]
    bad = []
    for n in names:
        with open(hero_stems.path_of(n), "rb") as f:
            pcm = f.read()[44:]
        x = hero_stems.render(n)
        if struct.pack(f"<{len(x)}h", *[max(-32767, min(32767, round(v * 32767))) for v in x]) != pcm:
            bad.append(n)
    say(not bad, "designed stems come out the same every time", f"{len(names)} of {len(hero_stems.HERO)} remade" if not bad else ", ".join(bad))

    # AAC adds priming samples: make sure a player that honours the edit list hears the mix in time.
    worst = 0
    for name in ("old-age", "street"):
        src = load_wav_mono(os.path.join(ROOT, "renders", "audio", f"{name}.wav"))
        dec = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", os.path.join(ROOT, "public", "audio", f"{name}.m4a"), "-ac", "1", "-f", "s16le", "-"], capture_output=True, check=True).stdout
        dec = [v / 32768 for v in struct.unpack(f"<{len(dec) // 2}h", dec)]
        a = 2 * SR
        seg = src[a:a + 9600]
        best = max(range(-2400, 2401, 1), key=lambda d: sum(p * q for p, q in zip(seg[::7], dec[a + d:a + d + 9600:7])))
        worst = max(worst, abs(best))
    say(worst <= 48, "the compressed file is in time with the mix", f"offset {worst} samples")


if __name__ == "__main__":
    main()
