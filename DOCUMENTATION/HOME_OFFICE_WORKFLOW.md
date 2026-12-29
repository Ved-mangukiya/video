# Home ↔ Office ↔ Google Colab AI Workflow & M & K Advisor 3D Production Brief

> **Read this file FIRST** (alongside `CLAUDE.md` and `PROMPTS.txt`) so every AI agent — at home (**Antigravity**), at the office (**Claude Opus** via `ved-invica`), and on **Google Colab** (96 GB NVIDIA GPU) — shares the exact same goal, phase, architecture, and quality bar.

---

## 1. Real Project Goal & Current Phase

- **Client Project:** **M & K Advisor** (Surat, Gujarat) — **Timeless 3D Wrapper Cinematic Bundle** (4 master videos, ~4 minutes each).
- **Delivery Order (Total = 4 Videos):**
  1. **Hindi · Portrait (9:16)** — Build & deliver **FIRST** for client approval.
  2. **Gujarati · Portrait (9:16)** — Convert from approved Hindi script.
  3. **Hindi · Landscape (16:9)** — Adapt camera, framing, and UI from approved Hindi reel.
  4. **Gujarati · Landscape (16:9)** — Adapt from approved script & landscape rig.
- **Languages (changed on 29 December 2026):** Hindi and Gujarati only, no English version. The English option stays in the code, unused.
- **Stage Count (NOT Locked Yet):** The proposal showed 5 example milestone pillars (Childhood → Youth → Marriage → Protection → Golden Years), **but the final stage count and exact form/service list are NOT confirmed yet**. Keep scene sequencing 100% data-driven and modular!
- **Timeless Design Rule (Mandatory):** Zero year stamps (no "2026"/"2027"), zero short-lived meme templates, zero trendy flat Canva styling. Whether a viewer watches today or years from now, the film must look like a brand-new, cinema-grade production.

