# Next Steps — Claude Opus 5.6 High-Effort Polishing Guide

Prioritized roadmap for continuing **PROJECT: A LIFE IN MOTION** seamlessly without rebuilding:

1. **Listen to the mixes.** They are measured but nobody has heard them. Replace the synthetic footsteps and engines first.
2. **Cloud render.** `.github/workflows/render_parallel.yml` does not build or join the sound yet, and does not list `VehiclesQA`. Changing it needs a GitHub login with the `workflow` permission. Until then, join the mix afterwards with the ffmpeg line in `DOCUMENTATION/AUDIO_GUIDE.md`.
3. **Blender Cycles on Colab.** Run the vehicle builders on the Colab GPU and compare with the Three.js versions.
4. **Lower the vehicle triangle counts** if a full street render is too slow; sizes and budgets are in `src/surat/vehicles/DIMENSION_AUDIT.md`.
5. **Prompts 3 to 5** in `prompts/`, one at a time.
6. **Final film** once the script and the number of stages are approved: render, then join the 7.1 track.
