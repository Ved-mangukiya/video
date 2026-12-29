#!/usr/bin/env python3
"""
Hero stems: the props heard closest in the film, modelled from how they make sound instead of from one
sine and one noise. Pure standard library, seeded, bit-identical on every run.

  python3 scripts/audio/hero_stems.py            # write every stem to AUDIO/09_ORIGINAL_SYNTHESIS/
  python3 scripts/audio/hero_stems.py CANE_TAP_A # only some

Everything here is original synthesis. A verified CC0/public-domain recording with the same id
(scripts/audio/fetch_cc0_audio.py) takes its place when it has been fetched.
"""
from __future__ import annotations

import math
import os
import random
import struct
import sys
import wave
from itertools import accumulate

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, "AUDIO", "09_ORIGINAL_SYNTHESIS")
TAU = 2 * math.pi
sin, exp = math.sin, math.exp


# ── building blocks ─────────────────────────────────────────────────────────
def n_of(sec): return int(sec * SR)
def silence(sec): return [0.0] * n_of(sec)
def noise(n, rng): r = rng.random; return [2.0 * r() - 1.0 for _ in range(n)]


def biquad(x, b0, b1, b2, a1, a2):
    out, z1, z2 = [], 0.0, 0.0
    push = out.append
    for v in x:
        y = b0 * v + z1
        z1 = b1 * v - a1 * y + z2
        z2 = b2 * v - a2 * y
        push(y)
    return out


def _w(f, q):
    w = TAU * min(f, SR * 0.47) / SR
    return math.cos(w), sin(w) / (2 * q)


def bp(x, f, q=1.0):
    c, a = _w(f, q); k = 1 + a
    return biquad(x, a / k, 0.0, -a / k, -2 * c / k, (1 - a) / k)


def lp(x, f, q=0.707):
    c, a = _w(f, q); k = 1 + a; b = (1 - c) / 2 / k
    return biquad(x, b, 2 * b, b, -2 * c / k, (1 - a) / k)


def hp(x, f, q=0.707):
    c, a = _w(f, q); k = 1 + a; b = (1 + c) / 2 / k
    return biquad(x, b, -2 * b, b, -2 * c / k, (1 - a) / k)


def pink(n, rng):
    """Noise falling 3 dB per octave (Kellet)."""
    a = [0.0] * 3; out = []; r = rng.random
    for _ in range(n):
        w = 2 * r() - 1
        a[0] = 0.99765 * a[0] + w * 0.0990460; a[1] = 0.96300 * a[1] + w * 0.2965164; a[2] = 0.57000 * a[2] + w * 1.0526913
        out.append((a[0] + a[1] + a[2] + w * 0.1848) * 0.25)
    return out


def add(dst, src, at=0.0, g=1.0):
    i = max(0, n_of(at)); m = min(len(src), len(dst) - i)
    if m > 0:
        dst[i:i + m] = [d + g * s for d, s in zip(dst[i:i + m], src)]
    return dst


def mul(x, env): return [a * b for a, b in zip(x, env)]
def gain(x, g): return [v * g for v in x]


def decay(n, tau, attack=0.0008):
    k, up = exp(-1 / (tau * SR)), max(1, n_of(attack))
    e = list(accumulate(range(n - 1), lambda s, _: s * k, initial=1.0))
    for i in range(min(up, n)):
        e[i] *= i / up
    return e


def curve(points, n):
    """Smooth breakpoint envelope over n samples; points are (0..1, value)."""
    out = []; pts = sorted(points)
    for (a, va), (b, vb) in zip(pts, pts[1:]):
        m = int(b * n) - int(a * n)
        out += [va + (vb - va) * (0.5 - 0.5 * math.cos(math.pi * i / max(1, m))) for i in range(m)]
    return (out + [pts[-1][1]] * n)[:n]


def modal(sec, modes, attack=0.0004):
    """Struck object: a sum of decaying partials (hz, level, seconds to -60 dB)."""
    out = silence(sec); n = len(out)
    for f, a, t60 in modes:
        if f > SR * 0.45:
            continue
        w, k = TAU * f / SR, exp(-6.9 / (t60 * SR))
        c, y1, y2 = 2 * k * math.cos(w), 0.0, -a * sin(w) / k if k else 0.0
        kk, y1 = k * k, 0.0
        y2 = -a * sin(w) / max(k, 1e-6)
        for i in range(min(n, n_of(t60 * 1.3))):
            y = c * y1 - kk * y2
            out[i] += y
            y2, y1 = y1, y
    up = max(1, n_of(attack))
    for i in range(min(up, n)):
        out[i] *= i / up
    return out


def burst(sec, f, q, tau, rng, attack=0.001):
    n = n_of(sec)
    return mul(bp(noise(n, rng), f, q), decay(n, tau, attack))


def glide(n, freq, harmonics):
    """Tone with a per-sample frequency list and a list of harmonic levels."""
    ph = list(accumulate((TAU * f / SR for f in freq)))
    out = [0.0] * len(ph)
    for h, a in enumerate(harmonics, 1):
        if a:
            out = [o + a * sin(h * p) for o, p in zip(out, ph)]
    return out[:n]


def loopable(x, sec=0.4):
    """Folds the tail over the head at equal power so the stem repeats without a seam."""
    m = n_of(sec); head, tail = x[:m], x[-m:]
    mix = [h * math.sqrt(i / m) + t * math.sqrt(1 - i / m) for i, (h, t) in enumerate(zip(head, tail))]
    return mix + x[m:-m]


# ── footsteps and cane ──────────────────────────────────────────────────────
def step(rng, heel_hz, heel, slap_hz, slap, grit_hz, grit, toe_after, toe, scuff=0.0, click=0.0, sec=0.42):
    """Heel strike, then the sole rolling down onto the ball of the foot."""
    out = silence(sec); j = lambda a=0.08: 1 + rng.uniform(-a, a)
    add(out, modal(0.2, [(heel_hz * j(), heel, 0.09), (heel_hz * 1.9 * j(), heel * 0.4, 0.05), (heel_hz * 3.3 * j(), heel * 0.18, 0.03)], 0.002))
    add(out, burst(0.09, slap_hz * j(0.15), 0.9, 0.011, rng), 0.001, slap)
    if click:
        add(out, modal(0.06, [(1900 * j(), click, 0.022), (3150 * j(), click * 0.7, 0.014), (4700 * j(), click * 0.35, 0.009)]), 0.0005)
    at = toe_after * j(0.12)
    add(out, modal(0.14, [(heel_hz * 1.35 * j(), toe * 0.5, 0.06)], 0.002), at)
    add(out, burst(0.12, slap_hz * 1.25 * j(0.15), 0.8, 0.018, rng, 0.004), at, toe)
    if grit:
        g = silence(sec)
        for _ in range(26):
            add(g, burst(0.012, grit_hz * rng.uniform(0.7, 1.5), 2.2, 0.0016, rng, 0.0002), abs(rng.gauss(at * 0.8, 0.045)), rng.uniform(0.2, 1))
        add(out, g, 0, grit)
    if scuff:
        n = n_of(0.24); s = bp(noise(n, rng), 1500 * j(0.2), 0.7)
        add(out, mul(s, curve([(0, 0), (0.3, 1), (0.6, 0.5), (1, 0)], n)), at * 0.3, scuff)
    return out


