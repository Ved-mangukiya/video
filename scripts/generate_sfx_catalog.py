import json
import os

OUTPUT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "libraries",
    "audio",
    "sfxCatalog.json",
)

CATEGORIES = [
    ("whoosh_risers", "Whooshes & Risers", "noise_sweep", 35, 1.4, 180, 4200, "bandpass", 0.6),
    ("sub_impacts", "Sub Drops & Impacts", "sub_impact", 35, 1.8, 130, 34, "lowpass", 1.2),
    ("fourth_wall_glass", "4th-Wall & Lens FX", "glass_tap", 30, 0.9, 2200, 900, "highpass", 0.8),
    ("ui_hologram", "UI & 3D Card Snaps", "chime_chord", 35, 0.45, 880, 1760, "bandpass", 0.35),
    ("paper_documents", "Paper, Stamps & Desk Foley", "paper_foley", 35, 0.55, 650, 2800, "bandpass", 0.25),
    ("camera_optics", "Camera, Shutter & Optics", "tick_pulse", 30, 0.35, 1400, 3600, "highpass", 0.2),
    ("reverb_tails_endings", "Reverb Tails & Endings", "drone_pad", 35, 2.8, 320, 160, "lowpass", 2.4),
    ("tension_suspense", "Tension, Clocks & Drones", "tick_pulse", 35, 2.0, 90, 240, "lowpass", 1.1),
    ("celebration_cultural", "Warm Bells, Brass & Festive", "chime_chord", 30, 1.6, 523, 1046, "allpass", 1.5),
    ("ambience_3d_beds", "3D Room & Environment Beds", "drone_pad", 35, 4.0, 140, 620, "lowpass", 1.0),
    ("spatial_3d_movement", "3D Binaural Doppler Pans", "noise_sweep", 35, 1.2, 320, 2600, "bandpass", 0.7),
    ("notification_alerts", "Badges, Seals & Alerts", "chime_chord", 30, 0.7, 660, 1320, "allpass", 0.5),
    ("human_foley", "Footsteps, Doors & Props", "paper_foley", 30, 0.8, 220, 1100, "lowpass", 0.45),
    ("glitch_telemetry", "Glitch, CRT & Telemetry", "glitch_burst", 30, 0.6, 400, 6400, "highpass", 0.3),
    ("music_risers_drops", "Slowed Rises & Musical Swells", "drone_pad", 30, 3.2, 180, 1200, "lowpass", 2.0),
    ("voice_enhancers", "Vocal EQ & Filter Profiles", "drone_pad", 20, 1.0, 240, 3400, "bandpass", 0.15),
]

FLAVORS = [
    ("Air Slice", 0.0, 0.0, "subtle"),
    ("Silk Whip", -0.6, 0.6, "smooth"),
    ("Heavy Cinema", 0.0, 0.0, "massive"),
    ("Crisp Micro", 0.2, -0.2, "tight"),
    ("Deep Hall", -0.3, 0.3, "spacious"),
    ("Warm Plate", 0.0, 0.0, "warm"),
    ("Metallic Edge", 0.5, -0.5, "bright"),
    ("Velvet Mute", -0.2, 0.2, "soft"),
    ("3D Orbit Left", 0.85, -0.85, "spatial"),
    ("3D Orbit Right", -0.85, 0.85, "spatial"),
    ("Subterranean", 0.0, 0.0, "deep"),
    ("Glass Resonant", 0.4, 0.4, "crystalline"),
    ("Slowed Reverb", -0.4, 0.4, "dreamy"),
    ("Punchy Transient", 0.0, 0.0, "snappy"),
    ("Reverse Swell", -0.5, 0.5, "rising"),
    ("Tape Brake", 0.0, 0.0, "analog"),
    ("Shimmer Tail", 0.3, -0.3, "ethereal"),
    ("Close Mic", 0.0, 0.0, "intimate"),
    ("Distant Corridor", -0.7, 0.7, "distant"),
    ("Studio Master", 0.0, 0.0, "balanced"),
    ("Golden Harmonic", 0.25, -0.25, "rich"),
    ("Dark Submerge", -0.15, 0.15, "filtered"),
    ("Fast Stutter", 0.6, -0.6, "rhythmic"),
    ("Gentle Bloom", 0.0, 0.0, "organic"),
    ("Sharp Snap", -0.35, 0.35, "percussive"),
    ("Telemetry Ping", 0.45, -0.45, "digital"),
    ("Wood & Felt", 0.0, 0.0, "acoustic"),
    ("Brushed Brass", -0.25, 0.25, "noble"),
    ("Rain Wash", 0.7, -0.7, "textured"),
    ("Thunder Rumble", 0.0, 0.0, "epic"),
    ("Heartbeat Pulse", 0.0, 0.0, "tense"),
    ("Paper Flutter", 0.3, -0.3, "tactile"),
    ("Crystal Tap", -0.2, 0.2, "clean"),
    ("Wide Horizon", -0.95, 0.95, "panoramic"),
    ("Final Resolve", 0.0, 0.0, "conclusive"),
]

def build_catalog():
    items = []
    for cat_id, cat_label, synth_type, count, base_dur, f_start, f_end, filt, rev in CATEGORIES:
        for i in range(count):
            flavor_name, pan_s, pan_e, tag = FLAVORS[i % len(FLAVORS)]
            variant_num = i + 1
            pitch_mult = 0.72 + (i % 9) * 0.08
            dur_mult = 0.75 + (i % 6) * 0.14
            preset_id = f"{cat_id}_{variant_num:02d}"
            items.append({
                "id": preset_id,
                "category": cat_id,
                "categoryLabel": cat_label,
                "name": f"{cat_label.split('&')[0].strip()} — {flavor_name} #{variant_num:02d}",
                "description": f"{flavor_name} {cat_label.lower()} cue ({tag} character, spatial pan {pan_s:+.2f}->{pan_e:+.2f}).",
                "synthType": synth_type,
                "durationSec": round(base_dur * dur_mult, 2),
                "baseFreqHz": round(f_start * pitch_mult, 1),
                "endFreqHz": round(f_end * pitch_mult, 1),
                "filterType": filt,
                "reverbTailSec": round(rev * (0.85 + (i % 4) * 0.15), 2),
                "panStart": pan_s,
                "panEnd": pan_e,
                "tags": [cat_id, tag, "3d-spatial" if pan_s != pan_e else "centered"],
            })
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    payload = {
        "version": "1.0.0",
        "totalPresets": len(items),
        "categories": [{"id": c[0], "label": c[1], "count": c[3]} for c in CATEGORIES],
        "presets": items,
    }
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"Generated {len(items)} SFX presets across {len(CATEGORIES)} categories -> {OUTPUT_PATH}")

if __name__ == "__main__":
    build_catalog()
