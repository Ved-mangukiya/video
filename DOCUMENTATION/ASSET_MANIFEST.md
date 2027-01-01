# Asset Manifest — A Life in Motion

Everything is made in this repository, or is CC0, public domain or OFL. Downloads are listed by address and SHA-256 and stay out of Git.

## Code & Procedural Asset Libraries
- **Surat Architectural PBR & Signage (`src/surat/suratTextures.ts`)**: `asphalt`, `paver-blocks`, `plaster-cream`, `plaster-ochre`, `plaster-sage`, `plaster-sandstone`, `raw-concrete`, `brick-weathered`, `teak-wood`, `rolling-shutter`, `mangalore-tiles`, `tree-bark`, `striped-awning`, `createShopSignTexture`, `createLicensePlateTexture`, `createWindowInteriorTexture`, `createSkylineFacadeTexture`, `getContactShadowTexture`.
- **Layered Indian Road (`src/surat/world/road.tsx`)**: Parabolic crowned camber, bitumen repair patches, cast-iron manhole covers, stormwater grates, yellow/black speed breaker, worn zebra crossing, median divider, optional wet-road Fresnel puddles.
- **Vehicles (`src/surat/vehicles/`)**: auto-rickshaw, scooter, motorcycle, sedan and ambulance, each with a close-up and a far version. Sizes, sources and geometry counts: `src/surat/vehicles/DIMENSION_AUDIT.md`. Check with `node scripts/check_vehicles.mjs`.
- **Street props (`src/surat/streetKit.ts`, `src/surat/StreetLife.tsx`)**: nine kinds of shop, vegetable cart, crates, water drum and pots, service poles, railings, washing, plants, air conditioners, pipes, litter.
- **Characters (`src/humans/`, `src/lifeInMotion/characterSystem.tsx`)**: 16 people generated from MakeHuman's CC0 base mesh and shape targets into `src/humans/humanData.json` (2.5 MB). Rebuild with `python3 -I scripts/humans/build_humans.py <makehuman>/data src/humans/humanData.json`. No MakeHuman (AGPL) code is included; hair, sarees, kurtas, trousers and the cloth simulation are original to this repo; shoes, shirts, jackets and skin detail come from the MakeHuman pack below.
- **Physics & Atmosphere (`src/lifeInMotion/physicsSystems.tsx`)**: `AmbientBird`, `CeilingFan`; curtains in `src/world/Curtain.tsx`, wet road in `src/world/MirrorSurface.tsx`, rain and drips in `src/surat/world/rain.tsx`.
- **Spatial Audio Manifest (`AUDIO/spatial_manifest.json`)**: 7.1 world-space source definitions for Stage 01 & Surat street ambience.
- **Bonus/Legacy 3D Props (`src/components/SceneProps3D.tsx`, `src/three/proceduralPBR.ts`)**: 12 museum-grade PBR props preserved for `WrapperScene3D` and `PropsShowcase3D`.
- **SFX Catalog (`libraries/audio/sfxCatalog.json`)**: 510 procedural DSP SFX presets from repository base.

