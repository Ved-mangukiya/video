"""Single source of truth: 1:1 metric specs, plates, signage strings, paths, kinematics.

Everything here is in the *spec frame*: +Y up, +Z forward, +X = driver's left,
metres, ground-centre origin. `vehicle_geometry` converts to Blender's Z-up
frame when meshes are created, and the glTF exporter converts back to Y-up.

Pure Python: importable without Blender.
"""
from __future__ import annotations

import json
import math
import os
import re
from dataclasses import dataclass, field, replace
from typing import Dict, Optional, Tuple

DEFAULT_DRIVE_ROOT = "/content/drive/MyDrive/MK_Advisor_3D"


# --------------------------------------------------------------------------
# Paths (outputs never go inside the repository)
# --------------------------------------------------------------------------
def drive_root() -> str:
    return os.environ.get("MK_DRIVE_ROOT", DEFAULT_DRIVE_ROOT)


def _inside_repo(path: str) -> bool:
    repo = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    if not os.path.isdir(os.path.join(repo, "blender_pipeline")):
        return False
    path = os.path.realpath(path)
    return os.path.commonpath([os.path.realpath(repo), path]) == os.path.realpath(repo)


def output_dir(*parts: str) -> str:
    """Create and return a directory under MK_DRIVE_ROOT; refuses repo paths."""
    path = os.path.join(drive_root(), *parts)
    if _inside_repo(path):
        raise RuntimeError("Refusing to write generated assets inside the git repository: %s" % path)
    os.makedirs(path, exist_ok=True)
    return path


def assets_dir() -> str:
    return output_dir("assets", "vehicles")


def cc0_dir() -> str:
    override = os.environ.get("AMBIENTCG_CACHE_DIR")
    if override:
        if _inside_repo(override):
            raise RuntimeError("AMBIENTCG_CACHE_DIR must not be inside the git repository")
        os.makedirs(override, exist_ok=True)
        return override
    return output_dir("cc0_cache", "ambientcg")


def font_dir() -> str:
    return output_dir("cc0_cache", "fonts")


# --------------------------------------------------------------------------
# Vehicle specs (section 4.2 engineering targets)
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class VehicleSpec:
    key: str
    label: str
    length: float
    width: float
    height: float
    wheelbase: float
    track_f: float
    track_r: float
    clearance: float
    wheel_r: float
    tire_w: float
    rim_r: float               # bead radius
    axle_f: float              # z of front axle
    axle_r: float              # z of rear axle
    z_min: float
    z_max: float
    max_steer: float
    qa_radius: float
    plate: Tuple[str, str] = ("GJ 05", "")
    commercial_plate: bool = False
    # Nodes left out of the envelope measurement, per axis. Published widths
    # exclude mirrors; optional accessories are excluded everywhere.
    exclude_all: Tuple[str, ...] = ()
    exclude_width: Tuple[str, ...] = ("Mirror_L", "Mirror_R")
    wheels: Tuple[str, ...] = ()
    required_nodes: Tuple[str, ...] = ()


