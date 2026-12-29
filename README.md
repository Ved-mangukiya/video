# A Life in Motion: four films for M & K Advisor, made in code

A life from birth to old age in Surat, Gujarat, as a 3D film of about four minutes. Every picture comes from code (Remotion 4, Three.js, Blender), every sound is timed from the same code, and the words, logo and chapters come from one settings file.

**This repository is public.** Never commit finished videos, client texts, logos, phone numbers, emails, passwords or keys. Client files belong in `config/client/` and `public/client/`, which Git ignores.

## The four films

Hindi and Gujarati only. An English option is still in the code and is not used.

| Order | Film | Composition | Language setting |
| --- | --- | --- | --- |
| 1 | Hindi, upright 9:16 | `Master-Portrait` | `hi` |
| 2 | Gujarati, upright 9:16 | `Master-Portrait` | `gu` |
| 3 | Hindi, wide 16:9 | `Master-Landscape` | `hi` |
| 4 | Gujarati, wide 16:9 | `Master-Landscape` | `gu` |

The signs inside the 3D scenes show Hindi with Gujarati in all four.

## State today (29 December 2026)

- **Works:** street, night hospital, stages 2 to 8, people, five vehicles, paper scenes, sound effects, and the whole film from one settings file. This is the Three.js preview. It is not photoreal.
- **Written, never run on a GPU:** the realistic version in Blender Cycles on Google Colab.
- **Not there yet:** the client's script, the final number of stages, voices, and the logo. No full film has been rendered, and nobody has listened to the sound.

What is left, in order: [NEXT_STEPS.md](DOCUMENTATION/NEXT_STEPS.md). What exists: [WORK_DONE.md](DOCUMENTATION/WORK_DONE.md). How ready each part is: [PRODUCTION_STATUS.md](DOCUMENTATION/PRODUCTION_STATUS.md).

## Start

You need Node 22 or newer, Python 3 and `ffmpeg`.

```bash
npm ci
npm run typecheck
python3 -I scripts/textures/fetch_cc0.py     # free surface photos and models, not in Git
bash scripts/audio/build_all.sh              # sound mixes, not in Git; takes a few minutes

# One picture
npx remotion still src/index.ts Stage01-Hospital-Landscape renders/hospital.png --frame=120 --scale=0.4 --gl=swangle --timeout=400000

# A short clip with sound: composition, frames, size, language, sound mix
bash scripts/render_local.sh SuratStreet3D-Landscape 60-104 0.4 hi street
```

One frame takes 25 to 60 seconds without a graphics card. Without the photos the surfaces are drawn by code; without the sound mixes the film is silent.

To make the film from a settings file, follow [CLIENT_CONFIG_GUIDE.md](DOCUMENTATION/CLIENT_CONFIG_GUIDE.md).

## Where to find things

| Question | Read |
| --- | --- |
| How do the parts fit together? | [PROJECT_ARCHITECTURE.md](DOCUMENTATION/PROJECT_ARCHITECTURE.md) |
| What is the brief, and who works where? | [HOME_OFFICE_WORKFLOW.md](DOCUMENTATION/HOME_OFFICE_WORKFLOW.md) |
| Which compositions are there? | [SCENE_INDEX.md](DOCUMENTATION/SCENE_INDEX.md) |
| Street, light, cameras, movement | [ENVIRONMENT_BIBLE.md](DOCUMENTATION/ENVIRONMENT_BIBLE.md), [LIGHTING_GUIDE.md](DOCUMENTATION/LIGHTING_GUIDE.md), [CINEMATOGRAPHY_GUIDE.md](DOCUMENTATION/CINEMATOGRAPHY_GUIDE.md), [PHYSICS_GUIDE.md](DOCUMENTATION/PHYSICS_GUIDE.md) |
| People | [CHARACTER_BIBLE.md](DOCUMENTATION/CHARACTER_BIBLE.md) |
| Vehicle sizes | [DIMENSION_AUDIT.md](src/surat/vehicles/DIMENSION_AUDIT.md) |
| Paper, forms and stamps | [PAPER_WORLD_GUIDE.md](DOCUMENTATION/PAPER_WORLD_GUIDE.md) |
| Sound | [AUDIO_GUIDE.md](DOCUMENTATION/AUDIO_GUIDE.md), [AUDIO_INDEX.md](AUDIO/METADATA/AUDIO_INDEX.md) |
| Blender and Google Colab | [BLENDER_CYCLES_PIPELINE.md](DOCUMENTATION/BLENDER_CYCLES_PIPELINE.md), [colab/README.md](colab/README.md) |
| Licences of everything we use | [ASSET_MANIFEST.md](DOCUMENTATION/ASSET_MANIFEST.md), [fonts](public/fonts/README.md) |
| Which outside tools are allowed | [TOOL_COMPATIBILITY_MATRIX.md](DOCUMENTATION/TOOL_COMPATIBILITY_MATRIX.md) |
| What we own and what is used | [ARSENAL_AUDIT.md](DOCUMENTATION/ARSENAL_AUDIT.md) |
| The five reference videos | [REFERENCE_VIDEOS_GUIDE.md](DOCUMENTATION/REFERENCE_VIDEOS_GUIDE.md) |
| Git, and rendering on GitHub | [GITHUB_WORKFLOW.md](DOCUMENTATION/GITHUB_WORKFLOW.md) |
| Test results | [TODAY_QA_REPORT.md](DOCUMENTATION/TODAY_QA_REPORT.md), older ones in [QA_HISTORY.md](DOCUMENTATION/QA_HISTORY.md) |
| Instructions for AI agents | [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md), [PROMPTS.txt](PROMPTS.txt) |

## Rules

1. **Finished videos and heavy files go to Google Drive only**, never to GitHub: [rendered films](https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N) (folder ID `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`).
2. **No voice-over and no fixed number of stages** until the client has approved the script.
3. **Movement comes from the frame number**, never from a clock or random numbers, so parts rendered on different computers fit together.
4. **Invented forms and names only.** No Red Cross mark, no State Emblem of India, no real Aadhaar, PAN or government seals, no year in the picture, no graphic birth scene.
5. **Free and licensed material only.** Every asset is listed with its licence in [ASSET_MANIFEST.md](DOCUMENTATION/ASSET_MANIFEST.md).
6. **Look at every picture before you say it works**, and write "not checked" when it was not.

The older demo compositions of QA Replay Studio (`WrapperScene3D`, `PropsShowcase3D`, `DiagnosticTimeline2D`) are still here and still work.