## Photographed Surfaces (CC0, ambientCG)
Fetch with `python3 -I scripts/textures/fetch_cc0.py` into `public/cc0/` (75 MB of surfaces, 42 MB of models, 24 MB of skins; gitignored). Without them the scenes use generated textures. `rust` and `oldpaint` are downloaded but no scene uses them. Cloud renders fetch them by themselves.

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
Listed in `config/imported_models.json` with page, author, address and SHA-256; `python3 -I scripts/textures/fetch_cc0.py` puts them in `public/cc0/models/` (gitignored) and `--check` verifies them. Loaded by `src/world/importedModels.tsx`. Without them cars and rickshaws fall back to the ones built in this repository; the coach and the ready-made props (chairs, bench, crates, wheelchair and so on) are simply missing.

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
| `wheelchair` | [wheelchair_01](https://polyhaven.com/a/wheelchair_01) | Garreth Dean | 7.0 MB |
| `coveredCar` | [covered_car](https://polyhaven.com/a/covered_car) | MP | 2.3 MB |
| `crate` | [plastic_crate_02](https://polyhaven.com/a/plastic_crate_02) | Fabi_G | 1.8 MB |
| `cementBag` | [cement_bag](https://polyhaven.com/a/cement_bag) | PierreB3D | 1.4 MB |
| `clayPlanter` | [planter_pot_clay](https://polyhaven.com/a/planter_pot_clay) | Amal Kumar | 1.8 MB |
| `lpgCylinder` | [small_lpg_tank](https://polyhaven.com/a/small_lpg_tank) | Ulan Cabanilla | 2.8 MB |
| `tyre` | [old_tyre](https://polyhaven.com/a/old_tyre) | MP | 2.2 MB |
| `pottedPlant` | [potted_plant_04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | 2.1 MB |
| `trashBag` | [trashbag](https://polyhaven.com/a/trashbag) | Benny Weimer | 1.7 MB |
| `woodBench` | [painted_wooden_bench](https://polyhaven.com/a/painted_wooden_bench) | Kirill Sannikov | 8.0 MB |
| `jerrycan` | [plastic_jerrycan](https://polyhaven.com/a/plastic_jerrycan) | Ulan Cabanilla | 2.5 MB |
| `floorSign` | [WetFloorSign_01](https://polyhaven.com/a/WetFloorSign_01) | Fran Calvente | 0.3 MB |
| `personKurta` | [indian-man-in-kurta](https://mint.gg/free-3d-models/indian-man-in-kurta) | Mint (generated with Mint Modeler) | 1.4 MB |
| `personSaree` | [indian-woman-in-saree](https://mint.gg/free-3d-models/indian-woman-in-saree) | Mint (generated with Mint Modeler) | 1.5 MB |
| `personYoungMan` | [realistic-young-indian-man](https://mint.gg/free-3d-models/realistic-young-indian-man) | Mint (generated with Mint Modeler) | 1.4 MB |
| `personYoungWoman` | [realistic-young-indian-woman](https://mint.gg/free-3d-models/realistic-young-indian-woman) | Mint (generated with Mint Modeler) | 1.6 MB |
| `personSalwar` | [indian-woman-in-salwar-kameez](https://mint.gg/free-3d-models/indian-woman-in-salwar-kameez) | Mint (generated with Mint Modeler) | 1.5 MB |
| `personSuit` | [indian-businessman-in-suit](https://mint.gg/free-3d-models/indian-businessman-in-suit) | Mint (generated with Mint Modeler) | 1.2 MB |
| `personOldMan` | [indian-old-man-in-dhoti](https://mint.gg/free-3d-models/indian-old-man-in-dhoti) | Mint (generated with Mint Modeler) | 1.8 MB |
| `personOldWoman` | [indian-old-woman-in-sari](https://mint.gg/free-3d-models/indian-old-woman-in-sari) | Mint (generated with Mint Modeler) | 2.1 MB |
| `personBoy` | [indian-boy-character](https://mint.gg/free-3d-models/indian-boy-character) | Mint (generated with Mint Modeler) | 1.5 MB |
| `personGirl` | [indian-girl-character](https://mint.gg/free-3d-models/indian-girl-character) | Mint (generated with Mint Modeler) | 1.3 MB |
| `personGroom` | [indian-groom-in-sherwani](https://mint.gg/free-3d-models/indian-groom-in-sherwani) | Mint (generated with Mint Modeler) | 2.4 MB |
| `personBride` | [indian-bride-in-red-lehenga](https://mint.gg/free-3d-models/indian-bride-in-red-lehenga) | Mint (generated with Mint Modeler) | 2.5 MB |
| `weddingCouple` | [indian-wedding-couple](https://mint.gg/free-3d-models/indian-wedding-couple) | Mint (generated with Mint Modeler) | 2.5 MB |
| `personNamasteMan` | [indian-man-in-namaste-pose](https://mint.gg/free-3d-models/indian-man-in-namaste-pose) | Mint (generated with Mint Modeler) | 1.6 MB |
| `personNamasteWoman` | [indian-woman-in-namaste-pose](https://mint.gg/free-3d-models/indian-woman-in-namaste-pose) | Mint (generated with Mint Modeler) | 1.7 MB |
| `personGuard` | [indian-security-guard](https://mint.gg/free-3d-models/indian-security-guard) | Mint (generated with Mint Modeler) | 1.2 MB |
| `teaSeller` | [indian-tea-seller](https://mint.gg/free-3d-models/indian-tea-seller) | Mint (generated with Mint Modeler) | 2.5 MB |
| `newborn` | [realistic-newborn-baby](https://mint.gg/free-3d-models/realistic-newborn-baby) | Mint (generated with Mint Modeler) | 1.5 MB |
| `graduate` | [graduate-in-cap-and-gown](https://mint.gg/free-3d-models/graduate-in-cap-and-gown) | Mint (generated with Mint Modeler) | 1.1 MB |
| `mandap` | [indian-wedding-mandap](https://mint.gg/free-3d-models/indian-wedding-mandap) | Mint (generated with Mint Modeler) | 3.5 MB |
| `weddingStage` | [wedding-stage-decoration](https://mint.gg/free-3d-models/wedding-stage-decoration) | Mint (generated with Mint Modeler) | 2.5 MB |
| `whiteHorse` | [white-horse](https://mint.gg/free-3d-models/white-horse) | Mint (generated with Mint Modeler) | 1.4 MB |
| `gurney` | [hospital-gurney-stretcher](https://mint.gg/free-3d-models/hospital-gurney-stretcher) | Mint (generated with Mint Modeler) | 1.9 MB |
| `hospitalBed` | [adjustable-hospital-bed](https://mint.gg/free-3d-models/adjustable-hospital-bed) | Mint (generated with Mint Modeler) | 1.8 MB |
| `waitingChairs` | [hospital-waiting-room-chairs](https://mint.gg/free-3d-models/hospital-waiting-room-chairs) | Mint (generated with Mint Modeler) | 1.8 MB |
| `ivPump` | [iv-infusion-pump](https://mint.gg/free-3d-models/iv-infusion-pump) | Mint (generated with Mint Modeler) | 1.4 MB |
| `patientMonitor` | [hospital-patient-monitor](https://mint.gg/free-3d-models/hospital-patient-monitor) | Mint (generated with Mint Modeler) | 1.1 MB |
| `privacyScreen` | [hospital-privacy-screen](https://mint.gg/free-3d-models/hospital-privacy-screen) | Mint (generated with Mint Modeler) | 1.5 MB |
| `cradle` | [wooden-rocking-cradle](https://mint.gg/free-3d-models/wooden-rocking-cradle) | Mint (generated with Mint Modeler) | 1.2 MB |
| `villageSchool` | [village-school-building](https://mint.gg/free-3d-models/village-school-building) | Mint (generated with Mint Modeler) | 2.3 MB |
| `university` | [modern-university-building](https://mint.gg/free-3d-models/modern-university-building) | Mint (generated with Mint Modeler) | 1.8 MB |
| `schoolBackpack` | [school-backpack](https://mint.gg/free-3d-models/school-backpack) | Mint (generated with Mint Modeler) | 2.5 MB |
| `textbook` | [school-textbook](https://mint.gg/free-3d-models/school-textbook) | Mint (generated with Mint Modeler) | 1.2 MB |
| `microscope` | [laboratory-microscope](https://mint.gg/free-3d-models/laboratory-microscope) | Mint (generated with Mint Modeler) | 1.7 MB |
| `indianHouse` | [indian-house](https://mint.gg/free-3d-models/indian-house) | Mint (generated with Mint Modeler) | 2.3 MB |
| `apartment` | [indian-apartment-building](https://mint.gg/free-3d-models/indian-apartment-building) | Mint (generated with Mint Modeler) | 2.4 MB |
| `kirana` | [indian-kirana-grocery-shop](https://mint.gg/free-3d-models/indian-kirana-grocery-shop) | Mint (generated with Mint Modeler) | 1.8 MB |
| `shopRow` | [indian-market-shop-row](https://mint.gg/free-3d-models/indian-market-shop-row) | Mint (generated with Mint Modeler) | 2.3 MB |
| `teaStall` | [indian-tea-stall](https://mint.gg/free-3d-models/indian-tea-stall) | Mint (generated with Mint Modeler) | 2.4 MB |
| `stateBus` | [indian-state-transport-bus](https://mint.gg/free-3d-models/indian-state-transport-bus) | Mint (generated with Mint Modeler) | 2.6 MB |
| `ambulanceVan` | [white-ambulance](https://mint.gg/free-3d-models/white-ambulance) | Mint (generated with Mint Modeler) | 1.8 MB |
| `piggyBank` | [pink-ceramic-piggy-bank](https://mint.gg/free-3d-models/pink-ceramic-piggy-bank) | Mint (generated with Mint Modeler) | 1.1 MB |
| `gelPen` | [blue-gel-pen](https://mint.gg/free-3d-models/blue-gel-pen) | Mint (generated with Mint Modeler) | 1.4 MB |
| `houseKeys` | [keychain-with-keys](https://mint.gg/free-3d-models/keychain-with-keys) | Mint (generated with Mint Modeler) | 2.0 MB |
| `fpvDrone` | [cinewhoop-fpv-drone](https://mint.gg/free-3d-models/cinewhoop-fpv-drone) | Mint (generated with Mint Modeler) | 1.8 MB |
| `schoolDesk` | [SchoolDesk_01](https://polyhaven.com/a/SchoolDesk_01) | Ethan Place | 4.1 MB |
| `schoolChair` | [SchoolChair_01](https://polyhaven.com/a/SchoolChair_01) | Ethan Place | 6.0 MB |
| `chalkboard` | [standing_chalkboard_01](https://polyhaven.com/a/standing_chalkboard_01) | ParzivalCG | 24.9 MB |
| `clipboard` | [clipboard](https://polyhaven.com/a/clipboard) | ProgrammerOnCoffee | 21.0 MB |
| `medicalBox` | [medical_box](https://polyhaven.com/a/medical_box) | Ulan Cabanilla | 18.6 MB |
| `ceilingFan` | [ceiling_fan](https://polyhaven.com/a/ceiling_fan) | Ulan Cabanilla | 5.2 MB |
| `wallClock` | [wall_clock](https://polyhaven.com/a/wall_clock) | PierreB3D | 17.1 MB |
| `diyaLantern` | [brass_diya_lantern](https://polyhaven.com/a/brass_diya_lantern) | Bhargav Kubal | 11.3 MB |
| `brassPot` | [brass_pot_01](https://polyhaven.com/a/brass_pot_01) | Rico Cilliers | 14.0 MB |
| `rollerShutter` | [rollershutter_door](https://polyhaven.com/a/rollershutter_door) | MP | 8.7 MB |
| `deskLamp` | [desk_lamp_arm_01](https://polyhaven.com/a/desk_lamp_arm_01) | Yann Kervran, Kuutti Siitonen | 22.1 MB |
| `notebook` | [binder_notebook](https://polyhaven.com/a/binder_notebook) | DaDrood | 14.2 MB |
| `ironGate` | [large_iron_gate](https://polyhaven.com/a/large_iron_gate) | Josh Dean | 8.8 MB |
| `suitcase` | [vintage_suitcase](https://polyhaven.com/a/vintage_suitcase) | Maximilian Schuster | 46.8 MB |
| `dayBed` | [vintage_day_bed](https://polyhaven.com/a/vintage_day_bed) | Aron Łyczek | 8.8 MB |
| `paintedCabinet` | [painted_wooden_cabinet](https://polyhaven.com/a/painted_wooden_cabinet) | Kirill Sannikov | 19.7 MB |
| `officeDesk` | [metal_office_desk](https://polyhaven.com/a/metal_office_desk) | Ulan Cabanilla | 11.3 MB |
| `streetLamp` | [street_lamp_01](https://polyhaven.com/a/street_lamp_01) | Josh Dean | 5.9 MB |
| `alarmClock` | [alarm_clock_01](https://polyhaven.com/a/alarm_clock_01) | Yann Kervran, James Ray Cock | 14.9 MB |
| `photoFrame` | [fancy_picture_frame_01](https://polyhaven.com/a/fancy_picture_frame_01) | Rob Tuytel, Rico Cilliers | 9.1 MB |
| `diningTable` | [dining_table](https://polyhaven.com/a/dining_table) | Aron Łyczek | 9.0 MB |
| `diningChair` | [dining_chair_02](https://polyhaven.com/a/dining_chair_02) | James Ray Cock | 6.9 MB |
| `woodenSofa` | [painted_wooden_sofa](https://polyhaven.com/a/painted_wooden_sofa) | Kirill Sannikov | 7.1 MB |
| `leatherSofa` | [sofa_03](https://polyhaven.com/a/sofa_03) | Fran Calvente | 5.4 MB |
| `oldTelevision` | [television_02](https://polyhaven.com/a/television_02) | Benny Weimer | 3.9 MB |
| `teaSet` | [tea_set_01](https://polyhaven.com/a/tea_set_01) | James Ray Cock, Rico Cilliers, Jurita Burger | 13.9 MB |
| `spectacles` | [round_spectacles](https://polyhaven.com/a/round_spectacles) | Sean Buckley | 6.1 MB |
| `crutches` | [vintage_crutches_01](https://polyhaven.com/a/vintage_crutches_01) | James Ray Cock | 6.9 MB |
| `bookSet` | [book_encyclopedia_set_01](https://polyhaven.com/a/book_encyclopedia_set_01) | John Malcolm | 9.9 MB |
| `laptop` | [classic_laptop](https://polyhaven.com/a/classic_laptop) | Arrangemonk | 5.9 MB |
| `stationery` | [stationery_supplies](https://polyhaven.com/a/stationery_supplies) | Mateusz Sadek | 7.3 MB |
| `labMicroscope` | [industrial_microscope](https://polyhaven.com/a/industrial_microscope) | Lukas Walzer | 15.2 MB |
| `chemistrySet` | [chemistry_set](https://polyhaven.com/a/chemistry_set) | Jiří Ptáček | 8.1 MB |
| `floorPlant` | [potted_plant_01](https://polyhaven.com/a/potted_plant_01) | Rico Cilliers | 9.0 MB |
| `leafyPlant` | [potted_plant_02](https://polyhaven.com/a/potted_plant_02) | Rico Cilliers | 4.9 MB |
| `securityCamera` | [security_camera_01](https://polyhaven.com/a/security_camera_01) | Alexander Otterbeck, Yann Kervran | 5.1 MB |
| `airconUnits` | [exterior_aircon_unit](https://polyhaven.com/a/exterior_aircon_unit) | Monsta3D | 7.7 MB |
| `steelShelves` | [steel_frame_shelves_01](https://polyhaven.com/a/steel_frame_shelves_01) | James Ray Cock | 5.6 MB |
| `woodenElephant` | [carved_wooden_elephant](https://polyhaven.com/a/carved_wooden_elephant) | Greg Zaal | 6.2 MB |
| `wickerBasket` | [wicker_basket_01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen | 8.4 MB |
| `rockingChair` | [Rockingchair_01](https://polyhaven.com/a/Rockingchair_01) | Jorge Camacho | 5.4 MB |
| `sideTable` | [side_table_01](https://polyhaven.com/a/side_table_01) | James Ray Cock | 5.8 MB |
| `standingPhoto` | [standing_picture_frame_01](https://polyhaven.com/a/standing_picture_frame_01) | James Ray Cock | 5.1 MB |
| `cardboardBox` | [cardboard_box_01](https://polyhaven.com/a/cardboard_box_01) | Rahul Chaudhary | 6.7 MB |

Poly Haven models seen close have 4k colour and relief pictures. For ten of them (`chalkboard`, `clipboard`, `medicalBox`, `brassPot`, `diyaLantern`, `deskLamp`, `officeDesk`, `paintedCabinet`, `suitcase`, `labMicroscope`) the shine map is the 2k one, saved under the `_arm_4k` name that the model file asks for: it saves about 77 MB for each cloud worker. The address in `config/imported_models.json` shows the true size.

Source note for the Mint models: every model page states CC0 1.0, but the models are AI-generated and Mint's general terms do not repeat the CC0 promise and disclaim other people's rights. Car badges and number plates in the scenes are our own. If the client needs a stronger chain of title, set those entries aside and the hand-built vehicles take over.

## Photographed places that light the models (CC0)

Six 360° photographs with their true light, from Poly Haven. They light the ready-made models and stand behind them (`src/world/photoPlace.tsx`). The list with fingerprints is `config/cc0_lights.json`; `scripts/textures/fetch_cc0.py` fetches them.

| Name | Source | Author | Licence | Used for |
|---|---|---|---|---|
| `hospitalWard` | https://polyhaven.com/a/hospital_room_2 | Dimitrios Savva, Jarod Guest | CC0 1.0 | ward |
| `schoolCourt` | https://polyhaven.com/a/school_quad | Dimitrios Savva, Jarod Guest | CC0 1.0 | school |
| `home` | https://polyhaven.com/a/reading_room | Greg Zaal | CC0 1.0 | home, family and table pages |
| `garden` | https://polyhaven.com/a/suburban_garden | Dimitrios Savva, Jarod Guest | CC0 1.0 | wedding |
| `bazaar` | https://polyhaven.com/a/pretville_street | Dimitrios Savva, Jarod Guest | CC0 1.0 | street |
| `studio` | https://polyhaven.com/a/studio_small_08 | Sergej Majboroda | CC0 1.0 | faces |

## Ready-made people who can move (MIT, not CC0)
20 people with a skeleton and 22 recorded movements from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, Copyright (c) Microsoft Corporation. Listed with commit and checksum in `config/rocketbox_people.json`; `python3 -I scripts/humans/fetch_rocketbox.py` puts them in `public/cc0/rocketbox/` (gitignored). Drawn by `RocketboxPerson` in `src/humans/rocketbox.tsx`. Keep this licence line if the files are ever passed on.

The people from Mint (`person...`, `weddingCouple`, `teaSeller`, `graduate`, `newborn`) wear mostly Indian clothes but have no skeleton, so they can only stand still. `suitcase`, `airconUnits` and `rollerShutter` each come as two versions side by side; `bookSet`, `teaSet`, `stationery` and `chemistrySet` are laid-out sets with separate named parts. Look at everything in Remotion Studio: `ModelShelf-Landscape`.

## Every downloaded asset in one table
Written by `python3 -I scripts/write_asset_table.py`; full checksums are in the lists under `config/`.

<!-- asset table: start -->
| Asset ID | Category | Source URL | Resolution | Maps (GL/Rough/Disp) | License | Drive Rel Path | SHA-256 | Used In |
|---|---|---|---|---|---|---|---|---|
| asphalt | Surface (web) | https://ambientcg.com/view?id=Asphalt031 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/asphalt/` (local) | `bf8ac1621f09…` + 3 | suratTextures.ts, surfaces.ts |
| paver | Surface (web) | https://ambientcg.com/view?id=PavingStones071 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/paver/` (local) | `82e23e9820a5…` + 3 | suratTextures.ts |
| plaster | Surface (web) | https://ambientcg.com/view?id=PaintedPlaster017 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/plaster/` (local) | `ed8a69a6437d…` + 2 | suratTextures.ts |
| oldplaster | Surface (web) | https://ambientcg.com/view?id=PaintedPlaster015 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/oldplaster/` (local) | `bbe74a1814c3…` + 3 | suratTextures.ts |
| smooth | Surface (web) | https://ambientcg.com/view?id=Concrete034 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/smooth/` (local) | `8ceb9186d990…` + 2 | surfaces.ts |
| concrete | Surface (web) | https://ambientcg.com/view?id=Concrete042A | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/concrete/` (local) | `8c941072f216…` + 3 | AcceptanceScenes.tsx, suratTextures.ts |
| brick | Surface (web) | https://ambientcg.com/view?id=Bricks094 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/brick/` (local) | `bbb0160473c6…` + 3 | suratTextures.ts |
| shutter | Surface (web) | https://ambientcg.com/view?id=CorrugatedSteel009 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/shutter/` (local) | `5bbe0875736d…` + 3 | suratTextures.ts |
| rooftile | Surface (web) | https://ambientcg.com/view?id=RoofingTiles014A | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/rooftile/` (local) | `03d682643780…` + 3 | suratTextures.ts |
| terrazzo | Surface (web) | https://ambientcg.com/view?id=Terrazzo005 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/terrazzo/` (local) | `32e2ebb8685e…` + 2 | surfaces.ts |
| ceramic | Surface (web) | https://ambientcg.com/view?id=Tiles107 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/ceramic/` (local) | `3fd5b3313cdf…` + 3 | surfaces.ts |
| teak | Surface (web) | https://ambientcg.com/view?id=Wood066 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/teak/` (local) | `e8b483629421…` + 2 | suratTextures.ts, surfaces.ts |
| darkwood | Surface (web) | https://ambientcg.com/view?id=Wood051 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/darkwood/` (local) | `f3c6c5456457…` + 2 | surfaces.ts |
| planks | Surface (web) | https://ambientcg.com/view?id=WoodFloor040 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/planks/` (local) | `9ddff33f0a7c…` + 3 | surfaces.ts |
| bark | Surface (web) | https://ambientcg.com/view?id=Bark012 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/bark/` (local) | `4f695890ad51…` + 3 | AcceptanceScenes.tsx, suratTextures.ts |
| grass | Surface (web) | https://ambientcg.com/view?id=Grass004 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/grass/` (local) | `04dde1520975…` + 3 | surfaces.ts |
| soil | Surface (web) | https://ambientcg.com/view?id=Ground103 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/soil/` (local) | `65d013373542…` + 3 | AcceptanceScenes.tsx |
| canvas | Surface (web) | https://ambientcg.com/view?id=Fabric030 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/canvas/` (local) | `c0f6be3cc614…` + 3 | materials.ts |
| leather | Surface (web) | https://ambientcg.com/view?id=Leather037 | 1K JPG | color/normal/rough | CC0 1.0 | `public/cc0/leather/` (local) | `e1033ea8a95a…` + 2 | materials.ts |
| rust | Surface (web) | https://ambientcg.com/view?id=Rust009 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/rust/` (local) | `baa1e5157eaf…` + 3 | not used |
| oldpaint | Surface (web) | https://ambientcg.com/view?id=PaintedMetal006 | 1K JPG | ao/color/normal/rough | CC0 1.0 | `public/cc0/oldpaint/` (local) | `3045de18946e…` + 3 | not used |
| hatchback | Model (web) | https://mint.gg/free-3d-models/blue-hatchback-car | 3.9 × 1.9 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c6101adf7779…` | Vehicles.tsx |
| boxyHatch | Model (web) | https://mint.gg/free-3d-models/1980s-boxy-hatchback | 3.5 × 1.7 × 1.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `652124da1003…` | Vehicles.tsx |
| compactHatch | Model (web) | https://mint.gg/free-3d-models/1990s-compact-hatchback | 3.6 × 1.9 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `8b51aa67ae73…` | Vehicles.tsx |
| sedan | Model (web) | https://mint.gg/free-3d-models/blue-sedan-car | 4.3 × 1.9 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f46e9d8edc39…` | Vehicles.tsx |
| ambassador | Model (web) | https://mint.gg/free-3d-models/classic-indian-sedan-car | 4.3 × 1.8 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `9ebe01d0b4a2…` | Vehicles.tsx |
| coach | Model (web) | https://mint.gg/free-3d-models/indian-tourist-bus | 8.6 × 2.8 × 3.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ba8eec3daf56…` | Vehicles.tsx |
| cargoAuto | Model (web) | https://mint.gg/free-3d-models/cargo-auto-rickshaw | 3.0 × 1.5 × 1.9 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `3c039e88b968…` | Vehicles.tsx |
| autoGreen | Model (web) | https://mint.gg/free-3d-models/auto-rickshaw | 2.6 × 1.3 × 1.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `05b14288bd13…` | ModelShelf.tsx, Vehicles.tsx |
| foodCart | Model (web) | https://mint.gg/free-3d-models/indian-street-food-cart | 1.2 × 1.3 × 2.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f6034a816e90…` | StreetLife.tsx |
| monobloc | Model (web) | https://polyhaven.com/a/plastic_monobloc_chair_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `899bf148139a…` + 4 | StreetLife.tsx |
| wheelchair | Model (web) | https://polyhaven.com/a/wheelchair_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `3c3a70c93ab9…` + 4 | layout.ts |
| coveredCar | Model (web) | https://polyhaven.com/a/covered_car | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `80b210b08673…` + 4 | Vehicles.tsx |
| crate | Model (web) | https://polyhaven.com/a/plastic_crate_02 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `531f7ba7d4b5…` + 4 | StreetLife.tsx |
| cementBag | Model (web) | https://polyhaven.com/a/cement_bag | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `60749af5830f…` + 4 | StreetLife.tsx |
| clayPlanter | Model (web) | https://polyhaven.com/a/planter_pot_clay | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f2989068dcff…` + 4 | StreetLife.tsx |
| lpgCylinder | Model (web) | https://polyhaven.com/a/small_lpg_tank | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `fbe2e6c9c5f9…` + 4 | StreetLife.tsx |
| tyre | Model (web) | https://polyhaven.com/a/old_tyre | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ba7b417eb3dc…` + 4 | StreetLife.tsx |
| pottedPlant | Model (web) | https://polyhaven.com/a/potted_plant_04 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `b3a3bc3e97da…` + 4 | layout.ts |
| trashBag | Model (web) | https://polyhaven.com/a/trashbag | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `22202e1ec48d…` + 4 | StreetLife.tsx |
| woodBench | Model (web) | https://polyhaven.com/a/painted_wooden_bench | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `0321bf315d23…` + 4 | StreetLife.tsx |
| jerrycan | Model (web) | https://polyhaven.com/a/plastic_jerrycan | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c173eac3ec21…` + 4 | StreetLife.tsx |
| floorSign | Model (web) | https://polyhaven.com/a/WetFloorSign_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ba5b10d2de7b…` + 4 | layout.ts |
| personKurta | Model (web) | https://mint.gg/free-3d-models/indian-man-in-kurta | 0.3 × 0.6 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `0365be22be71…` | ModelShelf.tsx |
| personSaree | Model (web) | https://mint.gg/free-3d-models/indian-woman-in-saree | 0.3 × 0.5 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ce2791150c9e…` | ModelShelf.tsx |
| personYoungMan | Model (web) | https://mint.gg/free-3d-models/realistic-young-indian-man | 0.4 × 0.6 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `e0574a9a7080…` | ModelShelf.tsx |
| personYoungWoman | Model (web) | https://mint.gg/free-3d-models/realistic-young-indian-woman | 0.3 × 0.6 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `81ffd14852ba…` | not used |
| personSalwar | Model (web) | https://mint.gg/free-3d-models/indian-woman-in-salwar-kameez | 0.3 × 0.5 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ae60f5ce7677…` | not used |
| personSuit | Model (web) | https://mint.gg/free-3d-models/indian-businessman-in-suit | 0.4 × 0.5 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `0dfffc6058a9…` | not used |
| personOldMan | Model (web) | https://mint.gg/free-3d-models/indian-old-man-in-dhoti | 0.6 × 0.7 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `03e29462c874…` | ModelShelf.tsx |
| personOldWoman | Model (web) | https://mint.gg/free-3d-models/indian-old-woman-in-sari | 0.4 × 0.6 × 1.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `3b2f04751a18…` | ModelShelf.tsx |
| personBoy | Model (web) | https://mint.gg/free-3d-models/indian-boy-character | 0.2 × 0.4 × 1.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `1c22ed496cec…` | ModelShelf.tsx |
| personGirl | Model (web) | https://mint.gg/free-3d-models/indian-girl-character | 0.3 × 0.4 × 1.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `e15d2e2984e6…` | ModelShelf.tsx |
| personGroom | Model (web) | https://mint.gg/free-3d-models/indian-groom-in-sherwani | 0.3 × 0.6 × 1.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `d56cec4e174f…` | ModelShelf.tsx |
| personBride | Model (web) | https://mint.gg/free-3d-models/indian-bride-in-red-lehenga | 0.6 × 0.7 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `9cc6867505d9…` | ModelShelf.tsx |
| weddingCouple | Model (web) | https://mint.gg/free-3d-models/indian-wedding-couple | 0.6 × 1.2 × 1.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `4ed7614d7780…` | ModelShelf.tsx |
| personNamasteMan | Model (web) | https://mint.gg/free-3d-models/indian-man-in-namaste-pose | 0.5 × 0.6 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `940aa9010adf…` | not used |
| personNamasteWoman | Model (web) | https://mint.gg/free-3d-models/indian-woman-in-namaste-pose | 0.4 × 0.6 × 1.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `fbf5450874b3…` | not used |
| personGuard | Model (web) | https://mint.gg/free-3d-models/indian-security-guard | 0.3 × 0.7 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ae50b58e5354…` | not used |
| teaSeller | Model (web) | https://mint.gg/free-3d-models/indian-tea-seller | 0.5 × 0.9 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `e6c533c69e25…` | ModelShelf.tsx |
| newborn | Model (web) | https://mint.gg/free-3d-models/realistic-newborn-baby | 0.3 × 0.2 × 0.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c67e342a8437…` | not used |
| graduate | Model (web) | https://mint.gg/free-3d-models/graduate-in-cap-and-gown | 0.5 × 0.6 × 1.7 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `86e34e98cd2b…` | ModelShelf.tsx |
| mandap | Model (web) | https://mint.gg/free-3d-models/indian-wedding-mandap | 2.9 × 2.9 × 3.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c51e5251695d…` | ModelShelf.tsx |
| weddingStage | Model (web) | https://mint.gg/free-3d-models/wedding-stage-decoration | 4.8 × 4.7 × 3.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `9b89247d6c2b…` | not used |
| whiteHorse | Model (web) | https://mint.gg/free-3d-models/white-horse | 2.2 × 0.6 × 2.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `3701ad4080c9…` | ModelShelf.tsx |
| gurney | Model (web) | https://mint.gg/free-3d-models/hospital-gurney-stretcher | 0.9 × 0.6 × 1.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f1e78b4631c4…` | not used |
| hospitalBed | Model (web) | https://mint.gg/free-3d-models/adjustable-hospital-bed | 1.9 × 0.9 × 1.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `b11411315c48…` | ModelShelf.tsx |
| waitingChairs | Model (web) | https://mint.gg/free-3d-models/hospital-waiting-room-chairs | 0.6 × 2.2 × 0.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `1addb8c7cd2d…` | ModelShelf.tsx |
| ivPump | Model (web) | https://mint.gg/free-3d-models/iv-infusion-pump | 0.2 × 0.2 × 0.3 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `7a5c6d0aaebb…` | ModelShelf.tsx |
| patientMonitor | Model (web) | https://mint.gg/free-3d-models/hospital-patient-monitor | 0.3 × 0.3 × 0.3 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `efce1c8ee623…` | not used |
| privacyScreen | Model (web) | https://mint.gg/free-3d-models/hospital-privacy-screen | 0.6 × 1.6 × 1.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `1fce95ef085c…` | not used |
| cradle | Model (web) | https://mint.gg/free-3d-models/wooden-rocking-cradle | 1.2 × 1.2 × 0.8 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f3ebbd58f07b…` | ModelShelf.tsx |
| villageSchool | Model (web) | https://mint.gg/free-3d-models/village-school-building | 8.9 × 11.2 × 4.6 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `99108a30c92d…` | not used |
| university | Model (web) | https://mint.gg/free-3d-models/modern-university-building | 21.5 × 24.8 × 16.0 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `8fe116ceac00…` | not used |
| schoolBackpack | Model (web) | https://mint.gg/free-3d-models/school-backpack | 0.3 × 0.3 × 0.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `cb632aea1748…` | ModelShelf.tsx |
| textbook | Model (web) | https://mint.gg/free-3d-models/school-textbook | 0.1 × 0.2 × 0.0 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ae9def51ec59…` | not used |
| microscope | Model (web) | https://mint.gg/free-3d-models/laboratory-microscope | 0.2 × 0.2 × 0.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `01214429ab6b…` | not used |
| indianHouse | Model (web) | https://mint.gg/free-3d-models/indian-house | 7.0 × 7.0 × 7.5 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `fdcf697ffabd…` | not used |
| apartment | Model (web) | https://mint.gg/free-3d-models/indian-apartment-building | 11.2 × 11.4 × 17.0 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `bba22fa80c28…` | not used |
| kirana | Model (web) | https://mint.gg/free-3d-models/indian-kirana-grocery-shop | 3.1 × 3.4 × 3.3 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `db1dffe6aad8…` | not used |
| shopRow | Model (web) | https://mint.gg/free-3d-models/indian-market-shop-row | 9.6 × 8.7 × 7.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c97de1c9d96e…` | not used |
| teaStall | Model (web) | https://mint.gg/free-3d-models/indian-tea-stall | 1.7 × 2.3 × 2.4 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `d1ef90858bda…` | ModelShelf.tsx |
| stateBus | Model (web) | https://mint.gg/free-3d-models/indian-state-transport-bus | 4.5 × 2.4 × 3.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `bbc9a83ee9ee…` | not used |
| ambulanceVan | Model (web) | https://mint.gg/free-3d-models/white-ambulance | 4.2 × 2.1 × 2.3 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `2f8151a1a307…` | not used |
| piggyBank | Model (web) | https://mint.gg/free-3d-models/pink-ceramic-piggy-bank | 0.2 × 0.2 × 0.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `fce9373e15ff…` | not used |
| gelPen | Model (web) | https://mint.gg/free-3d-models/blue-gel-pen | 0.0 × 0.0 × 0.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `8afc35ac16f6…` | not used |
| houseKeys | Model (web) | https://mint.gg/free-3d-models/keychain-with-keys | 0.0 × 0.1 × 0.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `8ee6a4f76d37…` | not used |
| fpvDrone | Model (web) | https://mint.gg/free-3d-models/cinewhoop-fpv-drone | 0.1 × 0.2 × 0.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `455b2e093359…` | not used |
| schoolDesk | Model (web) | https://polyhaven.com/a/SchoolDesk_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `d5ed1ce6b234…` + 4 | ModelShelf.tsx |
| schoolChair | Model (web) | https://polyhaven.com/a/SchoolChair_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `27ab3667bfa8…` + 4 | ModelShelf.tsx |
| chalkboard | Model (web) | https://polyhaven.com/a/standing_chalkboard_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `8b86348a3c9f…` + 7 | ModelShelf.tsx |
| clipboard | Model (web) | https://polyhaven.com/a/clipboard | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `7f93e4c4d198…` + 4 | ModelShelf.tsx |
| medicalBox | Model (web) | https://polyhaven.com/a/medical_box | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `4fa08175fe71…` + 4 | not used |
| ceilingFan | Model (web) | https://polyhaven.com/a/ceiling_fan | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `2ba222ded2eb…` + 6 | not used |
| wallClock | Model (web) | https://polyhaven.com/a/wall_clock | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `44909465cdb3…` + 5 | not used |
| diyaLantern | Model (web) | https://polyhaven.com/a/brass_diya_lantern | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `d28f83053aff…` + 4 | ModelShelf.tsx |
| brassPot | Model (web) | https://polyhaven.com/a/brass_pot_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c8238d7dbc76…` + 4 | ModelShelf.tsx |
| rollerShutter | Model (web) | https://polyhaven.com/a/rollershutter_door | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `2e577ec6e0cd…` + 5 | not used |
| deskLamp | Model (web) | https://polyhaven.com/a/desk_lamp_arm_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `2283e1f14556…` + 4 | not used |
| notebook | Model (web) | https://polyhaven.com/a/binder_notebook | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `d4c2a905634a…` + 4 | not used |
| ironGate | Model (web) | https://polyhaven.com/a/large_iron_gate | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `a9058e591152…` + 4 | not used |
| suitcase | Model (web) | https://polyhaven.com/a/vintage_suitcase | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `e060dcecea8e…` + 7 | not used |
| dayBed | Model (web) | https://polyhaven.com/a/vintage_day_bed | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `1ba8b83ffb69…` + 4 | not used |
| paintedCabinet | Model (web) | https://polyhaven.com/a/painted_wooden_cabinet | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c6cdc9c71589…` + 4 | ModelShelf.tsx |
| officeDesk | Model (web) | https://polyhaven.com/a/metal_office_desk | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `acb0b088c224…` + 4 | not used |
| streetLamp | Model (web) | https://polyhaven.com/a/street_lamp_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `d4f1c69cc433…` + 4 | not used |
| alarmClock | Model (web) | https://polyhaven.com/a/alarm_clock_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `0b29d523375a…` + 4 | ModelShelf.tsx |
| photoFrame | Model (web) | https://polyhaven.com/a/fancy_picture_frame_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `4d8616cd673e…` + 7 | not used |
| diningTable | Model (web) | https://polyhaven.com/a/dining_table | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `694264f7637b…` + 4 | ModelShelf.tsx |
| diningChair | Model (web) | https://polyhaven.com/a/dining_chair_02 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `64a7a9ca9aa6…` + 4 | ModelShelf.tsx |
| woodenSofa | Model (web) | https://polyhaven.com/a/painted_wooden_sofa | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `703058f95f14…` + 4 | ModelShelf.tsx |
| leatherSofa | Model (web) | https://polyhaven.com/a/sofa_03 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `44531e7b4076…` + 4 | not used |
| oldTelevision | Model (web) | https://polyhaven.com/a/television_02 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `cffb5f7c807f…` + 4 | not used |
| teaSet | Model (web) | https://polyhaven.com/a/tea_set_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `570bd555438a…` + 4 | ModelShelf.tsx |
| spectacles | Model (web) | https://polyhaven.com/a/round_spectacles | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `960c42855abf…` + 4 | ModelShelf.tsx |
| crutches | Model (web) | https://polyhaven.com/a/vintage_crutches_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `65111b3865f0…` + 4 | not used |
| bookSet | Model (web) | https://polyhaven.com/a/book_encyclopedia_set_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `580dbb45c7f9…` + 7 | ModelShelf.tsx |
| laptop | Model (web) | https://polyhaven.com/a/classic_laptop | 0.2 × 0.3 × 0.2 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f74ab1871f3c…` + 4 | not used |
| stationery | Model (web) | https://polyhaven.com/a/stationery_supplies | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `9a68722a3ea3…` + 4 | not used |
| labMicroscope | Model (web) | https://polyhaven.com/a/industrial_microscope | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `5a12ba98e846…` + 4 | not used |
| chemistrySet | Model (web) | https://polyhaven.com/a/chemistry_set | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `2acefc123db9…` + 4 | not used |
| floorPlant | Model (web) | https://polyhaven.com/a/potted_plant_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `41357028b8a7…` + 7 | ModelShelf.tsx |
| leafyPlant | Model (web) | https://polyhaven.com/a/potted_plant_02 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `80ab49cb6173…` + 7 | not used |
| securityCamera | Model (web) | https://polyhaven.com/a/security_camera_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `55969c17c3f7…` + 4 | not used |
| airconUnits | Model (web) | https://polyhaven.com/a/exterior_aircon_unit | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `f19d85c76948…` + 13 | not used |
| steelShelves | Model (web) | https://polyhaven.com/a/steel_frame_shelves_01 | 0.5 × 1.1 × 2.1 m | GLB | CC0 1.0 | `public/cc0/models/` (local) | `42c992b86966…` + 4 | not used |
| woodenElephant | Model (web) | https://polyhaven.com/a/carved_wooden_elephant | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `641d854a2549…` + 4 | ModelShelf.tsx |
| wickerBasket | Model (web) | https://polyhaven.com/a/wicker_basket_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `bd02a364acb4…` + 4 | not used |
| rockingChair | Model (web) | https://polyhaven.com/a/Rockingchair_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `ae48d37506ce…` + 4 | ModelShelf.tsx |
| sideTable | Model (web) | https://polyhaven.com/a/side_table_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `e732f1909ff6…` + 4 | ModelShelf.tsx |
| standingPhoto | Model (web) | https://polyhaven.com/a/standing_picture_frame_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `c1f7be31c86a…` + 7 | not used |
| cardboardBox | Model (web) | https://polyhaven.com/a/cardboard_box_01 | as published | GLB | CC0 1.0 | `public/cc0/models/` (local) | `feb1b53fa2ed…` + 4 | not used |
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
