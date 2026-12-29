# Character Bible

Who is in the film, how they are built, how they move and how to check them.

There are two versions of every person:

| Track | Where | Use |
| --- | --- | --- |
| **A. Three.js people** | `src/humans/`, `src/characters/` | Previews and the Remotion film. They look like real people, but they are **not** photoreal |
| **B. Blender hero people** | `blender_pipeline/colab_mpfb2_hero.py`, `notebooks/colab_cycles_hero_human.ipynb` | Close-ups in Cycles. Needs a Colab GPU; not rendered yet |

## Arjun, birth to 76

One face, eight ages. The same bone structure and skin tone run through all of them.

| Stage | Age | Role in code | Clothes and props |
| --- | --- | --- | --- |
| 1 | Newborn | `Newborn` | Off-white cotton wrap, breathing |
| 2 | 1 | `ARJUN.infancy` | Cream top, blue-grey trousers, crawls |
| 3 | 4 | `early-childhood` | Terracotta stripe shirt, shorts, sandals |
| 4 | 10 | `school-years` | White shirt, maroon tie, navy trousers, backpack |
| 5 | 16 | `adolescence` | Blue sweatshirt, jeans, headphones |
| 6 | 26 | `young-adulthood` | Striped office shirt, charcoal trousers, leather shoes |
| 7 | 41 | `family-life` | Olive kurta, spectacles |
| 8 | 76 | `old-age` | White kurta, brown waistcoat, checked muffler, spectacles, cane |

## Other people

| Role | Clothes | Main action |
| --- | --- | --- |
| Mother | Coral saree, maroon blouse | Resting, walking, sitting |
| Father | Green check shirt, dark trousers | `anxious-pace`, `bench-wait` with clasped fingers |
| Nurse | Teal scrubs, badge, trainers | `clipboard-walk` |
| Doctor | White coat over shirt and tie, stethoscope | `calm-walk`, `conversation` |
| Youth | Green T-shirt, jeans, backpack | Walking |
| Senior | Cream kurta, checked muffler | `chai-sip` |
| Passers-by | `npcOf(name, number)` | The same name always gives the same person. Neighbours never share height, shirt and hair |

## How a person is made

1. **Body.** MakeHuman base mesh (CC0), one connected skin. Built by `scripts/humans/build_humans.py`.
2. **Clothes.** Shirt, jacket, leather shoes and trainers are ready-made MakeHuman garments (CC0), fitted to each body by `src/humans/readyClothes.ts`. Trousers, kurtas, sarees, shawls and straps are cut from the body and hang as moving cloth.
3. **Skin.** Photographed MakeHuman skins (CC0), tinted to Fitzpatrick III to VI.
4. **Layers.** Skin under clothes is not drawn. Every layer is pushed clear of the one below it.
5. **Hair.** Cards with strands; never one solid cap up close.

To rebuild the clothes file:
`python3 -I scripts/humans/build_clothes.py <makehuman>/data <system assets>/clothes src/humans/readyClothes.json`

## Triangle limits

| Level | Limit | Used |
| --- | --- | --- |
| 0 | 15,000 | Close to the camera |
| 1 | 6,000 | Across a room or street |
| 2 | 2,500 | Far away |

Before Prompt 4 one person took 100,000 to 280,000.

## Movement

- **Walking:** a planted foot stays where it is on the ground. Heel, flat, toe; the step length follows the speed.
- **Sitting:** the hips rest on the seat height that is passed in, feet flat.
- **Hands:** fingers close until they touch what they hold and stop there. Hanging hands turn their palm to the thigh.
- **Tense father:** faster, shallower breathing, more blinking, looks up when the tube flickers, the trolley brake clicks or the ward door creaks. Damp forehead, drawn brows.
- **No speech:** mouths stay closed until the voices are approved.

Everything is worked out from the frame number, so all render workers draw the same picture.

## Checks

```bash
node scripts/audit_characters.mjs 1/2
node scripts/audit_characters.mjs 2/2
npx remotion render src/index.ts CharacterQA-Landscape renders/qa_people --sequence --gl=swangle --concurrency=1
```

The audit covers 26 cases, 14 moments each, and the height and head-to-body proportion of the main people. A planted foot may slide 5 mm at most; the exact limits are at the end of the script.
`CharacterQA` shows the whole cast from five sides, faces, hands, clothes, feet, poses and a walking strip. Pass `--props='{"only":"feet_shoes,hand_pen"}'` for single views.

## Not done, and why

- **Skin that lets light through, and real hair:** only in Blender on a Colab GPU.
- **Ready-made people from the web:** the free ones found could not be posed, so they were not used.
- **Lip-sync:** waits for approved voices.
