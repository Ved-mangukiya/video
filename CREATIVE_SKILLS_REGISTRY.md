# Creative Skills Registry

All **45 skills** in `.claude/skills/` (774 files, 368 of them Markdown). Names and file counts were compared with the folder on 29 December 2026. Every skill has its own `SKILL.md`, and the folder works offline right after `git clone`. Which ones this film uses, and which not, is in [ARSENAL_AUDIT.md](DOCUMENTATION/ARSENAL_AUDIT.md).

## 1. Remotion Video Production Suite (`remotion-dev/skills`)
| Skill Name | Local Path | Files | Purpose |
| --- | --- | --- | --- |
| `remotion-best-practices` | `.claude/skills/remotion-best-practices/` | 130 | Core composition rules, deterministic timing, audio, Three.js, fonts, transitions |
| `remotion-captions` | `.claude/skills/remotion-captions/` | 6 | Word-level caption timing and styling |
| `remotion-render` | `.claude/skills/remotion-render/` | 5 | CLI & Node renderer flags, WebGL `--gl swangle`, H.264/4K presets |
| `remotion-multimedia` | `.claude/skills/remotion-multimedia/` | 6 | Audio/video embedding, volume curves, trimming, SFX synchronization |
| `remotion-elements` | `.claude/skills/remotion-elements/` | 3 | Reusable UI/motion primitives |
| `remotion-maps` | `.claude/skills/remotion-maps/` | 21 | Geographic/map visualization patterns |
| `remotion-markup` | `.claude/skills/remotion-markup/` | 57 | HTML/SVG/CSS layout patterns for video |
| `remotion-create`, `remotion-docs`, `remotion-interactivity`, `remotion-license`, `remotion-saas`, `remotion-studio`, `remotion-upgrade` | `.claude/skills/remotion-*/` | 29 | Scaffolding, SaaS promos, Studio previews, interactivity, licensing, upgrades |

## 2. 3D, WebGL & 2.5D Parallax Suite (`freshtechbro/claudedesignskills` + `maobao-ai/banana3-25d-parallax`)
| Skill Name | Local Path | Files | Purpose |
| --- | --- | --- | --- |
| `threejs-webgl` | `.claude/skills/threejs-webgl/` | 8 | Three.js procedural geometry, PBR materials, custom GLSL shaders, particles |
| `react-three-fiber` | `.claude/skills/react-three-fiber/` | 14 | Declarative R3F scene graphs, Drei helpers, post-processing |
| `lightweight-3d-effects` | `.claude/skills/lightweight-3d-effects/` | 11 | Zdog, Vanta.js and Vanilla-Tilt effects |
| `25d-parallax-camera` | `.claude/skills/25d-parallax-camera/` | 13 | Layered RGBA depth separation & uncut continuous camera moves |
| `substance-3d-texturing` | `.claude/skills/substance-3d-texturing/` | 13 | PBR roughness/metalness/normal/AO material realism |
| `blender-web-pipeline` | `.claude/skills/blender-web-pipeline/` | 8 | Optional glTF/GLB optimization & Blender-to-WebGL pipeline |
| `web3d-integration-patterns` | `.claude/skills/web3d-integration-patterns/` | 1 | Draw-call budgets, instancing, WebGL context safety |

## 3. Motion Design & Animation Choreography (`greensock/gsap-skills`, `LottieFiles`, `JDhruv14`, `freshtechbro`)
| Skill Name | Local Path | Files | Purpose |
| --- | --- | --- | --- |
| `gsap-core`, `gsap-timeline`, `gsap-react`, `gsap-plugins`, `gsap-frameworks`, `gsap-performance`, `gsap-scrolltrigger`, `gsap-utils` | `.claude/skills/gsap-*/` | 8 | Complete official GreenSock easing, timelines, React lifecycle, MorphSVG, ScrollTrigger |
| `motion-design` | `.claude/skills/motion-design/` | 18 | Motion director principles, anticipation, follow-through, emotional pacing |
| `motion-framer` | `.claude/skills/motion-framer/` | 15 | Spring physics & interactive UI choreography |
| `line-art-animation` | `.claude/skills/line-art-animation/` | 8 | Animated SVG ink characters, walking/reacting figures, stroke reveals |
| `pixijs-2d`, `rive-interactive`, `animated-component-libraries` | `.claude/skills/*/` | 23 | 2D WebGL sprites, Rive state machines, micro-interactions |

## 4. UI/UX, Editorial Design & Anti-Slop QA (`nextlevelbuilder`, `pbakaus`, `anthropics`, `zanwei`)
| Skill Name | Local Path | Files | Purpose |
| --- | --- | --- | --- |
| `ui-ux-pro-max` | `.claude/skills/ui-ux-pro-max/` | 93 | Searchable lists of styles, palettes, font pairings and UX rules, with scripts |
| `impeccable` | `.claude/skills/impeccable/` | 62 | Anti-AI-slop rules, critique, polish, audit, typography & interaction references |
| `design`, `design-system`, `ui-styling`, `brand`, `banner-design`, `slides` | `.claude/skills/*/` | 202 | Extended design-system, styling, slide & brand token references |
| `frontend-design` | `.claude/skills/frontend-design/` | 2 | Anthropic official non-templated editorial frontend craft |
| `design-dna` | `.claude/skills/design-dna/` | 18 | Extracting design tokens & layout rules from visual references |

## Known Limitations
- Upstream repositories (`greensock/gsap-skills`, `pbakaus/impeccable`, etc.) carry `NONE` or custom SPDX metadata on GitHub API; verify upstream terms before redistributing third-party skill files outside internal workflows.
- `JamesDimachkie/make-the-film` did not expose a root `SKILL.md` (HTTP 404); its 5-step causal storyboard workflow is embedded directly in `CREATIVE_WORKFLOW.md`.
