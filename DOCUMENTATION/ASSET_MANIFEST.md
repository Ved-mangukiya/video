# Asset Manifest — A Life in Motion

Everything is made in this repository, or is CC0, public domain or OFL. Downloads are listed by address and SHA-256 and stay out of Git.

## Code & Procedural Asset Libraries
- **Surat Architectural PBR & Signage (`src/surat/suratTextures.ts`)**: `asphalt`, `paver-blocks`, `plaster-cream`, `plaster-ochre`, `plaster-sage`, `plaster-sandstone`, `raw-concrete`, `brick-weathered`, `teak-wood`, `rolling-shutter`, `mangalore-tiles`, `tree-bark`, `striped-awning`, `createShopSignTexture`, `createRoadSignTexture`, `createLicensePlateTexture`, `createWindowInteriorTexture`, `createChaiInteriorTexture`, `createNeemFoliageTexture`, `createSkylineFacadeTexture`, `getContactShadowTexture`.
- **Layered Indian Road (`src/surat/world/road.tsx`)**: Parabolic crowned camber, bitumen repair patches, cast-iron manhole covers, stormwater grates, yellow/black speed breaker, worn zebra crossing, median divider, optional wet-road Fresnel puddles.
- **Vehicles (`src/surat/vehicles/`)**: auto-rickshaw, scooter, motorcycle, sedan and ambulance, each with a close-up and a far version. Sizes, sources and geometry counts: `src/surat/vehicles/DIMENSION_AUDIT.md`. Check with `node scripts/check_vehicles.mjs`.
- **Street props (`src/surat/streetKit.ts`, `src/surat/StreetLife.tsx`)**: nine kinds of shop, vegetable cart, crates, water drum and pots, service poles, railings, washing, plants, air conditioners, pipes, litter.
- **Characters (`src/humans/`, `src/lifeInMotion/characterSystem.tsx`)**: 16 people generated from MakeHuman's CC0 base mesh and shape targets into `src/humans/humanData.json` (2.5 MB). Rebuild with `python3 -I scripts/humans/build_humans.py <makehuman>/data src/humans/humanData.json`. No MakeHuman (AGPL) code is included; hair, sarees, kurtas, trousers and the cloth simulation are original to this repo; shoes, shirts, jackets and skin detail come from the MakeHuman pack below.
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

### Cache rules for the Google Drive copy
- Only assets whose own page says CC0 1.0 go in; there is no limit on how many. Page, asset id, licence and SHA-256 are recorded before use.
- They live in `MK_Advisor_3D/cc0_cache/` (`ambientcg/<id>/<resolution>/`, `polyhaven/`, `makehuman/`), never in GitHub.
- A file is downloaded once, checked against its SHA-256 and then read from Drive; a mismatch stops the render.
- Skin, cloth and leather scans are colour-managed as sRGB for colour and as raw data for roughness, normal and displacement.

Larger scans and sky pictures for Blender on Colab are listed in `config/cc0_assets_manifest.json`. `python3 -I scripts/fetch_cc0_assets.py --dry-run` shows what would be downloaded; on Colab the files go to the Google Drive cache. None of them is needed to render the Remotion scenes.

## Ready-made 3D Models (CC0 1.0)
Listed in `config/imported_models.json` with page, author, address and SHA-256; `python3 -I scripts/textures/fetch_cc0.py` puts them in `public/cc0/models/` (gitignored) and `--check` verifies them. Loaded by `src/world/importedModels.tsx`. Without them the scenes fall back to the vehicles and props built in this repository.

