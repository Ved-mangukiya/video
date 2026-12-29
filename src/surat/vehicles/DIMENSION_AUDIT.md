# Vehicle dimension audit

Checked on 29 December 2026. Published figures are used for class proportions only; the models carry no maker's name, badge or trim name. "Page" says how the figure was seen: *maker* is the manufacturer's own page or brochure, *press* is a specification site. Figures were read from search excerpts of these pages, not from a downloaded data sheet.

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
| Auto-rickshaw | 2.654 (+0.7 %) | 1.305 (+0.4 %) | 1.698 (−0.1 %) | 2.000 (0 %) | 0.4 mm |
| Commuter scooter | 1.811 (−1.2 %) | 0.688 (−1.3 %) | 1.174 (+1.5 %) | 1.260 (0 %) | 0.4 mm |
| Commuter motorcycle | 1.972 (−1.4 %) | 0.704 (−2.3 %) | 1.038 (−1.4 %) | 1.236 (0 %) | 0.4 mm |
| Compact sedan | 4.033 (+1.0 %) | 1.734 (−0.1 %) | 1.515 (0.0 %) | 2.450 (0 %) | 0.0 mm |
| Ambulance | 5.014 (+1.6 %) | 1.979 (+0.2 %) | 2.519 (−1.2 %) | 3.050 (0 %) | 0.0 mm |

Two-wheelers are measured upright; on the side stand the lean changes width and height slightly. Motorcycle height is to the handlebar and instruments, without mirrors. Ambulance length is without the bolt-on front guard, open doors or ramp.

## Weight of the geometry

| Vehicle | Hero triangles | Budget | Hero draw calls | Budget | Far triangles | Far draw calls |
|---|---|---|---|---|---|---|
| Auto-rickshaw | 37,601 | 38,000 | 22 | 28 | 11,025 | 8 |
| Commuter scooter | 25,022 | 27,000 | 18 | 22 | 6,104 | 8 |
| Commuter motorcycle | 31,833 | 35,000 | 18 | 26 | 8,225 | 8 |
| Compact sedan | 45,574 | 55,000 | 29 | 32 | 13,348 | 10 |
| Ambulance | 50,797 | 52,000 | 28 (35 with the rear doors open) | 34 | 12,525 | 12 |

**All five hero models are inside their triangle budgets** since 29 December 2026. After a model is built, `lighten()` in `shared/Assembly.tsx` takes triangles away where a surface is flat or gently curved, and small boxes have one strip along each edge instead of two. Against the model before that step, 99 % of the points moved by less than 1.2 mm (ambulance 2.2 mm); the largest move is 1.7 mm (ambulance 4.3 mm, cabin linings behind glass 3 mm).

Draw calls are inside budget, except the ambulance with its rear doors open (35 against 34). **The far versions are still heavier than their targets** of 4,800 to 8,200 triangles, but each has at least 70 % fewer than its hero model.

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

### Fix rounds

| ID | Sev | View(s) | Defect | Root cause | Exact fix | Verified |
|---|---|---|---|---|---|---|
| V1 | P1 | Rear 3/4 | Tip of the ambulance ramp 5.27 mm into the ground | The thickness of the ramp edge was not counted | Edge height 5.3 mm added to the hinge sum: now 0.01 mm | Measured |
| V2 | P1 | Far, side | Tyres of the far versions floated 3.2 to 5.3 mm | Tyre with too few sides rests on a flat, not a corner | 80 sides: at most 0.3 mm | Measured |
| V3 | P2 | Far | Sedan's far version only 68.5 % lighter | Small parts drawn in both versions | Small parts only close up: 70.9 % | Measured |
| V4 | P2 | Front 3/4 | Motorcycle and ambulance steered further than the wheel wells allow | No limit on the steering angle | Limits 0.56 and 0.48 rad; the check now tries the limits | Measured |
| V5 | P2 | Rear | Only one rear door carried the second word; no amber light on the ground | Missing | Both doors; amber patch beside the lamps | Built |
| V6 | P2 | All | Hero models 10 to 58 % over their triangle budgets | Flat places cut as finely as round ones | `lighten()` and simpler small boxes: 25,000 to 51,000 triangles | Measured |

### Speed and size

| Vehicle | Hero triangles | Far triangles | Drop | Calls hero/far | Largest size difference |
|---|---|---|---|---|---|
| Auto-rickshaw | 37,601 | 11,025 | 70.7 % | 22/8 | 0.7 % |
| Commuter scooter | 25,022 | 6,104 | 75.6 % | 18/8 | 1.6 % |
| Commuter motorcycle | 31,833 | 8,225 | 74.2 % | 18/8 | 2.6 % |
| Compact sedan | 45,574 | 13,348 | 70.7 % | 29/10 | 1.0 % |
| Ambulance | 50,797 | 12,525 | 75.3 % | 28/12 | 1.6 % |

Not measured: time per frame for one vehicle alone, Cycles time on Colab, and the size of a GLB file on Drive. The Blender versions have not been rendered on the Colab GPU.

## Where the models differ from the build prompt on purpose

- **Tyre contact when leaning.** The prompt's formula for the drop at the contact point has the opposite sign and would push the tyre into the road. The sign is reversed so that the tyre rests on y = 0.
- **Direction of lean.** The prompt says a positive z rotation leans towards +X; in three.js it leans towards −X. `lean` keeps the prompt's meaning (positive = towards +X) and the rotation is negated.
- **Accessories.** Motorcycle mirrors, the ambulance guard, the ramp and open doors are tagged `isAccessory` and left out of the measurements.
- **Weathering and lamps.** They live in `shared/materials.ts` and `shared/Assembly.tsx` rather than in separate `weathering.ts` and `lightingOptics.ts` files, because dirt, water and lamps share one shader.
