#!/usr/bin/env python3
"""Numbers and words the Blender hospital shares with the Three.js previz, read from the TypeScript at run time.

    python3 blender_pipeline/stage_source.py --parity [--frames 600]

`src/` owns them; nothing is copied here:
  SIGN_FLICKER                src/lifeInMotion/stages/hospitalFlicker.ts
  hospital_main_fascia        src/surat/world/localizedSignage.ts
  SIGN_BOX, STREET_LAMPS      src/lifeInMotion/stages/hospital/layout.ts
  CAMERA_KEYS (both shapes)   src/lifeInMotion/stages/hospital/layout.ts

The two short curves (dying sign letter, light bar) are ported below. `--parity` bundles the TypeScript with the
project's esbuild, runs it in Node, and compares every frame, so a change on one side cannot go unnoticed.
Standard library only; works with and without Blender.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
from typing import Dict, List, Optional, Tuple

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FLICKER_TS = "src/lifeInMotion/stages/hospitalFlicker.ts"
SIGNS_TS = "src/surat/world/localizedSignage.ts"
LAYOUT_TS = "src/lifeInMotion/stages/hospital/layout.ts"
KINEMATICS_TS = "src/surat/vehicles/shared/kinematics.ts"
TOLERANCE = 1e-9


def read(path: str) -> str:
    with open(os.path.join(REPO, *path.split("/")), encoding="utf-8") as fh:
        return fh.read()


def literal(source: str, name: str):
    """The plain data literal of `export const <name> ... = {...}` or `[...]`, as Python values."""
    m = re.search(r"export const %s\b[^=]*=\s*([\[{])" % re.escape(name), source)
    if not m:
        raise RuntimeError("%s is not in the TypeScript source any more" % name)
    start, depth = m.start(1), 0
    for i in range(start, len(source)):
        depth += source[i] in "[{"
        depth -= source[i] in "]}"
        if not depth:
            break
    body = re.sub(r"/\*.*?\*/", "", source[start:i + 1], flags=re.S)
    body = re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', body)
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", body).replace("'", '"'))


SIGN_FLICKER: Dict = literal(read(FLICKER_TS), "SIGN_FLICKER")
SIGN_BOX: Dict = literal(read(LAYOUT_TS), "SIGN_BOX")
STREET_LAMPS: List[Dict] = literal(read(LAYOUT_TS), "STREET_LAMPS")


def camera_keys(portrait: bool) -> List[Dict]:
    """The walk of the hospital opening. The upright film has its own first keys and shares the rest."""
    source = read(LAYOUT_TS)
    wide = literal(source, "CAMERA_KEYS")
    if not portrait:
        return wide
    m = re.search(r"export const CAMERA_KEYS_PORTRAIT\b[^=]*= (\[.*?), \.\.\.CAMERA_KEYS\.slice\((\d+)\)\]", source)
    if not m:
        raise RuntimeError("CAMERA_KEYS_PORTRAIT has another form in layout.ts now")
    return json.loads(re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', m.group(1)) + "]") + wide[int(m.group(2)):]


def fascia_words() -> Dict[str, Tuple[str, ...]]:
    """en: name, wing. hi: Hindi name, Gujarati name, wing (the part before the dot)."""
    row = re.search(r"hospital_main_fascia: plate\('hospital_main_fascia', (.*?)\),\n", read(SIGNS_TS))
    if not row:
        raise RuntimeError("hospital_main_fascia is not in localizedSignage.ts any more")
    en, hi, gu = [re.findall(r"'([^']*)'", part) for part in re.findall(r"\[([^\]]*)\]", row.group(1))[:3]]
    return {"en": (en[0], en[1]), "hi": (hi[0], gu[0], hi[1].split(" · ")[0])}


def flicker_letter(locale: str) -> Tuple[int, int]:
    """(line, character) of the dying letter: the A of HOSPITAL, or the last letter of the Hindi name."""
    name = fascia_words()[locale][0]
    if locale == "en":
        at = name.rindex("HOSPITAL") + "HOSPITAL".index("A")
        return 0, at
    return 0, len(name) - 1


# --------------------------------------------------------------------------
# Ported curves
# --------------------------------------------------------------------------
def hospital_sign_flicker(frame: float, fps: float) -> Dict:
    """getHospitalSignFlicker() of hospitalFlicker.ts: level 1 = steady, orange afterglow, arc at the terminals."""
    f = SIGN_FLICKER
    period = f["period"]
    t = math.fmod(math.fmod(frame / fps, period) + period, period) + 1e-3
    hum = 0.99 + 0.01 * math.sin(frame * 2.39996)
    row = lambda level, afterglow, arc, phase: {"level": level, "afterglow": afterglow, "arc": arc, "phase": phase}
    if t < f["sag"]:
        return row(hum, 0.0, 0.0, "steady")
    if t < f["blinks"][0][0]:
        return row(1 - f["sagDepth"] * min(1.0, (t - f["sag"]) / 0.1), 0.0, 0.0, "sag")
    if t < f["dead"]:
        off = any(a <= t < b for a, b in f["blinks"])
        return row(0.07, 0.5, 0.0, "blink") if off else row(1.08, 0.0, 0.5, "blink")
    if t < f["surge"]:
        return row(f["dim"], math.exp(-(t - f["dead"]) / f["afterglowTau"]), 0.0, "dead")
    s = (t - f["surge"]) / f["settle"]
    if s < 1:
        crackle = 0.5 + 0.5 * math.sin(frame * 12.9898 + 4.1)
        return row(1 + (1 - s) * (0.42 - 0.5 * crackle * (1 - s)), 0.0, (1 - s) * (0.55 + 0.45 * crackle), "surge")
    return row(hum, 0.0, 0.0, "steady")


def lightbar(time_s: float) -> Dict[str, float]:
    """computeLightbarPulse() of kinematics.ts; the vehicle set owns the port."""
    if __package__:
        from .vehicles.vehicle_config import lightbar_pulse
    else:
        sys.path.insert(0, os.path.join(REPO, "blender_pipeline", "vehicles"))
        from vehicle_config import lightbar_pulse  # type: ignore
    return lightbar_pulse(time_s)


# --------------------------------------------------------------------------
# Parity with the TypeScript
# --------------------------------------------------------------------------
_PROBE = """
import esbuild from %(esbuild)s;
import { createRequire } from 'node:module';
const { root, frames, fps } = JSON.parse(process.argv[1]);
const r = await esbuild.build({ stdin: { contents: `
  export { getHospitalSignFlicker, computeTubeFlicker } from './%(flicker)s'; export { computeLightbarPulse } from './%(kin)s';`,
  resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent' });
const mod = { exports: {} };
new Function('module', 'exports', 'require', r.outputFiles[0].text)(mod, mod.exports, createRequire(root + '/package.json'));
const m = mod.exports, out = [];
for (let f = 0; f < frames; f++) out.push([m.getHospitalSignFlicker(f, fps), m.computeLightbarPulse(f / fps), m.computeTubeFlicker(f / fps, 2)]);
process.stdout.write(JSON.stringify(out));
"""


def typescript_values(frames: int, fps: int) -> Optional[list]:
    """The real functions, frame by frame; None when Node or the project's esbuild is missing."""
    node, esbuild = shutil.which("node"), os.path.join(REPO, "node_modules", "esbuild", "lib", "main.js")
    node = node or next((p for p in ("/usr/local/bin/node", "/opt/homebrew/bin/node") if os.path.exists(p)), None)
    if not node or not os.path.exists(esbuild):
        return None
    code = _PROBE % {"esbuild": json.dumps(esbuild), "flicker": FLICKER_TS, "kin": KINEMATICS_TS}
    run = subprocess.run([node, "--input-type=module", "-e", code, json.dumps({"root": REPO, "frames": frames, "fps": fps})],
                         capture_output=True, text=True, timeout=120)
    if run.returncode:
        raise RuntimeError("The TypeScript probe failed:\n" + run.stderr[-2000:])
    return json.loads(run.stdout)


def check_parity(frames: int = 600, fps: int = 30, tube=None) -> Dict:
    """Compare both ports over `frames`. `tube` is the ceiling-tube port of hospital_set_build, when at hand."""
    ts = typescript_values(frames, fps)
    if ts is None:
        return {"status": "UNVERIFIED: node or node_modules/esbuild is missing here", "frames": 0}
    worst, phases = 0.0, {}
    for f, (sign, bar, tired) in enumerate(ts):
        mine, lights = hospital_sign_flicker(f, fps), lightbar(f / fps)
        if mine["phase"] != sign["phase"]:
            raise AssertionError("frame %d: phase %s here, %s in TypeScript" % (f, mine["phase"], sign["phase"]))
        phases[mine["phase"]] = phases.get(mine["phase"], 0) + 1
        pairs = [(mine[k], sign[k]) for k in ("level", "afterglow", "arc")] + [(lights[k], bar[k]) for k in bar]
        if tube:
            pairs.append((tube(f / fps, 2), tired))
        d = max(abs(a - b) for a, b in pairs)
        worst = max(worst, d)
        if d > TOLERANCE:
            raise AssertionError("frame %d differs from TypeScript by %g: %s / %s" % (f, d, mine, sign))
    return {"status": "ok", "frames": frames, "worst": worst, "phases": phases}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--parity", action="store_true", help="compare the Python ports with the TypeScript")
    ap.add_argument("--frames", type=int, default=600)
    ap.add_argument("--fps", type=int, default=30)
    a = ap.parse_args()
    print(json.dumps({"SIGN_FLICKER": SIGN_FLICKER, "SIGN_BOX": SIGN_BOX, "STREET_LAMPS": STREET_LAMPS, "fascia": fascia_words(),
                      "letter": {k: flicker_letter(k) for k in ("en", "hi")}}, ensure_ascii=False, indent=1))
    if a.parity:
        rep = check_parity(a.frames, a.fps)
        print("[parity]", json.dumps(rep))
        return 0 if rep["status"] == "ok" else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