def step_rubber_tile(rng): return step(rng, 92, 0.75, 620, 0.55, 0, 0, 0.13, 0.34, scuff=0.05)
def step_shoe_paver(rng): return step(rng, 118, 0.62, 1150, 0.55, 3300, 0.20, 0.115, 0.30, scuff=0.07, click=0.34)
def step_sandal_paver(rng): return step(rng, 105, 0.42, 1500, 0.62, 3600, 0.24, 0.10, 0.5, scuff=0.12)
def step_child_sandal(rng): return step(rng, 150, 0.30, 1900, 0.52, 4000, 0.22, 0.085, 0.42, scuff=0.10, sec=0.36)
def step_old_sandal(rng): return step(rng, 88, 0.36, 780, 0.30, 0, 0, 0.21, 0.26, scuff=0.30, sec=0.6)


def step_wet(rng):
    out = step(rng, 100, 0.4, 900, 0.4, 0, 0, 0.11, 0.3, sec=0.62)
    n = n_of(0.3)
    add(out, mul(bp(noise(n, rng), 2300, 0.6), curve([(0, 0), (0.06, 1), (0.25, 0.35), (1, 0)], n)), 0.004, 0.75)
    return add(out, droplets(0.6, 60, 900, 3200, rng, fall=True), 0.03, 0.5)


def cane_tap(rng):
    j = lambda: 1 + rng.uniform(-0.04, 0.04)
    out = silence(0.4)
    # A rubber ferrule softens the hit; the hardwood shaft rings briefly above it.
    add(out, modal(0.3, [(148 * j(), 0.55, 0.07), (412 * j(), 0.5, 0.075), (890 * j(), 0.34, 0.06), (1720 * j(), 0.16, 0.04), (2680 * j(), 0.07, 0.025)], 0.0012))
    return add(out, burst(0.05, 1100, 0.8, 0.005, rng), 0, 0.35)


# ── water ───────────────────────────────────────────────────────────────────
def droplets(sec, per_sec, f_lo, f_hi, rng, fall=False, tau=(0.002, 0.009)):
    """Drops: each is a short bubble tone whose pitch rises slightly as the bubble closes."""
    out = silence(sec); n = len(out)
    for _ in range(int(per_sec * sec)):
        u = rng.random() ** (2.2 if fall else 1)
        i = int(u * n); f = f_lo * (f_hi / f_lo) ** rng.random(); t = rng.uniform(*tau)
        a = rng.random() ** 2.5 * (1 - u if fall else 1); m = min(n - i, int(t * 6 * SR)); w = TAU * f / SR; k = 1 / (t * SR)
        for p in range(m):
            out[i + p] += a * exp(-p * k) * sin(w * p * (1 + 0.12 * p * k))
    return out


def rain_bed(sec, seed_rng, tilt, drops, body, slow=0.12):
    n = n_of(sec); rng = seed_rng
    x = noise(n, rng); lo = lp(x, tilt[0], 0.6); hi = hp(bp(x, tilt[1], 0.45), 900)
    bed = [a * 0.55 + b * 0.75 for a, b in zip(lo, hi)]
    ph = rng.random() * TAU
    bed = [v * (1 + slow * sin(TAU * i / SR * 0.31 + ph)) for i, v in enumerate(bed)]
    bed = gain(bed, body)
    for per, lo_f, hi_f, g in drops:
        add(bed, droplets(sec, per, lo_f, hi_f, rng), 0, g)
    return loopable(bed)


def rain_road(rng): return rain_bed(8, rng, (900, 5200), [(420, 1400, 6500, 0.55), (36, 500, 1500, 0.5)], 0.8)
def rain_leaves(rng): return rain_bed(8, rng, (500, 3300), [(260, 900, 3200, 0.5)], 0.6)
def rain_canvas(rng): return rain_bed(8, rng, (420, 1500), [(200, 180, 620, 0.95), (90, 900, 2600, 0.3)], 0.35)


def rain_tin(rng):
    out = rain_bed(8, rng, (700, 2800), [(60, 1500, 4000, 0.3)], 0.25); n = len(out)
    for _ in range(420):
        f = rng.choice((610, 940, 1370, 1880, 2650)) * rng.uniform(0.96, 1.04); a = rng.random() ** 2
        add(out, modal(0.05, [(f, a, 0.045), (f * 1.52, a * 0.5, 0.03)], 0.0003), rng.random() * n / SR, 0.55)
    return out


def gutter(rng):
    n = n_of(6)
    flow = bp(noise(n, rng), 620, 0.9)
    wob = [0.6 + 0.4 * sin(TAU * 2.3 * i / SR + 2 * sin(TAU * 0.7 * i / SR)) for i in range(n)]
    return loopable(add(gain(mul(flow, wob), 0.8), droplets(6, 70, 380, 1300, rng, tau=(0.006, 0.025)), 0, 0.8))


def splash(rng):
    n = n_of(0.9); out = silence(0.9)
    add(out, mul(bp(noise(n, rng), 1700, 0.5), curve([(0, 0), (0.03, 1), (0.14, 0.45), (0.5, 0.08), (1, 0)], n)), 0, 1)
    return add(out, droplets(0.85, 130, 600, 2600, rng, fall=True, tau=(0.004, 0.016)), 0.02, 0.8)


