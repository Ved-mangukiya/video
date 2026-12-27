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
            att = ref_d / (ref_d + rolloff * max(0.0, dist - 0.5))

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
            cutoff = max(280.0, 14000.0 * (1.0 - occ * 0.94) / (1.0 + dist * 0.04))
            alpha = min(0.95, 2.0 * math.pi * cutoff / SR)
            lp_state += alpha * (dry - lp_state)
            filtered = lp_state * (1.0 - occ * 0.55)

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
                l = (f[0] + 0.707 * f[2] + 0.707 * f[6] + 0.5 * f[4] + 0.3 * f[3]) * norm_gain * 0.65
                r = (f[1] + 0.707 * f[2] + 0.707 * f[7] + 0.5 * f[5] + 0.3 * f[3]) * norm_gain * 0.65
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
