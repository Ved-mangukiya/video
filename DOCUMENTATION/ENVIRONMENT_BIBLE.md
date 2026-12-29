# Environment Bible: the Surat street

1 unit is 1 metre. `+X` is east, `+Y` up, `-Z` north, the way the film camera looks. All measurements are in [`worldLayout.ts`](../src/surat/world/worldLayout.ts); the scene, the traffic and the check read them from there.

## Measurements
- Road 9.4 m wide, 65 mm higher in the middle. Cross street at `z = -32`.
- Footpaths 3.85 m wide, kerb top at 0.165 m, falling 1.5 % to the kerb.
- Building line at `x = ±8.6`. Fronts away from the camera stand up to 0.9 m behind it. Floors are 3.05 to 3.5 m high.

## Buildings
- **West, near the camera:** Sheth House (cream, carved teak, Mangalore tiles), the tea and cloth arcade (ochre), a five-storey sage block.
- **East:** a concrete block with sweets, chemist and hardware; a sandstone house with cloth, footwear and tailor.
- Other blocks, side lanes, a transformer yard and a skyline close the view on every side.
- Stages 2, 5, 6, 7 and 8 use the same `HomeRoom` from [`Interior.tsx`](../src/world/Interior.tsx) in other colours. The hospital has its own files in `src/lifeInMotion/stages/hospital/`. Its ward doors stay closed: no delivery room is ever shown.

## Signs
Words are in [`localizedSignage.ts`](../src/surat/world/localizedSignage.ts). Boards show Hindi with Gujarati below, the same in the Hindi and the Gujarati film. A config can replace them. All names are invented: no phone numbers, no years, no Red Cross mark.

## Weather
Three skies: `afternoon`, `golden-hour`, `overcast-rain`. Rain, wind, trees, pigeons and puddles depend only on the time of the frame.

## Check
`node scripts/audit_street.mjs` fails when things touch, wheels or feet leave the ground, a sign lacks a language, or neighbouring houses look alike. It does not check wires.

## Not done
The street is too heavy (about 719,000 triangles and 359 draw calls, allowed 450,000 and 240). See [NEXT_STEPS.md](NEXT_STEPS.md).
