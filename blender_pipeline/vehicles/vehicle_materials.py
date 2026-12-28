"""Principled BSDF materials for the hero vehicles (Blender 4.2+ socket names).

Base values follow the brief's optical table (physicallybased.info calibrated).
Each material keeps its plain constants in custom properties, so the glTF
exporter can receive clean factors after the procedural nodes are removed
(`flatten_for_export`).
"""
from __future__ import annotations

from typing import Dict, Optional, Tuple

import bpy  # type: ignore

from . import ambientcg_cache
from .vehicle_config import BuildOptions, lightbar_pulse

# key: sRGB, metallic, roughness, ior, coat, coat roughness, sheen, kind[, slot, tile size in m]
TABLE: Dict[str, tuple] = {
    # paints
    "paint-rickshaw-green": ("#184B30", 0.08, 0.33, 1.50, 1.00, 0.12, 0.0, "paint"),
    "paint-rickshaw-yellow": ("#D4A21A", 0.04, 0.36, 1.50, 0.92, 0.14, 0.0, "paint"),
    "paint-sedan-metallic": ("#9DA1A4", 0.58, 0.29, 1.50, 1.00, 0.05, 0.0, "flake"),
    "paint-scooter-metallic": ("#6B7278", 0.42, 0.31, 1.50, 1.00, 0.07, 0.0, "flake"),
    "paint-bike-gloss": ("#7A1E22", 0.35, 0.26, 1.50, 1.00, 0.06, 0.0, "flake"),
    "paint-bike-stripe": ("#B9BDC1", 0.55, 0.28, 1.50, 1.00, 0.06, 0.0, "flake"),
    "paint-ambulance-ivory": ("#ECEBE6", 0.05, 0.33, 1.50, 0.90, 0.12, 0.0, "paint"),
    "paint-ambulance-crimson": ("#8F3434", 0.04, 0.39, 1.50, 0.72, 0.18, 0.0, "paint"),
    "paint-ambulance-slate-blue": ("#2F5980", 0.06, 0.37, 1.50, 0.78, 0.16, 0.0, "paint"),
    "piano-black": ("#141517", 0.00, 0.14, 1.50, 1.00, 0.03, 0.0, "plain"),
    # rubber and plastics
    "tire-rubber-tread": ("#1E1F21", 0.0, 0.86, 1.52, 0.0, 0.0, 0.0, "tire", "rubber", 0.35),
    "tire-rubber-sidewall": ("#262523", 0.0, 0.90, 1.52, 0.0, 0.0, 0.0, "tire", "rubber", 0.35),
    "abs-plastic-textured": ("#212326", 0.0, 0.70, 1.54, 0.0, 0.0, 0.0, "pebble"),
    "abs-grey": ("#55585B", 0.0, 0.62, 1.54, 0.0, 0.0, 0.0, "pebble"),
    "rubber-grip-knurled": ("#1B1C1E", 0.0, 0.83, 1.52, 0.0, 0.0, 0.0, "pebble", "rubber", 0.25),
    "gap": ("#0E0F10", 0.0, 0.95, 1.45, 0.0, 0.0, 0.0, "plain"),
    # metals
    "chrome-triple-plate": ("#E6E8EB", 1.0, 0.07, 1.50, 0.0, 0.0, 0.0, "metal"),
    "aluminum-anodized": ("#BFC5CA", 0.94, 0.29, 1.50, 0.0, 0.0, 0.0, "brushed", "brushed_metal", 0.6),
    "aluminum-machined-alloy": ("#CFD3D6", 0.96, 0.20, 1.50, 0.0, 0.0, 0.0, "metal"),
    "aluminum-cast-engine": ("#989C9F", 0.86, 0.50, 1.50, 0.0, 0.0, 0.0, "cast", "cast_aluminium", 0.3),
    "alloy-dark": ("#2E3236", 0.80, 0.34, 1.50, 0.4, 0.2, 0.0, "metal"),
    "steel-commercial-rim": ("#969CA2", 0.62, 0.45, 1.50, 0.22, 0.38, 0.0, "rim"),
    "steel-dish-rim": ("#8C9298", 0.62, 0.42, 1.50, 0.15, 0.38, 0.0, "rim"),
    "steel-painted-chassis": ("#25272A", 0.35, 0.64, 1.50, 0.15, 0.45, 0.0, "pebble"),
    "steel-galvanized-bolt": ("#B4B8BC", 0.92, 0.33, 1.50, 0.0, 0.0, 0.0, "plain"),
    "steel-diamond-plate": ("#A9AEB2", 0.90, 0.36, 1.50, 0.0, 0.0, 0.0, "metal", "diamond_plate", 0.5),
    "cast-iron-brake-disc": ("#8A8985", 0.90, 0.36, 1.50, 0.0, 0.0, 0.0, "metal", "cast_iron", 0.3),
    "rust-iron": ("#5B4433", 0.55, 0.78, 1.50, 0.0, 0.0, 0.0, "cast"),
    "exhaust-header-heat": ("#5E4E42", 0.78, 0.60, 1.50, 0.0, 0.0, 0.0, "heat"),
    "oil-chain-steel": ("#2C2926", 0.82, 0.46, 1.50, 0.0, 0.0, 0.0, "metal"),
    "soot": ("#181716", 0.0, 0.95, 1.45, 0.0, 0.0, 0.0, "plain"),
    "handle-weathered-metal": ("#4A4E53", 0.60, 0.44, 1.50, 0.3, 0.36, 0.0, "handle"),
    "spring-painted": ("#2B2E31", 0.40, 0.42, 1.50, 0.4, 0.2, 0.0, "plain"),
    # glazing and optics
    "glass-laminated-windscreen": ("#E2ECEC", 0.0, 0.02, 1.52, 0.0, 0.03, 0.0, "glass"),
    "glass-privacy-ambulance": ("#2B373D", 0.0, 0.06, 1.52, 0.0, 0.04, 0.0, "glass"),
    "glass-frosted-band": ("#C9D6D8", 0.0, 0.42, 1.52, 0.0, 0.04, 0.0, "frost"),
    "glass-frit": ("#101112", 0.0, 0.25, 1.52, 0.5, 0.05, 0.0, "plain"),
    "glass-solar-band": ("#35566A", 0.0, 0.03, 1.52, 0.0, 0.03, 0.0, "glass"),
    "mirror-silvered": ("#DCE2E6", 1.0, 0.03, 1.50, 0.0, 0.0, 0.0, "plain"),
    "lens-headlight-glass": ("#F2F4F5", 0.0, 0.03, 1.59, 0.0, 0.03, 0.0, "lens"),
    "reflector-parabolic-chrome": ("#ECEFF2", 1.0, 0.07, 1.50, 0.0, 0.0, 0.0, "plain"),
    "acrylic-taillight-red": ("#C01C1E", 0.0, 0.12, 1.49, 0.0, 0.05, 0.0, "lens"),
    "acrylic-indicator-amber": ("#E08218", 0.0, 0.14, 1.49, 0.0, 0.06, 0.0, "lens"),
    "acrylic-lightbar-red": ("#C23030", 0.0, 0.10, 1.49, 0.0, 0.04, 0.0, "lens"),
    "acrylic-lightbar-blue": ("#2C6CC0", 0.0, 0.10, 1.49, 0.0, 0.04, 0.0, "lens"),
    "acrylic-lightbar-amber": ("#E08218", 0.0, 0.10, 1.49, 0.0, 0.04, 0.0, "lens"),
    "pvc-rear-window-clouded": ("#C8D0D2", 0.0, 0.28, 1.53, 0.0, 0.22, 0.0, "pvc"),
    "reflex-red": ("#9A1618", 0.0, 0.18, 1.49, 1.0, 0.05, 0.0, "prism"),
    "reflex-amber": ("#C86E10", 0.0, 0.18, 1.49, 1.0, 0.05, 0.0, "prism"),
    # trim
    "vinyl-seat-rexine": ("#232120", 0.0, 0.58, 1.48, 0.18, 0.42, 0.08, "vinyl", "vinyl", 0.4),
    "vinyl-seat-tan": ("#6E5B47", 0.0, 0.58, 1.48, 0.18, 0.42, 0.08, "vinyl"),
    "vinyl-piping": ("#77787A", 0.0, 0.50, 1.48, 0.2, 0.4, 0.0, "plain"),
    "fabric-seat-grey": ("#4B4A48", 0.0, 0.90, 1.46, 0.0, 0.0, 0.35, "canvas"),
    "canvas-canopy-woven": ("#252629", 0.0, 0.93, 1.46, 0.0, 0.0, 0.48, "canvas", "canvas", 0.35),
    "carpet": ("#1F2022", 0.0, 0.96, 1.46, 0.0, 0.0, 0.3, "canvas"),
    "headliner": ("#ABA9A2", 0.0, 0.92, 1.46, 0.0, 0.0, 0.2, "plain"),
    "bulkhead-sage": ("#B9C4BA", 0.0, 0.62, 1.48, 0.0, 0.0, 0.0, "plain"),
    "mattress": ("#3B4D54", 0.0, 0.62, 1.48, 0.1, 0.4, 0.0, "vinyl"),
    "plate-white": ("#E4E3DC", 0.05, 0.38, 1.50, 0.55, 0.20, 0.0, "plain"),
    "plate-yellow": ("#DDAF1E", 0.05, 0.38, 1.50, 0.55, 0.20, 0.0, "plain"),
    "plate-ink": ("#17181A", 0.0, 0.45, 1.50, 0.3, 0.2, 0.0, "plain"),
    "decal-crimson": ("#8F2C2C", 0.0, 0.42, 1.50, 0.25, 0.20, 0.0, "plain"),
    "decal-blue": ("#2F5980", 0.0, 0.42, 1.50, 0.25, 0.20, 0.0, "plain"),
    "decal-ivory": ("#ECEBE6", 0.0, 0.42, 1.50, 0.25, 0.20, 0.0, "plain"),
    "hazard-yellow": ("#D9A514", 0.0, 0.42, 1.50, 0.3, 0.2, 0.0, "plain"),
    "dial-face": ("#17191B", 0.0, 0.55, 1.50, 0.0, 0.0, 0.0, "plain"),
    "dial-mark": ("#DAD8CF", 0.0, 0.55, 1.50, 0.0, 0.0, 0.0, "plain"),
    "dial-red": ("#B5261E", 0.0, 0.55, 1.50, 0.0, 0.0, 0.0, "plain"),
    "cable-black": ("#17181A", 0.0, 0.55, 1.50, 0.0, 0.0, 0.0, "plain"),
    "brass": ("#A88A4E", 0.95, 0.35, 1.50, 0.0, 0.0, 0.0, "plain"),
    # emitters: (colour when unlit)
    "lamp-head": ("#D9D6CC", 0.0, 0.25, 1.50, 0.0, 0.0, 0.0, "emit"),
    "lamp-drl": ("#DDE2E8", 0.0, 0.30, 1.50, 0.0, 0.0, 0.0, "emit"),
    "lamp-tail": ("#7E1517", 0.0, 0.30, 1.49, 0.0, 0.0, 0.0, "emit"),
    "lamp-turn": ("#B5651A", 0.0, 0.30, 1.49, 0.0, 0.0, 0.0, "emit"),
    "siren-red": ("#8A2020", 0.0, 0.30, 1.49, 0.0, 0.0, 0.0, "emit"),
    "siren-blue": ("#1D3F78", 0.0, 0.30, 1.49, 0.0, 0.0, 0.0, "emit"),
    "siren-amber": ("#9A5A18", 0.0, 0.30, 1.49, 0.0, 0.0, 0.0, "emit"),
    "dome-lamp": ("#D8DAD6", 0.0, 0.45, 1.50, 0.0, 0.0, 0.0, "emit"),
}

