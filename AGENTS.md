# AGENTS.md — Shared Agent Instructions

@CLAUDE.md

## Environment Notes

- **Skills** are stored in the repository under `.claude/skills/<skill-name>/SKILL.md`, so any coding agent (Claude Code in VS Code, Antigravity, OpenCode, or a command line tool) can read them offline right after `git clone` or `git pull`.
- Never run interactive skill installers inside restricted CI or sandbox environments. Update `.claude/skills/` and `CREATIVE_SKILLS_REGISTRY.md` together when adding a skill.
- **Keep all files modular and free of client content.** Project-specific copy, logos, banners, localized signage and future audio come from a config JSON outside Git, passed with `--config`. Signs show Hindi with Gujarati (`hi`). `en` is kept but unused: the film has no English version.
- **At the start of a session** read `DOCUMENTATION/NEXT_STEPS.md`, `DOCUMENTATION/HOME_OFFICE_WORKFLOW.md` and `PROMPTS.txt`, so that home (Antigravity), office (`ved-invica`, 32 GB RAM + GT 710, Claude Opus) and Google Colab (Blender Cycles on an NVIDIA GPU, up to 96 GB) stay aligned: **world, assets, tense hospital and sound effects only right now. NO voiceovers, NO final script or stage-count lock yet.**

## Where Things Are Stored

- **GitHub (public, direct push by the owner and `ved-invica`):** code, scripts, Colab notebooks, docs.
- **Google Drive only, never GitHub:** rendered MP4s of 500–600 MB, EXRs, `.blend`/`.glb` files and large CC0 caches.
  - Rendered masters: `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
  - `MK_Advisor_3D` working root (`assets`, `audio_masters`, `cc0_cache`, `qa`, `reference`, `renders`): `https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` (ID: `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd`)
- Never commit secrets, tokens, private client phone numbers, or personal emails.
