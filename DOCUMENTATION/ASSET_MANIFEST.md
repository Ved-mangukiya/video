# Asset Manifest — A Life in Motion

Everything is made in this repository, or is CC0, public domain or OFL. Downloads are listed by address and SHA-256 and stay out of Git.

## Code & Procedural Asset Libraries
- **Surat Architectural PBR & Signage (`src/surat/suratTextures.ts`)**: `asphalt`, `paver-blocks`, `plaster-cream`, `plaster-ochre`, `plaster-sage`, `plaster-sandstone`, `raw-concrete`, `brick-weathered`, `teak-wood`, `rolling-shutter`, `mangalore-tiles`, `tree-bark`, `striped-awning`, `createShopSignTexture`, `createRoadSignTexture`, `createLicensePlateTexture`, `createWindowInteriorTexture`, `createChaiInteriorTexture`, `createNeemFoliageTexture`, `createSkylineFacadeTexture`, `getContactShadowTexture`.
- **Layered Indian Road (`src/surat/world/road.tsx`)**: Parabolic crowned camber, bitumen repair patches, cast-iron manhole covers, stormwater grates, yellow/black speed breaker, worn zebra crossing, median divider, optional wet-road Fresnel puddles.
- **Vehicles (`src/surat/vehicles/`)**: auto-rickshaw, scooter, motorcycle, sedan and ambulance, each with a close-up and a far version. Sizes, sources and geometry counts: `src/surat/vehicles/DIMENSION_AUDIT.md`. Check with `node scripts/check_vehicles.mjs`.
- **Street props (`src/surat/streetKit.ts`, `src/surat/StreetLife.tsx`)**: nine kinds of shop, vegetable cart, crates, water drum and pots, service poles, railings, washing, plants, air conditioners, pipes, litter.
- **Characters (`src/humans/`, `src/lifeInMotion/characterSystem.tsx`)**: 16 people generated from MakeHuman's CC0 base mesh and shape targets into `src/humans/humanData.json` (2.5 MB). Rebuild with `python3 -I scripts/humans/build_humans.py <makehuman>/data src/humans/humanData.json`. No MakeHuman (AGPL) code is included; clothes, hair, skin and cloth simulation are original to this repo.
- **Physics & Atmosphere (`src/lifeInMotion/physicsSystems.tsx`)**: `AmbientBird`, `CeilingFan`; curtains in `src/world/Curtain.tsx`, wet road in `src/world/MirrorSurface.tsx`, rain and drips in `src/surat/world/rain.tsx`.
- **Spatial Audio Manifest (`AUDIO/spatial_manifest.json`)**: 7.1 world-space source definitions for Stage 01 & Surat street ambience.
- **Bonus/Legacy 3D Props (`src/components/SceneProps3D.tsx`, `src/three/proceduralPBR.ts`)**: 12 museum-grade PBR props preserved for `WrapperScene3D` and `PropsShowcase3D`.
- **SFX Catalog (`libraries/audio/sfxCatalog.json`)**: 510 procedural DSP SFX presets from repository base.

## Photographed Surfaces (CC0, ambientCG)
Fetch with `python3 -I scripts/textures/fetch_cc0.py` into `public/cc0/` (about 72 MB, gitignored). Without them the scenes use generated textures. Cloud renders fetch them by themselves.

| Name in code | Asset |
| --- | --- |
| `asphalt` | [Asphalt031](https://ambientcg.com/view?id=Asphalt031) |
| `bark` | [Bark012](https://ambientcg.com/view?id=Bark012) |
| `brick` | [Bricks094](https://ambientcg.com/view?id=Bricks094) |
| `canvas` | [Fabric030](https://ambientcg.com/view?id=Fabric030) |
| `ceramic` | [Tiles107](https://ambientcg.com/view?id=Tiles107) |
| `concrete` | [Concrete042A](https://ambientcg.com/view?id=Concrete042A) |
| `darkwood` | [Wood051](https://ambientcg.com/view?id=Wood051) |
| `grass` | [Grass004](https://ambientcg.com/view?id=Grass004) |
| `leather` | [Leather037](https://ambientcg.com/view?id=Leather037) |
| `oldpaint` | [PaintedMetal006](https://ambientcg.com/view?id=PaintedMetal006) |
| `oldplaster` | [PaintedPlaster015](https://ambientcg.com/view?id=PaintedPlaster015) |
| `paver` | [PavingStones071](https://ambientcg.com/view?id=PavingStones071) |
| `planks` | [WoodFloor040](https://ambientcg.com/view?id=WoodFloor040) |
| `plaster` | [PaintedPlaster017](https://ambientcg.com/view?id=PaintedPlaster017) |
| `rooftile` | [RoofingTiles014A](https://ambientcg.com/view?id=RoofingTiles014A) |
| `rust` | [Rust009](https://ambientcg.com/view?id=Rust009) |
| `shutter` | [CorrugatedSteel009](https://ambientcg.com/view?id=CorrugatedSteel009) |
| `smooth` | [Concrete034](https://ambientcg.com/view?id=Concrete034) |
| `soil` | [Ground103](https://ambientcg.com/view?id=Ground103) |
| `teak` | [Wood066](https://ambientcg.com/view?id=Wood066) |
| `terrazzo` | [Terrazzo005](https://ambientcg.com/view?id=Terrazzo005) |

Larger scans and sky pictures for Blender on Colab are listed in `config/cc0_assets_manifest.json`. `python3 -I scripts/fetch_cc0_assets.py --dry-run` shows what would be downloaded; on Colab the files go to the Google Drive cache. None of them is needed to render the Remotion scenes.

## Recordings (CC0 or public domain, Wikimedia Commons)
Fourteen files, with page, author, licence and SHA-256 in `AUDIO/cc0_recordings.json`. Everything else in the mixes is synthesised. See `DOCUMENTATION/AUDIO_GUIDE.md`.

## Fonts (`public/fonts/`, SIL Open Font License)
Bundled so that signs look the same on every machine, including Devanagari and Gujarati.

## Generated Outputs (Gitignored — Regenerate Locally or in CI)
- `renders/preview/*.png` — 1920×1080 QA stills.
- `renders/audio/*.wav` — 8-channel 7.1 WAV & stereo downmixes generated by `scripts/spatial_audio_71.py`.
