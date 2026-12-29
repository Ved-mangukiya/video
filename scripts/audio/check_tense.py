#!/usr/bin/env python3
"""
Checks for the tense hospital cues, used by check_audio.mjs. Prints `ok|name|detail` or `bad|name|detail` lines.

  check_tense.py --flicker             JSON for the comparison with TypeScript
  check_tense.py FILE [FILE ...]       measures the silence in finished mixes (.wav or .flac) and the solo cues
"""
import json
import math
import os
import subprocess
import sys
import tempfile
import wave
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
from render_mixes import CUES, ROOMS, load_stem, read, stereo  # noqa: E402
from spatial_audio_71 import SR, apply_silence_gate, compute_tube_flicker, drive_override, hash_u32, hash_float01, hospital_sign_flicker, pulse_beats, render_cue_scene  # noqa: E402

DRY = {"profile": "open_street", "rt60Sec": 0.2, "wet": 0.0, "tail": 0.0}
db = lambda p: 10.0 * math.log10(p + 1e-20)


def say(ok, name, detail):
    print(f"{'ok' if ok else 'bad'}|{name}|{detail}", flush=True)


def spectrum(x):
    """Power per bin of a Hann-windowed block whose length is a power of two."""
    n = len(x)
    a = [complex(v * (0.5 - 0.5 * math.cos(math.tau * i / n))) for i, v in enumerate(x)]
    j = 0
    for i in range(1, n):
        bit = n >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j |= bit
        if i < j:
            a[i], a[j] = a[j], a[i]
    size = 2
    while size <= n:
        half = size // 2
        turn = [complex(math.cos(math.tau * k / size), -math.sin(math.tau * k / size)) for k in range(half)]
        for s in range(0, n, size):
            for k in range(half):
                u, v = a[s + k], a[s + k + half] * turn[k]
                a[s + k], a[s + k + half] = u + v, u - v
        size *= 2
    return [abs(v) ** 2 for v in a[:n // 2]]


def solo(*parts):
    sheet = read(CUES)
    scene = dict(sheet["scenes"]["hospital"], reverb=DRY)
    scene["cues"] = [c for c in scene["cues"] if c["id"].split("/")[1] in parts]
    assert len(scene["cues"]) == len(parts), parts
    return render_cue_scene(scene, load_stem, read(ROOMS)["reverbProfiles"])[0]


def dips():
    """Every drop of more than 0.15 in the tube, and the whole dark spells, over 12 s."""
    f = [compute_tube_flicker(i / 1000) for i in range(12001)]
    drops = [i / 1000 for i in range(1, 12001) if f[i] - f[i - 1] < -0.15]
    dark, was = [], False
    for i, v in enumerate(f):
        now = v < 0.935
        if now and not was: dark.append([i / 1000, i / 1000])
        if now: dark[-1][1] = (i + 1) / 1000
        was = now
    return drops, dark


def open_mix(path):
    with tempfile.TemporaryDirectory() as tmp:
        if not path.endswith(".wav") or wave.open(path).getsampwidth() != 2:
            subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", path, "-c:a", "pcm_s16le", os.path.join(tmp, "x.wav")], check=True)
            path = os.path.join(tmp, "x.wav")
        with wave.open(path) as w:
            c, d = w.getnchannels(), array("h", w.readframes(w.getnframes()))
    return [[v / 32768 for v in d[k::c]] for k in range(c)]


def flicker_checks():
    drops, dark = dips()
    live = [t for t in drops if 3.0 <= t < 10.2]
    left, right = stereo(solo("fluorescent_ballast_hum_crackle.crackle"))
    x = [a + b for a, b in zip(left, right)]
    for _ in range(2):  # two one-pole high-passes at about 3 kHz leave the hum behind
        y, px, py = [], 0.0, 0.0
        for v in x:
            py = 0.72 * (py + v - px); px = v
            y.append(py)
        x = y
    e = [sum(v * v for v in x[i:i + 48]) for i in range(0, len(x), 48)]  # per millisecond
    burst = sum(sum(e[round(t * 1000) - 1:round(t * 1000) + 36]) for t in live)
    late = []
    for t in live:
        part = e[round(t * 1000) - 5:round(t * 1000) + 36]
        late.append(next((i for i, v in enumerate(part) if v > 0.05 * max(part)), 99) - 5)
    share = burst / sum(e)
    say(share > 0.98 and all(-1 <= v <= 20 for v in late), "ballast crackle is heard only when the tube drops", f"{100 * share:.2f} % of its treble within 36 ms after the {len(live)} drops at {', '.join(f'{t:.3f}' for t in live)} s; dark spells {', '.join(f'{a:.3f}-{b:.3f}' for a, b in dark)} s; latest start {max(late)} ms")


def sign_checks():
    """The snaps of the dying letter must land on the film frames where it changes."""
    left, right = stereo(solo("hospital_sign_letter_arc"))
    x = [a + b for a, b in zip(left, right)]
    y, px, py = [], 0.0, 0.0
    for v in x:
        py = 0.6 * (py + v - px); px = v
        y.append(py)
    lv = [hospital_sign_flicker(f)[0] for f in range(120)]
    turns = [f for f in range(1, 110) if abs(lv[f] - lv[f - 1]) > 0.3]
    level = lambda f, k: sum(v * v for v in y[round(f * SR / 30):round((f + k) * SR / 30)]) / k
    rise = [level(f, 1) / (level(f - 1, 1) + 1e-12) for f in turns if lv[f - 1] < 0.2 or f == turns[0]]
    say(len(turns) >= 5 and min(rise) > 1.3, "the sign crackles on the very frames its letter changes", f"letter changes on frames {', '.join(map(str, turns))}; treble rises at least {min(rise):.1f} times there")


def heart_checks():
    parts = ("sub_tension_heartbeat_bed.pulse", "sub_tension_heartbeat_bed.harmonics")
    out = solo(*parts)
    n = 1 << 18
    p = spectrum(out[3][SR:SR + n])
    hz = SR / n
    low = sum(p[:int(110 / hz)]) / sum(p)
    q = spectrum(out[2][SR:SR + n])
    heard = sum(q[int(90 / hz):int(400 / hz)])
    say(low > 0.95 and heard / sum(q) > 0.15, "the heartbeat sits under 110 Hz in the LFE and can be heard in the centre", f"LFE {100 * low:.1f} % under 110 Hz; centre {100 * heard / sum(q):.0f} % between 90 and 400 Hz, {db(heard / sum(p)):.1f} dB against the LFE")
    beats, x = pulse_beats(64, 74, 10.2), out[3]
    level = lambda t: sum(v * v for v in x[round(t * SR):round((t + 0.17) * SR)])
    good = [level(t) > 1.3 * level(t + 0.22) > 0 and level(t) > 20 * level(t + 0.5) for t in beats if t + 0.7 < 10.2]
    say(all(good), "lub is stronger than dub, with a rest after each pair", f"{len(good)} beats, {60 / (beats[1] - beats[0]):.0f} to {60 / (beats[-1] - beats[-2]):.0f} BPM")


def gate_checks(files):
    gate = read(ROOMS)["sequences"]["stage01_hospital_opening"]["tensionAutomation"]["silenceGate"]
    a, b = gate["startSec"], gate["endSec"]
    flat = (a + gate["fadeInMs"] / 1000, b - gate["fadeOutMs"] / 1000)
    tone = [math.sin(math.tau * 200 * i / SR) for i in range(12 * SR)]
    bend = lambda x, i, j: max(abs(x[k + 1] - 2 * x[k] + x[k - 1]) for k in range(i, j))
    own = bend(tone, SR, 2 * SR)
    y = apply_silence_gate([array("d", tone)], gate)[0]
    worst = bend(y, round((a - 0.1) * SR), round((b + 0.1) * SR)) / own
    say(worst < 1.02, "the silence gate adds no click to a pure tone", f"sharpest bend {worst:.3f} times the tone's own")
    for path in files:
        x, name = open_mix(path), os.path.basename(path)
        i, j = (round(t * SR) for t in flat)
        k = 2 if len(x) == 2 else 1
        rms = db(sum(sum(v * v for v in c[i:j]) for c in x) / (j - i) / k)
        full = db(sum(sum(v * v for v in c[round(a * SR):round(b * SR)]) for c in x) / ((b - a) * SR) / k)
        run = best = 0
        for f in zip(*(c[i:j] for c in x)):
            run = 0 if any(f) else run + 1
            best = max(best, run)
        say(abs(rms + 42) < 1.5 and best < 48, f"the silence holds a room tone: {name}", f"{rms:.1f} dBFS from {flat[0]:.2f} to {flat[1]:.2f} s ({full:.1f} with the ramps), longest digital zero {best} samples")
        clicks = []
        for t in (a, *flat, b):
            m = round(t * SR)
            for c in x:
                near = bend(c, m - 240, m + 240)
                around = max(bend(c, m - 4800, m - 240), bend(c, m + 240, m + 4800))
                if near > 0.0005 and near > 1.6 * around: clicks.append(f"{t:.2f} s")
        say(not clicks, f"no click at the edges of the silence: {name}", ", ".join(clicks) or "4 edges, every channel")


def drive_checks():
    with tempfile.TemporaryDirectory() as tmp:
        hook = {"envVar": "CHECK_TENSE_DRIVE"}
        os.makedirs(os.path.join(tmp, "cache"))
        for name, rate in (("cache/good.wav", SR), ("cache/slow.wav", 44100), ("outside.wav", SR)):
            with wave.open(os.path.join(tmp, name), "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(bytes(200))
        os.environ["CHECK_TENSE_DRIVE"] = os.path.join(tmp, "cache")
        sys.stdout, keep = open(os.devnull, "w"), sys.stdout
        got = [bool(drive_override(n, hook)) for n in ("good.wav", "slow.wav", "../outside.wav", "missing.wav")]
        sys.stdout = keep
    say(got == [True, False, False, False], "a Drive recording is used when it fits, otherwise the recipe stays", "good file taken; wrong rate, path outside the cache and missing file refused")


if __name__ == "__main__":
    if sys.argv[1:] == ["--flicker"]:
        print(json.dumps({"sign": [hospital_sign_flicker(i) for i in range(600)], "flicker": [[compute_tube_flicker(i / 300, k) for i in range(3601)] for k in (1, 2)], "u32": [hash_u32(i * 2654435761 % 2 ** 32) for i in range(4000)], "f01": [hash_float01(i, s) for i in range(-2, 60) for s in (0, 1, 101, 9999)]}))
    else:
        flicker_checks()
        sign_checks()
        heart_checks()
        gate_checks(sys.argv[1:])
        drive_checks()
