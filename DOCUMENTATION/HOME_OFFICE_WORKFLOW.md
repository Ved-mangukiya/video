# Home, Office and Colab: the Brief and the House Rules

Read this first, with [`CLAUDE.md`](../CLAUDE.md) and [`PROMPTS.txt`](../PROMPTS.txt), so that home (Antigravity), the office (Claude Opus, `ved-invica`) and Google Colab work towards the same film. What is left to do: [NEXT_STEPS.md](NEXT_STEPS.md).

## 1. The project

- **Client:** M & K Advisor, Surat, Gujarat. A bundle of four 3D films of about 4 minutes each.
- **Order of delivery:**
  1. **Hindi, upright (9:16)**: built and delivered **first**, for the client's approval.
  2. **Gujarati, upright (9:16)**: from the approved Hindi script.
  3. **Hindi, wide (16:9)**: cameras, framing and texts adapted from the approved upright film.
  4. **Gujarati, wide (16:9)**.
- **Languages:** Hindi and Gujarati only, since 29 December 2026. English stays in the code, unused.
- **The number of stages is not fixed.** The proposal showed five examples (childhood, youth, marriage, protection, golden years). The final stages and the list of forms and services are not confirmed, so scenes stay modular and are set in the config file.
- **Timeless:** no year in the picture, no memes or passing trends, no flat template look.

### Current phase: world, people, hospital, sound effects and pipeline

**Do now:** the Surat surroundings, true-to-size Indian vehicles with the hospital ambulance, realistic people, the tense hospital opening, tense spatial sound (effects and ambience, 7.1), light, surfaces and water, signs in both languages, and the way from Colab to Google Drive.

**Not yet:**

- **No spoken voice-over**, not written, generated or recorded, until the client confirms the final script and the names of the forms.
- **No client script, form name, phone number, email, address or logo in the scene code.** All of it stays exchangeable through a config file: [CLIENT_CONFIG_GUIDE.md](CLIENT_CONFIG_GUIDE.md).

## 2. Who does what, and where files live

| Place | Machine | Work |
| --- | --- | --- |
| Home | PC with Antigravity | Planning, prompts, looking at changes and Colab pictures, later the script and voices |
| Office | 32 GB RAM, GeForce GT 710 (**no Cycles on this card**), Claude Opus as `ved-invica` | Code, Blender scripts, notebook, small test pictures on the CPU with `--gl=swangle` |
| Google Colab | T4, L4, A100 or 96 GB G4 GPU, about 200 free credits | The realistic pictures in Blender 4.5.18 LTS Cycles, EXR frames, MP4 masters. Drafts first, full renders only after approval |
| GitHub Actions | 20 to 50 CPU jobs; a free plan runs 20 at the same time | Type checks and placeholder test renders, never client films |

The Colab part is written, but nothing of the current version has run on a GPU yet. How to run it: [`colab/README.md`](../colab/README.md). How code becomes a film file, all three ways: [GITHUB_WORKFLOW.md](GITHUB_WORKFLOW.md).

### GitHub: code only

`https://github.com/Ved-mangukiya/video` is **public**: anyone can read it, and `ved-invica` pushes directly to `main`.

- It holds code, Blender scripts, notebooks, schemas, small lists, docs and prompts.
- **Never commit** rendered `.mp4` films (about 500 to 600 MB each), EXR or PNG frame sequences, large texture packs, secrets, API keys, `.env*`, client phone numbers, personal emails or client contracts.
- Client files stay in `config/client/` and `public/client/`, which Git ignores.

### Google Drive: everything heavy

- **Rendered films** (`Mk advisor video rendered`): `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (folder ID `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
- **Working folder `MK_Advisor_3D`:** `https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` (folder ID `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd`), with `assets/`, `audio_masters/`, `cc0_cache/`, `client_private/`, `qa/`, `reference/` and `renders/`
- It holds MP4 masters, EXR and PNG frames, large `.blend` and `.glb` files, sound masters, reference videos and downloaded surfaces and skies.
- Never put Google tokens or service-account files into GitHub. Share Drive only with your own named accounts, above all `client_private/`: these links are public, so no folder may be open to "Anyone with the link".

