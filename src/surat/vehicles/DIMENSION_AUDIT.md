# Vehicles: sizes, weight and checks

What this covers: the five vehicles built by hand in this folder (auto-rickshaw, scooter, motorcycle, compact sedan, ambulance). They carry no maker's name, badge or trim name, and number plates are fictional. The ready-made cars, the coach and the other street vehicles are listed in [`config/imported_models.json`](../../../config/imported_models.json).

Check everything on this page in a few seconds, without a browser:

```bash
node scripts/check_vehicles.mjs            # --parts names the box of each part that goes through a tyre
```

Look at the models in Remotion Studio: compositions `VehiclesQA-Landscape` and `VehiclesQA-Portrait`, 40 frames, eight views of each vehicle.

## Where they are used

| Vehicle | Used in |
|---|---|
| Auto-rickshaw, scooter | Street: parked and moving, with driver and rider |
| Motorcycle | Street: parked |
| Compact sedan | Street, only when the downloaded models are missing |
| Ambulance | Hospital forecourt, `src/lifeInMotion/stages/Stage01Hospital.tsx` |

Street vehicles are placed in `src/surat/world/worldLayout.ts` (`PARKED`, `LANE_PARKED`, `VEHICLE_SIZE`) and `src/surat/world/traffic.ts` (`MOVERS`), and drawn by `src/surat/world/Vehicles.tsx`. The street imports the models through `src/surat/SuratVehicles.tsx`.

Every vehicle stands on y = 0, with its middle at the origin, its nose towards +Z and its left side towards +X. Within 9 m of the camera the street draws the close-up version (`detail="hero"`), further away the far version (`detail="far"`).

## Published sizes

Used for class proportions only. Figures were read from search excerpts of these pages, not from a downloaded data sheet. "Maker" is the manufacturer's own page or brochure, "press" is a specification site.

