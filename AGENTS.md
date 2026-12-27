# AGENTS.md — Shared Agent Instructions

@CLAUDE.md

## Environment Compatibility Notes
- Skills are vendored directly under `.claude/skills/<skill-name>/SKILL.md` so any coding agent (Claude Code in VS Code, Antigravity, OpenCode, or CLI) can read them offline right after `git clone` / `git pull`.
- Never run interactive skill installers inside restricted CI/sandbox environments; update `.claude/skills/` and `CREATIVE_SKILLS_REGISTRY.md` explicitly when adding new skills.
- Keep all repository files modular and domain-agnostic; supply project-specific copy, logos, and localized audio through external or untracked config JSON overrides passed via `--config`.