def thunder(rng):
    n = n_of(6.0); x = lp(noise(n, rng), 210, 0.6); x = lp(x, 320)
    env = [0.0] * n; peaks = [(0.04, 0.5, 0.35)] + [(rng.uniform(0.08, 0.62), rng.uniform(0.35, 1), rng.uniform(0.25, 0.8)) for _ in range(9)]
    for at, a, w in peaks:
        i0 = int(at * n); k = 1 / (w * SR); up = n_of(0.09)
        for i in range(i0, n):
            p = i - i0; env[i] += a * exp(-p * k) * (p / up if p < up else 1)
    sub = [0.5 * sin(TAU * 38 * i / SR + 3 * sin(TAU * 0.6 * i / SR)) for i in range(n)]
    out = mul([a * 6 + b * 0.18 for a, b in zip(x, sub)], env)
    return mul(out, curve([(0, 1), (0.75, 1), (1, 0)], n))


def drip(rng): return add(silence(0.2), droplets(0.05, 20, 1900, 2100, rng, tau=(0.006, 0.007)), 0, 1)


def kettle(rng):
    n = n_of(6)
    hiss = bp(noise(n, rng), 5200, 0.7)
    boil = droplets(6, 85, 240, 900, rng, tau=(0.008, 0.03))
    lid = silence(6)
    for _ in range(16):
        f = rng.uniform(2700, 2900); add(lid, modal(0.12, [(f, 0.4, 0.07), (f * 1.61, 0.25, 0.05)]), rng.random() * 5.8, rng.random())
    return loopable([a * 0.22 + b * 0.6 + c * 0.16 for a, b, c in zip(hiss, boil, lid)])


# ── engines, siren, horns ───────────────────────────────────────────────────
def engine(sec, rng, firing_hz, jitter, cylinders, pipe, knock, clatter, body=1.0, rise=None, loop=True):
    """Uneven firing pulses ringing an exhaust pipe, plus combustion knock and valve clatter."""
    n = n_of(sec); pulse, tick = [0.0] * n, [0.0] * n
    t, c = 0.0, 0
    level = [1 + rng.uniform(-0.28, 0.28) for _ in range(cylinders)]
    while t < sec:
        f = firing_hz if rise is None else firing_hz * rise(t / sec)
        i = int(t * SR); a = level[c % cylinders] * (1 + rng.uniform(-jitter * 4, jitter * 4)); m = n_of(min(0.02, 0.45 / f))
        for p in range(min(m, n - i)):
            u = p / m; pulse[i + p] += a * (sin(math.pi * u) ** 2 * (1 - 1.15 * u))
        for d in (0.0, 0.31, 0.58):
            q = i + int(d / f * SR)
            if q < n: tick[q] += rng.uniform(0.3, 1)
        t += (1 + rng.uniform(-jitter, jitter)) / f; c += 1
    out = [0.0] * n
    for f, q, g in pipe:
        out = [o + g * v for o, v in zip(out, bp(pulse, f, q))]
    gate = [min(1.0, abs(v)) for v in pulse]
    if knock:
        out = [o + knock * v for o, v in zip(out, mul(bp(noise(n, rng), 1900, 0.8), gate))]
    if clatter:
        out = [o + clatter * 9 * v for o, v in zip(out, bp(tick, 3100, 7))]
    out = [math.tanh(1.6 * body * v) for v in out]
    return loopable(out) if loop else out


PIPE_DIESEL = [(52, 1.6, 1.0), (104, 2.0, 0.9), (185, 2.2, 0.55), (420, 2.0, 0.22), (900, 1.5, 0.08)]
PIPE_CAR = [(70, 1.6, 0.9), (140, 2.0, 1.0), (300, 2.0, 0.5), (700, 1.6, 0.12)]
PIPE_AUTO = [(86, 1.6, 0.7), (190, 2.4, 1.0), (430, 2.6, 0.75), (880, 2.4, 0.4), (1650, 2.0, 0.18)]
PIPE_SCOOTER = [(120, 1.5, 0.7), (260, 2.2, 1.0), (620, 2.4, 0.6), (1250, 2.0, 0.32), (2400, 1.8, 0.14)]


def ambulance_idle(rng): return engine(8, rng, 26.0, 0.012, 4, PIPE_DIESEL, 0.30, 0.10, 1.3)
def auto_idle(rng): return engine(8, rng, 11.6, 0.035, 1, PIPE_AUTO, 0.22, 0.12, 1.5)
def scooter_run(rng): return engine(6, rng, 38.0, 0.010, 1, PIPE_SCOOTER, 0.16, 0.05, 1.4)
def auto_run(rng): return engine(6, rng, 31.0, 0.016, 1, PIPE_AUTO, 0.24, 0.10, 1.5)

def sedan_run(rng): return engine(6, rng, 52.0, 0.006, 4, PIPE_CAR, 0.05, 0.03, 0.9)


def tyre(rng, wet):
    """Rubber on tar: a low roar with tread patter; on a wet road a wide hiss of thrown water lies on top."""
    n = n_of(6); x = noise(n, rng)
    out = [a * 0.9 + b * 0.4 for a, b in zip(bp(x, 240, 0.7), bp(x, 900, 0.8))]
    out = [v * (1 + 0.16 * sin(TAU * 0.9 * i / SR) + 0.1 * sin(TAU * 7.3 * i / SR)) for i, v in enumerate(out)]
    if wet:
        spray = hp(bp(noise(n, rng), 4300, 0.45), 1200)
        out = [a * 0.6 + b * 1.1 * (1 + 0.14 * sin(TAU * 1.7 * i / SR)) for i, (a, b) in enumerate(zip(out, spray))]
        add(out, droplets(6, 160, 1800, 5200, rng), 0, 0.3)
    return loopable(out)


def bump(rng):
    """One axle over the speed breaker: a thud in the springs, then loose panels shaking."""
    out = add(silence(0.6), modal(0.35, [(rng.uniform(58, 68), 1, 0.22), (rng.uniform(118, 136), 0.5, 0.12), (310, 0.16, 0.06)], 0.004))
    for k in range(rng.randint(3, 5)):
        f = rng.uniform(900, 1300)
        add(out, modal(0.09, [(f, 0.2, 0.05), (f * 1.73, 0.14, 0.04), (f * 2.9, 0.07, 0.03)]), 0.035 + 0.045 * k + rng.uniform(0, 0.015), 0.75 ** k)
    return add(out, burst(0.12, 1500, 0.7, 0.02, rng), 0.004, 0.25)


def drop_paver(rng):
    """One heavy drop on wet stone: a tick, a small bubble and a fleck of spray."""
    out = add(silence(0.16), burst(0.03, rng.uniform(2600, 3800), 0.8, 0.003, rng, 0.0003), 0, 1)
    f = rng.uniform(900, 1700)
    return add(out, modal(0.05, [(f, 0.4, 0.03), (f * 1.9, 0.14, 0.018)]), 0.003, 1)


