#!/usr/bin/env python3
"""
PROJECT: A LIFE IN MOTION — Native 7.1 Surround Spatial Audio Renderer
Pure Python 3.12 stdlib (no external deps required).

Outputs:
  1. True 8-channel 48kHz 16-bit PCM WAV (SMPTE/ITU 7.1 order):
     FL (-30°), FR (+30°), FC (0°), LFE (<110Hz), BL (-150°), BR (+150°), SL (-90°), SR (+90°)
  2. Honest Stereo Downmix WAV (--downmix-stereo) for headphone/laptop preview.

Models world-space relative position, inverse-square distance attenuation,
air absorption + wall/door occlusion low-pass damping, subtle Doppler pitch
shift, and environment-specific multi-tap early reflections.

Three ways to drive it:
  --manifest AUDIO/spatial_manifest.json --sequence ...   straight-line test sequences (this file's CLI)
  a sequence whose listenerPath has `segments` (schema 2.1) goes through the cue renderer below, with its
  silence gate, layers, buses and synth recipes; older sequences keep the original straight-line renderer
  render_cue_scene(scene, load_stem, rooms)                   AUDIO/scene_cues.json, derived from the 3D scenes;
                                                          used by scripts/audio/render_mixes.py

NOTE: Placeholder procedural synth generators produce clean test signals so
the 7.1 pipeline is immediately testable offline. Drop licensed WAV field
recordings into each source's 'wavFile' field for final theatrical mixing.
"""
import argparse
import json
import math
import os
import random
import struct
import wave
from array import array

SR = 48000
SPEED_OF_SOUND = 343.0
CH_ORDER = ["FL", "FR", "FC", "LFE", "BL", "BR", "SL", "SR"]
SPEAKER_AZ = {
    0: -30.0,   # FL
    1: 30.0,    # FR
    2: 0.0,     # FC
    4: -150.0,  # BL
    5: 150.0,   # BR
    6: -90.0,   # SL
    7: 90.0,    # SR
}


def lerp(a: float, b: float, u: float) -> float:
    return a + (b - a) * u


def lerp_vec(a, b, u):
    return (lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u))


def angular_diff_deg(a: float, b: float) -> float:
    d = (a - b + 180.0) % 360.0 - 180.0
    return abs(d)


def compute_vbap_7ch(azimuth_deg: float):
    """Smooth constant-power angular panning weights across the 7 horizontal speakers."""
    weights = [0.0] * 8
    raw = []
    for ch, sp_az in SPEAKER_AZ.items():
        diff = angular_diff_deg(azimuth_deg, sp_az)
        if diff < 65.0:
            w = math.cos((diff / 65.0) * (math.pi / 2.0))
            raw.append((ch, w))
    if not raw:
        weights[2] = 1.0
        return weights
    norm = math.sqrt(sum(w * w for _, w in raw)) or 1.0
    for ch, w in raw:
        weights[ch] = w / norm
    return weights


def distance_gain(ref_d: float, rolloff: float, dist: float) -> float:
    return ref_d / (ref_d + rolloff * max(0.0, dist - 0.5))


def occlusion_cutoff(occ: float, dist: float) -> float:
    """Air absorption plus wall/door damping, as a low-pass corner in Hz."""
    return max(280.0, 14000.0 * (1.0 - occ * 0.94) / (1.0 + dist * 0.04))


def occlusion_gain(occ: float) -> float:
    return 1.0 - occ * 0.55


def fold_to_stereo(f):
    """7.1 frame (or 8 channel samples) to stereo."""
    return (
        f[0] + 0.707 * f[2] + 0.707 * f[6] + 0.5 * f[4] + 0.3 * f[3],
        f[1] + 0.707 * f[2] + 0.707 * f[7] + 0.5 * f[5] + 0.3 * f[3],
    )


def synth_source_sample(stype: str, t_local: float, dur: float, phase: float, rng: random.Random) -> float:
    if stype == "hvac_hum":
        return 0.55 * math.sin(phase) + 0.25 * math.sin(phase * 2.0) + rng.uniform(-0.18, 0.18)
    if stype == "footsteps":
        step = (t_local * 1.45) % 1.0
        env = math.exp(-step * 28.0)
        return env * (0.65 * math.sin(phase * 2.0) + 0.35 * rng.uniform(-1.0, 1.0))
    if stype == "newborn_cry_placeholder":
        # Soft breath-gated vocal formant placeholder (replace with licensed recording via wavFile)
        phrase = (t_local * 0.62) % 1.0
        gate = math.sin(min(1.0, phrase / 0.68) * math.pi) ** 1.6 if phrase < 0.68 else 0.0
        vib = 1.0 + 0.03 * math.sin(t_local * 34.0)
        return gate * (0.55 * math.sin(phase * vib) + 0.28 * math.sin(phase * 2.02 * vib) + 0.12 * rng.uniform(-1, 1))
    if stype == "engine_idle":
        pulse = 0.7 + 0.3 * math.sin(t_local * 2 * math.pi * 16.0)
        return pulse * (0.6 * math.sin(phase) + 0.25 * math.sin(phase * 2.0) + 0.15 * rng.uniform(-1, 1))
    if stype == "motorcycle_pass":
        pulse = 0.65 + 0.35 * math.sin(phase * 0.5)
        return pulse * (0.55 * math.sin(phase) + 0.25 * math.sin(phase * 1.98) + 0.2 * rng.uniform(-1, 1))
    if stype == "bird_chirp":
        cyc = (t_local % 2.8)
        if 0.2 < cyc < 0.34 or 0.4 < cyc < 0.52:
            env = math.sin(((cyc % 0.14) / 0.14) * math.pi)
            return env * math.sin(phase * (1.0 + 0.25 * math.sin(t_local * 55.0)))
        return 0.0
    if stype == "rain_bed":
        return rng.uniform(-0.85, 0.85)
    return 0.0


def base_freq_for(stype: str) -> float:
    return {
        "hvac_hum": 64.0,
        "footsteps": 95.0,
        "newborn_cry_placeholder": 465.0,
        "engine_idle": 52.0,
        "motorcycle_pass": 88.0,
        "bird_chirp": 2650.0,
        "rain_bed": 1000.0,
    }.get(stype, 220.0)


