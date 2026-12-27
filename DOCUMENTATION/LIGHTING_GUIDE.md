# Lighting & Color Management Guide

## Color Pipeline
- Tone mapping: `THREE.ACESFilmicToneMapping` (exposure `0.96–1.04` per mood).
- Zero sci-fi bloom, zero neon washes, zero heavy teal-and-orange LUTs, zero fake copper tint on *A Life in Motion* scenes.

## Shared Mood Presets (`src/lifeInMotion/worldConstants.ts`)
| Mood | Bg / Fog | Sun Color & Position | Key/Bounce Intent |
| --- | --- | --- | --- |
| `morning` | `#DCE2E4` | `#FFF3DC` `[-22, 16, 14]` | Crisp cool-warm morning light (Stages 02, 03) |
| `afternoon` | `#DDD0BA` | `#FFF0D4` `[24, 15, 10]` | Raking late-afternoon Surat boulevard light (dry street, Stages 05, 06) |
| `golden-hour` | `#D8C2A2` | `#FFE1B0` `[26, 9, 8]` | Long warm shadows with soft interior bounce (Stages 07, 08) |
| `overcast-rain` | `#9BA3A8` | `#D8E0E6` `[12, 24, 10]` | Soft diffused monsoon light (`SuratStreet3D-WetRain`) |
| `indoor-daylight` | `#C9C0B0` | `#FFF1D6` `[14, 10, 12]` | Natural window daylight entering interiors (Stage 04) |
| `hospital-corridor` | `#CBD1CF` | `#EDF2F0` `[16, 14, 18]` | Quiet neutral daylight + recessed corridor panel bounce (Stage 01) |

## Shadow Standards
- Primary `directionalLight` shadow map: `2048×2048` (`shadows="percentage"`), `shadow-bias={-0.0004}`, `shadow-normalBias={0.035}`.
- All foreground objects, vehicles, trees, and NPCs carry soft radial contact-shadow AO pads (`getContactShadowTexture`).