### Free assets

- **No limit on downloads of verified CC0 assets** (surfaces, skies, models) and OFL fonts. They are fetched by scripts or kept on Drive, not in Git, so that cloning stays quick.
- Every asset's source, ID, resolution and licence is recorded in [ASSET_MANIFEST.md](ASSET_MANIFEST.md).
- Use ready-made models before building by hand.

## 3. Art direction

**Look: *Oppenheimer* and *Fighter*.** Details in [LIGHTING_GUIDE.md](LIGHTING_GUIDE.md) and [CINEMATOGRAPHY_GUIDE.md](CINEMATOGRAPHY_GUIDE.md).

- **Light:** physically correct late-afternoon sun, haze in the distance, soft bounced light, readable shadows, AgX or ACES film grading.
- **Surfaces:** real material values (`physicallybased.info`), fine roughness and relief, clear coat on car paint, wet asphalt and puddles that reflect, soft skin with light passing through it, eyes with IOR 1.376.
- **Camera:** real focal lengths (35, 40, 50, 65 mm), eased moves, 180° shutter blur, little depth-of-field blur and never to hide a weak model, a light handheld feel, and an opening that speaks to the viewer.

**Signs are mandatory in the film's language.** Shops, roads, banners and hospital boards follow `locale`. All four films use `hi`: Hindi and/or Gujarati boards. `en` stays in the code, unused. Fonts are the OFL fonts in `public/fonts/`, with every matra and conjunct checked. No client name or phone number in the code.

**Hospital opening (`Stage01Hospital`), top priority.** A realistic Surat hospital at night: portico, glazed entrance, bay with the GJ-05 ambulance, reception, benches, charts, IV stand, trolley, monitor glow, reflecting floor, a failing ceiling tube, closed double doors, and a nurse, a doctor and an anxious family.

- **Taste rule:** quiet suspense in a corridor. **No graphic childbirth and no delivery room.**
- **Sound: effects and ambience only, no voices.** Low pulse, distant monitor, tube hum, footsteps with room echo, trolley wheels, door hinge, ambulance idling, faint siren, wind on glass, cloth, a rising swell and a held silence. See [AUDIO_GUIDE.md](AUDIO_GUIDE.md).

**Street** ([ENVIRONMENT_BIBLE.md](ENVIRONMENT_BIBLE.md)):

- Five true-to-size vehicles in the class of the Bajaj RE auto-rickshaw, Activa, Splendor, Dzire and a GJ-05 ambulance. **No maker's logos or names, only invented number plates.**
- One road with a dry and a wet version, cross street and side lanes, town on all sides, tea stall with steam, hanging wires, fenced transformer, worn kerbs, trees, puddles, traffic on the left.

**People** ([CHARACTER_BIBLE.md](CHARACTER_BIBLE.md)): realistic close-ups are made only in Blender with MPFB2 on Colab. Three.js shows stylised people as a preview; it is never called photoreal. Feet do not slide.

## 4. Tools

Which outside tools may be used, with their licences, is decided in [TOOL_COMPATIBILITY_MATRIX.md](TOOL_COMPATIBILITY_MATRIX.md). It covers MPFB2, Humanoit, MakeHuman, Bob, physicallybased.info, ambientCG, Blender MCP, avatar-studio and three.ws.

## 5. Rules for every change

- **Loop:** change, check types or compile, render test pictures, **open and look at every picture**, list the faults, fix, render again, commit the code. Films go to Drive.
- **Free tools only:** Remotion's free licence (a person alone or a team of up to 3), open-source Python, Blender and Three.js, OFL fonts, CC0 assets, free Colab credits.
- **Same picture every time:** all movement comes from `useCurrentFrame()` and `fps`, never from `Date.now()`, `Math.random()` or `useFrame(delta)`.
- **No false claims:** write "unverified" for anything that was not run. Open every exported `.glb`, `.fbx` or `.mp4` before calling it done.
- **Do not hide faults** with camera angle, fog, crop or darkness.
- **Privacy:** no secrets, tokens, emails, phone numbers, photos of real people or unapproved client text in GitHub.