def siren_tail(rng):
    """Wail running down as the siren is switched off, already echoing off the buildings."""
    n = n_of(5.2); f = []
    for i in range(n):
        t = i / SR
        f.append((760 + 330 * sin(TAU * 0.33 * t + 0.9)) * (1 if t < 1.5 else max(0.36, 1 - 0.30 * (t - 1.5))))
    x = glide(n, f, [1, 0.42, 0.30, 0.16, 0.12, 0.05])
    x = mul(x, curve([(0, 0), (0.05, 0.9), (0.28, 1), (0.62, 0.3), (0.9, 0.03), (1, 0)], n))
    out = x[:]
    for ms, g in ((140, 0.5), (290, 0.36), (460, 0.26), (700, 0.17)):
        add(out, lp(x, 1500), ms / 1000, g)
    return bp(out, 900, 0.5)


def horn(rng, tones, lengths, gap):
    out = silence(sum(lengths) + gap * len(lengths) + 0.05); at = 0.0
    for L in lengths:
        n = n_of(L)
        x = [0.0] * n
        for f in tones:
            x = [a + b for a, b in zip(x, glide(n, [f * (1 - 0.02 * exp(-i / 900)) for i in range(n)], [1, 0.8, 0.65, 0.5, 0.34, 0.24, 0.15, 0.08]))]
        x = [math.tanh(0.8 * v) for v in x]
        add(out, mul(bp(x, 1500, 0.4), curve([(0, 0), (0.05, 1), (0.9, 0.95), (1, 0)], n)), at); at += L + gap
    return out


def horn_auto(rng): return horn(rng, (392, 466), (0.16, 0.30), 0.09)
def horn_far(rng): return horn(rng, (420, 505), (0.42,), 0.05)


# ── birds ───────────────────────────────────────────────────────────────────
def sparrow(rng, count=4):
    out = silence(0.24 * count + 0.2)
    at = 0.02
    for _ in range(count):
        L = rng.uniform(0.055, 0.10); n = n_of(L); base = rng.uniform(3000, 3500); top = base * rng.uniform(1.35, 1.7)
        f = [base + (top - base) * sin(math.pi * min(1, (i / n) * 1.12)) ** 1.4 for i in range(n)]
        am = [0.75 + 0.25 * sin(TAU * 95 * i / SR) for i in range(n)]
        add(out, mul(mul(glide(n, f, [1, 0.32, 0.12]), am), curve([(0, 0), (0.12, 1), (0.6, 0.75), (1, 0)], n)), at, rng.uniform(0.6, 1))
        at += L + rng.uniform(0.07, 0.19)
    return out


def pigeon_coo(rng):
    out = silence(2.3); at = 0.03
    for L, f0, f1, g in ((0.26, 300, 330, 0.55), (0.62, 325, 420, 1.0), (0.42, 385, 330, 0.8), (0.34, 330, 300, 0.5)):
        n = n_of(L); f = [f0 + (f1 - f0) * sin(math.pi * 0.5 * i / n) + 7 * sin(TAU * 24 * i / SR) for i in range(n)]
        x = mul(glide(n, f, [1, 0.24, 0.10, 0.03]), [0.68 + 0.32 * sin(TAU * 24 * i / SR) for i in range(n)])
        air = gain(bp(noise(n, rng), 480, 2.0), 0.10)
        add(out, mul([a + b for a, b in zip(x, air)], curve([(0, 0), (0.18, 1), (0.7, 0.85), (1, 0)], n)), at, g); at += L + 0.06
    return out


def crow(rng):
    out = silence(1.7); at = 0.02
    for L in (0.34, 0.30, 0.36):
        n = n_of(L); base = rng.uniform(500, 560)
        f = [base * (1 + 0.12 * sin(math.pi * i / n) - 0.10 * i / n) * (1 + rng.uniform(-0.03, 0.03)) for i in range(n)]
        x = glide(n, f, [0.5, 0.8, 1, 0.85, 0.6, 0.4, 0.25, 0.15])
        x = [a + b for a, b in zip(x, gain(noise(n, rng), 0.5))]
        x = add(bp(x, 1500, 1.4), bp(x, 2700, 2.0), 0, 0.6)
        add(out, mul(mul(x, [0.7 + 0.3 * sin(TAU * 62 * i / SR) for i in range(n)]), curve([(0, 0), (0.1, 1), (0.7, 0.8), (1, 0)], n)), at, rng.uniform(0.75, 1)); at += L + 0.2
    return out


def bulbul(rng):
    out = silence(1.3); at = 0.02
    for f0, f1, L in ((1900, 2500, 0.10), (2700, 2150, 0.12), (2300, 2900, 0.09), (2600, 1800, 0.18)):
        n = n_of(L); f = [f0 + (f1 - f0) * (i / n) ** 0.8 for i in range(n)]
        add(out, mul(glide(n, f, [1, 0.2, 0.07]), curve([(0, 0), (0.2, 1), (0.7, 0.8), (1, 0)], n)), at, rng.uniform(0.7, 1)); at += L + rng.uniform(0.04, 0.09)
    return out


def wingbeat(rng):
    n = n_of(0.15)
    x = add(bp(noise(n, rng), 330, 0.8), bp(noise(n, rng), 1900, 0.7), 0, 0.35)
    return mul(x, curve([(0, 0), (0.22, 1), (0.5, 0.35), (1, 0)], n))


# ── cups, steel, bell ───────────────────────────────────────────────────────
def glass_clink(rng):
    f = rng.uniform(2350, 2650)
    out = modal(0.55, [(f, 0.8, 0.30), (f * 2.17, 0.5, 0.20), (f * 3.71, 0.3, 0.12), (f * 5.2, 0.14, 0.07)])
    return add(out, burst(0.02, 5000, 0.8, 0.0015, rng), 0, 0.5)


def glass_set(rng):
    f = rng.uniform(1650, 1850)
    out = modal(0.4, [(210, 0.6, 0.06), (460, 0.35, 0.05), (f, 0.35, 0.10), (f * 2.3, 0.18, 0.07), (f * 3.9, 0.08, 0.04)], 0.0008)
    return add(out, burst(0.04, 1500, 0.8, 0.004, rng), 0.0, 0.4)


