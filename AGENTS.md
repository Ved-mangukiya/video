# AGENTS.md — Shared Agent Instructions

@CLAUDE.md

## Environment Compatibility Notes
- Skills are vendored directly under `.claude/skills/<skill-name>/SKILL.md` so any coding agent (Claude Code in VS Code, Antigravity, OpenCode, or CLI) can read them offline right after `git clone` / `git pull`.
- Never run interactive skill installers inside restricted CI/sandbox environments; update `.claude/skills/` and `CREATIVE_SKILLS_REGISTRY.md` explicitly when adding new skills.
- Keep all repository files modular and domain-agnostic; supply project-specific copy, logos, banners, localized signage (`hi` Hindi with Gujarati; `en` is kept but unused, the film has no English version), and future audio through external or untracked config JSON overrides passed via `--config`.
- Always read `DOCUMENTATION/HOME_OFFICE_WORKFLOW.md` and `PROMPTS.txt` at session start so home (Antigravity), office (`ved-invica`, 32 GB RAM + GT 710, Claude Opus), and **Google Colab (96 GB NVIDIA GPU Blender Cycles)** stay aligned: **world/assets/tense-hospital/SFX only right now (NO voiceovers, NO final script/stage-count lock yet)**.
- **Storage split:** Code, scripts, Colab notebooks, and docs live on GitHub (PUBLIC, direct push by owner + `ved-invica`); **heavy 500–600 MB rendered MP4s, EXRs, and large CC0 caches go to Google Drive** — rendered masters: `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`) · `MK_Advisor_3D` working root (`assets`, `audio_masters`, `cc0_cache`, `qa`, `reference`, `renders`): `https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` (ID: `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd`) — never committed to GitHub. Never commit secrets, tokens, private client phone numbers, or personal emails.