def load_wav_mono(wav_path: str) -> list[float]:
    """Loads a 16-bit or 24-bit PCM mono/stereo WAV file into normalized float samples [-1, 1]."""
    with wave.open(wav_path, "rb") as wf:
        ch = wf.getnchannels()
        n_frames = wf.getnframes()
        width = wf.getsampwidth()
        raw = wf.readframes(n_frames)
    if width == 3:  # keep the top 16 bits of each little-endian 24-bit sample
        top = bytearray(len(raw) // 3 * 2)
        top[0::2], top[1::2] = raw[1::3], raw[2::3]
        raw = bytes(top)
    total = struct.unpack(f"<{n_frames * ch}h", raw)
    if ch == 1:
        return [s / 32768.0 for s in total]
    return [sum(total[i * ch : (i + 1) * ch]) / (ch * 32768.0) for i in range(n_frames)]


# --- Hospital tension recipes (schema 2.1) --------------------------------------------------------------------

M32 = 0xFFFFFFFF


def hash_u32(seed: int) -> int:
    """Same 32-bit integer steps as hashU32 in src/surat/world/deterministicRng.ts."""
    x = seed & M32
    x = ((x ^ (x >> 16)) * 0x7FEB352D) & M32
    x = ((x ^ (x >> 15)) * 0x846CA68B) & M32
    return x ^ (x >> 16)


def hash_float01(index: int, salt: int = 0) -> float:
    return hash_u32((((index + 1) * 0x9E3779B1) & M32) ^ (((salt + 17) * 0x85EBCA6B) & M32)) / 4294967296


def compute_tube_flicker(t: float, fixture_idx: int = 2, seed: int = 101) -> float:
    """Brightness of a ceiling fitting. Must stay identical to computeTubeFlicker in hospitalFlicker.ts."""
    if fixture_idx != 2:
        return 1.0
    cycle = (t + hash_float01(fixture_idx, seed) * 2.0) % 6.4
    if 2.15 < cycle < 2.23:
        return 0.28
    if 2.23 <= cycle < 2.29:
        return 0.86
    if 2.29 <= cycle < 2.36:
        return 0.34
    if 2.36 <= cycle < 2.43:
        return 0.72
    if 4.85 < cycle < 4.91:
        return 0.42
    if 4.91 <= cycle < 4.97:
        return 0.92
    if 4.97 <= cycle < 5.03:
        return 0.55
    return 0.97 + 0.03 * math.sin(t * 19.0 + fixture_idx * 3.1)


# One dying letter of the hospital's name. The numbers must stay equal to SIGN_FLICKER in hospitalFlicker.ts.
SIGN_FLICKER = {"period": 5.2, "sag": 0.55, "sagDepth": 0.08, "blinks": ((0.8, 0.8667), (0.9333, 1.0)), "dead": 1.0667, "deadHold": 0.45, "surge": 1.5167, "settle": 0.42, "afterglowTau": 0.16, "dim": 0.03}


def hospital_sign_flicker(frame: int, fps: float = 30.0) -> tuple[float, float, float, str]:
    """(level, afterglow, arc, phase) of the letter on a film frame; the same as getHospitalSignFlicker in TypeScript."""
    f = SIGN_FLICKER
    t, hum = (frame / fps) % f["period"] + 1e-3, 0.99 + 0.01 * math.sin(frame * 2.39996)
    if t < f["sag"]:
        return hum, 0.0, 0.0, "steady"
    if t < f["blinks"][0][0]:
        return 1.0 - f["sagDepth"] * min(1.0, (t - f["sag"]) / 0.1), 0.0, 0.0, "sag"
    if t < f["dead"]:
        off = any(a <= t < b for a, b in f["blinks"])
        return (0.07, 0.5, 0.0, "blink") if off else (1.08, 0.0, 0.5, "blink")
    if t < f["surge"]:
        return f["dim"], math.exp(-(t - f["dead"]) / f["afterglowTau"]), 0.0, "dead"
    s = (t - f["surge"]) / f["settle"]
    if s < 1.0:
        crackle = 0.5 + 0.5 * math.sin(frame * 12.9898 + 4.1)
        return 1.0 + (1.0 - s) * (0.42 - 0.5 * crackle * (1.0 - s)), 0.0, (1.0 - s) * (0.55 + 0.45 * crackle), "surge"
    return hum, 0.0, 0.0, "steady"


def synth_sign_arc(n: int, start: float, rng: random.Random, fps: float = 30.0) -> list[float]:
    """
    The letter heard: a 100 Hz ballast buzz that follows its brightness and strains in the sag, a snap on every
    change of state, a thin filament whine while it is dead, and dense arcs in the surge. All of it steps with the frame.
    """
    out, last, snap, ring, x1, y1 = [], None, 0.0, 0.0, 0.0, 0.0
    level = after = arc = 0.0
    phase = "steady"
    for i in range(n):
        t = start + i / SR
        frame = math.floor(t * fps + 1e-6)
        if frame != last:
            before = level if last is not None else None
            level, after, arc, phase = hospital_sign_flicker(frame, fps)
            if before is not None and abs(level - before) > 0.3:
                snap = 1.0  # the contact opens or closes on exactly this frame
            last = frame
        snap *= 0.99935  # a tenth of a second to nothing
        x = 0.0
        if rng.random() < 0.012 * snap * snap + 0.02 * arc * arc:
            x = rng.uniform(-1.0, 1.0) * (0.35 + 0.65 * rng.random() ** 2)
        ring = ring * 0.8 + x
        y1 = 0.7 * (y1 + ring - x1); x1 = ring
        strain = 1.8 if phase == "sag" else 1.0
        buzz = sum(math.sin(2.0 * math.pi * 100.0 * k * t + k) / k ** 0.8 for k in (1, 2, 3, 5, 7, 9, 12)) * min(1.2, level) * strain
        zap = math.tanh(3.0 * math.sin(2.0 * math.pi * 100.0 * t)) * rng.uniform(-1.0, 1.0) * arc
        whine = math.sin(2.0 * math.pi * 3150.0 * t) * after * 0.03
        out.append(y1 + 0.02 * buzz + 0.16 * zap + whine)
    return out


ARC_SEC = 0.03  # brightness is compared with this long ago, so one drop gives a short burst and not a single click


def synth_ballast_crackle(t: float, prev_f: float, cur_f: float, rng: random.Random) -> float:
    """Arc impulses, only while the tube has just dropped by more than 0.15."""
    if cur_f - prev_f >= -0.15 or rng.random() > 0.05:
        return 0.0
    return rng.uniform(-1.0, 1.0) * (0.25 + 0.75 * rng.random() ** 3)


def synth_siren_tail_occluded(t: float, dur: float, occ: float, rng: random.Random, state: dict) -> float:
    """
    Two-tone siren driving away: 690/520 Hz in a 0.42 s cycle, sinking in pitch, losing 2.5 dB a second and
    closing from 2600 Hz to 420 Hz as `occ` goes 0..1. `state` carries oscillator and filter between samples.
    """
    hi = 0.5 + 0.5 * math.tanh(14.0 * math.sin(2.0 * math.pi * t / 0.42))
    state["phase"] = p = state.get("phase", 0.0) + 2.0 * math.pi * (520.0 + 170.0 * hi) * math.exp(-0.03 * t) / SR
    raw = math.sin(p) + 0.42 * math.sin(2 * p + 0.4) + 0.24 * math.sin(3 * p + 1.1) + 0.02 * rng.uniform(-1.0, 1.0)
    a = 1.0 - math.exp(-2.0 * math.pi * 2600.0 * (420.0 / 2600.0) ** min(1.0, max(0.0, occ)) / SR)
    state["lp"] = lp = state.get("lp", 0.0) + a * (raw - state.get("lp", 0.0))
    edge = min(1.0, t / 0.5, max(0.0, dur - t) / 1.2)
    return lp * 10.0 ** (-2.5 * t / 20.0) * (0.5 - 0.5 * math.cos(math.pi * edge))


def pulse_beats(bpm_start: float, bpm_end: float, dur: float) -> list[float]:
    """Beat times when the rate rises evenly from bpm_start to bpm_end over `dur` seconds; the first is at 0."""
    out, n, a, b = [], 0, (bpm_end - bpm_start) / (120.0 * dur), bpm_start / 60.0
    while True:
        t = n / b if abs(a) < 1e-12 else (-b + math.sqrt(b * b + 4.0 * a * n)) / (2.0 * a)
        if t >= dur:
            return out
        out.append(t)
        n += 1


def synth_sub_heartbeat_pulse(t: float, bpm_start: float = 64.0, bpm_end: float = 74.0, dur: float = 10.2, harmonic: int = 1) -> float:
    """
    Lub (78 falling to 47 Hz) and, 0.22 s later, a softer dub (70 to 45 Hz), each a sine under a Gaussian.
    `harmonic` 1 is the sub itself for the LFE; 3 is the same beat three times higher, for speakers without bass.
    """
    a, b = (bpm_end - bpm_start) / (120.0 * dur), bpm_start / 60.0
    n = math.floor(b * t + a * t * t + 1e-9)
    tau = t - (n / b if abs(a) < 1e-12 else (-b + math.sqrt(b * b + 4.0 * a * n)) / (2.0 * a))
    out = 0.0
    for at, level, f0, f1 in ((0.0, 1.0, 78.0, 47.0), (0.22, 0.62, 70.0, 45.0)):
        u = tau - at
        if 0.0 <= u < 0.22:
            out += level * math.exp(-(((u - 0.085) / 0.034) ** 2)) * math.sin(2.0 * math.pi * harmonic * (f0 * u + (f1 - f0) * u * u / 0.44))
    return out


BALLAST_HUM_HZ = 100.0  # twice the 50 Hz mains of India


def synth_stem(name: str, seconds: float, start: float = 0.0, occ=None) -> list[float]:
    """A whole recipe as samples. `start` is its place in the scene, so the crackle meets the picture's flicker."""
    rng, n = random.Random(f"synth:{name}"), int(seconds * SR)
    if name == "ballast_flicker_crackle":
        out, x1, y1, x2, y2, ring = [], 0.0, 0.0, 0.0, 0.0, 0.0
        for i in range(n):
            t = start + i / SR
            x = synth_ballast_crackle(t, compute_tube_flicker(t - ARC_SEC), compute_tube_flicker(t), rng)
            ring = ring * 0.86 + x  # each arc lasts a fraction of a millisecond
            y1 = 0.72 * (y1 + ring - x1); x1 = ring
            y2 = 0.72 * (y2 + y1 - x2); x2 = y1
            saw = sum(math.sin(2.0 * math.pi * BALLAST_HUM_HZ * k * t) / k for k in (1, 2, 3, 4, 5, 6))
            out.append(y2 + 0.012 * saw)
        return out
    if name == "sign_letter_arc":
        return synth_sign_arc(n, start, rng)
    if name == "siren_tail_occluded":
        state = {}
        return [synth_siren_tail_occluded(i / SR, seconds, occ(start + i / SR) if occ else i / n, rng, state) for i in range(n)]
    if name in ("sub_heartbeat_pulse", "sub_heartbeat_harmonics"):
        h = 1 if name == "sub_heartbeat_pulse" else 3
        return [synth_sub_heartbeat_pulse(i / SR, dur=seconds, harmonic=h) for i in range(n)]
    step = 2.0 * math.pi * base_freq_for(name) / SR
    return [synth_source_sample(name, i / SR, seconds, i * step, rng) for i in range(n)]


def gate_curve(gate: dict, low: float, n: int, offset: float = 0.0) -> list[tuple[int, int, list[float]]]:
    """The gate as pieces (from, to, gains); 1 everywhere else. Cosine ramps lie inside [startSec, endSec]."""
    a, b = round((gate["startSec"] + offset) * SR), round((gate["endSec"] + offset) * SR)
    down, up = round(gate["fadeInMs"] * SR / 1000), round(gate["fadeOutMs"] * SR / 1000)
    ramp = [low + (1.0 - low) * (0.5 + 0.5 * math.cos(math.pi * (i + 0.5) / down)) for i in range(down)]
    rise = [low + (1.0 - low) * (0.5 - 0.5 * math.cos(math.pi * (i + 0.5) / up)) for i in range(up)]
    curve = ramp + [low] * (b - a - down - up) + rise
    lo, hi = max(0, a), min(n, b)
    return [(lo, hi, curve[lo - a:hi - a])] if hi > lo else []


def apply_silence_gate(buf, gate: dict, exempt_buf=None, offset: float = 0.0, low: float | None = None):
    """Ducks `buf` (a list of channels) to `floorGainLinear` during the gate, then adds `exempt_buf` untouched."""
    low = gate["floorGainLinear"] if low is None else low
    for c, x in enumerate(buf):
        for lo, hi, curve in gate_curve(gate, low, len(x), offset):
            x[lo:hi] = array("d", [v * g for v, g in zip(x[lo:hi], curve)])
        if exempt_buf is not None:
            e = exempt_buf[c]
            for i in range(len(x)):
                x[i] += e[i]
    return buf


def render_sequence(manifest: dict, seq_name: str, out_71: str, out_stereo: str | None = None):
    seq = manifest["sequences"][seq_name]
    if "segments" in seq["listenerPath"]:
        return render_tense_sequence(manifest, seq_name, out_71, out_stereo)
    dur = float(seq["durationSec"])
    n_samples = int(dur * SR)
    listener_start = seq["listenerPath"]["start"]
    listener_end = seq["listenerPath"]["end"]
    reverb = manifest["reverbProfiles"][seq["reverbProfile"]]

    # 8-channel float accumulation buffer
    buf = [[0.0] * 8 for _ in range(n_samples)]

    for s_idx, src in enumerate(seq["sources"]):
        t0 = float(src["startSec"])
        t1 = float(src["endSec"])
        sdur = max(0.01, t1 - t0)
        gain = float(src["gain"])
        ref_d = float(src["refDistM"])
        rolloff = float(src["rolloff"])
        occ0 = float(src["occlusionStart"])
        occ1 = float(src["occlusionEnd"])
        lfe_send = float(src.get("lfeSend", 0.0))
        stype = src["synthType"]
        wav_file = src.get("wavFile")
        wav_samples = load_wav_mono(wav_file) if (wav_file and os.path.exists(wav_file)) else None
        wav_cursor = 0.0
        f0 = base_freq_for(stype)
        rng = random.Random(1009 + s_idx * 97)

        phase = 0.0
        lp_state = 0.0
        lfe_state = 0.0
        prev_dist = None

        i0 = max(0, int(t0 * SR))
        i1 = min(n_samples, int(t1 * SR))
        for i in range(i0, i1):
            t = i / SR
            u_global = t / dur
            u_local = (t - t0) / sdur
            lpos = lerp_vec(listener_start, listener_end, u_global)
            spos = lerp_vec(src["posStart"], src["posEnd"], u_local)

            dx = spos[0] - lpos[0]
            dy = spos[1] - lpos[1]
            dz = spos[2] - lpos[2]
            dist = math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4

            # Relative horizontal azimuth (0° = straight ahead along -Z, +90° = right +X, -90° = left -X)
            az_deg = math.degrees(math.atan2(dx, -dz))
            pan_w = compute_vbap_7ch(az_deg)

            # Inverse-square-style physical distance attenuation
            att = distance_gain(ref_d, rolloff, dist)

            # Subtle Doppler factor
            doppler = 1.0
            if prev_dist is not None:
                v_rel = (dist - prev_dist) * SR
                v_rel = max(-45.0, min(45.0, v_rel))
                doppler = SPEED_OF_SOUND / (SPEED_OF_SOUND + v_rel)
            prev_dist = dist

            if wav_samples:
                idx_a = int(wav_cursor) % len(wav_samples)
                idx_b = (idx_a + 1) % len(wav_samples)
                frac = wav_cursor - int(wav_cursor)
                raw_sig = wav_samples[idx_a] * (1.0 - frac) + wav_samples[idx_b] * frac
                wav_cursor += doppler
                dry = raw_sig * gain * att
            else:
                phase += 2.0 * math.pi * (f0 * doppler) / SR
                dry = synth_source_sample(stype, t - t0, sdur, phase, rng) * gain * att

            # Air-absorption + wall/door occlusion one-pole low-pass
            occ = lerp(occ0, occ1, u_local)
            cutoff = occlusion_cutoff(occ, dist)
            alpha = min(0.95, 2.0 * math.pi * cutoff / SR)
            lp_state += alpha * (dry - lp_state)
            filtered = lp_state * occlusion_gain(occ)

            # Subtle LFE low-pass extraction (< 110Hz)
            lfe_alpha = 2.0 * math.pi * 110.0 / SR
            lfe_state += lfe_alpha * (filtered - lfe_state)

            frame = buf[i]
            for ch in range(8):
                if ch == 3:
                    frame[3] += lfe_state * lfe_send
                else:
                    frame[ch] += filtered * pan_w[ch]

            # Environment-specific early reflections routed to side/rear channels
            for tap_ms, tap_g in zip(reverb["tapsMs"], reverb["gains"]):
                ti = i + int((tap_ms / 1000.0) * SR)
                if ti < n_samples:
                    rval = filtered * tap_g * 0.5
                    buf[ti][6] += rval * 0.7  # SL
                    buf[ti][7] += rval * 0.7  # SR
                    buf[ti][4] += rval * 0.45  # BL
                    buf[ti][5] += rval * 0.45  # BR

    # Normalize safely to -1.5 dBFS peak headroom (never clip!)
    peak = max((abs(v) for frame in buf for v in frame), default=1e-6)
    norm_gain = min(1.0, 0.84 / max(peak, 1e-6))

    os.makedirs(os.path.dirname(os.path.abspath(out_71)), exist_ok=True)
    with wave.open(out_71, "wb") as wf:
        wf.setnchannels(8)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        raw = bytearray()
        for frame in buf:
            vals = [max(-32767, min(32767, int(v * norm_gain * 32767))) for v in frame]
            raw += struct.pack("<8h", *vals)
        wf.writeframes(bytes(raw))

    if out_stereo:
        with wave.open(out_stereo, "wb") as sf:
            sf.setnchannels(2)
            sf.setsampwidth(2)
            sf.setframerate(SR)
            sraw = bytearray()
            for f in buf:
                l, r = (v * norm_gain * 0.65 for v in fold_to_stereo(f))
                sraw += struct.pack(
                    "<2h",
                    max(-32767, min(32767, int(l * 32767))),
                    max(-32767, min(32767, int(r * 32767))),
                )
            sf.writeframes(bytes(sraw))

    print(
        f"Rendered {seq_name}: 8ch 7.1 WAV ({SR}Hz, {dur:.1f}s, peak={peak:.3f}, norm={norm_gain:.3f}) -> {out_71}"
    )
    if out_stereo:
        print(f"Rendered stereo downmix -> {out_stereo}")


# --- Cue-sheet renderer -------------------------------------------------------------------------------------

BLOCK = 256  # 5.3 ms: positions, gains and filters are updated once per block and ramped in between
BED_CH = (0, 1, 6, 7, 4, 5)
WINDOWED = 0.05  # reference level: loudest 50 ms of a one-shot, or the whole of a loop, at -20 dBFS RMS
REF_RMS = 0.1


def track_at(track, t):
    """Linear interpolation in a [[t, ...values], ...] track, held at both ends."""
    if t <= track[0][0]:
        return track[0][1:]
    if t >= track[-1][0]:
        return track[-1][1:]
    lo, hi = 0, len(track) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if track[mid][0] <= t:
            lo = mid
        else:
            hi = mid
    a, b = track[lo], track[hi]
    u = (t - a[0]) / (b[0] - a[0])
    return [x + (y - x) * u for x, y in zip(a[1:], b[1:])]


def stem_scale(x, loop):
    """Gain that brings a stem to the common reference level, so cue levels are comparable."""
    if loop:
        rms = math.sqrt(sum(v * v for v in x) / max(1, len(x)))
    else:
        n = max(1, int(WINDOWED * SR))
        rms = max(math.sqrt(sum(v * v for v in x[i:i + n]) / n) for i in range(0, max(1, len(x) - n // 2), n // 2))
    return REF_RMS / max(rms, 1e-6)


def _hear(listener, t, pos, ref_d, rolloff, occ):
    lx, ly, lz, yaw = track_at(listener, t)
    dx, dy, dz = pos[0] - lx, pos[1] - ly, pos[2] - lz
    dist = math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4
    az = math.degrees(math.atan2(dx, -dz) - yaw)
    alpha = min(0.95, 1.0 - math.exp(-2.0 * math.pi * occlusion_cutoff(occ, dist) / SR))
    return dist, compute_vbap_7ch(az), distance_gain(ref_d, rolloff, dist) * occlusion_gain(occ), alpha


def _voice(out, send, listener, x, *, scale, loop, t0, t1, rate, track, occ, env, ref_d, rolloff, lfe, doppler, wet, pad, offset=0.0):
    """Mixes one stem, played from t0 to t1, into the 8 channel buffers and the two reverb sends."""
    total, n_x = len(out[0]), len(x)
    i = max(0, round((t0 + pad) * SR))
    end = min(total, round((t1 + pad) * SR))
    cursor = max(0.0, -(t0 + pad) * SR) * rate + int(offset * SR)
    s1 = s2 = low = 0.0
    lfe_a = 1.0 - math.exp(-2.0 * math.pi * 110.0 / SR)
    old, old_dist, energy = None, None, 0.0
    fade = 240 if loop else 0
    begin = i
    while i < end:
        n = min(BLOCK, end - i)
        t = (i + n) / SR - pad
        o = track_at(occ, t)[0]
        dist, pan, g, alpha = _hear(listener, t, track_at(track, t), ref_d, rolloff, o)
        g *= scale * 10.0 ** (track_at(env, t)[0] / 20.0)
        if fade:
            g *= min(1.0, (i + n - begin) / fade / 4, max(0.0, (end - i - n) / fade / 4))
        step = rate
        if doppler and old_dist is not None:
            v = max(-45.0, min(45.0, (dist - old_dist) * SR / BLOCK))
            step = rate * SPEED_OF_SOUND / (SPEED_OF_SOUND + v)
        old_dist = dist
        # read
        if step == 1.0 and cursor == int(cursor):
            c = int(cursor)
            if loop:
                c %= n_x
                raw = x[c:c + n]
                while len(raw) < n:
                    raw = raw + x[:n - len(raw)]
            else:
                raw = x[c:c + n]
        else:
            raw = []
            c = cursor
            for _ in range(n):
                k = int(c)
                f = c - k
                if loop:
                    raw.append(x[k % n_x] * (1.0 - f) + x[(k + 1) % n_x] * f)
                elif k + 1 < n_x:
                    raw.append(x[k] * (1.0 - f) + x[k + 1] * f)
                else:
                    break
                c += step
        cursor += n * step
        if not raw:
            break
        # damp
        sig = []
        for v in raw:
            s1 += alpha * (v - s1)
            s2 += alpha * (s1 - s2)
            sig.append(s2)
        new = [g * w for w in pan]
        new.append(wet * g / max(0.25, math.sqrt(distance_gain(ref_d, rolloff, dist))))  # far sounds arrive mostly as room
        if old is None:
            old = new if t0 + pad > 0 and not loop else [0.0] * 9
        m = len(sig)
        inv = 1.0 / n
        for ch in (0, 1, 2, 4, 5, 6, 7):
            a, b = old[ch], new[ch]
            if a < 1e-6 and b < 1e-6:
                continue
            d, dst = (b - a) * inv, out[ch]
            for v in sig:
                dst[i] += v * a
                a += d
                i += 1
            i -= m
        a, d = old[8], (new[8] - old[8]) * inv
        left = pan[0] + pan[6] + pan[4] + 0.7 * pan[2]
        right = pan[1] + pan[7] + pan[5] + 0.7 * pan[2]
        p = math.sqrt(left * left + right * right) or 1.0
        left, right = left / p, right / p
        sl, sr = send
        if wet > 0:
            for v in sig:
                w = v * a
                sl[i] += w * left
                sr[i] += w * right
                a += d
                i += 1
            i -= m
        if lfe > 0:
            dst = out[3]
            for k, v in enumerate(sig):
                low += lfe_a * (v * g - low)
                dst[i + k] += low * lfe
        energy += sum(v * v for v in sig) * g * g
        old = new
        i += n
        if m < n:
            break
    return energy


def _bed(out, x, *, scale, t0, t1, occ, env, lfe, pad):
    """Surrounding ambience: the loop is read at six different places, one per speaker, so it has width."""
    total, n_x = len(out[0]), len(x)
    begin, end = max(0, round((t0 + pad) * SR)), min(total, round((t1 + pad) * SR))
    energy = 0.0
    ramp = 4800
    for k, ch in enumerate(BED_CH):
        dst, c, s, low, old, i = out[ch], (n_x * k) // len(BED_CH), 0.0, 0.0, 0.0, begin
        lfe_a = 1.0 - math.exp(-2.0 * math.pi * 110.0 / SR)
        while i < end:
            n = min(BLOCK, end - i)
            t = (i + n) / SR - pad
            o = track_at(occ, t)[0]
            alpha = min(0.95, 1.0 - math.exp(-2.0 * math.pi * occlusion_cutoff(o, 0.0) / SR))
            g = scale * occlusion_gain(o) * 10.0 ** (track_at(env, t)[0] / 20.0) / math.sqrt(len(BED_CH))
            g *= min(1.0, (i + n - begin) / ramp, max(0.0, (end - i - n) / ramp))
            raw = x[c:c + n]
            while len(raw) < n:
                raw = raw + x[:n - len(raw)]
            c = (c + n) % n_x
            a, d = old, (g - old) / n
            for v in raw:
                s += alpha * (v - s)
                w = s * a
                dst[i] += w
                if lfe:
                    low += lfe_a * (w - low)
                    out[3][i] += low * lfe
                energy += w * w
                a += d
                i += 1
            old = g
    return energy


def _bus(out, x, *, scale, t0, t1, rate, loop, bus, env, spread, pad):
    """Sends a stem straight to named speakers. `bus` is a track of eight gains; `spread` decorrelates a loop."""
    total, n_x = len(out[0]), len(x)
    begin, end = max(0, round((t0 + pad) * SR)), min(total, round((t1 + pad) * SR))
    skip, ramp, energy = max(0.0, -(t0 + pad) * SR) * rate, 1200, 0.0
    lfe_a = 1.0 - math.exp(-2.0 * math.pi * 110.0 / SR)
    for ch in range(8):
        if not any(k[1 + ch] for k in bus):
            continue
        dst, c, old, i, l1, l2 = out[ch], skip + (n_x * ch // 8 if spread else 0), 0.0, begin, 0.0, 0.0
        while i < end:
            n = min(BLOCK, end - i)
            t = (i + n) / SR - pad
            g = scale * track_at(bus, t)[ch] * 10.0 ** (track_at(env, t)[0] / 20.0)
            g *= min(1.0, max(0.0, (end - i - n) / ramp), (i + n - begin) / ramp if loop else 1.0)
            a, d = old, (g - old) / n
            for _ in range(n):
                k = int(c)
                if loop:
                    v = x[k % n_x] + (x[(k + 1) % n_x] - x[k % n_x]) * (c - k)
                elif k + 1 < n_x:
                    v = x[k] + (x[k + 1] - x[k]) * (c - k)
                else:
                    v = 0.0
                if ch == 3:  # low-pass before the gain, so the filter's own tail is faded and never cut
                    l1 += lfe_a * (v - l1)
                    l2 += lfe_a * (l1 - l2)
                    v = l2
                v *= a
                dst[i] += v
                energy += v * v
                a += d
                c += rate
                i += 1
            old = g
    return energy


def seamless(x):
    """Library stems fade in and out; looped as they are they would pump. Keeps the level middle and folds it."""
    n = len(x)
    x = x[int(n * 0.2):int(n * 0.75)]
    m = len(x) // 3
    tail = x[-m:]
    return [tail[i] * math.cos(math.pi / 2 * i / m) + x[i] * math.sin(math.pi / 2 * i / m) for i in range(m)] + x[m:-m]


def is_library(stem):
    p = stem.split("_")
    return len(p) == 3 and len(p[0]) == 3 and len(p[1]) == 2 and len(p[2]) == 3 and p[2].isdigit()


def drive_override(rel, hook):
    """A licensed recording from the Drive cache named by cc0DriveHook, or None. Never looks outside that folder."""
    base = os.environ.get(hook.get("envVar", ""), "") or hook.get("defaultColabPath", "")
    if not rel or not base:
        return None
    base = os.path.realpath(base)
    path = os.path.realpath(os.path.join(base, rel))
    if not path.startswith(base + os.sep) or not os.path.isfile(path):
        return None
    try:
        with wave.open(path, "rb") as f:
            usable = f.getframerate() == SR and f.getsampwidth() == 2
    except (wave.Error, EOFError):
        usable = False
    if not usable:
        print(f"Ignored {path}: it has to be a 48 kHz 16-bit WAV")
    return path if usable else None


def _room(out, send, reverb, profile):
    """Early reflections from the profile's taps, then a four-line feedback network for the tail."""
    n = len(out[0])
    wet = reverb.get("wet", 1.0)
    for side, (lat, back, skew) in enumerate(((6, 4, 1.0), (7, 5, 1.13))):
        src = send[side]
        for ms, g in zip(profile["tapsMs"], profile["gains"]):
            d = int(ms * skew * SR / 1000.0)
            g *= wet
            for ch, k in ((side, 0.35), (lat, 0.5), (back, 0.32)):
                dst, q = out[ch], g * k
                for i in range(n - d):
                    dst[i + d] += src[i] * q
    size = reverb.get("sizeM", 8.0)
    lens = [max(97, int(size * r / SPEED_OF_SOUND * SR)) for r in (1.0, 1.31, 1.73, 2.11)]
    rt = reverb["rt60Sec"]
    fb = [10.0 ** (-3.0 * m / SR / rt) * 0.5 for m in lens]
    damp = 1.0 - math.exp(-2.0 * math.pi * reverb.get("dampHz", 4500.0) / SR)
    l0, l1, l2, l3 = (array("d", bytes(8 * m)) for m in lens)
    m0, m1, m2, m3 = lens
    f0, f1, f2, f3 = fb
    s0 = s1 = s2 = s3 = 0.0
    p0 = p1 = p2 = p3 = 0
    g = wet * reverb.get("tail", 0.35)
    fl, fr, sl, sr, bl, br = (out[c] for c in BED_CH)
    a, b = send
    for i in range(n):
        s0 += damp * (l0[p0] - s0)
        s1 += damp * (l1[p1] - s1)
        s2 += damp * (l2[p2] - s2)
        s3 += damp * (l3[p3] - s3)
        x0, x1, x2, x3 = s0 * f0, s1 * f1, s2 * f2, s3 * f3
        u, v, w, z = x0 + x1, x0 - x1, x2 + x3, x2 - x3
        l0[p0] = a[i] + u + w
        l1[p1] = b[i] + v + z
        l2[p2] = a[i] + u - w
        l3[p3] = b[i] + v - z
        p0 = p0 + 1 if p0 + 1 < m0 else 0
        p1 = p1 + 1 if p1 + 1 < m1 else 0
        p2 = p2 + 1 if p2 + 1 < m2 else 0
        p3 = p3 + 1 if p3 + 1 < m3 else 0
        fl[i] += s0 * g * 0.45
        fr[i] += s1 * g * 0.45
        sl[i] += s2 * g * 0.6
        sr[i] += s3 * g * 0.6
        bl[i] += (s0 - s2) * g * 0.35
        br[i] += (s1 - s3) * g * 0.35


def render_cue_scene(scene, load_stem, rooms, pad=0.0):
    """
    Renders one scene of AUDIO/scene_cues.json. `load_stem(id)` returns mono 48 kHz samples as a list,
    `rooms` is `reverbProfiles` from AUDIO/spatial_manifest.json.
    `pad` seconds are added before and after so neighbouring scenes can be cross-faded.
    Returns (8 channel buffers, {cue id: level at the listener in dBFS RMS over the scene}, floor).
    `floor` is None, or 8 more buffers when the scene has a silence gate: the room tone that stays alive in
    the silence. It is kept apart because its level there is set after the mix has its final gain (master_mix).
    """
    n = round((scene["durationSec"] + 2 * pad) * SR)
    fresh = lambda k: [array("d", bytes(8 * n)) for _ in range(k)]
    groups = {}
    listener, last = scene["listener"], scene["durationSec"]
    scales, levels = {}, {}
    for cue in scene["cues"]:
        if not cue.get("enabled", True):
            continue
        out, send = groups.setdefault(cue.get("group", "main"), (fresh(8), fresh(2)))
        kind, base = cue["kind"], 10.0 ** (cue["levelDb"] / 20.0)
        occ, env = cue.get("occlusion", [[0, 0.0]]), cue.get("envelopeDb", [[0, 0.0]])
        loop = "hits" not in cue
        same = dict(occ=occ, env=env, lfe=cue.get("lfeSend", 0.0), pad=pad)
        far = dict(ref_d=cue.get("refDistM", 2.0), rolloff=cue.get("rolloff", 1.0), doppler=cue.get("doppler", False), wet=cue.get("reverbSend", 1.0))
        t0, t1, clip = cue.get("startSec", 0.0), cue.get("endSec", last), cue.get("clipSec")

        def stem(name, at):
            """Samples and gain. Recipes are made for this cue's own place in time; files are shared."""
            key = (name, loop, clip, cue.get("seamless"))
            if name.startswith("synth:"):
                lo, hi = occ[0][1], occ[-1][1]
                x = synth_stem(name[6:], min(t1 - at, 3.0) if hits else t1 - at, at, (lambda t: (track_at(occ, t)[0] - lo) / (hi - lo)) if hi != lo else None)
            elif key in scales:
                return scales[key][0], scales[key][1] * base
            else:
                x = load_stem(name)
            if cue.get("seamless") and not name.startswith("synth:"):
                x = seamless(x)
            if clip:  # library footsteps hold several steps in one file: play only the first
                x, fade = x[:round(clip * SR)], round(0.03 * SR)
                x[-fade:] = [v * (1 - i / fade) for i, v in enumerate(x[-fade:])]
            scales[key] = x, stem_scale(x, loop)
            return x, scales[key][1] * base

        hits = cue.get("hits")
        if not hits and not cue["stem"].startswith("synth:"):
            # A loop that runs to the edge of the scene carries on into the padding.
            t0, t1 = (-pad if t0 <= 0 else t0), (last + pad if t1 >= last else t1)
        energy = 0.0
        if kind == "bed":
            x, s = stem(cue["stem"], t0)
            energy = _bed(out, x, scale=s, t0=t0, t1=t1, **same)
        elif kind == "bus":
            for hit in hits or [None]:
                x, s = stem(hit["stem"] if hit else cue["stem"], hit["t"] if hit else t0)
                rate = hit.get("rate", 1.0) if hit else cue.get("rate", 1.0)
                energy += _bus(out, x, scale=s * 10.0 ** ((hit or {}).get("db", 0.0) / 20.0), t0=hit["t"] if hit else t0, t1=min(t1, hit["t"] + len(x) / SR / rate) if hit else t1,
                               rate=rate, loop=hit is None, bus=cue["bus"], env=env, spread=cue.get("spread", False), pad=pad)
        elif kind == "loop":
            x, s = stem(cue["stem"], t0)
            energy = _voice(out, send, listener, x, scale=s, loop=True, t0=t0, t1=t1, rate=cue.get("rate", 1.0), offset=cue.get("offsetSec", 0.0), track=cue["position"], **same, **far)
        else:
            for hit in hits:
                x, s = stem(hit["stem"], hit["t"])
                rate = hit.get("rate", 1.0)
                energy += _voice(out, send, listener, x, scale=s * 10.0 ** (hit.get("db", 0.0) / 20.0), loop=False, t0=hit["t"], t1=hit["t"] + len(x) / SR / rate,
                                 rate=rate, track=[[0, *hit["at"]]] if "at" in hit else cue["position"], **same, **far)
        levels[cue["id"]] = 10.0 * math.log10(energy / n + 1e-12)
    for out, send in groups.values():
        if any(send[0]) or any(send[1]):
            _room(out, send, scene["reverb"], rooms[scene["reverb"]["profile"]])
    out = groups["main"][0] if "main" in groups else fresh(8)
    gate = scene.get("silenceGate")
    post = groups["post"][0] if "post" in groups else None
    if gate:
        apply_silence_gate(out, gate, post, offset=pad)
    return out, levels, groups["floor"][0] if "floor" in groups else None


# --- Loudness and mastering -----------------------------------------------------------------------------------

SURROUND = (1.0, 1.0, 1.0, 0.0, 1.41, 1.41, 1.41, 1.41)


def integrated_lufs(channels):
    """ITU-R BS.1770-4 gated loudness of 2 or 8 channels at 48 kHz."""
    step, power = SR // 10, []
    for c, x in enumerate(channels):
        w = SURROUND[c]
        if not w:
            continue
        a1 = a2 = b1 = b2 = 0.0
        sums, acc = [], 0.0
        for i, v in enumerate(x):
            u = v + 1.69065929318241 * a1 - 0.73248077421585 * a2
            y = 1.53512485958697 * u - 2.69169618940638 * a1 + 1.19839281085285 * a2
            a2, a1 = a1, u
            u = y + 1.99004745483398 * b1 - 0.99007225036621 * b2
            y = u - 2.0 * b1 + b2
            b2, b1 = b1, u
            acc += y * y
            if (i + 1) % step == 0:
                sums.append(acc * w)
                acc = 0.0
        power.append(sums)
    total = [sum(p) for p in zip(*power)]
    blocks = [sum(total[i:i + 4]) / (4 * step) for i in range(len(total) - 3)]
    lufs = lambda b: -0.691 + 10.0 * math.log10(sum(b) / len(b) + 1e-20) if b else -99.0
    loud = [b for b in blocks if b > 10.0 ** ((-70.0 + 0.691) / 10.0)]
    gate = 10.0 ** ((lufs(loud) - 10.0 + 0.691) / 10.0)
    return lufs([b for b in loud if b > gate])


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


def silence_level(channels, a, b):
    """dBFS RMS between samples a and b: the mean of a stereo pair, or the sum of all speakers in 7.1."""
    p = sum(sum(v * v for v in x[a:b]) for x in channels) / (b - a)
    return 10.0 * math.log10(p / (2.0 if len(channels) == 2 else 1.0) + 1e-20)


def with_floor(main, floor, gate, scale, offset=0.0):
    """Adds the room tone, eased during the gate to the level that lands on `floorDbfs` once `scale` is applied."""
    if floor is None:
        return main
    held = (round((gate["startSec"] + offset + gate["fadeInMs"] / 1000) * SR), round((gate["endSec"] + offset - gate["fadeOutMs"] / 1000) * SR))
    k = 10.0 ** ((gate.get("floorDbfs", -42.0) - silence_level(floor, *held)) / 20.0) / scale
    eased = apply_silence_gate([array("d", x) for x in floor], gate, None, offset, low=min(1.0, k))
    return [array("d", [p + q for p, q in zip(x, y)]) + array("d", x[len(y):]) for x, y in zip(main, eased)]  # in the film the floor ends with its stage


def master_mix(main, target, ceiling_db, measure, floor=None, gate=None, offset=0.0):
    """
    Finds the gain that brings a mix to `target` LUFS under a peak ceiling. `measure(channels, gains, scale)`
    returns the loudness of that version. Returns (channels, limiter gains, scale, limiter reduction in dB).
    """
    top = max(max(max(x), -min(x)) for x in main) or 1.0
    scale = 0.5 / top
    scale *= 10.0 ** ((target - measure(with_floor(main, floor, gate, scale, offset), None, scale)) / 20.0)
    for _ in range(4):
        channels = with_floor(main, floor, gate, scale, offset)
        gains, reduction = limiter(channels, scale, 10.0 ** (ceiling_db / 20.0))
        got = measure(channels, gains, scale)
        if abs(got - target) <= 0.15:
            break
        scale *= 10.0 ** (max(-3.0, min(3.0, target - got)) / 20.0)
    return channels, gains, scale, reduction


# --- Schema 2.1 sequences -------------------------------------------------------------------------------------

LAYER_KEYS = ("kind", "gain", "startSec", "endSec", "posStart", "posEnd", "refDistM", "rolloff", "occlusionStart", "occlusionEnd", "lfeSend", "reverbSend",
              "gainKeysDb", "bus", "busKeys", "spread", "events", "rate", "doppler", "synthType", "wavFile", "cc0Override", "wavPool", "clipSec", "seamless")


def stem_id(wav_file):
    """LOC_HS_004 for a library file, the plain file name for any other."""
    name = os.path.splitext(os.path.basename(wav_file))[0]
    short = "_".join(name.split("_")[:3])
    return short if is_library(short) else name


def manifest_cues(manifest, seq_name):
    """The sources of a schema 2.1 sequence, layers unfolded, as cues for render_cue_scene."""
    seq, cues = manifest["sequences"][seq_name], []
    gate = seq.get("tensionAutomation", {}).get("silenceGate", {})
    flags = seq.get("storyFlags", {})
    for src in seq["sources"]:
        for layer in [{}, *src.get("layers", [])]:
            v = {k: src[k] for k in LAYER_KEYS if k in src and not (layer and k in ("wavFile", "synthType", "events", "wavPool", "cc0Override", "rate", "clipSec", "gainKeysDb"))} | layer
            t0, t1 = float(v["startSec"]), float(v["endSec"])
            name = stem_id(v["wavFile"]) if v.get("wavFile") else f"synth:{v['synthType']}"
            pool = [stem_id(w) for w in v.get("wavPool", [])] or [name]
            cue = {"id": src["id"] + (f".{layer['id']}" if layer else ""), "prop": layer.get("description", src["description"]), "sync": v.get("sync", "tension"), "levelDb": round(20.0 * math.log10(v["gain"]), 1), "startSec": t0, "endSec": t1}
            if v.get("synthType") and v.get("wavFile"):
                cue["fallback"] = f"synth:{v['synthType']}"
            cue.update({k: v[k] for k in ("clipSec", "seamless") if k in v})
            if v.get("cc0Override"):
                cue["cc0Override"] = v["cc0Override"]
            if "busKeys" in v or "bus" in v:
                cue["kind"] = "bus"
                cue["bus"] = [[k["t"], *(k.get(c, 0.0) for c in CH_ORDER)] for k in v.get("busKeys", [{"t": 0.0, **v.get("bus", {})}])]
                if v.get("spread"):
                    cue["spread"] = True
            else:
                cue["kind"] = v.get("kind", "loop")
                cue["position"] = [[t0, *v["posStart"]]] + ([[t1, *v["posEnd"]]] if v["posEnd"] != v["posStart"] else [])
                cue["occlusion"] = [[t0, v["occlusionStart"]], [t1, v["occlusionEnd"]]]
                cue.update({k: v[k] for k in ("refDistM", "rolloff", "lfeSend", "reverbSend", "doppler") if k in v})
            if cue["kind"] == "bed":
                cue.pop("position")
                cue.pop("refDistM", None), cue.pop("rolloff", None)
            ev = v.get("events")
            if ev:
                if "bpmStart" in ev:
                    times = [t0 + b for b in pulse_beats(ev["bpmStart"], ev["bpmEnd"], t1 - t0)]
                elif "everySec" in ev:
                    times = [t0 + k * ev["everySec"] for k in range(int((t1 - t0) / ev["everySec"] + 1e-6) + 1)]
                else:
                    times = ev["at"]
                cue["hits"] = [{"t": round(t, 4), "stem": pool[k % len(pool)], **({"rate": v["rate"]} if "rate" in v else {})} for k, t in enumerate(times)]
                if cue["kind"] == "loop":
                    cue["kind"] = "hits"
                if len(cue.get("position", [])) > 1:
                    for h in cue["hits"]:
                        h["at"] = [round(p, 3) for p in track_at(cue["position"], h["t"])]
            else:
                cue["stem"] = name
                if "rate" in v:
                    cue["rate"] = v["rate"]
            if "gainKeysDb" in v:
                cue["envelopeDb"] = v["gainKeysDb"]
            if "silenceFloorDbfs" in src:
                cue["group"] = "floor"
            elif src.get("postGate") or src["id"] in gate.get("exemptSourceIds", []):
                cue["group"] = "post"
            if src.get("storyFlag") and not flags.get(src["storyFlag"]):
                cue["enabled"], cue["note"] = False, f"Waits for the story flag {src['storyFlag']} in AUDIO/spatial_manifest.json."
            cues.append(cue)
    return cues


def manifest_gate(seq):
    gate = seq.get("tensionAutomation", {}).get("silenceGate")
    floor = next((s["silenceFloorDbfs"] for s in seq["sources"] if "silenceFloorDbfs" in s), -42.0)
    return {**gate, "floorDbfs": floor} if gate else None


def manifest_scene(manifest, seq_name):
    seq = manifest["sequences"][seq_name]
    path = []
    for part in seq["listenerPath"]["segments"]:
        for t, p in ((part["startSec"], part["start"]), (part["endSec"], part["end"])):
            if not path or path[-1][0] != t:
                path.append([t, *p, math.radians(seq["listenerPath"].get("yawDeg", 0.0))])
    room = manifest["reverbProfiles"][seq["reverbProfile"]]
    return {"durationSec": float(seq["durationSec"]), "listener": path, "silenceGate": manifest_gate(seq), "cues": manifest_cues(manifest, seq_name),
            "reverb": {"profile": seq["reverbProfile"], **{k: room[k] for k in ("rt60Sec", "sizeM", "dampHz", "wet", "tail") if k in room}}}


def render_tense_sequence(manifest, seq_name, out_71, out_stereo):
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    seq, hook, files = manifest["sequences"][seq_name], manifest.get("cc0DriveHook", {}), {}
    for src in seq["sources"]:
        for v in [src, *src.get("layers", [])]:
            for w in [v.get("wavFile"), *v.get("wavPool", [])]:
                if w:
                    files[stem_id(w)] = os.path.join(root, w)
    scene, loaded = manifest_scene(manifest, seq_name), {}
    for cue in list(scene["cues"]):
        take = drive_override(cue.get("cc0Override"), hook)
        for item in cue.get("hits", [cue]):
            if take:
                item["stem"] = f"file:{take}"
            elif not item["stem"].startswith("synth:") and not os.path.exists(files[item["stem"]]):
                item["stem"] = cue.get("fallback")
        if any(not item["stem"] for item in cue.get("hits", [cue])):
            print(f"Left out {cue['id']}: its file is missing and it has no synth recipe")
            scene["cues"].remove(cue)

    def load(name):
        if name not in loaded:
            loaded[name] = load_wav_mono(name[5:] if name.startswith("file:") else files[name])
        return loaded[name]

    out, levels, floor = render_cue_scene(scene, load, manifest["reverbProfiles"])
    for x in out + (floor or []):
        for i in range(480):  # 10 ms so the file does not open or close on a step
            x[i] *= i / 480
            x[-1 - i] *= i / 480
    target = seq.get("loudness", {"surroundLufs": -24.0, "stereoLufs": -16.0})
    fold = lambda chans: [array("d", c) for c in zip(*(fold_to_stereo(f) for f in zip(*chans)))]
    jobs = [(out_71, out, floor, target["surroundLufs"], -3.0)] + ([(out_stereo, fold(out), floor and fold(floor), target["stereoLufs"], -2.0)] if out_stereo else [])
    for path, main_mix, tone, lufs, ceiling in jobs:
        got = []

        def measure(channels, gains, scale):
            got.append(integrated_lufs([[v * scale * (gains[i] if gains else 1.0) for i, v in enumerate(x)] for x in channels]))
            return got[-1]

        channels, gains, scale, cut = master_mix(main_mix, lufs, ceiling, measure, tone, scene["silenceGate"])
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        pcm = [[max(-32767, min(32767, round(v * scale * (gains[i] if gains else 1.0) * 32767))) for i, v in enumerate(x)] for x in channels]
        with wave.open(path, "wb") as wf:
            wf.setnchannels(len(pcm)); wf.setsampwidth(2); wf.setframerate(SR)
            wf.writeframes(b"".join(struct.pack(f"<{len(pcm)}h", *f) for f in zip(*pcm)))
        print(f"Rendered {seq_name}: {len(pcm)} channels, {seq['durationSec']} s, {got[-1]:.1f} LUFS, limiter {cut:.1f} dB -> {path}")
    return levels


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", default="AUDIO/spatial_manifest.json")
    p.add_argument("--sequence", required=True)
    p.add_argument("--out-71")
    p.add_argument("--print-cues", action="store_true", help="print a schema 2.1 sequence as cue-sheet JSON and stop")
    p.add_argument("--downmix-stereo")
    args = p.parse_args()
    with open(args.manifest, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    if args.print_cues:
        print(json.dumps({"silenceGate": manifest_gate(manifest["sequences"][args.sequence]), "cues": manifest_cues(manifest, args.sequence)}))
        return
    if not args.out_71:
        p.error("--out-71 is required")
    render_sequence(manifest, args.sequence, args.out_71, args.downmix_stereo)


if __name__ == "__main__":
    main()