| Vehicle | Length × width × height, wheelbase (mm) | Source | Page |
|---|---|---|---|
| Auto-rickshaw | 2635 × 1300 × 1700, 2000 | [91trucks, compact three-wheeler](https://www.91trucks.com/auto-rickshaws/bajaj/compact-re?amp=1) (another listing gives length 2658) | press |
| Commuter scooter | 1833 × 697 × 1156, 1260 | [Autocar India, 110 cc scooter](https://autocarindia.com/compare-bikes-amp/honda-bikes-activa-6g-deluxe) | press |
| Commuter motorcycle | 2000 × 720 × 1052, 1236 | [Family brochure 2.0 (PDF)](https://www.heromotocorp.com/content/dam/hero-aem-website/in/documents/product-brochures/SplendorPlus_Family_Brochure_2.0.pdf) | maker |
| Compact sedan | 3995 × 1735 × 1515, 2450 | [Maker's variant page](https://marutisuzuki.com/dzire/dzire-vxi) | maker |
| Ambulance | 4935 × 1975 × 2550, 3050 | [Commercial Vehicle magazine, January 2019](https://www.pressreader.com/india/commercial-vehicle/20190119/282286731523771) | press |

The build prompt (`prompts/02_vehicles.txt`) gave 4950 × 1975 × 2480 for the ambulance. The studio check prints the difference from the prompt's figures; the script and the table below use the published ones.

## Measured sizes

Close-up version, in metres, measured on 29 December 2026. The limit is ±3 %. The script prints the values of today.

| Vehicle | Length | Width | Height | Wheelbase | Lowest point |
|---|---|---|---|---|---|
| Auto-rickshaw | 2.654 (+0.7 %) | 1.305 (+0.4 %) | 1.698 (−0.1 %) | 2.000 | 0.4 mm |
| Commuter scooter | 1.809 (−1.3 %) | 0.697 (0.0 %) | 1.155 (−0.1 %) | 1.260 | 0.4 mm |
| Commuter motorcycle | 1.974 (−1.3 %) | 0.718 (−0.3 %) | 1.023 (−2.7 %) | 1.236 | 0.4 mm |
| Compact sedan | 4.033 (+1.0 %) | 1.734 (−0.1 %) | 1.515 (0.0 %) | 2.450 | 0.0 mm |
| Ambulance | 5.014 (+1.6 %) | 1.979 (+0.2 %) | 2.519 (−1.2 %) | 3.050 | 0.0 mm |

Two-wheelers are measured upright; on the side stand the lean changes width and height a little. Not counted in the size: mirrors of the motorcycle, sedan and ambulance, and the ambulance's front guard, ramp and open doors.

## Weight

| Vehicle | Close-up triangles | Budget | Close-up draw calls | Budget | Far triangles | Goal | Far draw calls |
|---|---|---|---|---|---|---|---|
| Auto-rickshaw | 37,601 | 38,000 | 22 | 28 | 11,025 | 6,500 | 8 |
| Commuter scooter | 24,942 | 27,000 | 18 | 22 | 6,076 | 4,800 | 8 |
| Commuter motorcycle | 31,757 | 35,000 | 18 | 26 | 8,197 | 5,600 | 8 |
| Compact sedan | 45,574 | 55,000 | 29 | 32 | about 13,400 | 8,200 | 10 |
| Ambulance | 50,797 | 52,000 | 28 | 34 | 12,525 | 7,800 | 12 |

- All close-up models are inside their budgets. With its rear doors open the ambulance needs 35 draw calls, one more than allowed.
- **Not done:** the far versions are heavier than their goals. Each still has at least 70 % fewer triangles than its close-up version, which is the limit the script checks.
- A far vehicle with a lamp switched on needs one to three draw calls more, because its lamps then stay real lamps.
- `lighten()` in `shared/Assembly.tsx` removes triangles where a surface is flat or gently curved.

## What the script checks

It ends with exit code 1 when one of these is wrong:

- Length, width and height, within 3 % of the published figures.
- Broken vertices and sliver triangles.
- Number of wheels; every single wheel on the road within 1.5 mm; the tread moves back exactly as far as the vehicle drives forward, so direction and radius are right.
- Wheel radius and axle places in the street's `VEHICLE_SIZE` table against the models.
- No fixed part inside a tyre at five steering angles.
- Triangle and draw-call budgets of the close-up versions, and the 70 % drop of the far versions.
- Headlights switched on: a head lamp and a tail lamp glow, near and far.
- Side stands, centre stand and stretcher ramp touch the ground.
- Clearing the shared caches leaves nothing behind.

It does not check colours, signs or how a vehicle looks. For that, look at the compositions above.

## Settings

Shared settings are in `types.ts` (`BaseVehicleProps`): paint, plate, dust, wetness, lamps, wheel angle or distance, steering, lean and wipers. These work but no scene uses them yet: blinkers and hazard lights, brake and reverse lights, wipers, `suspensionBounce`, `curtainState`, `showFareMeter`, `wheelStyle`, `showSareeGuard`, `antennaStyle`, and the ambulance's rear doors, ramp, `showBullBar` and `showSideSteps`.

The ambulance's lettering comes in Hindi and Gujarati: `signage={{ locale: 'hi', indicScript: 'devanagari' | 'gujarati' }}`, Devanagari when `indicScript` is left out. `shared/localizedSignage.ts` refuses phone numbers, e-mail addresses, years and real emergency numbers. The cross on the ambulance is blue on purpose: a red one is a protected emblem.

## Known gaps

- The ready-made moving vehicles (saloon and coach) have no lamps, so they drive without lights in the rain.
- Not measured: time per frame for one vehicle alone, and the size of a GLB file on Drive. The Blender versions have not been rendered on the Colab GPU.

## Different from the build prompt on purpose

- **Tyre contact when leaning.** The prompt's formula for the drop at the contact point has the opposite sign and would push the tyre into the road. Here the tyre rests on y = 0.
- **Direction of lean.** In three.js a positive z rotation leans towards −X, not +X as the prompt says. `lean` keeps the prompt's meaning (positive = towards +X) and the rotation is negated.
- **Accessories.** Motorcycle mirrors, the ambulance guard, the ramp and open doors are tagged `isAccessory` and left out of the measurements.
- **Dirt, water and lamps** are in `shared/materials.ts` and `shared/Assembly.tsx`, not in separate files, because they share one shader.
