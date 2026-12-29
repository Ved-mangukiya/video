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

One more sky for Blender is pinned in `scripts/fetch_cc0_assets.py` itself (slot `hdri_night`), so it is not in the table below:

| Slot | Asset | Used for | Resolution (tier) | License | Drive Rel Path | SHA-256 |
| --- | --- | --- | --- | --- | --- | --- |
| `hdri_night` | [NightSkyHDRI016A](https://ambientcg.com/view?id=NightSkyHDRI016A) | Night sky of the hospital | 4K on Colab, 1K for local drafts (2K and 8K exist, not pinned) | CC0 1.0 | `cc0_cache/ambientcg/NightSkyHDRI016A/` | `96c6b22c68b3…` (4K), `af15ead86911…` (1K) |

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

## Every downloaded asset in one table
Written by `python3 -I scripts/write_asset_table.py`; full checksums are in the lists under `config/`.

<!-- asset table: start -->
| Asset ID | Category | Source URL | Resolution | Maps (GL/Rough/Disp) | License | Drive Rel Path | SHA-256 | Used In |
|---|---|---|---|---|---|---|---|---|
| asphalt | Surface (web) | https://ambientcg.com/view?id=Asphalt031 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/asphalt/` (local) | `bf8ac1621f09…` + 3 | StreetLife.tsx, exterior.tsx, road.tsx and 2 more |
| paver | Surface (web) | https://ambientcg.com/view?id=PavingStones071 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/paver/` (local) | `82e23e9820a5…` + 3 | suratTextures.ts |
| plaster | Surface (web) | https://ambientcg.com/view?id=PaintedPlaster017 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/plaster/` (local) | `ed8a69a6437d…` + 2 | ALifeInMotion.tsx, Interior.tsx, LifeStages02To08.tsx and 5 more |
| oldplaster | Surface (web) | https://ambientcg.com/view?id=PaintedPlaster015 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/oldplaster/` (local) | `bbe74a1814c3…` + 3 | suratTextures.ts |
| smooth | Surface (web) | https://ambientcg.com/view?id=Concrete034 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/smooth/` (local) | `8ceb9186d990…` + 2 | surfaces.ts |
| concrete | Surface (web) | https://ambientcg.com/view?id=Concrete042A | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/concrete/` (local) | `8c941072f216…` + 3 | AcceptanceScenes.tsx, suratTextures.ts |
| brick | Surface (web) | https://ambientcg.com/view?id=Bricks094 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/brick/` (local) | `bbb0160473c6…` + 3 | suratTextures.ts |
| shutter | Surface (web) | https://ambientcg.com/view?id=CorrugatedSteel009 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/shutter/` (local) | `5bbe0875736d…` + 3 | openings.tsx, streetKit.ts, suratTextures.ts and 1 more |
| rooftile | Surface (web) | https://ambientcg.com/view?id=RoofingTiles014A | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/rooftile/` (local) | `03d682643780…` + 3 | suratTextures.ts |
| terrazzo | Surface (web) | https://ambientcg.com/view?id=Terrazzo005 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/terrazzo/` (local) | `32e2ebb8685e…` + 2 | Interior.tsx, LifeStages02To08.tsx, OfficeSet.tsx and 1 more |
| ceramic | Surface (web) | https://ambientcg.com/view?id=Tiles107 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/ceramic/` (local) | `3fd5b3313cdf…` + 3 | surfaces.ts |
| teak | Surface (web) | https://ambientcg.com/view?id=Wood066 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/teak/` (local) | `e8b483629421…` + 2 | Interior.tsx, LifeStages02To08.tsx, OfficeSet.tsx and 3 more |
| darkwood | Surface (web) | https://ambientcg.com/view?id=Wood051 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/darkwood/` (local) | `f3c6c5456457…` + 2 | Interior.tsx, LifeStages02To08.tsx, OfficeSet.tsx and 1 more |
| planks | Surface (web) | https://ambientcg.com/view?id=WoodFloor040 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/planks/` (local) | `9ddff33f0a7c…` + 3 | Interior.tsx, LifeStages02To08.tsx, surfaces.ts |
| bark | Surface (web) | https://ambientcg.com/view?id=Bark012 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/bark/` (local) | `4f695890ad51…` + 3 | AcceptanceScenes.tsx, suratTextures.ts |
| grass | Surface (web) | https://ambientcg.com/view?id=Grass004 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/grass/` (local) | `04dde1520975…` + 3 | AcceptanceScenes.tsx, surfaces.ts |
| soil | Surface (web) | https://ambientcg.com/view?id=Ground103 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/soil/` (local) | `65d013373542…` + 3 | AcceptanceScenes.tsx |
| canvas | Surface (web) | https://ambientcg.com/view?id=Fabric030 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/canvas/` (local) | `c0f6be3cc614…` + 3 | AcceptanceScenes.tsx, Ambulance.tsx, Assembly.tsx and 22 more |
| leather | Surface (web) | https://ambientcg.com/view?id=Leather037 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/leather/` (local) | `e1033ea8a95a…` + 2 | SceneProps3D.tsx, clothingShells.ts, materials.ts and 1 more |
| rust | Surface (web) | https://ambientcg.com/view?id=Rust009 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/rust/` (local) | `baa1e5157eaf…` + 3 | not used |
| oldpaint | Surface (web) | https://ambientcg.com/view?id=PaintedMetal006 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/oldpaint/` (local) | `3045de18946e…` + 3 | not used |
| hatchback | Model (web) | https://mint.gg/free-3d-models/blue-hatchback-car | 3.9 × 1.9 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c6101adf7779…` | Vehicles.tsx, worldLayout.ts |
| boxyHatch | Model (web) | https://mint.gg/free-3d-models/1980s-boxy-hatchback | 3.5 × 1.7 × 1.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `652124da1003…` | Vehicles.tsx, worldLayout.ts |
| compactHatch | Model (web) | https://mint.gg/free-3d-models/1990s-compact-hatchback | 3.6 × 1.9 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `8b51aa67ae73…` | Vehicles.tsx, worldLayout.ts |
| sedan | Model (web) | https://mint.gg/free-3d-models/blue-sedan-car | 4.3 × 1.9 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f46e9d8edc39…` | CompactSedan.tsx, Vehicles.tsx, materials.ts and 2 more |
| ambassador | Model (web) | https://mint.gg/free-3d-models/classic-indian-sedan-car | 4.3 × 1.8 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `9ebe01d0b4a2…` | Vehicles.tsx, traffic.ts, worldLayout.ts |
| coach | Model (web) | https://mint.gg/free-3d-models/indian-tourist-bus | 8.6 × 2.8 × 3.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ba8eec3daf56…` | Vehicles.tsx, traffic.ts, worldLayout.ts |
| cargoAuto | Model (web) | https://mint.gg/free-3d-models/cargo-auto-rickshaw | 3.0 × 1.5 × 1.9 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `3c039e88b968…` | Vehicles.tsx |
| autoGreen | Model (web) | https://mint.gg/free-3d-models/auto-rickshaw | 2.6 × 1.3 × 1.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `05b14288bd13…` | Vehicles.tsx, worldLayout.ts |
| foodCart | Model (web) | https://mint.gg/free-3d-models/indian-street-food-cart | 1.2 × 1.3 × 2.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f6034a816e90…` | StreetLife.tsx |
| monobloc | Model (web) | https://polyhaven.com/a/plastic_monobloc_chair_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `899bf148139a…` + 4 | StreetLife.tsx |
| wheelchair | Model (web) | https://polyhaven.com/a/wheelchair_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `6a59d638ceb3…` + 4 | layout.ts |
| coveredCar | Model (web) | https://polyhaven.com/a/covered_car | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `80b210b08673…` + 4 | Vehicles.tsx |
| crate | Model (web) | https://polyhaven.com/a/plastic_crate_02 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `531f7ba7d4b5…` + 4 | StreetLife.tsx |
| cementBag | Model (web) | https://polyhaven.com/a/cement_bag | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `60749af5830f…` + 4 | StreetLife.tsx |
| clayPlanter | Model (web) | https://polyhaven.com/a/planter_pot_clay | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f2989068dcff…` + 4 | StreetLife.tsx |
| lpgCylinder | Model (web) | https://polyhaven.com/a/small_lpg_tank | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `fbe2e6c9c5f9…` + 4 | StreetLife.tsx |
| tyre | Model (web) | https://polyhaven.com/a/old_tyre | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ba7b417eb3dc…` + 4 | Assembly.tsx, StreetLife.tsx, VehiclesQA.tsx and 3 more |
| pottedPlant | Model (web) | https://polyhaven.com/a/potted_plant_04 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `b3a3bc3e97da…` + 4 | layout.ts |
| trashBag | Model (web) | https://polyhaven.com/a/trashbag | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `22202e1ec48d…` + 4 | StreetLife.tsx |
| woodBench | Model (web) | https://polyhaven.com/a/painted_wooden_bench | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `2289ab82f3fe…` + 4 | StreetLife.tsx |
| jerrycan | Model (web) | https://polyhaven.com/a/plastic_jerrycan | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c173eac3ec21…` + 4 | StreetLife.tsx |
| floorSign | Model (web) | https://polyhaven.com/a/WetFloorSign_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ba5b10d2de7b…` + 4 | layout.ts |
| asphalt | Surface (Blender) | https://ambientcg.com/view?id=Asphalt031 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Asphalt031/` | `bf8ac1621f09…` + 3 | Blender sets |
| paver | Surface (Blender) | https://ambientcg.com/view?id=PavingStones071 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/PavingStones071/` | `82e23e9820a5…` + 3 | Blender sets |
| plaster | Surface (Blender) | https://ambientcg.com/view?id=PaintedPlaster017 | 4K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/PaintedPlaster017/` | `ed8a69a6437d…` + 2 | Blender sets |
| oldplaster | Surface (Blender) | https://ambientcg.com/view?id=PaintedPlaster015 | 2K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/PaintedPlaster015/` | `bbe74a1814c3…` + 3 | Blender sets |
| smooth | Surface (Blender) | https://ambientcg.com/view?id=Concrete034 | 4K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/Concrete034/` | `8ceb9186d990…` + 2 | Blender sets |
| concrete | Surface (Blender) | https://ambientcg.com/view?id=Concrete042A | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Concrete042A/` | `8c941072f216…` + 3 | Blender sets |
| brick | Surface (Blender) | https://ambientcg.com/view?id=Bricks094 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Bricks094/` | `bbb0160473c6…` + 3 | Blender sets |
| shutter | Surface (Blender) | https://ambientcg.com/view?id=CorrugatedSteel009 | 2K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/CorrugatedSteel009/` | `5bbe0875736d…` + 3 | Blender sets |
| rooftile | Surface (Blender) | https://ambientcg.com/view?id=RoofingTiles014A | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/RoofingTiles014A/` | `03d682643780…` + 3 | Blender sets |
| terrazzo | Surface (Blender) | https://ambientcg.com/view?id=Terrazzo005 | 4K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/Terrazzo005/` | `32e2ebb8685e…` + 2 | Blender sets |
| ceramic | Surface (Blender) | https://ambientcg.com/view?id=Tiles107 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Tiles107/` | `3fd5b3313cdf…` + 3 | Blender sets |
| teak | Surface (Blender) | https://ambientcg.com/view?id=Wood066 | 4K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/Wood066/` | `e8b483629421…` + 2 | Blender sets |
| darkwood | Surface (Blender) | https://ambientcg.com/view?id=Wood051 | 4K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/Wood051/` | `f3c6c5456457…` + 2 | Blender sets |
| planks | Surface (Blender) | https://ambientcg.com/view?id=WoodFloor040 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/WoodFloor040/` | `9ddff33f0a7c…` + 3 | Blender sets |
| bark | Surface (Blender) | https://ambientcg.com/view?id=Bark012 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Bark012/` | `4f695890ad51…` + 3 | Blender sets |
| grass | Surface (Blender) | https://ambientcg.com/view?id=Grass004 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Grass004/` | `04dde1520975…` + 3 | Blender sets |
| soil | Surface (Blender) | https://ambientcg.com/view?id=Ground103 | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Ground103/` | `65d013373542…` + 3 | Blender sets |
| canvas | Surface (Blender) | https://ambientcg.com/view?id=Fabric030 | 2K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Fabric030/` | `c0f6be3cc614…` + 3 | Blender sets |
| leather | Surface (Blender) | https://ambientcg.com/view?id=Leather037 | 2K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/Leather037/` | `e1033ea8a95a…` + 2 | Blender sets |
| rust | Surface (Blender) | https://ambientcg.com/view?id=Rust009 | 2K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Rust009/` | `baa1e5157eaf…` + 3 | Blender sets |
| oldpaint | Surface (Blender) | https://ambientcg.com/view?id=PaintedMetal006 | 2K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/PaintedMetal006/` | `3045de18946e…` + 3 | Blender sets |
| wet_asphalt | Surface (Blender) | https://ambientcg.com/view?id=Asphalt025C | 4K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/Asphalt025C/` | not pinned yet | Blender sets |
| brushed_stainless | Surface (Blender) | https://ambientcg.com/view?id=Metal009 | 2K-PNG | Color/NormalGL/Roughness/Metalness | CC0 1.0 | `cc0_cache/ambientcg/Metal009/` | not pinned yet | Blender sets |
| acoustic_ceiling | Surface (Blender) | https://ambientcg.com/view?id=OfficeCeiling001 | 2K-PNG | Color/NormalGL/Roughness/AmbientOcclusion | CC0 1.0 | `cc0_cache/ambientcg/OfficeCeiling001/` | not pinned yet | Blender sets |
| vinyl | Surface (Blender) | https://ambientcg.com/view?id=Leather026 | 2K-PNG | Color/NormalGL/Roughness | CC0 1.0 | `cc0_cache/ambientcg/Leather026/` | not pinned yet | Blender sets |
| hdri_overcast | Surface (Blender) | https://ambientcg.com/view?id=DaySkyHDRI068A | 8K | Radiance | CC0 1.0 | `cc0_cache/ambientcg/DaySkyHDRI068A/` | not pinned yet | Blender sets |
| hdri_afternoon | Surface (Blender) | https://ambientcg.com/view?id=DaySkyHDRI066A | 8K | Radiance | CC0 1.0 | `cc0_cache/ambientcg/DaySkyHDRI066A/` | not pinned yet | Blender sets |
| hdri_golden_hour | Surface (Blender) | https://ambientcg.com/view?id=EveningSkyHDRI046A | 8K | Radiance | CC0 1.0 | `cc0_cache/ambientcg/EveningSkyHDRI046A/` | not pinned yet | Blender sets |
<!-- asset table: end -->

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
