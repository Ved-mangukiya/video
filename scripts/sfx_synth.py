#!/usr/bin/env python3
"""
Procedural 3D SFX & Foley Synthesizer
Generates realistic 48kHz stereo WAV/M4A cues from libraries/audio/sfxCatalog.json
using deterministic waveform synthesis + FFmpeg spatial panning, filter sweeps,
and multi-tap hall reverb endings.
"""
import argparse
import json
import math
import os
import random
import struct
import subprocess
import tempfile
import wave
import zlib

SAMPLE_RATE = 48000
CATALOG_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "libraries",
    "audio",
    "sfxCatalog.json",
)


def synth_raw_wav(preset: dict, raw_wav_path: str):
    dur = float(preset["durationSec"])
    n_samples = max(1200, int(dur * SAMPLE_RATE))
    f0 = float(preset["baseFreqHz"])
    f1 = float(preset["endFreqHz"])
    stype = preset["synthType"]
    pan_s = float(preset["panStart"])
    pan_e = float(preset["panEnd"])
    rng = random.Random(zlib.crc32(preset["id"].encode()))  # hash() of a string differs in every Python run

    frames = bytearray()
    phase = 0.0
    phase2 = 0.0
    lp = 0.0

    for i in range(n_samples):
        u = i / max(1, n_samples - 1)
        freq = f0 + (f1 - f0) * (u ** 1.3)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        phase2 += 2.0 * math.pi * (freq * 1.498) / SAMPLE_RATE

        if stype == "sub_impact":
            env = math.exp(-u * 6.5) * min(1.0, u * 90.0)
            sig = math.sin(phase) * 0.85 + math.sin(phase * 0.5) * 0.35 + (rng.uniform(-1, 1) * 0.18 * math.exp(-u * 25.0))
        elif stype == "noise_sweep":
            env = math.sin(math.pi * u) ** 1.4
            noise = rng.uniform(-1.0, 1.0)
            alpha = min(0.95, max(0.02, freq / (SAMPLE_RATE * 0.35)))
            lp = lp + alpha * (noise - lp)
            sig = lp * 0.85 + math.sin(phase) * 0.18
        elif stype == "glass_tap":
            env = math.exp(-u * 14.0) * min(1.0, u * 250.0)
            sig = (math.sin(phase) * 0.55 + math.sin(phase * 2.71) * 0.32 + math.sin(phase * 4.12) * 0.18)
        elif stype == "chime_chord":
            env = math.exp(-u * 5.0) * min(1.0, u * 160.0)
            sig = (math.sin(phase) * 0.5 + math.sin(phase2) * 0.32 + math.sin(phase * 2.0) * 0.22)
        elif stype == "paper_foley":
            burst = math.exp(-((u - 0.25) * 9.0) ** 2) + 0.65 * math.exp(-((u - 0.58) * 11.0) ** 2)
            noise = rng.uniform(-1.0, 1.0)
            lp = lp + 0.32 * (noise - lp)
            sig = (noise - lp) * 0.9
            env = min(1.0, burst)
        elif stype == "tick_pulse":
            pulses = 4 if dur >= 1.2 else 2
            pos = (u * pulses) % 1.0
            env = math.exp(-pos * 26.0)
            sig = math.sin(phase) * 0.7 + rng.uniform(-0.3, 0.3)
        elif stype == "glitch_burst":
            step = int(u * 24)
            gate = 1.0 if ((step * 7 + 3) % 5) != 0 else 0.15
            env = (1.0 - u) * gate
            sig = math.copysign(0.7, math.sin(phase)) + rng.uniform(-0.35, 0.35)
        else:  # drone_pad
            env = min(1.0, u * 4.0) * min(1.0, (1.0 - u) * 3.0)
            sig = (math.sin(phase) * 0.45 + math.sin(phase2) * 0.3 + math.sin(phase * 0.5) * 0.35)

        val = max(-0.98, min(0.98, sig * env * 0.78))
        pan = pan_s + (pan_e - pan_s) * u  # -1 left .. +1 right
        left = val * math.sqrt(max(0.0, (1.0 - pan) * 0.5))
        right = val * math.sqrt(max(0.0, (1.0 + pan) * 0.5))
        frames += struct.pack("<hh", int(left * 32767), int(right * 32767))

    with wave.open(raw_wav_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(bytes(frames))


def process_with_ffmpeg(preset: dict, raw_wav: str, out_path: str):
    rev = float(preset["reverbTailSec"])
    filt = preset["filterType"]
    filters = []
    if filt == "lowpass":
        filters.append(f"lowpass=f={max(120, int(max(preset['baseFreqHz'], preset['endFreqHz']) * 1.8))}")
    elif filt == "highpass":
        filters.append(f"highpass=f={max(80, int(min(preset['baseFreqHz'], preset['endFreqHz']) * 0.6))}")

    if rev > 0.15:
        d1 = int(min(220, max(35, rev * 45)))
        d2 = int(min(480, max(80, rev * 95)))
        filters.append(f"apad=pad_dur={rev:.2f}")
        filters.append(f"aecho=0.8:0.75:{d1}|{d2}:0.38|0.22")

    filters.append("alimiter=limit=0.95")
    af = ",".join(filters)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", raw_wav, "-af", af, out_path],
        check=True,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--id", required=True, help="Preset ID from sfxCatalog.json")
    parser.add_argument("--out", required=True, help="Output WAV or M4A file path")
    args = parser.parse_args()

    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    match = next((p for p in catalog["presets"] if p["id"] == args.id), None)
    if not match:
        raise SystemExit(f"Unknown SFX preset ID: {args.id}")

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        raw_wav = os.path.join(tmp, "raw.wav")
        synth_raw_wav(match, raw_wav)
        process_with_ffmpeg(match, raw_wav, args.out)
    print(f"Synthesized {args.id} -> {args.out}")


if __name__ == "__main__":
    main()
