# Agent Quick-Start Instructions

1. Run `npm run typecheck` before any render.
2. Read `CLAUDE.md` and relevant `.claude/skills/*/SKILL.md` files before modifying UI, motion, or 3D code.
3. Pass custom runtime configs via `--config path/to/custom.config.json` to `scripts/render_chunk.mjs` or GitHub Actions `workflow_dispatch` inputs so `config/studio.config.json` remains clean and generic.
4. Always run `node scripts/qa_verify.mjs <output.mp4>` and visually inspect `renders/qa_frames/*.png` after rendering.
