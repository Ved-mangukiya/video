# Lighting and Colour Guide

What lights the scenes of the Three.js preview (Track A), and where each number is in the code. The numbers were copied from the code on 29 December 2026; when the two differ, the code is right.

## 1. The picture

Every life stage and the street use `src/world/CinemaCanvas.tsx`:

| Setting | Value |
| --- | --- |
| Tone mapping | AgX (`THREE.AgXToneMapping`), exposure 1.12 |
| Grade over the picture | contrast 1.14, saturation 1.16, soft dark corners |
| Glow filter over the picture | none. Glows are small soft pictures placed at the lamps |

The older demo scenes `WrapperScene3D` and `PropsShowcase3D` have a canvas of their own with ACES tone mapping.

Look: natural colours in the manner of *Oppenheimer*. No neon, no cyan or purple wash, no strong teal and orange.

## 2. Skies

`SKY` in `src/world/Atmosphere.tsx`. One sky gives the background, the haze, the sun or moon, the shadows and the reflections, so they always agree.

| Name | Sun or moon colour | Strength | Light from the sky | Used in |
| --- | --- | --- | --- | --- |
| `morning` | `#ffe9c6` | 4.2 | 0.9 | Stage 3; seen through the windows of stages 2 and 4 |
| `lateAfternoon` | `#ffdfb0` | 5.2 | 1.25 | Dry street; seen through the window of stage 5 |
| `goldenHour` | `#ffb469` | 4.6 | 1.05 | Street in the evening; seen through the windows of stages 6, 7 and 8 |
| `monsoon` | `#dfe5ea` | 0.75 | 1.6 | Street in the rain |
| `night` | `#a9c0e8`, a moon | 0.5 | 1.35 | Stage 1 |

## 3. Rooms (stages 2 and 4 to 8)

The sun comes in through the window only: walls, front and ceiling are closed. The bounce light in the room is worked out from the colours of its walls, floor and window (`Indoors`).

| Stage | Sun colour | Strength | Direction |
| --- | --- | --- | --- |
| 2 | `#ffe8c8` | 7 | 0.36, 0.62, -0.72 |
| 4 | `#ffe6c0` | 7 | 0.85, 0.62, 0.22 |
| 5 | `#ffdcae` | 7 | 0.5, 0.55, -0.7 |
| 6 | `#ffd9a6` | 7 | -0.42, 0.55, -0.74 |
| 7 | `#ffcf92` | 7.5 | 0.46, 0.46, -0.76 |
| 8 | `#ffc27c` | 8 | 0.5, 0.36, -0.78 |

The desk lamp of stage 5 is on and gives a small warm light of its own (strength 0.3, reach 1.5 m).

## 4. The hospital at night (stage 1)

| Lamp | Light | File in `src/lifeInMotion/stages/hospital/` |
| --- | --- | --- |
| Five ceiling fittings at z = -5.5, -10.5, -15.5, -20.5 and -25 m | `#e4edf2`, strengths 7.5, 4.6, 4.2, 3.6 and 3, reach 8.5 m | `tensionLight.tsx` |
| Second fitting again, for the shadows of the father, the bench and the nurse | `#e4edf2`, strength 4.2 | `tensionLight.tsx` |
| Two street lamps | sodium `#ffb06a`, strength 62, with a cone of damp air | `nightLights.tsx` |
| Six lamps in the porch ceiling, one light for all of them | `#ffe0b8`, strength 10 | `nightLights.tsx` |
| Warm light in the lobby. It has no visible fitting | `#ffc98c`, strength 16 | `nightLights.tsx` |
| Hospital name board | `#ffeccd`, strength 5.2 steady plus 4.2 from the dying letter | `nightSign.tsx` |
| Glow round the shut ward doors | `#f2cd96`, strength 1.1 | `wingDoors.tsx` |
| Ambulance: red and blue beacons, cabin light | red `#ff2a22`, blue `#2a6cff`, up to 13.5 each; cabin `#fff0da`, 2.2 | `src/surat/vehicles/Ambulance.tsx` |

Lamps outside are only worked out while the camera is in front of z = -1.5 m.

**Two lamps fail, for the whole stage and at any length** (`src/lifeInMotion/stages/hospitalFlicker.ts`):

- The third ceiling fitting dips twice in every 6.4 seconds. The other four stay steady.
- One letter of the name board goes through a 5.2-second cycle: steady, sag, double blink, 0.45 s dead, surge.

The sound of both is made from the same numbers (`scripts/spatial_audio_71.py`), so change them only together. `scripts/audio/check_audio.mjs` compares the two.

## 5. Shadows

- One shadow map of 3072×3072 per sun, which follows the view and moves in whole steps so that edges do not shimmer. Bias -0.00012, normal bias 0.018, softness 2.2 outside and 2.6 in the homes (`Sun` in `src/world/Atmosphere.tsx`).
- Soft dark patches where furniture, vehicles and people meet the floor (`getContactShadowTexture`).

## 6. Not used

`LIGHTING_PRESETS` in `src/lifeInMotion/worldConstants.ts` is an older table of six moods. No scene reads it: changing it changes nothing.

In a client config `lightingMood` changes the light of the street scenes only.

Pictures from Blender (Track B) have their own lights in `blender_pipeline/`. That side has not run on a graphics card yet.
