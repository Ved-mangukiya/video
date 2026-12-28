# Vehicle dimension audit

Checked on 28 December 2026. Published figures are used for class proportions only; the models carry no maker's name, badge or trim name. "Page" says how the figure was seen: *maker* is the manufacturer's own page or brochure, *press* is a specification site. Figures were read from search excerpts of these pages, not from a downloaded data sheet.

| Vehicle | Published L × W × H, wheelbase (mm) | Source | Page |
|---|---|---|---|
| Auto-rickshaw | 2635 × 1300 × 1700, 2000 | [91trucks, compact three-wheeler](https://www.91trucks.com/auto-rickshaws/bajaj/compact-re?amp=1) (another listing gives length 2658) | press |
| Commuter scooter | 1833 × 697 × 1156, 1260 | [Autocar India, 110 cc scooter](https://autocarindia.com/compare-bikes-amp/honda-bikes-activa-6g-deluxe) | press |
| Commuter motorcycle | 2000 × 720 × 1052, 1236 | [Family brochure 2.0 (PDF)](https://www.heromotocorp.com/content/dam/hero-aem-website/in/documents/product-brochures/SplendorPlus_Family_Brochure_2.0.pdf) | maker |
| Compact sedan | 3995 × 1735 × 1515, 2450 | [Maker's variant page](https://marutisuzuki.com/dzire/dzire-vxi) | maker |
| Ambulance | 4935 × 1975 × 2550, 3050 | [Commercial Vehicle magazine, January 2019](https://www.pressreader.com/india/commercial-vehicle/20190119/282286731523771) | press |

The build prompt gave 4950 × 1975 × 2480 for the ambulance. The studio check prints the difference from the prompt's figures; the table below uses the published ones.

## Measured models

Hero version, measured from the finished geometry with `node scripts/check_vehicles.mjs` (a few seconds, no browser). Percentages are against the published figures above; limit ±3 %. Sedan and ambulance widths leave out the mirrors, as published widths do.

| Vehicle | Length (m) | Width (m) | Height (m) | Wheelbase (m) | Lowest point |
|---|---|---|---|---|---|
| Auto-rickshaw | 2.654 (+0.7 %) | 1.305 (+0.4 %) | 1.698 (−0.1 %) | 2.000 (0 %) | 0.0 mm |
| Commuter scooter | 1.811 (−1.2 %) | 0.688 (−1.3 %) | 1.174 (+1.5 %) | 1.260 (0 %) | 0.0 mm |
| Commuter motorcycle | 1.972 (−1.4 %) | 0.704 (−2.3 %) | 1.038 (−1.4 %) | 1.236 (0 %) | 0.0 mm |
| Compact sedan | 4.033 (+1.0 %) | 1.734 (−0.1 %) | 1.515 (0.0 %) | 2.450 (0 %) | 0.0 mm |
| Ambulance | 5.014 (+1.6 %) | 1.979 (+0.2 %) | 2.519 (−1.2 %) | 3.050 (0 %) | 0.0 mm |

Two-wheelers are measured upright; on the side stand the lean changes width and height slightly. Motorcycle height is to the handlebar and instruments, without mirrors. Ambulance length is without the bolt-on front guard, open doors or ramp.

## Weight of the geometry

| Vehicle | Hero triangles | Budget | Hero draw calls | Budget | Far triangles | Far draw calls |
|---|---|---|---|---|---|---|
| Auto-rickshaw | 55,335 | 38,000 | 22 | 28 | 13,659 | 8 |
| Commuter scooter | 32,881 | 27,000 | 18 | – | 7,373 | 8 |
| Commuter motorcycle | 38,462 | 35,000 | 18 | – | 9,484 | 8 |
| Compact sedan | 63,776 | 55,000 | 29 | 32 | 20,114 | 10 |
| Ambulance | 81,827 | 52,000 | 28 (35 with the rear doors open) | 34 | 15,978 | 12 |

**Every hero model is over its triangle budget, by 10 % to 57 %.** Draw calls are inside budget, except the ambulance with its rear doors open (35 against 34). Offline rendering is limited by draw calls and shading far more than by triangles, so the extra roundness was kept. The far versions are also heavier than the 6,500 target.

No model has a non-finite vertex or a sliver triangle in the final count.

## Faults found by measuring, now fixed

The check poses every vehicle at five steering angles and looks for fixed parts inside a tyre. It found these, most of them invisible with the wheels straight:

| Vehicle | Part | Depth | Fix |
|---|---|---|---|
| Ambulance | Cab floor, dashboard base, side bench, front wheel well | up to 84 mm | Floor narrowed at the wells, base and bench raised over them, front well deepened |
| Compact sedan | Front floor, under-tray, subframe, front wheel well | up to 50 mm | Shortened, narrowed, well deepened |
| Commuter scooter | Centre spine, mudguard skirts, fork legs | up to 33 mm | Thinner spine, shallower skirts, wider fork |
| Commuter motorcycle | Exhaust bend, air box | up to 28 mm | Bend moved back, box shortened |
| Auto-rickshaw | Front mudguard skirt | 5 mm | Shallower skirt |

After the fixes no part touches a tyre in either detail level, and clearing the shared caches leaves none of the 86 entries behind.

## Where the models differ from the build prompt on purpose

- **Tyre contact when leaning.** The prompt's formula for the drop at the contact point has the opposite sign and would push the tyre into the road. The sign is reversed so that the tyre rests on y = 0.
- **Direction of lean.** The prompt says a positive z rotation leans towards +X; in three.js it leans towards −X. `lean` keeps the prompt's meaning (positive = towards +X) and the rotation is negated.
- **Accessories.** Motorcycle mirrors, the ambulance guard, the ramp and open doors are tagged `isAccessory` and left out of the measurements.
- **Weathering and lamps.** They live in `shared/materials.ts` and `shared/Assembly.tsx` rather than in separate `weathering.ts` and `lightingOptics.ts` files, because dirt, water and lamps share one shader.