VEHICLES: Dict[str, VehicleSpec] = {
    "auto_rickshaw": VehicleSpec(
        key="auto_rickshaw", label="Auto-Rickshaw",
        length=2.635, width=1.300, height=1.700, wheelbase=2.000,
        track_f=0.0, track_r=1.150, clearance=0.170,
        wheel_r=0.210, tire_w=0.105, rim_r=0.1016,
        axle_f=1.000, axle_r=-1.000, z_min=-1.335, z_max=1.300,
        max_steer=0.58, qa_radius=1.65,
        plate=("GJ 05", "AX 4821"), commercial_plate=True,
        wheels=("Wheel_Front", "Wheel_RL", "Wheel_RR"),
        required_nodes=(
            "Vehicle_Root", "Chassis_Underbody", "Body_Shell", "Bumpers_Trim",
            "Glass_Windscreen", "Interior_Cabin", "Seats_Front", "Seats_Rear",
            "Steer_Front", "Fork_Assembly", "Wheel_Front", "Wheel_RL", "Wheel_RR",
            "Wiper_Driver", "Mirror_L", "Mirror_R", "Canopy_SoftTop",
            "Plate_Front", "Plate_Rear",
        ),
    ),
    "commuter_scooter": VehicleSpec(
        key="commuter_scooter", label="Commuter Scooter",
        length=1.833, width=0.697, height=1.156, wheelbase=1.260,
        track_f=0.0, track_r=0.0, clearance=0.162,
        wheel_r=0.217, tire_w=0.090, rim_r=0.127,
        axle_f=0.630, axle_r=-0.630, z_min=-0.948, z_max=0.885,
        max_steer=0.62, qa_radius=1.15,
        plate=("GJ 05", "SC 3912"),
        wheels=("Wheel_Front", "Wheel_Rear"),
        required_nodes=(
            "Vehicle_Root", "Chassis_Underbody", "Body_Shell", "Bumpers_Trim",
            "Seats_Front", "Steer_Front", "Fork_Assembly", "Wheel_Front",
            "Wheel_Rear", "Mirror_L", "Mirror_R", "Kickstand_L", "Plate_Rear",
        ),
    ),
    "commuter_bike": VehicleSpec(
        key="commuter_bike", label="Commuter Motorcycle",
        length=2.000, width=0.720, height=1.052, wheelbase=1.236,
        track_f=0.0, track_r=0.0, clearance=0.165,
        wheel_r=0.308, tire_w=0.080, rim_r=0.2286,
        axle_f=0.618, axle_r=-0.618, z_min=-1.045, z_max=0.955,
        max_steer=0.56, qa_radius=1.25,
        plate=("GJ 05", "BK 6204"),
        # Published height is to the handlebar/instruments, not the mirror tips.
        exclude_all=("Mirror_L", "Mirror_R"),
        wheels=("Wheel_Front", "Wheel_Rear"),
        required_nodes=(
            "Vehicle_Root", "Chassis_Underbody", "Body_Shell", "Bumpers_Trim",
            "Seats_Front", "Steer_Front", "Fork_Assembly", "Wheel_Front",
            "Wheel_Rear", "Mirror_L", "Mirror_R", "Kickstand_L", "SareeGuard_L",
            "Plate_Rear",
        ),
    ),
    "compact_sedan": VehicleSpec(
        key="compact_sedan", label="Compact Sedan",
        length=3.995, width=1.735, height=1.515, wheelbase=2.450,
        track_f=1.520, track_r=1.530, clearance=0.163,
        wheel_r=0.310, tire_w=0.185, rim_r=0.1778,
        axle_f=1.225, axle_r=-1.225, z_min=-1.997, z_max=1.998,
        max_steer=0.54, qa_radius=2.28,
        plate=("GJ 05", "CR 7104"),
        wheels=("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"),
        required_nodes=(
            "Vehicle_Root", "Chassis_Underbody", "Body_Shell", "Pillars_Roof",
            "Bumpers_Trim", "Glass_Windscreen", "Glass_Backlight",
            "Glass_Side_FL", "Glass_Side_FR", "Glass_Side_RL", "Glass_Side_RR",
            "Interior_Cabin", "Seats_Front", "Seats_Rear", "Steering_Wheel",
            "Steer_FL", "Steer_FR", "Caliper_FL", "Caliper_FR",
            "Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR",
            "Wiper_Driver", "Wiper_Passenger", "Mirror_L", "Mirror_R",
            "Plate_Front", "Plate_Rear",
        ),
    ),
    "ambulance": VehicleSpec(
        key="ambulance", label="Ambulance",
        length=4.950, width=1.975, height=2.480, wheelbase=3.050,
        track_f=1.660, track_r=1.660, clearance=0.185,
        wheel_r=0.352, tire_w=0.215, rim_r=0.1905,
        axle_f=1.525, axle_r=-1.525, z_min=-2.475, z_max=2.475,
        max_steer=0.48, qa_radius=2.95,
        plate=("GJ 05", "AM 2048"), commercial_plate=True,
        exclude_all=("Bull_Bar_Front", "Stretcher_Ramp", "Whip_Antenna",
                     "Step_Cab_L", "Step_Cab_R", "Step_Slide_L"),
        wheels=("Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"),
        required_nodes=(
            "Vehicle_Root", "Chassis_Underbody", "Body_Shell", "Pillars_Roof",
            "Bumpers_Trim", "Glass_Windscreen", "Glass_Side_FL", "Glass_Side_FR",
            "Glass_Side_RL", "Glass_Side_RR", "Glass_Backlight",
            "Interior_Cabin", "Seats_Front", "Steering_Wheel",
            "Steer_FL", "Steer_FR", "Caliper_FL", "Caliper_FR",
            "Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR",
            "Wiper_Driver", "Wiper_Passenger", "Mirror_L", "Mirror_R",
            "Door_Slide_L", "Door_Rear_L", "Door_Rear_R", "Stretcher_Ramp",
            "Bull_Bar_Front", "Step_Cab_L", "Step_Cab_R", "Step_Slide_L",
            "Lightbar_Housing", "Lightbar_Dome_Red", "Lightbar_Dome_Blue",
            "Lightbar_Dome_Amber", "Signage_Brow", "Signage_Hood",
            "Signage_Side_L", "Signage_Side_R", "Signage_Rear",
            "Plate_Front", "Plate_Rear",
        ),
    ),
}


