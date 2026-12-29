# Quick Start for Agents

[CLAUDE.md](CLAUDE.md) holds the full rules. This is the short order of work.

1. Read [NEXT_STEPS.md](DOCUMENTATION/NEXT_STEPS.md), [HOME_OFFICE_WORKFLOW.md](DOCUMENTATION/HOME_OFFICE_WORKFLOW.md) and [PROMPTS.txt](PROMPTS.txt). The film is in Hindi and Gujarati. There is no final script and no voice-over yet.
2. Read `CLAUDE.md` and the matching `.claude/skills/<name>/SKILL.md` before you change UI, motion or 3D code. [CREATIVE_SKILLS_REGISTRY.md](CREATIVE_SKILLS_REGISTRY.md) lists all 45.
3. Find the file you need in [PROJECT_ARCHITECTURE.md](DOCUMENTATION/PROJECT_ARCHITECTURE.md).
4. Run `npm run typecheck` before any render, and the check that covers your change (table in [WORK_DONE.md](DOCUMENTATION/WORK_DONE.md#checks)).
5. Keep client data out of the code. Pass a settings file with `--config <file>` to `scripts/render_chunk.mjs`; `config/studio.config.json` stays neutral. See [CLIENT_CONFIG_GUIDE.md](DOCUMENTATION/CLIENT_CONFIG_GUIDE.md).
6. Look at every still you render. Check a finished clip with `node scripts/qa_verify.mjs <file.mp4>`.
7. This repository is **public**. Never commit secrets, keys, private contact details, client files or anything from `renders/`.