| Name in code | Model | Author | Size |
| --- | --- | --- | --- |
| `hatchback` | [blue-hatchback-car](https://mint.gg/free-3d-models/blue-hatchback-car) | Mint (generated with Mint Modeler) | 1.7 MB |
| `boxyHatch` | [1980s-boxy-hatchback](https://mint.gg/free-3d-models/1980s-boxy-hatchback) | Mint (generated with Mint Modeler) | 1.8 MB |
| `compactHatch` | [1990s-compact-hatchback](https://mint.gg/free-3d-models/1990s-compact-hatchback) | Mint (generated with Mint Modeler) | 1.8 MB |
| `sedan` | [blue-sedan-car](https://mint.gg/free-3d-models/blue-sedan-car) | Mint (generated with Mint Modeler) | 1.9 MB |
| `ambassador` | [classic-indian-sedan-car](https://mint.gg/free-3d-models/classic-indian-sedan-car) | Mint (generated with Mint Modeler) | 1.8 MB |
| `coach` | [indian-tourist-bus](https://mint.gg/free-3d-models/indian-tourist-bus) | Mint (generated with Mint Modeler) | 1.9 MB |
| `cargoAuto` | [cargo-auto-rickshaw](https://mint.gg/free-3d-models/cargo-auto-rickshaw) | Mint (generated with Mint Modeler) | 2.4 MB |
| `autoGreen` | [auto-rickshaw](https://mint.gg/free-3d-models/auto-rickshaw) | Mint (generated with Mint Modeler) | 1.9 MB |
| `foodCart` | [indian-street-food-cart](https://mint.gg/free-3d-models/indian-street-food-cart) | Mint (generated with Mint Modeler) | 2.1 MB |
| `monobloc` | [plastic_monobloc_chair_01](https://polyhaven.com/a/plastic_monobloc_chair_01) | Kuutti Siitonen | 2.0 MB |
| `wheelchair` | [wheelchair_01](https://polyhaven.com/a/wheelchair_01) | Garreth Dean | 1.7 MB |
| `coveredCar` | [covered_car](https://polyhaven.com/a/covered_car) | MP | 2.3 MB |
| `crate` | [plastic_crate_02](https://polyhaven.com/a/plastic_crate_02) | Fabi_G | 1.8 MB |
| `cementBag` | [cement_bag](https://polyhaven.com/a/cement_bag) | PierreB3D | 1.4 MB |
| `clayPlanter` | [planter_pot_clay](https://polyhaven.com/a/planter_pot_clay) | Amal Kumar | 1.8 MB |
| `lpgCylinder` | [small_lpg_tank](https://polyhaven.com/a/small_lpg_tank) | Ulan Cabanilla | 2.8 MB |
| `tyre` | [old_tyre](https://polyhaven.com/a/old_tyre) | MP | 2.2 MB |
| `pottedPlant` | [potted_plant_04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | 2.1 MB |
| `trashBag` | [trashbag](https://polyhaven.com/a/trashbag) | Benny Weimer | 1.7 MB |
| `woodBench` | [painted_wooden_bench](https://polyhaven.com/a/painted_wooden_bench) | Kirill Sannikov | 2.0 MB |
| `jerrycan` | [plastic_jerrycan](https://polyhaven.com/a/plastic_jerrycan) | Ulan Cabanilla | 2.5 MB |
| `floorSign` | [WetFloorSign_01](https://polyhaven.com/a/WetFloorSign_01) | Fran Calvente | 0.3 MB |

Source note for the Mint models: every model page states CC0 1.0, but the models are AI-generated and Mint's general terms do not repeat the CC0 promise and disclaim other people's rights. Car badges and number plates in the scenes are our own. If the client needs a stronger chain of title, set those entries aside and the hand-built vehicles take over.

## Ready-made MakeHuman Clothes and Skins (CC0 1.0)
- **Clothes** (`src/humans/readyClothes.json`, 0.4 MB): leather shoes (`shoes04`), trainers (`shoes05`), collared shirt (`male_casualsuit03`), tailored jacket with shirt front and tie (`male_elegantsuit01`) from the official "MakeHuman system assets" pack. Each `.mhclo` file states its release as CC0 in September 2020. Rebuild with `python3 -I scripts/humans/build_clothes.py <makehuman>/data <system assets>/clothes src/humans/readyClothes.json`.
- **Skins** (`public/cc0/skins/`, gitignored): six skin pictures from the same pack, listed under `skins` in `config/imported_models.json`. Only their fine detail (pores, lines, knuckles, nails) is used; every person keeps their own tone.
- The MakeHuman program (AGPL) is not included and not needed.

## Recordings (CC0 or public domain, Wikimedia Commons)
Fourteen files, with page, author, licence and SHA-256 in `AUDIO/cc0_recordings.json`. Everything else in the mixes is synthesised. See `DOCUMENTATION/AUDIO_GUIDE.md`.

## Fonts (`public/fonts/`, SIL Open Font License)
Bundled so that signs look the same on every machine, including Devanagari and Gujarati.

## Generated Outputs (Gitignored — Regenerate Locally or in CI)
- `renders/preview/*.png` — 1920×1080 QA stills.
- `renders/audio/*.wav` — 8-channel 7.1 WAV & stereo downmixes generated by `scripts/spatial_audio_71.py`.