def steel_touch(rng):
    f = rng.uniform(1480, 1720)
    out = silence(1.1)
    for at, g in ((0.0, 1), (0.055, 0.35)):
        add(out, modal(1.0, [(f, 0.5, 0.75), (f * 1.012, 0.35, 0.6), (f * 2.63, 0.42, 0.55), (f * 4.41, 0.26, 0.35), (f * 6.4, 0.12, 0.2)]), at, g)
    return add(out, burst(0.02, 6000, 0.7, 0.0012, rng), 0, 0.35)


def school_bell(rng):
    out = silence(3.4); f = 1240
    modes = [(f * 0.5, 0.25, 1.3), (f, 0.8, 1.6), (f * 1.006, 0.5, 1.5), (f * 1.51, 0.35, 1.0), (f * 2.02, 0.45, 0.8), (f * 2.74, 0.35, 0.6), (f * 3.8, 0.22, 0.35), (f * 5.1, 0.12, 0.2)]
    one = modal(1.9, modes)
    for k in range(9):
        add(out, one, k * 0.165 + rng.uniform(-0.008, 0.008), rng.uniform(0.6, 1))
    return mul(out, curve([(0, 1), (0.7, 1), (1, 0)], len(out)))


def monitor_beep(rng):
    n = n_of(0.16)
    return mul(glide(n, [988.0] * n, [1, 0.12, 0.05]), curve([(0, 0), (0.08, 1), (0.85, 1), (1, 0)], n)) + silence(0.02)


# ── clocks, fan, room ───────────────────────────────────────────────────────
def clock(rng, k):
    out = modal(0.12, [(2350 * k, 0.5, 0.018), (3900 * k, 0.45, 0.014), (6100 * k, 0.25, 0.009), (720 * k, 0.3, 0.03), (310 * k, 0.16, 0.045)], 0.0002)
    return add(out, modal(0.05, [(3300 * k, 0.3, 0.008)], 0.0002), 0.012, 0.6)


def fan_blade(rng):
    """One blade passing overhead: a soft push of air."""
    n = n_of(0.62)
    x = add(lp(noise(n, rng), 420, 0.6), bp(noise(n, rng), 900, 0.6), 0, 0.35)
    return mul(x, curve([(0, 0), (0.45, 1), (1, 0)], n))


def fan_motor(rng):
    n = n_of(6)
    hum = [0.6 * sin(TAU * 100 * i / SR) + 0.3 * sin(TAU * 200 * i / SR + 0.4) + 0.1 * sin(TAU * 300 * i / SR + 1) for i in range(n)]
    air = lp(noise(n, rng), 600, 0.6)
    return loopable([0.25 * a + 0.9 * b for a, b in zip(hum, air)])


def ac_unit(rng):
    n = n_of(6)
    hum = [0.5 * sin(TAU * 49.2 * i / SR) + 0.6 * sin(TAU * 98.4 * i / SR) + 0.22 * sin(TAU * 147.6 * i / SR) + 0.14 * sin(TAU * 344 * i / SR) for i in range(n)]
    return loopable([0.35 * a + 0.9 * b for a, b in zip(hum, lp(noise(n, rng), 900, 0.6))])


def room_tone(rng):
    x = pink(n_of(8), rng)
    return loopable(lp(hp(x, 40), 700, 0.5))


def city_far(rng):
    """Distant traffic: low rumble with slow swells of passing vehicles, no single one readable."""
    n = n_of(12); low = lp(pink(n, rng), 260, 0.6); mid = bp(pink(n, rng), 640, 0.6)
    p = [rng.random() * TAU for _ in range(4)]
    sw = [0.62 + 0.2 * sin(TAU * i / SR * 0.17 + p[0]) + 0.14 * sin(TAU * i / SR * 0.29 + p[1]) for i in range(n)]
    sx = [0.5 + 0.25 * sin(TAU * i / SR * 0.23 + p[2]) + 0.2 * sin(TAU * i / SR * 0.11 + p[3]) for i in range(n)]
    return loopable([a * u * 1.4 + b * v * 0.5 for a, b, u, v in zip(low, mid, sw, sx)], 1.0)


def leaves(rng):
    """Neem canopy: thousands of small leaf touches carried on slow gusts."""
    n = n_of(9); x = noise(n, rng); air = bp(x, 2600, 0.45); hiss = bp(x, 5600, 0.6)
    p = [rng.random() * TAU for _ in range(3)]
    # The Tree shader sways at 1.7 and 4.3 rad/s; the gusts share those rates.
    g = [max(0.08, 0.45 + 0.27 * sin(1.7 * i / SR + p[0]) + 0.13 * sin(4.3 * i / SR + p[1]) + 0.2 * sin(0.6 * i / SR + p[2])) for i in range(n)]
    out = [(a * 0.8 + b * 0.5 * v) * v for a, b, v in zip(air, hiss, g)]
    for _ in range(420):
        t = rng.random() * 8.9
        add(out, burst(0.012, rng.uniform(2500, 7000), 1.6, 0.002, rng, 0.0004), t, 0.35 * rng.random() * g[int(t * SR)])
    return loopable(out)


def murmur(rng, voices, base, sec=9):
    """A crowd with no words: voiced syllable shapes with random vowels, smeared by distance."""
    n = n_of(sec); out = [0.0] * n
    vowels = ((700, 1150), (420, 1900), (330, 2200), (480, 900), (600, 1500))
    for v in range(voices):
        f0 = base * rng.uniform(0.72, 1.7); t = rng.random()
        while t < sec - 0.5:
            L = rng.uniform(0.12, 0.27); m = n_of(L); a, b = rng.choice(vowels); bend = rng.uniform(-0.12, 0.1)
            src = glide(m, [f0 * (1 + bend * i / m) for i in range(m)], [1, 0.7, 0.55, 0.45, 0.36, 0.28, 0.22, 0.16, 0.12, 0.08])
            syl = add(bp(src, a, 4), bp(src, b, 6), 0, 0.5)
            add(out, mul(syl, curve([(0, 0), (0.3, 1), (0.65, 0.8), (1, 0)], m)), t, rng.uniform(0.3, 1))
            t += L * rng.uniform(0.85, 1.25) + (rng.uniform(0.3, 1.1) if rng.random() < 0.17 else 0)
    smear = out[:]
    for ms, g in ((37, 0.6), (71, 0.5), (113, 0.4), (171, 0.28)):
        add(smear, out, ms / 1000, g)
    return loopable(lp(smear, 1500))


