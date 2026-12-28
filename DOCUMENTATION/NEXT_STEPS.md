# Next Steps — Continue From Here

What is already finished is in [WORK_DONE.md](WORK_DONE.md). Work through this list from the top.

## 1. Finish Prompt 3

- [ ] **Look at stages 2 to 8 of the long film.** Their camera moves changed with the camera fix, and no picture has been checked since. One frame from the middle of each: 470, 700, 960, 1190, 1420, 1660 and 1930 of `ALifeInMotion-Landscape`.
- [ ] **Look at the last wet street pictures.** The four shimmer frames and the puddle close-up were rendered again after the rain was fixed, but not viewed. Then compare the shimmer frames 60 to 63 with `node scripts/compare_stills.mjs`.
- [ ] **Measure render time of the wet street.** Only the dry street has been timed.
- [ ] **Listen to the sound mixes**, starting with the long film: its loudest peak is held back by up to about 6 dB. Then try the hospital's silent moment at 10.2 seconds.
- [ ] **Decide on the hospital's silent moment.** The monitor's sound stops at 10.2 seconds, but its trace keeps moving and the nurse keeps walking without footsteps. Keep this as an effect, or change the picture.
- [ ] **Finish the Blender hospital** (`blender_pipeline/hospital_set_build.py`, `people_standins.py`). It is **unfinished and unreviewed**. It builds and its own checks passed, but work stopped in the middle of fixes:
  - Skin showed through the shirt sleeves of the stand-in people.
  - The neem trees were nearly bare.
  - Compare its positions with `src/lifeInMotion/stages/hospital/layout.ts`.
  - Run `--check` first, then small test pictures, before any Colab GPU time.
- [ ] **Try `scripts/fetch_cc0_assets.py` for real.** Only `--dry-run` was checked at the end (188 MB for the small set).

## 2. Prompt 4: characters and tools

- [ ] Work through `prompts/04_characters_and_tools.txt`.
- [ ] Reduce triangles per person here (100,000 to 280,000 now). This is the main reason the street misses its limit.

## 3. Prompt 5: branding, camera, sign-off

- [ ] Work through `prompts/05_branding_camera_signoff.txt`.

## 4. Before the final film

- [ ] **Cloud render.** `.github/workflows/render_parallel.yml` does not add the sound, and does not list the new check scenes. Changing it needs a GitHub login with the `workflow` permission. Until then, add the sound afterwards with the ffmpeg line in [AUDIO_GUIDE.md](AUDIO_GUIDE.md).
- [ ] **Colab GPU.** Run the vehicle builders there and compare them with the Three.js versions.
- [ ] **Better recordings.** Footsteps, engines, siren and horns are still made by code.
- [ ] **Script and number of stages** have to be approved before voices and the final render.

## Questions for the owner

1. How many people work in the team and at M & K Advisor? This decides whether Remotion needs a paid licence.
2. Is the Google Drive folder link in `CLAUDE.md` restricted? The repository is public, so anyone can see that link.