# short names used by the builders
ALIAS = {
    "tread": "tire-rubber-tread", "sidewall": "tire-rubber-sidewall", "abs": "abs-plastic-textured",
    "rubber": "rubber-grip-knurled", "chrome": "chrome-triple-plate", "anodized": "aluminum-anodized",
    "machined": "aluminum-machined-alloy", "cast": "aluminum-cast-engine", "chassis": "steel-painted-chassis",
    "bolt": "steel-galvanized-bolt", "steel": "steel-dish-rim", "disc": "cast-iron-brake-disc",
    "exhaust": "exhaust-header-heat", "chain": "oil-chain-steel", "spring": "spring-painted",
    "glass": "glass-laminated-windscreen", "frit": "glass-frit", "mirror": "mirror-silvered",
    "lens": "lens-headlight-glass", "reflector": "reflector-parabolic-chrome",
    "lens-red": "acrylic-taillight-red", "lens-amber": "acrylic-indicator-amber",
    "vinyl": "vinyl-seat-rexine", "piping": "vinyl-piping", "canvas": "canvas-canopy-woven",
    "cable": "cable-black",
}

DUST_HEX = "#8D7960"
GLASS_KINDS = ("glass", "lens", "frost", "pvc")


def srgb(hex_str: str) -> Tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2], 1.0)


