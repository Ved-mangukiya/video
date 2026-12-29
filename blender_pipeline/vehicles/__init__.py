"""Blender Cycles counterpart of the Surat vehicle set (five hero vehicles).

Importing the package never requires Blender: `bpy` is only touched inside
functions, so `python3 -m py_compile` and plain-Python tooling keep working.
"""
from __future__ import annotations

MIN_BLENDER = (4, 2, 0)

__all__ = [
    "MIN_BLENDER",
    "VEHICLE_MODULES",
    "check_blender_version",
    "get_builder",
    "assemble",
    "builder_main",
    "parse_build_args",
]

VEHICLE_MODULES = {
    "auto_rickshaw": "build_auto_rickshaw",
    "commuter_scooter": "build_commuter_scooter",
    "commuter_bike": "build_commuter_bike",
    "compact_sedan": "build_compact_sedan",
    "ambulance": "build_ambulance",
}


def check_blender_version() -> tuple:
    """Return the running Blender version, or raise if it is missing/too old."""
    try:
        import bpy  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "bpy is not available. Run through Blender: "
            "blender -b --factory-startup -P <script.py> -- <args>"
        ) from exc
    version = tuple(bpy.app.version)
    if version < MIN_BLENDER:
        raise RuntimeError(
            "Blender %s or newer is required, found %s"
            % (".".join(map(str, MIN_BLENDER)), bpy.app.version_string)
        )
    return version


def get_builder(name: str):
    """Return the `build(opts)` function for a vehicle key."""
    import importlib

    if name not in VEHICLE_MODULES:
        raise KeyError("Unknown vehicle %r (choose from %s)" % (name, sorted(VEHICLE_MODULES)))
    module = importlib.import_module("%s.%s" % (__name__, VEHICLE_MODULES[name]))
    return module.build


def assemble(rig, opts, overrides=None, collection=None):
    """Turn a finished Rig into Blender objects with materials."""
    from .vehicle_materials import MaterialLibrary

    check_blender_version()
    lib = MaterialLibrary(opts, overrides=overrides)
    objs = rig.build(lib, collection)
    objs["Vehicle_Root"]["triangles"] = rig.tris()
    if lib.textures_used:
        objs["Vehicle_Root"]["cc0_textures"] = ", ".join(sorted(set(lib.textures_used.values())))
    return objs


def script_args():
    """Arguments after `--` on a Blender command line."""
    import sys

    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def add_build_args(ap):
    ap.add_argument("--body-color", help="sRGB hex override for the main paint")
    ap.add_argument("--dust", type=float, default=0.32)
    ap.add_argument("--wetness", type=float, default=0.0)
    ap.add_argument("--steer", type=float, default=0.0)
    ap.add_argument("--wheel-angle", type=float, default=0.0)
    ap.add_argument("--headlight", action="store_true")
    ap.add_argument("--brake", action="store_true")
    ap.add_argument("--upright", action="store_true", help="two-wheelers: fold the side stand")
    ap.add_argument("--center-stand", action="store_true")
    ap.add_argument("--locale", default="hi", choices=("en", "hi"))
    ap.add_argument("--script", default="devanagari", choices=("devanagari", "gujarati"))
    ap.add_argument("--signage", help="JSON file with primaryText / secondaryText")
    ap.add_argument("--siren", type=float, default=None, metavar="SECONDS")
    ap.add_argument("--dome", action="store_true")
    ap.add_argument("--rear-doors", type=float, default=0.0)
    ap.add_argument("--ramp", type=float, default=0.0)
    ap.add_argument("--slide-door", type=float, default=0.0)
    ap.add_argument("--detail", default="hero", choices=("hero", "web"))
    ap.add_argument("--texture-res", default="2K", choices=("1K", "2K", "4K", "8K"))
    ap.add_argument("--no-ambientcg", action="store_true")


def options_from_args(a):
    from .vehicle_config import BuildOptions, load_signage_config

    return BuildOptions(
        body_color=a.body_color, dust=a.dust, wetness=a.wetness, steer=a.steer, wheel_angle=a.wheel_angle,
        headlight_on=a.headlight, brake_on=a.brake, kickstand=not (a.upright or a.center_stand),
        center_stand=a.center_stand, locale=a.locale, script=a.script,
        signage=load_signage_config(a.signage) if a.signage else {}, siren_time=a.siren, dome_light=a.dome,
        rear_doors_open=a.rear_doors, ramp_deploy=a.ramp, slide_door_open=a.slide_door,
        detail=a.detail, texture_res=a.texture_res, use_ambientcg=not a.no_ambientcg,
    )


def parse_build_args(argv=None, extra=None):
    """Shared CLI. `extra(parser)` may add script-specific flags."""
    import argparse

    ap = argparse.ArgumentParser()
    add_build_args(ap)
    if extra:
        extra(ap)
    a = ap.parse_args(script_args() if argv is None else argv)
    return a, options_from_args(a)


def builder_main(key):
    """Entry point of every build_<vehicle>.py: build and save <key>_hero.blend."""
    import os

    import bpy  # type: ignore

    from .vehicle_config import assets_dir

    a, opts = parse_build_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = get_builder(key)(opts)
    path = os.path.join(assets_dir(), key + "_hero.blend")
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    print("[build] %s: %d triangles -> %s" % (key, objs["Vehicle_Root"]["triangles"], path))
    return objs
