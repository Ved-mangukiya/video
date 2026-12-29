# From Idea to Finished Film

1. **Understand.** Format (upright 9:16 or wide 16:9), length, language. The film is in Hindi (`hi`) and Gujarati (`gu`); plan 20 seconds of difference between the two.
2. **Look at what exists.** Settings (`config/studio.config.json`), assets ([ASSET_MANIFEST.md](DOCUMENTATION/ASSET_MANIFEST.md)), scenes ([SCENE_INDEX.md](DOCUMENTATION/SCENE_INDEX.md)).
3. **Decide the look.** Colours, letters, light, lens. See [LIGHTING_GUIDE.md](DOCUMENTATION/LIGHTING_GUIDE.md) and [CINEMATOGRAPHY_GUIDE.md](DOCUMENTATION/CINEMATOGRAPHY_GUIDE.md).
4. **Plan the beats.** What each scene shows, how the camera moves, when the opening question, captions and the 5-second end card appear. Each scene should cause the next one.
5. **Choose the way.** `Master-Portrait` and `Master-Landscape` for the film, a single scene for a test, Blender on Colab for realistic pictures.
6. **Build.** Change the settings file first, code second. Header, logo and end card stay separate from the scenes.
7. **Make a short test.** A few seconds at small size, for example `node scripts/render_chunk.mjs --composition Master-Portrait --locale hi --frame-range 0-89 --scale 0.4`.
8. **Check.** `node scripts/qa_verify.mjs <file.mp4>` reads the file and saves stills. Look at every one: framing, legible text, clean 3D.
9. **Fix**, then test again.
10. **Render in full.** Finished films are rendered on Colab and stored on Google Drive ([colab/README.md](colab/README.md)). The GitHub workflow is public and is for placeholder tests only ([GITHUB_WORKFLOW.md](DOCUMENTATION/GITHUB_WORKFLOW.md)).

The four films and their order are in the [README](README.md#the-four-films).