def _new(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def weather_group() -> "bpy.types.NodeTree":
    """Height-based Surat road dust plus wet darkening, shared by all paints.

    World-space height drives the gradient, so it assumes the vehicle stands on
    z = 0. Peak dust cover is 0.875 * dust, i.e. 0.28 at the default 0.32.
    """
    name = "MK_SuratWeather"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = bpy.data.node_groups.new(name, "ShaderNodeTree")
    for n, t, d in (("Color", "NodeSocketColor", None), ("Roughness", "NodeSocketFloat", 0.5),
                    ("Dust", "NodeSocketFloat", 0.3), ("Wet", "NodeSocketFloat", 0.0),
                    ("Uniform", "NodeSocketFloat", 0.0)):
        s = g.interface.new_socket(n, in_out="INPUT", socket_type=t)
        if d is not None:
            s.default_value = d
    for n, t in (("Color", "NodeSocketColor"), ("Roughness", "NodeSocketFloat"), ("Clean", "NodeSocketFloat")):
        g.interface.new_socket(n, in_out="OUTPUT", socket_type=t)
    L = g.links.new
    gi, go = _new(g, "NodeGroupInput"), _new(g, "NodeGroupOutput")
    pos = _new(g, "ShaderNodeNewGeometry")
    sep = _new(g, "ShaderNodeSeparateXYZ")
    L(pos.outputs["Position"], sep.inputs[0])

    def math_(op, a=None, b=None, c=None):
        m = _new(g, "ShaderNodeMath", operation=op)
        for i, x in enumerate((a, b, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                m.inputs[i].default_value = x
            else:
                L(x, m.inputs[i])
        return m.outputs[0]

    ramp = _new(g, "ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
    ramp.inputs["From Min"].default_value = 0.62
    ramp.inputs["From Max"].default_value = 0.04
    L(sep.outputs["Z"], ramp.inputs["Value"])
    noise = _new(g, "ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 6.0
    L(pos.outputs["Position"], noise.inputs["Vector"])
    speck = _new(g, "ShaderNodeTexNoise")
    speck.inputs["Scale"].default_value = 160.0
    speck.inputs["Detail"].default_value = 2.0
    L(pos.outputs["Position"], speck.inputs["Vector"])
    height = math_("MAXIMUM", ramp.outputs["Result"], gi.outputs["Uniform"])
    n1 = math_("MULTIPLY_ADD", noise.outputs["Fac"], 1.1, 0.25)
    n2 = math_("MULTIPLY_ADD", speck.outputs["Fac"], 0.7, 0.62)
    mask = math_("MULTIPLY", math_("MULTIPLY", height, n1), n2)
    amount = _new(g, "ShaderNodeMath", operation="MULTIPLY", use_clamp=True)
    L(mask, amount.inputs[0])
    L(math_("MULTIPLY", gi.outputs["Dust"], 0.875), amount.inputs[1])
    dust = amount.outputs[0]

    mix = _new(g, "ShaderNodeMix", data_type="RGBA")
    L(dust, mix.inputs["Factor"])
    L(gi.outputs["Color"], mix.inputs[6])
    mix.inputs[7].default_value = srgb(DUST_HEX)
    wetc = _new(g, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    L(math_("MULTIPLY", gi.outputs["Wet"], math_("MAXIMUM", height, 0.3)), wetc.inputs["Factor"])
    L(mix.outputs[2], wetc.inputs[6])
    wetc.inputs[7].default_value = (0.72, 0.72, 0.72, 1.0)
    L(wetc.outputs[2], go.inputs["Color"])

    r1 = _new(g, "ShaderNodeMix", data_type="FLOAT")
    L(math_("MINIMUM", math_("MULTIPLY", dust, 2.1), 0.85), r1.inputs["Factor"])
    L(gi.outputs["Roughness"], r1.inputs[2])
    r1.inputs[3].default_value = 0.90
    r2 = _new(g, "ShaderNodeMix", data_type="FLOAT")
    L(math_("MULTIPLY", gi.outputs["Wet"], 0.72), r2.inputs["Factor"])
    L(r1.outputs[0], r2.inputs[2])
    L(math_("MINIMUM", r1.outputs[0], 0.08), r2.inputs[3])
    L(r2.outputs[0], go.inputs["Roughness"])
    L(math_("SUBTRACT", 1.0, math_("MULTIPLY", dust, 0.9)), go.inputs["Clean"])
    return g


class MaterialLibrary:
    """Creates materials on demand; one instance per vehicle build."""

    def __init__(self, opts: BuildOptions, prefix: str = "", overrides: Optional[Dict[str, str]] = None):
        self.o = opts
        self.prefix = prefix
        self.over = overrides or {}
        self.cache: Dict[str, object] = {}
        self.textures_used: Dict[str, str] = {}

    def __call__(self, key: str):
        key = ALIAS.get(key, key)
        if key not in self.cache:
            self.cache[key] = self._make(key)
        return self.cache[key]

    # -- emission ----------------------------------------------------------
    def _emission(self, key: str):
        o = self.o
        pulse = lightbar_pulse(o.siren_time) if o.siren_time is not None else None
        table = {
            "lamp-head": ("#FFE2A8", 22.0 if o.headlight_on else 0.0),
            "lamp-drl": ("#EEF4FF", 5.0 if o.headlight_on else 0.0),
            "lamp-tail": ("#FF2820", 7.0 if o.brake_on else (1.6 if o.headlight_on else 0.0)),
            "lamp-turn": ("#FF8A14", 0.0),
            "siren-red": ("#FF2424", 60.0 * pulse["red"] if pulse else 0.0),
            "siren-blue": ("#2A7CFF", 75.0 * pulse["blue"] if pulse else 0.0),
            "siren-amber": ("#FF9A1A", 40.0 * pulse["amber"] if pulse else 0.0),
            "dome-lamp": ("#FFF1DE", 9.0 if o.dome_light else 0.0),
        }
        return table[key]

    # -- factory -----------------------------------------------------------
    def _make(self, key: str):
        if key not in TABLE:
            raise KeyError("Unknown material key %r" % key)
        row = TABLE[key]
        hexc, metal, rough, ior, coat, coat_r, sheen, kind = row[:8]
        hexc = self.over.get(key, hexc)
        base = srgb(hexc)
        mat = bpy.data.materials.new((self.prefix + key)[:60])
        mat.use_nodes = True
        nt = mat.node_tree
        L = nt.links.new
        nt.nodes.clear()
        out = _new(nt, "ShaderNodeOutputMaterial")
        b = _new(nt, "ShaderNodeBsdfPrincipled")
        L(b.outputs[0], out.inputs["Surface"])
        s = b.inputs
        s["Base Color"].default_value = base
        s["Metallic"].default_value = metal
        s["Roughness"].default_value = rough
        s["IOR"].default_value = ior
        s["Coat Weight"].default_value = coat
        s["Coat Roughness"].default_value = coat_r
        s["Coat IOR"].default_value = 1.50
        if sheen:
            s["Sheen Weight"].default_value = sheen
            s["Sheen Roughness"].default_value = 0.45
            s["Sheen Tint"].default_value = srgb("#44464A")
        mat["mk_key"], mat["mk_kind"] = key, kind
        mat["mk_base"], mat["mk_rough"], mat["mk_metal"] = list(base), rough, metal
        mat["mk_coat"], mat["mk_coat_rough"] = coat, coat_r
        mat.diffuse_color = base

        if kind == "emit":
            col, power = self._emission(key)
            s["Emission Color"].default_value = srgb(col)
            s["Emission Strength"].default_value = power
            return mat
        if kind in GLASS_KINDS:
            s["Transmission Weight"].default_value = {"pvc": 0.80, "frost": 0.55}.get(kind, 0.94)
            if kind == "lens":
                self._bump(nt, b, "WAVE", 55.0, 0.10, 0.0006)
            else:
                # window glass lets shadow rays through (tinted), so cabins are
                # lit by lamps without needing caustic paths
                path, clear, mix = _new(nt, "ShaderNodeLightPath"), _new(nt, "ShaderNodeBsdfTransparent"), _new(nt, "ShaderNodeMixShader")
                k = {"frost": 0.60, "pvc": 0.70}.get(kind, 0.92)
                clear.inputs["Color"].default_value = tuple(k * (c ** 0.5) for c in base[:3]) + (1.0,)
                L(path.outputs["Is Shadow Ray"], mix.inputs[0])
                L(b.outputs[0], mix.inputs[1])
                L(clear.outputs[0], mix.inputs[2])
                L(mix.outputs[0], out.inputs["Surface"])
            return mat

        color, roughness = None, None
        maps = None
        if len(row) > 8 and self.o.use_ambientcg:
            maps = ambientcg_cache.find_slot(row[8], self.o.texture_res)
        if maps:
            color, roughness = self._textured(nt, b, maps, base, rough, row[9])
            self.textures_used[key] = "%s_%s" % (maps["asset_id"], maps["resolution"])
            mat["mk_texture"] = self.textures_used[key]
        else:
            self._procedural(nt, b, kind, key)
        if key == "tire-rubber-tread":
            self._tread(nt, b)
        if kind in ("paint", "flake"):
            self._orange_peel(nt, b)
        if kind == "flake":
            color = self._flake(nt, base)
        if kind == "heat":
            color = self._heat(nt, base)
        if kind == "handle":
            color, roughness = self._handle(nt, base)

        # weathering is applied last to everything opaque that meets the road
        w = _new(nt, "ShaderNodeGroup")
        w.node_tree = weather_group()
        w.inputs["Dust"].default_value = self.o.dust * {"tire": 0.18, "pebble": 0.55}.get(kind, 1.0)
        w.inputs["Wet"].default_value = self.o.wetness
        w.inputs["Uniform"].default_value = {"tire": 0.16, "rim": 0.22}.get(kind, 0.0)
        w.inputs["Color"].default_value = base
        w.inputs["Roughness"].default_value = rough
        if color is not None:
            L(color, w.inputs["Color"])
        if roughness is not None:
            L(roughness, w.inputs["Roughness"])
        L(w.outputs["Color"], s["Base Color"])
        L(w.outputs["Roughness"], s["Roughness"])
        if coat:
            m = _new(nt, "ShaderNodeMath", operation="MULTIPLY")
            m.inputs[1].default_value = coat
            L(w.outputs["Clean"], m.inputs[0])
            L(m.outputs[0], s["Coat Weight"])
            s["Coat Roughness"].default_value = coat_r * (1 - self.o.wetness) + 0.03 * self.o.wetness
        return mat

    # -- node recipes ------------------------------------------------------
    def _coords(self, nt, output="Object"):
        return _new(nt, "ShaderNodeTexCoord").outputs[output]

    def _bump(self, nt, b, kind, scale, strength, distance, coords="Object", detail=3.0, socket="Normal"):
        L = nt.links.new
        if kind == "NOISE":
            t = _new(nt, "ShaderNodeTexNoise")
            t.inputs["Detail"].default_value = detail
            h = t.outputs["Fac"]
        elif kind == "VORONOI":
            t = _new(nt, "ShaderNodeTexVoronoi")
            h = t.outputs["Distance"]
        elif kind == "WAVE":
            t = _new(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
            h = t.outputs["Fac"]
        t.inputs["Scale"].default_value = scale
        L(self._coords(nt, coords), t.inputs["Vector"])
        bp = _new(nt, "ShaderNodeBump")
        bp.inputs["Strength"].default_value = strength
        bp.inputs["Distance"].default_value = distance
        L(h, bp.inputs["Height"])
        L(bp.outputs["Normal"], b.inputs[socket])
        return bp

    def _orange_peel(self, nt, b):
        self._bump(nt, b, "NOISE", 130.0, 0.045, 0.0012, detail=1.0, socket="Coat Normal")

    def _tread(self, nt, b, pitch=0.026, rake=0.75):
        """Staggered V sipes in metric tyre UVs (u = rolling, v = 0 at crown)."""
        L = nt.links.new

        def m(op, a, c=0.0, d=0.0):
            n = _new(nt, "ShaderNodeMath", operation=op)
            for i, x in enumerate((a, c, d)):
                if isinstance(x, (int, float)):
                    n.inputs[i].default_value = x
                else:
                    L(x, n.inputs[i])
            return n.outputs[0]

        sep = _new(nt, "ShaderNodeSeparateXYZ")
        L(self._coords(nt, "UV"), sep.inputs[0])
        u, v = sep.outputs["X"], sep.outputs["Y"]
        stagger = m("MULTIPLY", m("GREATER_THAN", v, 0.0), pitch * 0.5)
        phase = m("FRACT", m("DIVIDE", m("ADD", m("ADD", u, m("MULTIPLY", m("ABSOLUTE", v), rake)), stagger), pitch))
        ridge = m("ABSOLUTE", m("SUBTRACT", phase, 0.5))                 # 0 in the sipe, 0.5 on the block
        ramp = _new(nt, "ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.07, 0.13
        L(ridge, ramp.inputs["Value"])
        centre = _new(nt, "ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        centre.inputs["From Min"].default_value, centre.inputs["From Max"].default_value = 0.010, 0.006
        L(m("ABSOLUTE", v), centre.inputs["Value"])                      # unbroken centre rib
        bp = _new(nt, "ShaderNodeBump")
        bp.inputs["Strength"].default_value = 0.9
        bp.inputs["Distance"].default_value = 0.004
        L(m("MAXIMUM", ramp.outputs["Result"], centre.outputs["Result"]), bp.inputs["Height"])
        prev = [k for k in nt.links if k.to_socket == b.inputs["Normal"]]
        if prev:
            L(prev[0].from_socket, bp.inputs["Normal"])
        L(bp.outputs["Normal"], b.inputs["Normal"])

    def _procedural(self, nt, b, kind, key):
        L = nt.links.new
        if kind == "canvas":                      # over/under warp-weft from two bands
            uv = self._coords(nt, "UV")
            waves = []
            for d in ("X", "Y"):
                w = _new(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction=d)
                w.inputs["Scale"].default_value = 130.0
                L(uv, w.inputs["Vector"])
                waves.append(w.outputs["Fac"])
            m = _new(nt, "ShaderNodeMath", operation="MAXIMUM")
            L(waves[0], m.inputs[0])
            L(waves[1], m.inputs[1])
            bp = _new(nt, "ShaderNodeBump")
            bp.inputs["Strength"].default_value = 0.5
            bp.inputs["Distance"].default_value = 0.0012
            L(m.outputs[0], bp.inputs["Height"])
            soft = _new(nt, "ShaderNodeTexNoise")
            soft.inputs["Scale"].default_value = 7.0
            L(self._coords(nt), soft.inputs["Vector"])
            big = _new(nt, "ShaderNodeBump")
            big.inputs["Strength"].default_value = 0.25
            big.inputs["Distance"].default_value = 0.02
            L(soft.outputs["Fac"], big.inputs["Height"])
            L(big.outputs["Normal"], bp.inputs["Normal"])
            L(bp.outputs["Normal"], b.inputs["Normal"])
        elif kind == "vinyl":
            self._bump(nt, b, "VORONOI", 420.0, 0.22, 0.0008)
        elif kind == "pebble":
            self._bump(nt, b, "NOISE", 620.0, 0.22, 0.0008)
        elif kind == "cast":
            self._bump(nt, b, "NOISE", 380.0, 0.35, 0.0010)
        elif kind == "tire":
            self._bump(nt, b, "NOISE", 260.0, 0.30, 0.0012)
        elif kind == "prism":
            self._bump(nt, b, "VORONOI", 260.0, 0.6, 0.002)
        elif kind == "brushed":
            t = _new(nt, "ShaderNodeTexNoise")
            mp = _new(nt, "ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (900.0, 900.0, 6.0)
            L(self._coords(nt), mp.inputs["Vector"])
            L(mp.outputs["Vector"], t.inputs["Vector"])
            bp = _new(nt, "ShaderNodeBump")
            bp.inputs["Strength"].default_value = 0.12
            bp.inputs["Distance"].default_value = 0.0006
            L(t.outputs["Fac"], bp.inputs["Height"])
            L(bp.outputs["Normal"], b.inputs["Normal"])
        elif kind == "rim":
            self._bump(nt, b, "NOISE", 240.0, 0.08, 0.0008)

    def _flake(self, nt, base):
        """Per-cell brightness jitter reads as metallic flake."""
        L = nt.links.new
        v = _new(nt, "ShaderNodeTexVoronoi")
        v.inputs["Scale"].default_value = 1500.0
        L(self._coords(nt), v.inputs["Vector"])
        sep = _new(nt, "ShaderNodeSeparateColor")
        L(v.outputs["Color"], sep.inputs[0])
        r = _new(nt, "ShaderNodeMapRange")
        r.inputs["To Min"].default_value = 0.82
        r.inputs["To Max"].default_value = 1.18
        L(sep.outputs[0], r.inputs["Value"])
        m = _new(nt, "ShaderNodeVectorMath", operation="SCALE")
        m.inputs[0].default_value = base[:3]
        L(r.outputs["Result"], m.inputs["Scale"])
        return m.outputs[0]

    def _heat(self, nt, base):
        L = nt.links.new
        n = _new(nt, "ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = 9.0
        L(self._coords(nt), n.inputs["Vector"])
        r = _new(nt, "ShaderNodeValToRGB")
        e = r.color_ramp.elements
        e[0].position, e[0].color = 0.35, base
        e[1].position, e[1].color = 0.70, srgb("#8A6E4A")
        mid = r.color_ramp.elements.new(0.52)
        mid.color = srgb("#4C5266")
        L(n.outputs["Fac"], r.inputs["Fac"])
        return r.outputs["Color"]

    def _handle(self, nt, base):
        """Bright rubbed metal on outward edges, grime in the recesses."""
        L = nt.links.new
        g = _new(nt, "ShaderNodeNewGeometry")
        n = _new(nt, "ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = 45.0
        L(self._coords(nt), n.inputs["Vector"])
        add = _new(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
        add.inputs[1].default_value = 0.35
        L(n.outputs["Fac"], add.inputs[0])
        L(g.outputs["Pointiness"], add.inputs[2])
        r = _new(nt, "ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.66, 0.74
        L(add.outputs[0], r.inputs["Value"])
        mix = _new(nt, "ShaderNodeMix", data_type="RGBA")
        mix.inputs[6].default_value = base
        mix.inputs[7].default_value = srgb("#B9BDC0")
        L(r.outputs["Result"], mix.inputs["Factor"])
        rr = _new(nt, "ShaderNodeMapRange")
        rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = 0.6, 0.28
        L(r.outputs["Result"], rr.inputs["Value"])
        return mix.outputs[2], rr.outputs["Result"]

    def _textured(self, nt, b, maps, base, rough, size):
        """CC0 maps tiled by metric UVs; tint keeps the table's base colour."""
        L = nt.links.new
        mp = _new(nt, "ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1 / size, 1 / size, 1.0)
        L(self._coords(nt, "UV"), mp.inputs["Vector"])

        def tex(role, non_color=True):
            t = _new(nt, "ShaderNodeTexImage")
            t.image = bpy.data.images.load(maps[role], check_existing=True)
            t.image.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
            L(mp.outputs["Vector"], t.inputs["Vector"])
            return t

        def mean(image):
            c = image.copy()
            c.scale(8, 8)
            px = list(c.pixels)
            bpy.data.images.remove(c)
            lum = [0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2] for i in range(0, len(px), 4)]
            return max(1e-3, sum(lum) / len(lum))

        ct = tex("color", non_color=False)
        bw = _new(nt, "ShaderNodeRGBToBW")
        L(ct.outputs["Color"], bw.inputs[0])
        ratio = _new(nt, "ShaderNodeMath", operation="DIVIDE")
        L(bw.outputs[0], ratio.inputs[0])
        ratio.inputs[1].default_value = mean(ct.image)
        lim = _new(nt, "ShaderNodeClamp")
        lim.inputs["Min"].default_value, lim.inputs["Max"].default_value = 0.35, 1.9
        L(ratio.outputs[0], lim.inputs["Value"])
        tint = _new(nt, "ShaderNodeVectorMath", operation="SCALE")
        tint.inputs[0].default_value = base[:3]
        L(lim.outputs[0], tint.inputs["Scale"])
        r_out = None
        if "roughness" in maps:
            rt = tex("roughness")
            m = mean(rt.image)
            f = _new(nt, "ShaderNodeMath", operation="MULTIPLY_ADD", use_clamp=True)
            f.inputs[1].default_value = 0.6
            f.inputs[2].default_value = rough - 0.6 * m
            L(rt.outputs["Color"], f.inputs[0])
            r_out = f.outputs[0]
        if "normal" in maps:
            nm = _new(nt, "ShaderNodeNormalMap")
            nm.uv_map = "UVMap"
            nm.inputs["Strength"].default_value = 0.8
            L(tex("normal").outputs["Color"], nm.inputs["Color"])
            L(nm.outputs["Normal"], b.inputs["Normal"])
        return tint.outputs[0], r_out


# --------------------------------------------------------------------------
# Web export preparation
# --------------------------------------------------------------------------
GLASS_ALPHA = {"glass-laminated-windscreen": 0.34, "glass-solar-band": 0.44, "glass-privacy-ambulance": 0.72,
               "glass-frosted-band": 0.80, "pvc-rear-window-clouded": 0.52, "lens-headlight-glass": 0.24}


def flatten_for_export(mat, atlas: Optional[dict] = None, uv_name: str = "AtlasUV", web_glass: bool = True) -> None:
    """Replace procedural nodes by glTF-readable constants or baked atlas maps.

    Destructive: call only on a throw-away session, after the .blend is saved.
    `atlas` = {"base": Image, "orm": Image}. ORM packs R=AO, G=roughness,
    B=metallic. Glass switches to alpha blending so that a WebGL viewer does
    not need a transmission pass (web_glass=False keeps transmission).
    """
    if not mat.use_nodes or "mk_key" not in mat:
        return
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    for link in list(nt.links):
        if link.to_node != out:
            nt.links.remove(link)
    for n in list(nt.nodes):
        if n not in (b, out):
            nt.nodes.remove(n)
    nt.links.new(b.outputs[0], out.inputs["Surface"])
    s, kind = b.inputs, mat["mk_kind"]
    s["Base Color"].default_value = list(mat["mk_base"])
    s["Roughness"].default_value = mat["mk_rough"]
    s["Metallic"].default_value = mat["mk_metal"]
    s["Coat Weight"].default_value = mat["mk_coat"]
    s["Coat Roughness"].default_value = mat["mk_coat_rough"]
    if kind in GLASS_KINDS:
        if web_glass:
            s["Transmission Weight"].default_value = 0.0
            s["Alpha"].default_value = GLASS_ALPHA.get(mat["mk_key"], 0.62)
            s["Coat Weight"].default_value = 1.0
            mat.surface_render_method = "BLENDED"
        return
    if not atlas or kind in ("emit", "plain"):     # decals, plates and trim stay crisp as constants
        return
    L = nt.links.new
    uv = _new(nt, "ShaderNodeUVMap", uv_map=uv_name)
    ct = _new(nt, "ShaderNodeTexImage", image=atlas["base"])
    ot = _new(nt, "ShaderNodeTexImage", image=atlas["orm"])
    L(uv.outputs[0], ct.inputs[0])
    L(uv.outputs[0], ot.inputs[0])
    L(ct.outputs["Color"], s["Base Color"])
    sep = _new(nt, "ShaderNodeSeparateColor")
    L(ot.outputs["Color"], sep.inputs[0])
    L(sep.outputs[1], s["Roughness"])
    L(sep.outputs[2], s["Metallic"])
    g = _new(nt, "ShaderNodeGroup")
    g.node_tree = _gltf_output_group()
    L(sep.outputs[0], g.inputs["Occlusion"])


def _gltf_output_group():
    """The glTF exporter reads ambient occlusion from this named group."""
    name = "glTF Material Output"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = bpy.data.node_groups.new(name, "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    g.nodes.new("NodeGroupInput")
    return g
