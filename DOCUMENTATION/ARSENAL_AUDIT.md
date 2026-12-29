# What the project owns, and what is really used

Counted on 29 December 2026 from the lists in the repository. "Not used" is said plainly, with the reason.

## The 45 vendored skills (`.claude/skills/`)

| Group | Skills | Use |
| --- | --- | --- |
| Remotion | `remotion-best-practices`, `-markup`, `-render`, `-captions`, `-studio`, `-multimedia`, `-elements`, `-docs`, `-license`, `-interactivity`, `-create`, `-upgrade` | **Used.** Everything moves by frame number; fonts and models hold the render until loaded; compositions take their length from the config; captions follow the caption rules; licence question answered in the QA report |
| Remotion, not needed | `remotion-maps`, `remotion-saas` | **Not used.** No map in the film and no web service |
| 3D | `threejs-webgl`, `react-three-fiber`, `web3d-integration-patterns` | **Used** for the street, hospital, people, paper and test scenes |
| 3D, Blender | `blender-web-pipeline`, `substance-3d-texturing` | **Used as a guide** for GLB export, material channels and texture sizes. Substance itself is not installed |
| Depth and light 3D | `25d-parallax-camera`, `lightweight-3d-effects` | **Partly.** Real 3D cameras replace flat layers; no Zdog, Vanta or tilt library |
| Motion | `motion-design`, `gsap-core`, `gsap-timeline`, `gsap-utils`, `gsap-performance`, `gsap-react` | **The rules are used, the library is not.** GSAP runs on its own clock; here every move is worked out from the frame, with the same eases, overshoot and anticipation. GSAP is installed, but nothing in `src/` imports it |
| Motion, not needed | `motion-framer`, `gsap-frameworks`, `gsap-plugins`, `gsap-scrolltrigger`, `animated-component-libraries`, `rive-interactive`, `pixijs-2d`, `line-art-animation` | **Not used.** They need scrolling, a mouse, their own clock or a flat drawing style |
| Design | `impeccable`, `ui-ux-pro-max`, `frontend-design`, `design-dna`, `design-system`, `brand`, `banner-design`, `design`, `ui-styling` | **Used as rules** for the header, captions, end card and banner: one hierarchy, tested contrast, no cards inside cards |
| Design, not needed | `slides` | **Not used.** No slides are made |

## Sound (no voices)

| Source | Owned | In the current mixes |
| --- | --- | --- |
| Library (`AUDIO/METADATA/AUDIO_INDEX.md`) | 540 made sounds | 19: thriller 9, hospital and other places 7, environment 2, human 1 |
| Real recordings (`AUDIO/cc0_recordings.json`) | 14, all CC0 or public domain | All 14; 23 of the 25 clips cut from them |
| Made for a scene (`scripts/audio/hero_stems.py`) | 112 | 112 |
| Effect presets (`libraries/audio/sfxCatalog.json`) | 510 recipes | 5 recipes |

Most library sounds are not used, because the scene sounds made for one prop fit the picture better. Adding a sound only to use it would make the mix worse.

## Surfaces, skies and models

| Source | Owned | Used |
| --- | --- | --- |
| ambientCG surfaces for the preview (`config/cc0_textures.json`) | 21 sets | 19. `oldpaint` and `rust` are not used |
| Larger scans and skies for Blender (`scripts/fetch_cc0_assets.py --list`) | 25 surfaces, 4 skies | Read by the Blender scripts. The small versions are in the cache of the project Mac, except the night sky. The large ones have not been downloaded on Colab yet. 7 have no checksum in `config/cc0_assets_manifest.json` |
| Ready-made models (`config/imported_models.json`) | 22, CC0 | Cars, coach, carts, chairs, plants, wheelchair, cylinder and more |
| MakeHuman | Body, clothes, six skins, all CC0 | Every person in the preview |
| MPFB2 2.0.18 | For Colab | The script is ready; it has not run on a Colab GPU |

Every asset with its page, licence and checksum is in [ASSET_MANIFEST.md](ASSET_MANIFEST.md).

## The five reference videos

They are on Google Drive, which could not be opened from here. The work follows the written [REFERENCE_VIDEOS_GUIDE.md](REFERENCE_VIDEOS_GUIDE.md), not the videos themselves.

## Files that nothing in the film uses

Found by following every import from `src/index.ts`. They do no harm. Ask before deleting one.

| File | What it is |
| --- | --- |
| `src/characters/poses.ts`, `src/surat/SuratCharacters.tsx`, `src/surat/world/ambientcgCache.ts`, `src/paperWorld/index.ts` | Second names for code that lives elsewhere, kept because the prompts name them |
| `src/lifeInMotion/spatialAudioComponents.ts` | Older sound descriptions. The film's sound comes from `scripts/audio/` |
| `libraries/audio/sfxLibrary.ts`, `libraries/audio/audioTransitions.ts` | Older sound helpers |
| `scripts/sfx_synth.py`, `scripts/generate_sfx_catalog.py`, `scripts/audio_master.py` | Older sound tools, started by hand |
| `config/performance.presets.json` | Five speed settings. Only `scripts/check_catalogs.mjs` reads them; the render scripts keep their own |
