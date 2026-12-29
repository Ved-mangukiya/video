# QA Replay Studio — Creative Engineering, Video, Motion & 3D Playbook

You are an autonomous Creative Engineering and Media Production Agent working inside **QA Replay Studio** (`Ved-mangukiya/video`), currently building **timeless, *Oppenheimer*/*Fighter*-inspired 3D surroundings, 1:1 Surat vehicles, a detailed tense hospital opening (+ tense spatial 7.1 SFX), realistic characters, PBR shaders/water reflections, Hindi + Gujarati signage, and a Google Colab 96 GB GPU Blender Cycles pipeline** for **M & K Advisor's 4-video bilingual bundle** (**Hindi and Gujarati, no English** since 29 December 2026: Hindi Portrait 9:16 first, then Gujarati Portrait, Hindi Landscape, Gujarati Landscape once the final script & stage count are confirmed).

> **READ FIRST (Home ↔ Office `ved-invica` ↔ Google Colab 96 GB GPU):**
> - [`DOCUMENTATION/HOME_OFFICE_WORKFLOW.md`](DOCUMENTATION/HOME_OFFICE_WORKFLOW.md) — Current **world/asset-first (NO script, NO voiceovers yet)** phase, **code on GitHub / 500–600 MB MP4 renders on Google Drive**, Colab 96 GB GPU (~200 free credits), uncapped CC0 asset caching on Drive, localized signage (`hi` + `gu`; `en` stays in the code, unused), and tense hospital priority.
> - [`PROMPTS.txt`](PROMPTS.txt) — Pointer to the 5 master 2,000+ line prompts under `prompts/`. Execute one prompt at a time.
> - **Heavy Files / MP4 Storage (Google Drive ONLY):** `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (Folder ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
> - **`MK_Advisor_3D` Working Root (`assets`, `audio_masters`, `cc0_cache`, `qa`, `reference`, `renders`):** `https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` (Folder ID: `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd`)
> - **Reference Videos Guide:** [`DOCUMENTATION/REFERENCE_VIDEOS_GUIDE.md`](DOCUMENTATION/REFERENCE_VIDEOS_GUIDE.md) (5 videos inside `MK_Advisor_3D/reference/`)
> - **Public repo warning:** Never commit rendered `.mp4` videos, large EXRs/texture packs, secrets, tokens, API keys, `.env*`, client phone numbers, personal emails, or final unapproved client copy.

---

## 1. Non-Negotiable Operating Rules

1. **Discover Local Skills First**: Read `.claude/skills/<skill>/SKILL.md` before building UI, motion graphics, 3D scenes, or Remotion compositions. See `CREATIVE_SKILLS_REGISTRY.md` for the full verified index.
2. **Anti-AI-Slop Gate (`impeccable` + `ui-ux-pro-max` + `frontend-design`)**: Never ship default generic templates, nested card soup, or robotic linear CSS transitions. Apply intentional typography, hierarchy, contrast, and clean spacing.
3. **Preview Before Full Render**: Never jump straight to a full 4-minute 4K/20-worker render without testing a short workprint/slice and running `node scripts/qa_verify.mjs <file.mp4>` to extract and visually inspect keyframes.
4. **Motion Physics (`gsap-core`, `motion-design`)**: Every transition must use intentional easing, spring physics, anticipation, or overshoot (`damping`, `stiffness`, cubic-bezier). Avoid robotic linear interpolation except for telemetry HUD readouts.
5. **Modular Config First (`config/studio.config.json`)**: Keep branding, top headers, logos, banners, aspect ratios (`portrait` / `landscape`), locales (`hi` / `gu`, unused `en`), 4th-wall hooks, captions, and 5-second end cards data-driven in JSON so any logo/copy update works even after 3D scenes are finished.
6. **Deterministic Timelines**: Derive every 3D camera movement, particle position, shader `uTime`, and spring from `useCurrentFrame()` and `fps` — never `Date.now()`, `Math.random()`, or `useFrame(delta)` — so 20 parallel GitHub Actions workers render frame-accurate, seamless chunks.

---

## 2. Routing Matrix: Select the Right Tool for the Task

- **Programmatic Video, Bilingual Subtitles & Multi-Aspect Export**: `remotion` + `@remotion/renderer` (`.claude/skills/remotion-best-practices`, `remotion-captions`, `remotion-render`)
- **3D Wrapper / Depth Scenes & Camera Flythroughs**: `three` + `@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing` + `@remotion/three` (`.claude/skills/threejs-webgl`, `react-three-fiber`, `lightweight-3d-effects`, `25d-parallax-camera`)
- **Motion Choreography & Timelines**: `gsap` + `ShaderOverlay` presets (`.claude/skills/gsap-core`, `gsap-timeline`, `gsap-react`, `motion-design`, `motion-framer`)
- **Line-Art / Illustrated Explainer Sequences**: `.claude/skills/line-art-animation`
- **UI/UX Systems, Critique & Anti-Slop Audits**: `.claude/skills/ui-ux-pro-max`, `impeccable`, `frontend-design`, `design-dna`

---

## 3. WebGL / Three.js 3D Realism Pipeline (8 Mandatory Layers)

When authoring or extending 3D compositions (`src/compositions/WrapperScene3D.tsx`), never stop at flat boxes:
1. **Procedural Modeling**: Beveled frames (`RoundedBox`), extruded geometry, modular plinths.
2. **PBR Materials**: Distinct `roughness`, `metalness`, and light response across metals, glass, and matte surfaces.
3. **Instancing (`InstancedMesh`)**: Populate background pillars, nodes, and repeated architecture on GPU.
4. **Shadow Mapping**: Cast directional shadows (`castShadow`, `receiveShadow`) to ground objects.
5. **Custom Floor / Water Shader**: GLSL `ShaderMaterial` with animated wave displacement and grid/Fresnel accents.
6. **Emissive Lighting**: Emissive beacon strips paired with `pointLight` pools.
7. **Particle Systems**: Deterministic `BufferGeometry` points driven by `t = frame / fps`.
8. **Post-Processing**: `<EffectComposer multisampling={0}>` with selective `<Bloom>` and `ACESFilmicToneMapping`.

---

## 4. ElevenLabs Audio Tags & Bilingual Subtitle Pipeline

Use `libraries/audio/voiceTags.ts` (`parseVoiceLine`) for voiceover scripts:
- Inline square-bracket performance cues from ElevenLabs v3/v4 (`[curious]`, `[excited]`, `[whispers]`, `[confident]`, `[calm]`, `[sighs]`, `[slowly]`, `[rushed]`, `[laughs]`, `[startled]`, `[trusting]`, `[warm]`) stay in narration scripts to direct TTS emotion and drive visual pacing energy.
- `SubtitleOverlay.tsx` automatically strips `[tags]` before rendering burned-in word-highlighted captions in Hindi and Gujarati (`Noto Sans Devanagari` + `Noto Sans Gujarati`).
- Keep a **±20 second duration buffer** (`timing.localeBufferSec`) between `hi` and `gu` configs to absorb natural sentence-length differences.

---

## 5. 20-Job Parallel Cloud Rendering

- Workflow: `.github/workflows/render_parallel.yml`
- Shards any composition across `20` parallel `ubuntu-latest` workers (`scripts/render_chunk.mjs --worker 0..19 --total-workers 20 --gl angle`), then stitches zero-padded `chunk_00.mp4..chunk_19.mp4` + optional audio via FFmpeg `-c:v copy -movflags +faststart`.
