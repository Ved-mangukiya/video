# Character Bible — Protagonist "Arjun" & NPCs

## Design Identity
- **Style**: High-craft warm matte-ivory 3D stick-man sculptural silhouette (`#EAE4DA`, roughness `0.72`) with proper human anatomical joints (neck, shoulders, elbows, hips, knees, ankles), hands, shoes, and fitted earth-toned everyday Surati clothing.
- **Source**: `src/lifeInMotion/characterSystem.tsx` (`Protagonist3D`, Arjun at 8 ages) and `src/humans/Human.tsx` (everyone else; outfits in `src/humans/wardrobe.ts`).
- **Rule**: Keep the protagonist recognizable as the exact same person from Stage 01 through Stage 08. Never show flat 2D stick lines or identical cloned NPCs.

## Eight Age-Progression Specifications (`PROTAGONIST_AGE_SPECS`)
| Stage | Age Key | Height Scale | Head Scale | Stoop (rad) | Clothing / Signature Props |
| --- | --- | --- | --- | --- | --- |
| 01/02 | `newborn` | 0.34 | 1.45 | 0.00 | Serene swaddled off-white blanket bundle (breathing animation) |
| 02 | `infancy` | 0.44 | 1.38 | 0.15 | Cream tunic, muted blue-grey trousers |
| 03 | `early-childhood` | 0.62 | 1.24 | 0.00 | Terracotta cotton shirt, slate shorts |
| 04 | `school-years` | 0.82 | 1.10 | 0.00 | Crisp school shirt, maroon tie, navy shorts, backpack |
| 05 | `adolescence` | 0.96 | 1.02 | 0.03 | Muted steel shirt, dark trousers, over-ear headphones |
| 06 | `young-adulthood` | 1.02 | 0.98 | 0.00 | Tailored pale grey office shirt, charcoal trousers |
| 07 | `family-life` | 1.01 | 0.99 | 0.02 | Olive linen shirt, warm taupe trousers, spectacles |
| 08 | `old-age` | 0.94 | 1.00 | 0.22 | Silver hair cap, spectacles, warm shawl, wooden walking cane |

## Next-Level Polish Guide for Claude Opus
1. Replace capsule/cylinder limbs with lathe-turned organic anatomical limb profiles + smooth knee/elbow crease sleeves.
2. Add subtle vertex-based cloth folds on kurta hems, dupattas, and shawl edges.
3. Add dedicated `Nurse` (muted teal/white uniform + badge) and `Doctor` (white coat + stethoscope) variants for Stage 01.
4. Add distinct `Mother` / `Spouse` / `Child` character presets instead of reusing `young-adulthood` proportions.
