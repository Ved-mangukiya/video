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

Two ways to drive it:
  --manifest AUDIO/spatial_manifest.json --sequence ...   straight-line test sequences (this file's CLI)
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
    """Loads a 16-bit PCM mono/stereo WAV file into normalized float samples [-1, 1]."""
    with wave.open(wav_path, "rb") as wf:
        ch = wf.getnchannels()
        n_frames = wf.getnframes()
        raw = wf.readframes(n_frames)
    total = struct.unpack(f"<{n_frames * ch}h", raw)
    if ch == 1:
        return [s / 32768.0 for s in total]
    return [sum(total[i * ch : (i + 1) * ch]) / (ch * 32768.0) for i in range(n_frames)]


def render_sequence(manifest: dict, seq_name: str, out_71: str, out_stereo: str | None = None):
    seq = manifest["sequences"][seq_name]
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
    Returns (8 channel buffers, {cue id: level at the listener in dBFS RMS over the scene}).
    """
    n = round((scene["durationSec"] + 2 * pad) * SR)
    out = [array("d", bytes(8 * n)) for _ in range(8)]
    send = (array("d", bytes(8 * n)), array("d", bytes(8 * n)))
    listener, last = scene["listener"], scene["durationSec"]
    scales, levels = {}, {}
    for cue in scene["cues"]:
        if not cue.get("enabled", True):
            continue
        kind, base = cue["kind"], 10.0 ** (cue["levelDb"] / 20.0)
        occ, env = cue.get("occlusion", [[0, 0.0]]), cue.get("envelopeDb", [[0, 0.0]])
        loop = kind != "hits"
        same = dict(occ=occ, env=env, lfe=cue.get("lfeSend", 0.0), pad=pad)
        far = dict(ref_d=cue.get("refDistM", 2.0), rolloff=cue.get("rolloff", 1.0), doppler=cue.get("doppler", False), wet=cue.get("reverbSend", 1.0))

        def stem(name):
            x = load_stem(name)
            if (name, loop) not in scales:
                scales[name, loop] = stem_scale(x, loop)
            return x, scales[name, loop] * base

        # A loop that runs to the edge of the scene carries on into the padding.
        t0, t1 = cue.get("startSec", 0.0), cue.get("endSec", last)
        t0, t1 = (-pad if t0 <= 0 else t0), (last + pad if t1 >= last else t1)
        energy = 0.0
        if kind == "bed":
            x, s = stem(cue["stem"])
            energy = _bed(out, x, scale=s, t0=t0, t1=t1, **same)
        elif kind == "loop":
            x, s = stem(cue["stem"])
            energy = _voice(out, send, listener, x, scale=s, loop=True, t0=t0, t1=t1, rate=cue.get("rate", 1.0), offset=cue.get("offsetSec", 0.0), track=cue["position"], **same, **far)
        else:
            for hit in cue["hits"]:
                x, s = stem(hit["stem"])
                rate = hit.get("rate", 1.0)
                energy += _voice(out, send, listener, x, scale=s * 10.0 ** (hit.get("db", 0.0) / 20.0), loop=False, t0=hit["t"], t1=hit["t"] + len(x) / SR / rate,
                                 rate=rate, track=[[0, *hit["at"]]] if "at" in hit else cue["position"], **same, **far)
        levels[cue["id"]] = 10.0 * math.log10(energy / n + 1e-12)
    _room(out, send, scene["reverb"], rooms[scene["reverb"]["profile"]])
    return out, levels



def main():
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", default="AUDIO/spatial_manifest.json")
    p.add_argument("--sequence", required=True)
    p.add_argument("--out-71", required=True)
    p.add_argument("--downmix-stereo")
    args = p.parse_args()
    with open(args.manifest, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    render_sequence(manifest, args.sequence, args.out_71, args.downmix_stereo)


if __name__ == "__main__":
    main()