# ── cloth, paper, wood ──────────────────────────────────────────────────────
def cloth(rng, sec, f, shape, flutter=0.0):
    n = n_of(sec); x = add(bp(noise(n, rng), f, 0.6), bp(noise(n, rng), f * 2.7, 0.8), 0, 0.4)
    slow = lp(noise(n, rng), 22); peak = max(map(abs, slow)) or 1
    tex = [max(0.0, 0.55 + 0.9 * v / peak) for v in slow]
    if flutter:
        p = rng.random() * TAU
        tex = [t * (1 - 0.55 + 0.55 * abs(sin(math.pi * flutter * i / SR + p)) ** 3) for i, t in enumerate(tex)]
    return mul(mul(x, tex), curve(shape, n))


def cloth_shift(rng): return cloth(rng, 0.7, rng.uniform(1500, 2100), [(0, 0), (0.3, 1), (0.55, 0.45), (1, 0)])
def curtain_gust(rng): return cloth(rng, 1.9, rng.uniform(650, 850), [(0, 0), (0.42, 1), (0.6, 0.6), (1, 0)])


def sheet_flap(rng):
    out = cloth(rng, 1.3, 700, [(0, 0), (0.3, 0.7), (0.6, 0.4), (1, 0)], 6)
    for at in (0.24, 0.24 + rng.uniform(0.15, 0.22)):
        add(out, burst(0.12, 380, 0.7, 0.022, rng, 0.004), at, rng.uniform(0.5, 0.9))
    return out


def awning_flap(rng):
    out = cloth(rng, 1.0, 420, [(0, 0), (0.25, 0.7), (0.5, 0.35), (1, 0)], 5)
    return add(out, add(burst(0.2, 190, 0.8, 0.04, rng, 0.005), burst(0.1, 900, 0.7, 0.012, rng, 0.003), 0, 0.4), 0.2, 1.0)


def ring_clink(rng):
    f = rng.uniform(3900, 4500)
    out = silence(0.4)
    for at, g in ((0, 1), (0.07, 0.5), (0.11, 0.3)):
        add(out, modal(0.25, [(f, 0.5, 0.12), (f * 1.58, 0.35, 0.09), (f * 2.3, 0.2, 0.05)]), at * rng.uniform(0.8, 1.2), g)
    return out


