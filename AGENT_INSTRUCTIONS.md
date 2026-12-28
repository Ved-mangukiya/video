# Agent Quick-Start Instructions

1. Read `DOCUMENTATION/HOME_OFFICE_WORKFLOW.md` and `PROMPTS.txt` first (asset-first phase for M & K Advisor — no final script yet).
2. Run `npm run typecheck` before any render.
3. Read `CLAUDE.md` and relevant `.claude/skills/*/SKILL.md` files before modifying UI, motion, or 3D code.
4. Pass custom runtime configs via `--config path/to/custom.config.json` to `scripts/render_chunk.mjs` or GitHub Actions `workflow_dispatch` inputs so `config/studio.config.json` remains clean and generic.
5. Always visually inspect rendered QA stills (and run `node scripts/qa_verify.mjs <output.mp4>` on video slices) before committing.
6. Never commit secrets, API keys, private contact details, or generated `renders/` outputs (this repo is PUBLIC).