### CURRENT PHASE: **World, Assets, Hospital Tension & Pipeline Setup (NO Script / NO Voiceovers Yet)**
- **Do RIGHT NOW:** Build and upgrade the **Surat surroundings, 1:1 authentic Indian vehicles (including hero hospital ambulance), realistic characters, highly detailed & tense hospital sequence, tense cinematic spatial sound effects (SFX/ambience/7.1), *Oppenheimer*/*Fighter*-inspired cinematography/sunlight/shaders/water reflections/soft SSS skin, localized signage systems, and the Google Colab 96 GB GPU Blender Cycles + Google Drive output pipeline**.
- **Do NOT do RIGHT NOW:**
  - Do **NOT** write, generate, or synthesize **spoken voiceovers (VO)** yet. Wait until the client confirms the final script and M & K Advisor form names.
  - Do **NOT** hardcode client scripts, form names, phone numbers, emails, addresses, or logos into scene code. Keep branding/logo/banner/signage 100% swappable via external config JSON (`--config`).

---

## 2. Three-Tier Compute & Storage Architecture

| Tier | Hardware / Service | Role | Storage Rule |
| --- | --- | --- | --- |
| **Home PC** | Antigravity | Architecture, prompt queues, final script/VO integration (once client confirms), connecting Google Drive links, reviewing diffs & Colab renders | Syncs code via GitHub |
| **Office Workstation** | Claude Opus (collaborator: **`ved-invica`**, direct push to `main`) | **`32 GB RAM` + `NVIDIA GeForce GT 710`** (legacy display GPU — **no CUDA Cycles/OptiX**). Authors Three.js/Remotion code, Blender Python scripts, Colab notebooks, procedural logic, shaders, and CPU `--gl=swangle` QA stills | Pushes code/scripts/docs ONLY to GitHub |
| **Google Colab GPU** | **96 GB NVIDIA GPU** (~200 free credits budget) | **Heavy Blender 4.x Cycles rendering**, MPFB2 photoreal humans, soft SSS skin, strand hair/cloth/water sims, high-sample path tracing, EXR sequences, and heavy 500–600 MB MP4 assembly (stay disciplined inside free credits: draft previews first, full renders only after approval!) | Saves **all heavy `.mp4`, `.exr`, `.blend`, `.glb`, and large CC0 texture caches to Google Drive** |
| **GitHub Actions** | 20-worker CPU matrix (`.github/workflows/render_parallel.yml`) | Free CI checks, typecheck, and lightweight placeholder Remotion chunk/regression tests | Code tests only — **do NOT store 500–600 MB final videos on GitHub** |

### Storage Split: GitHub vs. Google Drive (Strict Rule!)
- **GitHub (`https://github.com/Ved-mangukiya/video`, PUBLIC):**
  - Stores **codebase, TypeScript/Three.js scenes, Python/Blender scripts, Colab notebooks, JSON schemas, small manifests, docs, and prompts**.
  - **NEVER commit** rendered **`.mp4` videos (~500–600 MB)**, large EXR/PNG frame sequences, secrets, API keys, `.env*`, client phone numbers, personal emails, or private client contracts.
  - Because the repo is **PUBLIC**, any collaborator (`ved-invica`) pushes directly to `main`, and anyone can view read-only — keep client-specific files under gitignored `config/client/` and `public/client/`.
- **Google Drive (Master Storage for All Heavy Files & Videos):**
  - **Rendered Outputs Folder Link:** `https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N` (`Mk advisor video rendered`, Folder ID: `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`)
  - **`MK_Advisor_3D` Working Root Link:** `https://drive.google.com/drive/folders/1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` (Folder ID: `1TpfH8iDW7qtSyy-tK8p0_YyfBz1fNUxd` — contains `assets/`, `audio_masters/`, `cc0_cache/`, `client_private/`, `qa/`, `reference/`, `renders/`)
  - Stores **ALL rendered MP4 masters (~500–600 MB)**, heavy EXR/PNG render frames, large `.blend`/`.glb` hero assets, audio masters, reference videos, and cached high-res **CC0 texture/HDRI packs** (`AmbientCG` 2K–4K/8K).
  - Never hardcode OAuth tokens, service-account JSONs, or private client contracts into GitHub. Because this repo is **PUBLIC**, keep Google Drive sharing restricted to your own named accounts (especially `client_private/` — do not leave sensitive folders as "Anyone with the link").
- **CC0 Asset Download Policy:**
  - **No artificial download cap** on verified **CC0** assets (e.g., `AmbientCG` 2K–4K PBR sets, HDRIs, OFL fonts) fetched at runtime or cached to **Google Drive** via deterministic download scripts/manifests!
  - Record every asset's source URL, asset ID, resolution, and license in `DOCUMENTATION/ASSET_MANIFEST.md`.
  - Keep **GitHub's git history light** — store large binary packs/caches on **Google Drive** + re-fetchable manifest scripts so `git clone`/`git pull` stays fast and GitHub's hard LFS quotas never block pushes.

---

## 3. Art Direction, Localized Signage & Hospital Priority

### A. Cinematography Target: ***Oppenheimer* & *Fighter***
- **Lighting:** Physically accurate late-afternoon/golden-hour sunlight (Nishita / sun-sky), crisp aerial perspective haze, natural bounce fill with rich readable shadows, high-dynamic-range **AgX / ACES Filmic** grading.
- **Surfaces & Shaders:** Real-world PBR constants cross-checked against `physicallybased.info`, crisp micro-normal/roughness breakup, clearcoat car paint (IOR ~1.5), **wet asphalt & water puddle Fresnel reflections**, subtle rain ripples, **soft Random Walk SSS skin** (T-zone oil vs matte cheeks, pore micro-bump), corneal eye refraction (IOR 1.376).
- **Camera:** Physical focal lengths (35mm, 40mm, 50mm, 65mm feel), eased dolly/push-in/whip-tilt/orbit/pull-back choreography, 180° shutter motion blur, restrained DOF (never used to hide bad modeling), subtle handheld weight, and **4th-wall scroll-stopping hooks**.
- **Timeless Look:** Zero year references, zero temporary trends — evergreen cinema.

### B. Bilingual Localized Shop, Road & Hospital Signage (MANDATORY)
Every signboard, hospital nameboard, road directional sign, and shop banner MUST switch dynamically by `locale`:
- **`locale: 'en'`:** English boards. Kept in the code, not used by any of the four videos.
- **`locale: 'hi'` (all four videos):** **Hindi (Devanagari) and/or Gujarati** titles/text on shops, roads, banners, and hospital boards.
- Use bundled **OFL fonts** (Latin, Devanagari, Gujarati) with full matra/conjunct QA. Zero hardcoded client branding or phone numbers.

### C. Major Priority Upgrade: Detailed, Real & **TENSE** Hospital Stage (`Stage01Hospital`)
- Transform the hospital exterior & corridor into a **photoreal, emotionally tense opening sequence** (both Three.js previz + Blender Cycles Colab scene):
  - Realistic Surat hospital portico, glazed entrance, triage/ambulance bay with upgraded **GJ-05 Ambulance** (flashing emergency reflections, stretcher ramp, localized signage), reception desk, waiting benches, medical charts, IV stand, gurney, monitor glow, terrazzo/glazed-tile floor reflections, subtle overhead fluorescent flicker, dust motes, closed double wing door, nurse/doctor/anxious family body language.
  - **Strict Taste Rule:** Serene, suspenseful corridor storytelling — **NO graphic childbirth or delivery-room imagery**.
- **Tense, Cinematic Spatial Sound Effects (IN Scope — NO Voiceovers!):**
  - Extend `AUDIO/spatial_manifest.json` and `scripts/spatial_audio_71.py` with **tense non-vocal cinema sound design** for the hospital: subtle low sub-bass tension pulse / heartbeat bed, distant muffled ECG/monitor beep, cool fluorescent ballast hum, slow corridor footsteps on wet/glazed tile with room reverb, rubber gurney/trolley wheel squeak, heavy swinging door hinge creak, exterior ambulance diesel idle + muted distant siren tail, glass wind resonance, cloth rustle, rising *Oppenheimer*-style tension swell into a held silence beat.
  - Remember: **SFX & spatial ambience ONLY** right now — **ZERO spoken voiceover tracks** until the script is approved!

### D. Vehicles & Environment Priorities
1. **1:1 Authentic Surat Vehicles (`src/surat/vehicles/` + Blender Cycles/GLB counterparts):** Replace all blocky primitives with real-world proportional replicas (Bajaj RE GJ-05 Auto-Rickshaw, Activa-class Scooter, Splendor/Classic-class `CommuterBike`, Dzire/Swift-class Compact Sedan, and hero GJ-05 Hospital Ambulance). No manufacturer brand logos/wordmarks; fictional plates.
2. **Bigger, Natural Surat Surroundings (`src/surat/world/`):** Single unified road (`isWet` prop — fix duplicate road in `SuratWetRain3D`), cross street + 2 side lanes, 3-layer 360° skyline, `InstancedMesh` facade kit, tea stall (tapri) + steam, sagging insulator-anchored overhead wires, fenced transformer, chipped curbs, drain grates, branching neem/gulmohar trees, localized signage, wet Fresnel puddles/water reflections, deterministic left-hand-drive traffic.
3. **Human Characters (Blender `MPFB2` Hero Path + Three.js Previz):** Photoreal close-up digital humans belong in **Blender 4.2+ Cycles on Google Colab (96 GB GPU)** using `MPFB2` + Rigify + soft SSS skin + IOR 1.376 eyes + strand hair + pattern cloth + subtle anxiety/calm FACS expressions. Three.js uses upgraded stylized-realistic continuous-limb figures with two-bone foot IK (zero foot sliding).

---

## 4. Open-Source Tool Research Candidates (Evaluate in `DOCUMENTATION/TOOL_COMPATIBILITY_MATRIX.md`)

- **MPFB2** (`github.com/makehumancommunity/mpfb2`) — Primary Blender 4.2+ hero human generator (Colab GPU path)
- **Humanoit** (`github.com/azakhary/humanoit`) — Browser face/body editor, strand hair, pattern sewing/cloth
- **MakeHuman** (`github.com/makehumancommunity/makehuman`) — Legacy standalone creator vs MPFB2
- **Bob** (`github.com/bndrwe/bob`) — AI-oriented procedural modeling/path-tracing/CLI/MCP comparison
- **Physically Based API** (`physicallybased.info` / `github.com/AntonPalmqvist/physically-based-api`) — Real-world IOR/roughness/metalness reference
- **AmbientCG** (`ambientcg.com`) — **Uncapped CC0** PBR textures & HDRIs (cached in Google Drive / Colab runtime)
- **Blender MCP** (`github.com/ahujasid/blender-mcp`) — Live bridge evaluation & security audit
- **avatar-studio** (`github.com/memoriesrohit/avatar-studio`) & **three.ws-3D-AI-Agents-Framework** (`github.com/Pendia/three.ws-3D-AI-Agents-Framework`) — Secondary avatar/export audit

---

## 5. Mandatory Loop & Free-Only / Safety Rules
- **Loop:** `IMPLEMENT → TYPECHECK / PY_COMPILE → RENDER STILLS (local CPU or Colab GPU) → OPEN & INSPECT EVERY PNG → LIST DEFECTS → FIX → RE-RENDER → COMMIT CODE TO GITHUB (videos to Drive!)`.
- **100% Free Stack:** Remotion Free License (solo/≤3-person team), open-source Python/Blender/Three.js, OFL fonts, CC0 assets, free Colab credits (~200 credit budget — draft previews first!).
- **Determinism:** All Remotion/Three.js motion uses `useCurrentFrame()` and `fps` — never `Date.now()`, `Math.random()`, or `useFrame(delta)`.
- **No fake claims:** Mark untested tools/exports `"Unverified"`. Reopen exported `.glb`/`.fbx`/`.mp4` files before reporting success.
- **No hiding defects** with camera angle, fog, crop, or darkness.
- **Strict privacy:** Zero secrets, tokens, emails, phone numbers, real person reference photos, or unapproved client copy in GitHub.