def pencil(rng):
    """One stroke of a pen across paper on a wooden desk."""
    n = n_of(0.5); x = add(bp(noise(n, rng), 3400, 0.8), bp(noise(n, rng), 420, 1.0), 0, 0.35)
    grain = [0.6 + 0.4 * rng.random() for _ in range(n // 90 + 1)]
    return mul([v * grain[i // 90] for i, v in enumerate(x)], curve([(0, 0), (0.25, 1), (0.7, 0.85), (1, 0)], n))


def chalk(rng):
    n = n_of(0.42); out = silence(0.5)
    add(out, modal(0.06, [(1250, 0.5, 0.03), (2600, 0.4, 0.02), (4100, 0.2, 0.01)]), 0)
    x = add(bp(noise(n, rng), 2900, 1.0), bp(noise(n, rng), 6200, 1.0), 0, 0.5)
    return add(out, mul(x, curve([(0, 0), (0.1, 1), (0.8, 0.7), (1, 0)], n)), 0.012, 0.55)


def paper_slide(rng):
    out = cloth(rng, 0.75, 2900, [(0, 0), (0.2, 0.8), (0.45, 0.35), (0.7, 0.7), (1, 0)])
    for _ in range(14):
        add(out, burst(0.02, rng.uniform(2200, 6000), 1.2, 0.0025, rng), rng.uniform(0.08, 0.6), rng.uniform(0.2, 0.7))
    return out


def creak(rng, sec, f0, f1, rate, body):
    """Stick-slip: the joint sticks and lets go many times a second, ringing the wood around it."""
    n = n_of(sec); x = [0.0] * n; t = 0.02
    while t < sec - 0.04:
        u = t / sec; x[int(t * SR)] += (0.5 + 0.5 * rng.random()) * sin(math.pi * u) ** 0.7
        t += (1 + rng.uniform(-0.22, 0.22)) / (rate * (0.75 + 0.6 * sin(math.pi * u)))
    out = [0.0] * n
    for k, g in body:
        out = [a + g * b for a, b in zip(out, bp(x, (f0 + f1) / 2 * k, 14))]
    return mul(out, curve([(0, 0), (0.15, 1), (0.8, 0.8), (1, 0)], n))


def wood_creak(rng): return creak(rng, 0.9, 340, 420, 48, ((1, 1), (2.3, 0.6), (4.1, 0.35)))
def hinge_creak(rng): return creak(rng, 1.7, 620, 900, 95, ((1, 1), (1.9, 0.8), (3.2, 0.5), (5.3, 0.25)))


def door_latch(rng):
    out = silence(0.6)
    for at, g, k in ((0.0, 0.5, 1.2), (0.085, 1.0, 1.0)):
        add(out, modal(0.3, [(430 * k, 0.5, 0.07), (1180 * k, 0.5, 0.08), (2370 * k, 0.4, 0.06), (3900 * k, 0.25, 0.04)]), at, g)
        add(out, burst(0.03, 2500, 0.8, 0.003, rng), at, g * 0.5)
    return add(out, modal(0.3, [(85, 0.7, 0.12), (160, 0.4, 0.08)], 0.002), 0.09)


def ramp_unfold(rng):
    out = silence(2.6)
    add(out, creak(rng, 1.4, 900, 1300, 60, ((1, 1), (2.1, 0.6), (3.4, 0.4))), 0.0, 1.4)
    for _ in range(9):
        f = rng.uniform(700, 1100); add(out, modal(0.4, [(f, 0.3, 0.2), (f * 2.4, 0.25, 0.14), (f * 4.4, 0.12, 0.08)]), rng.uniform(0.1, 1.4), rng.uniform(0.2, 0.6))
    add(out, modal(1.0, [(74, 1.0, 0.18), (310, 0.5, 0.3), (742, 0.4, 0.45), (1610, 0.3, 0.35), (2950, 0.15, 0.2)], 0.0015), 1.55, 1.1)
    return add(out, burst(0.12, 240, 0.7, 0.03, rng), 1.55, 0.9)


def trolley_roll(rng):
    n = n_of(5); x = add(lp(noise(n, rng), 260, 0.7), bp(noise(n, rng), 1300, 0.8), 0, 0.14)
    out = gain(x, 0.9); t = 0.1
    while t < 4.8:
        add(out, modal(0.2, [(120, 0.5, 0.08), (1450, 0.10, 0.10), (2650, 0.06, 0.08)], 0.001), t, rng.uniform(0.4, 0.9)); t += 0.55 * rng.uniform(0.95, 1.05)
    return loopable(out)


# ── breath, cry, tension ────────────────────────────────────────────────────
def newborn_cry(rng):
    """Voiced wail shaped by a small vocal tract, with the quick breath between cries."""
    out = silence(7.2); at = 0.05
    for L, peak in ((0.85, 470), (1.05, 510), (0.95, 495), (1.15, 525), (0.8, 480)):
        n = n_of(L); vib = rng.uniform(5.5, 7)
        f = [peak * (0.80 + 0.20 * sin(math.pi * min(1, i / n * 1.25)) ** 0.6 - 0.10 * (i / n) ** 3) * (1 + 0.012 * sin(TAU * vib * i / SR)) for i in range(n)]
        src = [a + 0.10 * b for a, b in zip(glide(n, f, [1, 0.9, 0.75, 0.62, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1]), noise(n, rng))]
        x = [0.0] * n
        for hz, q, g in ((1050, 2.2, 1.0), (3000, 3.0, 0.55), (4600, 3.5, 0.25)):
            x = [a + g * b for a, b in zip(x, bp(src, hz, q))]
        add(out, mul(x, curve([(0, 0), (0.12, 1), (0.6, 0.9), (0.85, 0.4), (1, 0)], n)), at, rng.uniform(0.75, 1))
        m = n_of(0.22)
        add(out, mul(bp(noise(m, rng), 1700, 1.2), curve([(0, 0), (0.6, 1), (1, 0)], m)), at + L + 0.08, 0.12)
        at += L + 0.42
    return out


def newborn_breath(rng):
    n = n_of(1.0); x = add(bp(noise(n, rng), 1500, 0.9), bp(noise(n, rng), 3400, 1.2), 0, 0.4)
    return mul(x, curve([(0, 0), (0.3, 1), (0.6, 0.4), (1, 0)], n))


def heartbeat(rng):
    out = silence(0.8)
    for at, f0, f1, g in ((0.0, 62, 40, 1.0), (0.24, 54, 36, 0.62)):
        n = n_of(0.24); f = [f1 + (f0 - f1) * exp(-i / (0.05 * SR)) for i in range(n)]
        add(out, mul(glide(n, f, [1, 0.35, 0.14]), curve([(0, 0), (0.1, 1), (0.45, 0.35), (1, 0)], n)), at, g)
    return out


def tension_bed(rng):
    """Low beating partials that never resolve; felt more than heard."""
    n = n_of(14); t = [i / SR for i in range(n)]
    out = [0.0] * n
    for f, a, r, p in ((41.2, 1, 0.07, 0), (41.75, 0.8, 0.05, 1), (61.9, 0.5, 0.09, 2), (82.7, 0.28, 0.06, 0.5), (123.9, 0.12, 0.11, 3), (175.0, 0.05, 0.08, 1.7)):
        out = [o + a * (0.7 + 0.3 * sin(TAU * r * s + p)) * sin(TAU * f * s) for o, s in zip(out, t)]
    air = bp(pink(n, rng), 300, 0.8)
    return loopable([a + 0.5 * b for a, b in zip(out, air)], 1.5)


V4, V3 = "ABCD", "ABC"
HERO = {}
def _reg(name, fn, about, variants="", peak=0.7):
    for v in variants or [""]:
        HERO[f"{name}_{v}" if v else name] = (fn, about, peak)


_reg("STEP_RUBBER_TILE", step_rubber_tile, "Rubber sole on glazed tile", V4)
_reg("STEP_SHOE_PAVER", step_shoe_paver, "Leather shoe on paver blocks", V4)
_reg("STEP_SANDAL_PAVER", step_sandal_paver, "Sandal on paver blocks", V4)
_reg("STEP_CHILD_SANDAL", step_child_sandal, "Small sandal on courtyard pavers", V4)
_reg("STEP_OLD_SANDAL", step_old_sandal, "Slow shuffling sandal on terrazzo", V4)
_reg("STEP_WET", step_wet, "Step on wet pavers", V4)
_reg("CANE_TAP", cane_tap, "Rubber-tipped hardwood cane on terrazzo", V3)
_reg("RAIN_ROAD", rain_road, "Steady rain on asphalt")
_reg("RAIN_LEAVES", rain_leaves, "Rain in a neem canopy")
_reg("RAIN_CANVAS", rain_canvas, "Rain on stretched canvas")
_reg("RAIN_TIN", rain_tin, "Rain on thin sheet metal")
_reg("GUTTER", gutter, "Water running into a drain grate")
_reg("SPLASH", splash, "Shallow puddle splash", V3)
_reg("THUNDER", thunder, "Distant rolling thunder", V3)
_reg("DRIP", drip, "Drop in an infusion chamber", V3)
_reg("KETTLE", kettle, "Kettle simmering")
_reg("AMBULANCE_IDLE", ambulance_idle, "Four-cylinder diesel idle")
_reg("AUTO_IDLE", auto_idle, "Single-cylinder auto-rickshaw idle")
_reg("AUTO_RUN", auto_run, "Auto-rickshaw at speed")
_reg("SCOOTER_RUN", scooter_run, "Scooter at speed")
_reg("SEDAN_RUN", sedan_run, "Small car at town speed")
_reg("TYRE_DRY", lambda r: tyre(r, False), "Tyres on dry tar")
_reg("TYRE_WET", lambda r: tyre(r, True), "Tyres on a wet road")
_reg("BUMP", bump, "One axle over a speed breaker", V3)
_reg("DROP_PAVER", drop_paver, "Roof drip landing on wet pavers", V4)
_reg("SIREN_TAIL", siren_tail, "Siren winding down, echoing")
_reg("HORN_AUTO", horn_auto, "Auto-rickshaw double horn")
_reg("HORN_FAR", horn_far, "Single car horn")
_reg("SPARROW", sparrow, "House sparrow chirps", V3)
_reg("PIGEON_COO", pigeon_coo, "Rock pigeon coo", V3)
_reg("CROW", crow, "House crow", V3)
_reg("BULBUL", bulbul, "Red-vented bulbul phrase", V3)
_reg("WINGBEAT", wingbeat, "One pigeon wingbeat", V4)
_reg("GLASS_CLINK", glass_clink, "Small tea glasses touching", V3)
_reg("GLASS_SET", glass_set, "Tea glass set on wood", V3)
_reg("STEEL_TOUCH", steel_touch, "Steel tumbler touched", V3)
_reg("SCHOOL_BELL", school_bell, "Hand-struck brass school bell")
_reg("MONITOR_BEEP", monitor_beep, "Patient monitor beep")
_reg("FAN_BLADE", fan_blade, "Ceiling-fan blade passing", V3)
_reg("FAN_MOTOR", fan_motor, "Ceiling-fan motor hum")
_reg("AC_UNIT", ac_unit, "Air-conditioner outdoor unit")
_reg("ROOM_TONE", room_tone, "Quiet room")
_reg("CITY_FAR", city_far, "Distant city traffic")
_reg("LEAVES", leaves, "Neem leaves in light wind")
_reg("CLOTH_SHIFT", cloth_shift, "Cotton clothing moving", V4)
_reg("CURTAIN_GUST", curtain_gust, "Curtain lifting in a gust", V4)
_reg("RING_CLINK", ring_clink, "Curtain rings on a brass rod", V3)
_reg("SHEET_FLAP", sheet_flap, "Washing flapping on a line", V4)
_reg("AWNING_FLAP", awning_flap, "Canvas awning flap", V3)
_reg("PENCIL", pencil, "Pen stroke on paper", V4)
_reg("CHALK", chalk, "Chalk stroke on board", V4)
_reg("PAPER_SLIDE", paper_slide, "Hand and paper sliding on a desk", V3)
_reg("WOOD_CREAK", wood_creak, "Chair or bench creak", V3)
_reg("HINGE_CREAK", hinge_creak, "Vehicle door hinge")
_reg("DOOR_LATCH", door_latch, "Vehicle door latch")
_reg("RAMP_UNFOLD", ramp_unfold, "Aluminium ramp unfolding")
_reg("TROLLEY_ROLL", trolley_roll, "Trolley wheels on tile joints")
_reg("NEWBORN_CRY", newborn_cry, "Newborn cry")
_reg("NEWBORN_BREATH", newborn_breath, "Sleeping newborn breath", V3)
_reg("HEARTBEAT", heartbeat, "Low double pulse")
_reg("TENSION_BED", tension_bed, "Low unresolved drone")
HERO["CLOCK_TICK"] = (lambda r: clock(r, 1.0), "Wall clock tick", 0.7)
HERO["CLOCK_TOCK"] = (lambda r: clock(r, 0.86), "Wall clock tock", 0.7)
HERO["MURMUR_STREET"] = (lambda r: murmur(r, 7, 128), "Wordless street murmur", 0.7)
HERO["MURMUR_CLASS"] = (lambda r: murmur(r, 9, 250), "Wordless classroom murmur", 0.7)


def kitchen_far(rng):
    """Cutlery and tumblers handled in the next room."""
    out = silence(4.5)
    for at in (0.3, 1.25, 1.5, 2.7, 3.6):
        add(out, steel_touch(rng), at, rng.uniform(0.5, 1.0))
    return out


def cricket_chorus(rng):
    """Tree and field crickets after rain: each insect keeps its own pitch, pulse rate and rest."""
    sec = 8; out = silence(sec)
    for k in range(7):
        f, near = rng.uniform(4100, 5200), rng.uniform(0.25, 1.0) ** 1.6
        rate, pulses, every = rng.uniform(26, 34), rng.choice((3, 4, 5)), sec / rng.choice((9, 11, 13, 16))
        m = n_of(0.017); chirp = silence(pulses / rate + 0.03)
        for p in range(pulses):
            tone = glide(m, [f * (1.02 - 0.04 * i / m) for i in range(m)], [1, 0.12])
            add(chirp, mul(tone, curve([(0, 0), (0.3, 1), (0.6, 0.9), (1, 0)], m)), p / rate, 0.6 + 0.4 * p / pulses)
        t = rng.random() * every
        while t < sec - 0.25:
            add(out, chirp, t, near * rng.uniform(0.8, 1)); t += every
    return loopable(out)


HERO["CRICKET_CHORUS"] = (cricket_chorus, "Crickets after rain", 0.7)
HERO["RAIN_ROOF"] = (rain_canvas, "Rain on a porch roof", 0.7)
HERO["KITCHEN_FAR"] = (kitchen_far, "Cutlery handled in the next room", 0.7)


def render(stem_id):
    fn, _, peak = HERO[stem_id]
    seed = sum((i + 1) * ord(c) * 131 for i, c in enumerate(stem_id))
    x = fn(random.Random(seed))
    # Remove any constant offset: loops by their mean, one-shots by a filter so their silent tail stays silent.
    mean = sum(x) / len(x) if stem_id in LOOPS else 0.0
    x = [v - mean for v in x] if mean else hp(x, 24)
    top = max(map(abs, x)) or 1.0
    x = [v * peak / top for v in x]
    m = min(len(x) // 4, 96)
    if stem_id not in LOOPS:
        for i in range(m):
            x[-1 - i] *= i / m
    return x


LOOPS = {"CRICKET_CHORUS", "RAIN_ROAD", "RAIN_ROOF", "RAIN_LEAVES", "RAIN_CANVAS", "RAIN_TIN", "GUTTER", "KETTLE", "AMBULANCE_IDLE", "AUTO_IDLE", "AUTO_RUN", "SCOOTER_RUN", "SEDAN_RUN", "TYRE_DRY", "TYRE_WET", "FAN_MOTOR", "AC_UNIT", "ROOM_TONE", "CITY_FAR", "LEAVES", "TROLLEY_ROLL", "TENSION_BED", "MURMUR_STREET", "MURMUR_CLASS"}


def write_wav(path, x, channels=1):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".part"
    with wave.open(tmp, "wb") as w:
        w.setnchannels(channels); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(struct.pack(f"<{len(x)}h", *[max(-32767, min(32767, round(v * 32767))) for v in x]))
    os.replace(tmp, path)


def path_of(stem_id): return os.path.join(OUT_DIR, f"{stem_id}.wav")


def main():
    for s in sys.argv[1:] or HERO:
        write_wav(path_of(s), render(s))
    print(f"{len(sys.argv[1:] or HERO)} hero stems written to AUDIO/09_ORIGINAL_SYNTHESIS/")


if __name__ == "__main__":
    main()