# --------------------------------------------------------------------------
# Build options
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class BuildOptions:
    """Rest-pose and look options shared by all builders."""
    body_color: Optional[str] = None      # sRGB hex, builder default when None
    dust: float = 0.32
    wetness: float = 0.0
    steer: float = 0.0                    # rad, + = left (+X)
    wheel_angle: float = 0.0              # rad, + = rolling forward
    headlight_on: bool = False
    brake_on: bool = False
    # two-wheelers
    kickstand: bool = True
    center_stand: bool = False
    saree_guard: bool = True
    # rickshaw
    fare_meter: bool = True
    # ambulance
    locale: str = "hi"                    # en | hi
    script: str = "devanagari"            # devanagari | gujarati (when locale=hi)
    signage: Dict[str, str] = field(default_factory=dict)
    mirror_hood_text: bool = True
    siren_time: Optional[float] = None    # None = parked quiet, else seconds
    dome_light: bool = False
    rear_doors_open: float = 0.0          # 0..1 -> 0..105 deg
    ramp_deploy: float = 0.0              # 0..1
    slide_door_open: float = 0.0          # 0..1 -> 0..1.05 m
    bull_bar: bool = True
    side_steps: bool = True
    # tessellation: "hero" for Cycles, "web" for real-time GLB budgets
    detail: str = "hero"
    # materials
    texture_res: str = "2K"
    use_ambientcg: bool = True

    def with_(self, **kw) -> "BuildOptions":
        return replace(self, **kw)


def options_from_dict(data: dict) -> BuildOptions:
    known = {k: v for k, v in data.items() if k in BuildOptions.__dataclass_fields__}
    return BuildOptions(**known)


# --------------------------------------------------------------------------
# Localised signage
# --------------------------------------------------------------------------
SIGNAGE = {
    ("en", "latin"): {"primary": "AMBULANCE", "secondary": "EMERGENCY"},
    ("hi", "devanagari"): {"primary": "एम्बुलेंस", "secondary": "आपातकालीन"},
    ("hi", "gujarati"): {"primary": "એમ્બ્યુલન્સ", "secondary": "તાત્કાલિક"},
}

_FORBIDDEN_TEXT = (
    (re.compile(r"\+?\d[\d\s-]{6,}\d"), "phone-like number"),
    (re.compile(r"@"), "email/handle"),
    (re.compile(r"(?<!\d)20[2-3]\d(?!\d)"), "year stamp"),
    (re.compile(r"(?<!\d)10[28](?!\d)"), "emergency-service number"),
)


def audit_text(text: str) -> str:
    """Reject signage overrides that carry private, dated or service-number text."""
    for pattern, why in _FORBIDDEN_TEXT:
        if pattern.search(text):
            raise ValueError("Signage text rejected (%s)" % why)
    return text


def signage_text(opts: BuildOptions) -> Dict[str, str]:
    script = "latin" if opts.locale == "en" else opts.script
    try:
        base = dict(SIGNAGE[(opts.locale, script)])
    except KeyError:
        raise ValueError("No signage preset for locale=%r script=%r" % (opts.locale, script))
    base["script"] = script
    for src, dst in (("primaryText", "primary"), ("secondaryText", "secondary")):
        if opts.signage.get(src):
            base[dst] = audit_text(str(opts.signage[src]))
    return base


def load_signage_config(path: str) -> Dict[str, str]:
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    out = {k: str(v) for k, v in data.items() if k in ("primaryText", "secondaryText")}
    for value in out.values():
        audit_text(value)
    return out


# --------------------------------------------------------------------------
# Kinematics (section 6.4 / 27)
# --------------------------------------------------------------------------
def clamp(x: float, lo: float, hi: float) -> float:
    return lo if x < lo else hi if x > hi else x


def smoothstep01(t: float) -> float:
    t = clamp(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def ackermann(steer: float, wheelbase: float, track: float, max_steer: float) -> Tuple[float, float]:
    """(left, right) road-wheel angles; positive = towards +X (left)."""
    d = clamp(steer, -max_steer, max_steer)
    if abs(d) < 1e-4:
        return 0.0, 0.0
    radius = wheelbase / math.tan(abs(d))
    sgn = 1.0 if d > 0 else -1.0
    inner = sgn * math.atan(wheelbase / max(0.5, radius - track * 0.5))
    outer = sgn * math.atan(wheelbase / (radius + track * 0.5))
    return (inner, outer) if d > 0 else (outer, inner)


def ramp_hinge(phase: float, hinge_y: float = 0.465, ramp_len: float = 1.62) -> Dict[str, float]:
    """X rotation taking the ramp from vertical (0) to ground-tangent (1)."""
    eased = smoothstep01(phase)
    deployed = math.pi * 0.5 + math.asin(clamp(hinge_y / ramp_len, 0.0, 0.99))
    rot_x = -eased * deployed
    return {
        "rot_x": rot_x,
        "tip_y": hinge_y + math.cos(rot_x) * ramp_len,
        "tip_dz": math.sin(rot_x) * ramp_len,
    }


def lightbar_pulse(time_s: float) -> Dict[str, float]:
    """Deterministic asymmetric double-burst cadence, 0..1 per colour."""
    cyc = ((time_s % 0.85) + 0.85) % 0.85

    def burst(a: float, b: float) -> float:
        return 1.0 if (a <= cyc < a + 0.08) or (b <= cyc < b + 0.08) else 0.08

    amber = 0.85 if (0.28 <= cyc < 0.36) or (0.70 <= cyc < 0.78) else 0.06
    return {"red": burst(0.00, 0.14), "blue": burst(0.42, 0.56), "amber": amber}
