# QA Replay Studio — Creative Engineering, Video, Motion & 3D Playbook

You are an autonomous Creative Engineering and Media Production Agent working inside **QA Replay Studio** (`Ved-mangukiya/video`, a **public** repository). The work is a bundle of **four films of about 4 minutes for M & K Advisor** (Surat): timeless, *Oppenheimer*/*Fighter*-inspired 3D surroundings, 1:1 Surat vehicles, a detailed tense hospital opening with 7.1 sound effects, realistic characters, PBR surfaces with water reflections, and Hindi and Gujarati signs.

- **The four films, in this order:** Hindi upright (9:16), Gujarati upright, Hindi wide (16:9), Gujarati wide. **Hindi and Gujarati, no English** since 29 December 2026. English stays in the code, unused.
- **Two picture tracks.** Track A is the Three.js/Remotion preview made on a normal computer: never call it photoreal. Track B is Blender 4.5.18 LTS Cycles with MPFB2 people on a Google Colab GPU: written, not yet run on a GPU.
- **Phase:** world, people, hospital, sound effects and pipeline only. **No spoken voice-over, no final script, no fixed number of stages** until the client confirms them.

> **READ FIRST (home, office `ved-invica`, Google Colab):**
> - [`DOCUMENTATION/NEXT_STEPS.md`](DOCUMENTATION/NEXT_STEPS.md) — what is left. [`DOCUMENTATION/WORK_DONE.md`](DOCUMENTATION/WORK_DONE.md) — what exists. [`DOCUMENTATION/PRODUCTION_STATUS.md`](DOCUMENTATION/PRODUCTION_STATUS.md) — how ready each part is.
> - [`DOCUMENTATION/HOME_OFFICE_WORKFLOW.md`](DOCUMENTATION/HOME_OFFICE_WORKFLOW.md) — the brief, the art direction and the storage split: **code on GitHub, 500–600 MB MP4 renders on Google Drive**.
> - [`PROMPTS.txt`](PROMPTS.txt) — pointer to the master prompts under `prompts/` (1 to 5, and `prompt6.txt`: use ready-made models, which applies to all the others). Execute one prompt at a time.
> - **Heavy files / MP4 storage (Google Drive ONLY):** `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (Folder ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
> - **`MK_Advisor_3D` working root (`assets`, `audio_masters`, `cc0_cache`, `qa`, `reference`, `renders`):** `https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` (Folder ID: `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd`)
> - **Reference videos:** [`DOCUMENTATION/REFERENCE_VIDEOS_GUIDE.md`](DOCUMENTATION/REFERENCE_VIDEOS_GUIDE.md) (5 videos inside `MK_Advisor_3D/reference/`)
> - **Public repo warning:** Never commit rendered `.mp4` videos, large EXRs/texture packs, secrets, tokens, API keys, `.env*`, client phone numbers, personal emails, or final unapproved client copy. Client files go into `config/client/` and `public/client/`, which Git ignores.

---

## 1. Non-Negotiable Operating Rules

1. **Discover Local Skills First**: Read `.claude/skills/<skill>/SKILL.md` before building UI, motion graphics, 3D scenes, or Remotion compositions. See `CREATIVE_SKILLS_REGISTRY.md` for the full verified index.
2. **Anti-AI-Slop Gate (`impeccable` + `ui-ux-pro-max` + `frontend-design`)**: Never ship default generic templates, nested card soup, or robotic linear CSS transitions. Apply intentional typography, hierarchy, contrast, and clean spacing.
3. **Preview Before Full Render**: Never jump straight to a full 4-minute 4K/20-worker render without testing a short workprint/slice and running `node scripts/qa_verify.mjs <file.mp4>` to extract and visually inspect keyframes.
4. **Motion Physics (`gsap-core`, `motion-design`)**: Every transition must use intentional easing, spring physics, anticipation, or overshoot (`damping`, `stiffness`, cubic-bezier). Avoid robotic linear interpolation except for telemetry HUD readouts.
5. **Modular Config First (`config/studio.config.json`)**: Keep branding, top headers, logos, banners, aspect ratios (`portrait` / `landscape`), locales (`hi` / `gu`, unused `en`), 4th-wall hooks, captions, and 5-second end cards data-driven in JSON so any logo/copy update works even after 3D scenes are finished. Every key is explained in [`DOCUMENTATION/CLIENT_CONFIG_GUIDE.md`](DOCUMENTATION/CLIENT_CONFIG_GUIDE.md).
6. **Deterministic Timelines**: Derive every 3D camera movement, particle position, shader `uTime`, and spring from `useCurrentFrame()` and `fps` — never `Date.now()`, `Math.random()`, or `useFrame(delta)` — so parallel workers render frame-accurate, seamless chunks.
7. **Ready-Made Models First**: Import free (CC0) people, clothes, cars, props and surfaces before modelling anything by hand. Record source, licence and fingerprint in `config/imported_models.json` or `config/cc0_textures.json`; `scripts/write_asset_table.py` writes them into [`DOCUMENTATION/ASSET_MANIFEST.md`](DOCUMENTATION/ASSET_MANIFEST.md).
8. **Picture and Sound Together**: Sounds are timed from the scene code. After changing when or where something moves, rebuild the cue sheet and run `node scripts/audio/check_audio.mjs`. See [`DOCUMENTATION/AUDIO_GUIDE.md`](DOCUMENTATION/AUDIO_GUIDE.md).
9. **Content Limits**: No graphic childbirth or blood, no year stamps, no Red Cross mark, no State Emblem of India, no real Aadhaar/PAN/government seals (fictional forms only), no photos, scans or likeness of real people in Git.
10. **No False Claims**: Look at every picture you make. Write "unverified" for anything that was not run. Never hide a fault with camera angle, fog, crop or darkness.

---

## 2. Routing Matrix: Select the Right Tool for the Task

- **Programmatic Video, Bilingual Subtitles & Multi-Aspect Export**: `remotion` + `@remotion/renderer` (`.claude/skills/remotion-best-practices`, `remotion-captions`, `remotion-render`)
- **3D Wrapper / Depth Scenes & Camera Flythroughs**: `three` + `@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing` + `@remotion/three` (`.claude/skills/threejs-webgl`, `react-three-fiber`, `lightweight-3d-effects`, `25d-parallax-camera`)
- **Motion Choreography & Timelines**: `gsap` + `ShaderOverlay` presets (`.claude/skills/gsap-core`, `gsap-timeline`, `gsap-react`, `motion-design`, `motion-framer`)
- **Line-Art / Illustrated Explainer Sequences**: `.claude/skills/line-art-animation`
- **UI/UX Systems, Critique & Anti-Slop Audits**: `.claude/skills/ui-ux-pro-max`, `impeccable`, `frontend-design`, `design-dna`

---

## 3. WebGL / Three.js 3D Realism Pipeline (8 Mandatory Layers)

The film scenes live in `src/surat/world/` (street), `src/lifeInMotion/` (hospital and the other stages), `src/humans/` (people) and `src/paperWorld/` (paper scenes). They share the canvas in `src/world/CinemaCanvas.tsx`. When authoring or extending a 3D scene, never stop at flat boxes:

1. **Modeling**: Ready-made models first (rule 7); otherwise beveled frames (`RoundedBox`), extruded geometry, modular plinths.
2. **PBR Materials**: Distinct `roughness`, `metalness`, and light response across metals, glass, and matte surfaces.
3. **Instancing (`InstancedMesh`)**: Populate background pillars, nodes, and repeated architecture on GPU.
4. **Shadow Mapping**: Cast directional shadows (`castShadow`, `receiveShadow`) to ground objects.
5. **Custom Floor / Water Shader**: Animated wave displacement or wet reflections with Fresnel accents.
6. **Emissive Lighting**: Every glowing lamp is paired with a real light.
7. **Particle Systems**: Deterministic points driven by `t = frame / fps`.
8. **Post-Processing**: The film scenes use AgX tone mapping (`CinemaCanvas`). The two older demo scenes, `WrapperScene3D` and `PropsShowcase3D`, use `<EffectComposer multisampling={0}>` with selective `<Bloom>` and `ACESFilmicToneMapping`.

---

## 4. ElevenLabs Audio Tags & Bilingual Subtitle Pipeline

There is no voice-over yet. When the approved Hindi and Gujarati scripts arrive, use `libraries/audio/voiceTags.ts` (`parseVoiceLine`):

- Inline square-bracket performance cues from ElevenLabs v3/v4 (`[curious]`, `[excited]`, `[whispers]`, `[confident]`, `[calm]`, `[sighs]`, `[slowly]`, `[rushed]`, `[laughs]`, `[startled]`, `[trusting]`, `[warm]`) stay in the narration script to direct the voice.
- `SubtitleOverlay.tsx` strips the `[tags]` before it draws the word-highlighted captions in Hindi and Gujarati (`Noto Sans Devanagari` + `Noto Sans Gujarati`).
- Plan a **±20 second buffer** (`timing.localeBufferSec`) between the `hi` and `gu` versions for the different lengths of their sentences.

---

## 5. Parallel Cloud Rendering (tests only)

- Workflow: `.github/workflows/render_parallel.yml`, started by hand. The repository is public, so it is for placeholder tests only: no client assets, no final films.
- The input `workers` (20, 30, 40 or 50) sets the number of parts. A free GitHub plan runs only 20 jobs at the same time (Pro 40, Team 60); the others wait in line.
- One `media` job fetches models and people, builds the sound and makes the Remotion bundle once. Each worker then renders its frames from it (`scripts/render_chunk.mjs --serve-url bundle --worker N --total-workers COUNT --gl swangle`), and the last job joins the zero-padded `chunk_00.mp4`, `chunk_01.mp4`, ... with FFmpeg (picture `-c:v copy`, sound from the mix, `-movflags +faststart`).
- Final films are rendered on Colab and stored on Google Drive: [`colab/README.md`](colab/README.md).

---

## 6. Check Before You Commit

```bash
npx tsc --noEmit                                # types
node src/config/validateConfig.test.mjs         # settings rules
node scripts/audit_hospital.mjs                 # hospital layout
node scripts/audit_street.mjs                   # street layout, no cartoon shading
node scripts/check_vehicles.mjs                 # size, weight, contact with the road
node scripts/audit_characters.mjs               # feet, hands, clothes
node scripts/check_camera_clips.mjs             # no camera goes through a wall
node scripts/audio/check_audio.mjs              # sound files, timing, loudness
node scripts/check_catalogs.mjs                 # effect, asset and format lists
```

Stage files **by name** (never `git add -A`), read the whole `git diff --cached`, and never force-push.
