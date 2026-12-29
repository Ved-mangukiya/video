#!/usr/bin/env python3
"""
Cinematic Audio Mastering & Transition Processor
Supports:
  1. ending-reverb : Smooth exponential fade + multi-tap hall reverb tail decay.
  2. rise-curve    : Slowed/low-pass muted intro (0..5s) rising into full clarity (5..15s).
  3. master-mix    : Mixes Voiceover + Ducked BGM + 3D SFX timeline + -14 LUFS loudnorm.
"""
import argparse
import json
import os
import subprocess
import tempfile


def apply_ending_reverb(inp: str, out: str, tail_sec: float = 2.8, fade_sec: float = 1.6):
    probe = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", inp],
        text=True,
    ).strip()
    dur = float(probe)
    fade_start = max(0.0, dur - fade_sec)
    af = (
        f"afade=t=out:st={fade_start:.2f}:d={fade_sec:.2f},"
        f"apad=pad_dur={tail_sec:.2f},"
        f"aecho=0.85:0.78:60|135|240:0.42|0.28|0.16,"
        f"afade=t=out:st={max(0.0, dur + tail_sec - 1.2):.2f}:d=1.2,"
        f"alimiter=limit=0.95"
    )
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", inp, "-af", af, out], check=True)
    print(f"Applied ending reverb ({tail_sec}s tail) -> {out}")


def apply_rise_curve(
    inp: str,
    out: str,
    slow_end_sec: float = 5.0,
    rise_end_sec: float = 15.0,
    slow_tempo: float = 0.84,
):
    """
    0..slow_end_sec: slowed, warm low-pass underwater bed + heavy reverb, subtle level.
    slow_end_sec..rise_end_sec: progressive volume & clarity rise opening into full stereo.
    """
    rise_dur = max(0.5, rise_end_sec - slow_end_sec)
    # lowpass takes no expression, so its corner is moved by a command every 0.1 s.
    steps = round(rise_dur / 0.1)
    opening = ";".join(f"{slow_end_sec + rise_dur * k / steps:.3f} lowpass@rise f {650 + 17350 * k // steps}" for k in range(1, steps + 1))
    af = (
        f"atempo={slow_tempo},"
        f"aecho=0.8:0.72:55|125:0.35|0.20,"
        f"asendcmd=c='{opening}',lowpass@rise=f=650,"
        f"volume='if(lt(t,{slow_end_sec}),0.28,if(lt(t,{rise_end_sec}),0.28+0.72*((t-{slow_end_sec})/{rise_dur}),1.0))':eval=frame,"
        f"alimiter=limit=0.95"
    )
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", inp, "-af", af, out], check=True)
    print(f"Applied slowed-to-rise curve (0-{slow_end_sec}s muted -> {rise_end_sec}s full rise) -> {out}")


def master_mix(vo: str, bgm: str, cues_json: str, out: str):
    with open(cues_json, "r", encoding="utf-8") as f:
        cues = json.load(f)

    inputs = ["-i", vo, "-i", bgm]
    filter_parts = [
        "[0:a]aresample=48000,highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=60[vo]",
        "[1:a]aresample=48000,volume=0.22[bgm_raw]",
        "[bgm_raw][vo]sidechaincompress=threshold=0.03:ratio=4.5:attack=25:release=280[bgm_ducked]",
    ]
    mix_labels = ["[vo]", "[bgm_ducked]"]

    with tempfile.TemporaryDirectory() as tmp:
        for idx, cue in enumerate(cues):
            sfx_path = cue["file"]
            if not os.path.exists(sfx_path):
                continue
            inp_idx = 2 + len(mix_labels) - 2
            inputs.extend(["-i", sfx_path])
            delay_ms = int(float(cue.get("timeSec", 0)) * 1000)
            vol = float(cue.get("volume", 0.65))
            lbl = f"[sfx{idx}]"
            filter_parts.append(
                f"[{inp_idx}:a]aresample=48000,volume={vol},adelay={delay_ms}|{delay_ms}{lbl}"
            )
            mix_labels.append(lbl)

        filter_parts.append(
            f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,"
            f"loudnorm=I=-14:TP=-1.5:LRA=9[out]"
        )
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            *inputs,
            "-filter_complex", ";".join(filter_parts),
            "-map", "[out]",
            "-c:a", "aac", "-b:a", "320k",
            out,
        ]
        subprocess.run(cmd, check=True)
    print(f"Mastered cinematic audio -> {out}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", required=True, choices=["ending-reverb", "rise-curve", "master-mix"])
    parser.add_argument("--input", help="Input audio path")
    parser.add_argument("--vo", help="Voiceover path (master-mix)")
    parser.add_argument("--bgm", help="BGM path (master-mix)")
    parser.add_argument("--cues", help="JSON cue list path (master-mix)")
    parser.add_argument("--out", required=True, help="Output audio path")
    parser.add_argument("--tail-sec", type=float, default=2.8)
    parser.add_argument("--slow-end", type=float, default=5.0)
    parser.add_argument("--rise-end", type=float, default=15.0)
    args = parser.parse_args()

    if args.mode == "ending-reverb":
        apply_ending_reverb(args.input, args.out, tail_sec=args.tail_sec)
    elif args.mode == "rise-curve":
        apply_rise_curve(args.input, args.out, slow_end_sec=args.slow_end, rise_end_sec=args.rise_end)
    elif args.mode == "master-mix":
        master_mix(args.vo, args.bgm, args.cues, args.out)


if __name__ == "__main__":
    main()
