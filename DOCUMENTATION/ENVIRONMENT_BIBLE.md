# Environment Bible — Authentic Surat, Gujarat

## World Scale & Coordinate System
- `1 Three.js unit = 1.0 meter`, `+Y` up, `-Z` forward down the boulevard/corridor.
- Road width: `9.4m` (`x = -4.7..+4.7`), parabolic center crown `+0.065m`.
- Interlocking Smart City paver footpaths: about `3.9m` wide on both flanks, top surface `y = +0.16m`.
- Building line: `x = ±8.6m`, standard floor height `3.25m`.

## Architectural Continuity
- **West Boulevard Frontage**: Old Surat *Kshetrapal Sheri*/*Chakawala Sheri*-inspired **Sheth House** (cream stucco, carved teak balustrade, louvered shutters, Mangalore tiles, brick plinth) → **Tapi Chai House & Surat Looms Arcade** (ochre plaster, striped awning, warm inhabited interior, half-open rolling shutter, AC unit) → **G+4 Sage Mid-Rise** → varied sandstone/concrete midground blocks.
- **East Boulevard Frontage**: Modern exposed concrete boutique block with brick accent bay → sandstone residence → varied G+3..G+5 midground buildings.
- **Distant Skyline**: Multi-storey textured apartment blocks softening into warm late-afternoon haze (`#DDD0BA`) with open sky sightline down `-Z`.
- **Family Home Continuity**: Stages `02`, `05`, `07`, and `08` reuse `FamilyHomeRoomShell` (same window orientation, teak frame, ceiling fan, mosaic/terrazzo floor) showing gradual aging of walls, flooring, and furnishings over decades.
- **Hospital Continuity**: Stage `01` features *Tapi Memorial Hospital* (Surat portico, ambulance bay, glass entrance doors with a lit name board (one letter is dying) leading straight into glazed-tile corridor with closed ward doors; **zero delivery-room visuals**).

## Next-Level Polish Targets
- Done: Gujarati, Devanagari and Latin fonts are bundled in `public/fonts/`; signs come in English or Hindi with Gujarati.
- Done: chipped kerbs, leaves and litter, repair patches in the road, junction boxes and a transformer yard.
- Done: nobody stands next to a twin. `node scripts/audit_street.mjs` fails when two neighbouring buildings share height, wall or front.
