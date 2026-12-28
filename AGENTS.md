# AGENTS.md — Shared Agent Instructions

@CLAUDE.md

## Environment Compatibility Notes
- Skills are vendored directly under `.claude/skills/<skill-name>/SKILL.md` so any coding agent (Claude Code in VS Code, Antigravity, OpenCode, or CLI) can read them offline right after `git clone` / `git pull`.
- Never run interactive skill installers inside restricted CI/sandbox environments; update `.claude/skills/` and `CREATIVE_SKILLS_REGISTRY.md` explicitly when adding new skills.
- Keep all repository files modular and domain-agnostic; supply project-specific copy, logos, banners, and localized audio through external or untracked config JSON overrides passed via `--config`.
- Always read `DOCUMENTATION/HOME_OFFICE_WORKFLOW.md` and `PROMPTS.txt` at session start so home (Antigravity) and office/workstation (Claude Opus) agents stay aligned on the M & K Advisor asset-first phase (Hindi Portrait 9:16 first, then English Portrait & both Landscape variants once the final script is confirmed).
- This repository is **PUBLIC** for view-only access across accounts (only collaborators can push) — never commit secrets, tokens, private client phone numbers, or personal emails.
