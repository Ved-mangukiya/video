# Character Bible

Who is in the film, how they are built, how they move and how to check them.

| Track | Where | Use |
| --- | --- | --- |
| **A. Three.js people** | `src/humans/`, `src/characters/` | Previews and the Remotion film. They are **not** photoreal |
| **B. Blender hero people** | `blender_pipeline/colab_mpfb2_hero.py`, `notebooks/colab_cycles_hero_human.ipynb` | Close-ups in Cycles. Written, never run on a GPU |

The people are invented. No photo or likeness of a real person goes into this project.

## Arjun, birth to 76

One face from 1 to 76; only the age shapes change. The clothes are in `src/humans/wardrobe.ts`, the roles in `ARJUN` (`src/characters/archetypes.ts`).

| Stage | Age | Role in code | Clothes | In the film |
| --- | --- | --- | --- | --- |
| 1 | Birth | none | none | He is not seen. The hospital shows his father and a nurse, no birth scene |
| 2 | Newborn | `Newborn` | Cream wool wrap, only the face shows | Asleep and breathing in the cradle |
| 3 | 4 | `early-childhood` | Terracotta striped T-shirt, shorts, sandals | Walks in the courtyard |
| 4 | 10 | `school-years` | White shirt, maroon tie, navy trousers | Writes at his desk. The backpack is off while he sits |
| 5 | 16 | `adolescence` | Blue-grey sweatshirt, jeans, headphones | Writes at his desk |
| 6 | 26 | `young-adulthood` | Striped shirt, charcoal trousers, leather shoes | Writes at his desk |
| 7 | 41 | `family-life` | Olive kurta, spectacles, moustache | Sits at the family table |
| 8 | 76 | `old-age` | White kurta, brown waistcoat, checked muffler, spectacles, cane | `cane-walk` |

`ARJUN.infancy` (age 1, crawls) is only in the test pictures.

## Other people

| Person | Clothes | Where |
| --- | --- | --- |
| Father | Green check shirt, dark trousers | Hospital: `bench-wait`, hands clasped |
| Nurse | Teal scrubs, badge, trainers | Hospital: `clipboard-walk`; in longer shots she stops and reads (`clipboard`) |
| Mother | Coral saree, maroon blouse | Stages 2 and 3, standing |
| Teacher, two classmates | Saree; school uniforms | Stage 4 |
| Wife, daughter | Kurta and dupatta; yellow kurta | Stage 7, sitting |
| Street people (11) and two riders | Named one by one | `SuratStreetScene.tsx`, `StreetLife.tsx`, `Vehicles.tsx` in `src/surat/` |
| Clerk | Shirt, spectacles, sandals | `src/paperWorld/OfficeSet.tsx` |
| Doctor, Youth, Senior, `npcOf(name, number)` | See `archetypes.ts` | Test pictures only, in no film scene |

The wife uses the mother's body and one classmate uses Arjun's, so they share a face. A new face needs a new line in `CAST` in `build_humans.py`.

## Which file does what

| Part | File |
| --- | --- |
| The component every scene uses | `src/humans/Human.tsx`; `src/characters/HumanFigure.tsx` is the same with a role from `archetypes.ts` |
| Body, skin, hair, garments, poses | `src/humans/` |
| Builds and moves a whole person | `src/characters/bodyBuilder.ts` |
| Layers of clothing, moving cloth | `src/characters/clothingShells.ts`, `src/humans/clothSim.ts` |
| Walking, hands, limbs | `gait.ts`, `grasp.ts`, `ikSolver.ts` in `src/characters/` |
| Spectacles, bags, watch, cane, glass, pen, stamp, clipboard | `src/characters/accessories.ts` |

Both folders are needed. Only `src/characters/poses.ts` is imported by nothing; it passes on names from `src/humans/pose.ts`.

## How a person is made

1. **Body.** MakeHuman base mesh (CC0), 16 bodies in `src/humans/humanData.json`.
2. **Clothes.** Men's collared shirts, the jacket, leather shoes and trainers are ready-made MakeHuman garments (CC0) in `src/humans/readyClothes.json`. Trousers, kurtas, scrubs, sarees, shawls, sandals and straps are cut from the body. Sarees, long kurtas and shawls hang as moving cloth.
3. **Skin.** Fine detail from six MakeHuman skin pictures (CC0) over a tone of its own for each person.
4. **Layers.** Skin under clothes is not drawn. Every layer is pushed clear of the one below it.
5. **Hair.** A scalp shell and broad locks; the material draws the single hairs.

An outfit may be written inside a scene. A person is built again only when something in the outfit changes; building takes about a second.

### Files on a fresh clone

The two JSON files are in Git. The skin pictures are not; without them the skin is drawn plain and **no error is shown**. Get and check them with:

```bash
python3 -I scripts/textures/fetch_cc0.py
python3 -I scripts/textures/fetch_cc0.py --check
```

Sources and licences: [ASSET_MANIFEST.md](ASSET_MANIFEST.md) and `config/imported_models.json`. Rebuilding bodies or clothes needs the MakeHuman data; the commands are at the top of `scripts/humans/build_humans.py` and `build_clothes.py`.

## Triangle limits

| Level | Limit | Without `detail`, by distance |
| --- | --- | --- |
| 0 | 15,000 | Under 5 m |
| 1 | 6,000 | 5 to 14 m |
| 2 | 2,500 | Beyond 14 m |

## Movement

- **Walking:** a planted foot stays on its mark. The step length follows speed and height. The scene must move the person at the same `speed` it passes in.
- **When a foot lands:** left heel at `T * (n - phase / 2π)`, right heel half a stride later, with `T = stridePeriod(person, speed / scale, action)` from `src/characters/gait.ts`. The footstep sounds use the same rule.
- **Sitting:** the hips rest on the seat height that is passed in.
- **Hands:** fingers close until they touch what they hold and stop there.
- **Waiting father:** quick, shallow breathing, more blinking. He looks up when the tube flickers, the trolley brake clicks and the ward door creaks.
- **Neighbours:** give each person a different `phase`, or they move in step.
- **No speech:** mouths stay closed. There is no voice-over yet.

Everything is worked out from the frame, so all render workers draw the same picture.

## Checks

```bash
node scripts/audit_characters.mjs 1/2
node scripts/audit_characters.mjs 2/2
npx remotion render src/index.ts CharacterQA-Landscape renders/qa_people --sequence --gl=swangle --concurrency=1
```

The audit has 26 cases with 14 moments each, plus the height and proportions of seven people. It fails when a planted foot slides more than 5 mm, or when a hand or a layer of cloth goes more than 2 mm into something. It does not cover people as the scenes place them: the riders, the street people, the classmates and the family table are not in it.

`CharacterQA` shows the cast from five sides, faces, hands, clothes, feet, poses and a walking strip. Add `--props='{"only":"feet_shoes,hand_pen"}'` for single views.

## Not done

- Skin that lets light through, and real hair: only in Blender on a Colab GPU.
- In the Blender cloth 0.12 to 0.77 % of the skin points show through (goal 0.1 %), and the saree sinks between the legs seen from behind.
- The moustache is thin.
- At the family table (stage 7) the hands of all three people sink 14 to 19 mm into the kurta on their lap. Resting the hands higher did not cure it; the cause is not found.
- The chai seller's left wrist stops about 7 cm short of the place the scene gives it (`SuratStreetScene.tsx`).
- Lip-sync waits for approved voices.
