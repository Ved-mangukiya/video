# Home ↔ Office AI Workflow & M & K Advisor 3D Asset Brief

> **Read this file FIRST** (alongside `CLAUDE.md` and `PROMPTS.txt`) so every AI agent — at home (Antigravity) and on the workstation/office PC (Claude Opus) — shares the exact same goal, phase, and quality bar.

---

## 1. Real Project Goal & Current Phase

- **Client Project:** **M & K Advisor** (Surat, Gujarat) — **3D Wrapper Cinematic Bundle** (4 master videos, ~4 minutes each).
- **Release Order (Total = 4 Videos):**
  1. **Hindi · Portrait (9:16)** — Build & deliver **FIRST** for client approval.
  2. **English · Portrait (9:16)** — Convert from approved Hindi script.
  3. **Hindi · Landscape (16:9)** — Adapt framing/camera/UI from approved Hindi reel.
  4. **English · Landscape (16:9)** — Adapt from approved script & landscape rig.
- **Target Reference Scope (pending final client confirmation):**
  - 5 life-milestone pillars: Childhood → Youth → Marriage → Protection → Golden Years.
  - 4th-wall scroll-stopping hook, 3D depth/camera flythroughs, spatial sound design, bilingual ElevenLabs `[emotion]` VO + animated captions, modular header/logo/banner slot, and 5-second end card.

### CURRENT PHASE: **Asset-First Setup (NO Final Script Yet)**
We do **NOT** have final client confirmation on the exact forms/services list or final voiceover script yet.
- **Do right now:** Build and upgrade the **reusable 3D Surat world, 1:1 authentic Indian vehicles, characters, props, shaders, lighting, 4th-wall camera rigs, and flexible branding/logo/banner slots**.
- **Do NOT do right now:** Do NOT lock final M & K Advisor script copy, final form names, phone numbers, addresses, or client logos into core scene code or commit private contact details to this public repository. Keep all copy/logos/banners 100% swappable via external config JSON (`--config`).

---

## 2. Home ↔ Office Dual-PC Sync Workflow

| Environment | Tool | Responsibility |
| --- | --- | --- |
| **Home PC** | Antigravity | Planning, architecture, prompt queues (`PROMPTS.txt`, `prompts/`), docs, config overrides, reviewing diffs, and writing the final Hindi/English script once the client confirms |
| **Office Workstation** | Claude Opus (collaborator: `ved-invica`) | **Confirmed hardware: `32 GB RAM` + `NVIDIA GeForce GT 710`** (legacy display GPU — **no CUDA Cycles/OptiX**). Execute `prompts/01..05` sequentially using CPU/Three.js (`--gl=swangle` for local QA stills); do NOT waste time trying to run Blender 4.2+ GPU Cycles/EEVEE Next on GT 710 |
| **Primary Render Engine** | **GitHub Actions** (`.github/workflows/render_parallel.yml`) | 20-worker parallel `ubuntu-latest` CPU rendering (free unlimited minutes on public repos). **Privacy note:** public Actions artifacts are downloadable by any GitHub user — avoid uploading real private client contact sheets/videos to public artifacts |
| **Sync Hub** | `https://github.com/Ved-mangukiya/video` | **PUBLIC** for easy read-only viewing from any account; push/edit restricted to owner + invited collaborator (`ved-invica`) |

### Confirmed Free-Only Stack & Asset Policy
- **100% Free / Open-Source:** Keep all tooling, fonts (OFL), audio, and textures strictly free (Remotion is free for individuals/teams ≤3 people; verify team size before commercial release).
- **CC0 Asset Downloads Permitted:** Downloading verified **CC0** assets (e.g., `AmbientCG` 1K–2K PBR maps, OFL fonts) directly into the repo IS allowed. Use Git LFS for large binaries listed in `.gitattributes`, record source URL + license in `DOCUMENTATION/ASSET_MANIFEST.md`, and stay well within **GitHub Free's 1 GB LFS storage / 1 GB monthly bandwidth** quota.

### Repo Safety Rules (Public Repo!)
- **NEVER commit** passwords, API keys, tokens, `.env` files, client phone numbers, personal emails, or private contracts.
- Keep `renders/`, `cloud_chunks/`, `node_modules/`, and generated `.wav` stems gitignored (regenerate deterministically).
- Install `git lfs install` before committing large `.wav`, `.mp4`, `.blend`, `.glb`, `.hdr`, or `.exr` assets (tracked in `.gitattributes`).

---

## 3. Distilled 3D Realism Standards (Quality Bar)

This repo combines **Remotion 4 + Three.js / React Three Fiber** (`src/`) for deterministic video assembly and an optional **Blender 4.x Cycles** pipeline (`blender_pipeline/`) for cinema-grade hero renders.

### Priority Order (Asset-First Phase)
1. **Vehicles (Immediate Fix — Highest Complaint):** Replace blocky primitive geometry in `src/surat/SuratVehicles.tsx` with accurate 1:1 proportional replicas of real Surat/Indian vehicles:
   - **CNG Auto-Rickshaw (GJ-05, Bajaj RE style):** sculpted curved front cowl, angled tubular frame, ribbed arched canvas canopy, hollow open sides, driver handlebar/meter/headlamp bezel/wipers/mirrors, rear engine hood & lights, front fork suspension, spoked/bolted rims, realistic wear & rubber tires seated flush at `y = 0`.
   - **Commuter Scooter (Activa-class):** tapered leg shield apron, curved side body panels, stepped seat, handlebar cowl, clear headlight lens, mirrors, pillion grab rail, floorboard texture, kickstand lean, exhaust guard.
   - **Indian Motorcycle (Splendor / Classic-class):** sculpted fuel tank, tubular frame, engine fins, exhaust pipe, spoked wheels, fork tubes, round/cowled headlamp, rear shock springs, mudguards, mirrors.
   - **Compact Indian Sedan (Dzire / Swift-class):** smooth sculpted profile & hood/trunk curves (no box hull!), recessed wheel arches, bumpers/grille, multi-element headlamps & taillights, A/B/C pillars with flush reflective glass, subtle interior seats/dashboard, alloy spokes, clearcoat paint + subtle road dirt.
2. **Surroundings, Scale & Shaders (`src/surat/`):** Expand the Surat street into a bigger, continuous, natural environment with zero exposed world edges:
   - Deeper street corridors, cross-lanes, mid-rise Surat buildings, balconies, shutters, shop awnings, varied facades, and layered skyline.
   - Natural neem/gulmohar foliage cards, overhead electrical wires, transformer/meter boxes, weathered curbs, puddles with Fresnel reflections, road patches, tea-stall micro-details.
   - Validate roughness, metalness, and IOR values against real-world data (`physicallybased.info`) and use CC0 PBR maps (`AmbientCG`) where external textures are added (always verify license).
3. **Human Characters (`src/lifeInMotion/characterSystem.tsx`, `src/surat/SuratCharacters.tsx`, `blender_pipeline/`):**
   - Never treat cylindrical/boxy mannequins as finished photorealistic humans.
   - In Three.js previz: upgrade proportions, tapered/lathed limbs, shoulders/neck/head silhouettes, hands/footwear, clothing variation, grounded feet, natural breathing/walk arcs (no foot sliding).
   - For close-up photorealistic hero humans (Blender/GPU pipeline): prioritize **face anatomy, eyes (cornea refraction, sclera, tear line), skin SSS + T-zone roughness variation, strand hair/brows/lashes, pattern-fitted cloth folds, and Rigify/mocap natural weight shifts**.
4. **4th-Wall Breaking Cinematography & Flexible Branding:**
   - Intentional lens focal lengths (35mm–50mm), dolly/push-in/orbit/whip-transition camera choreography driven strictly by `useCurrentFrame()` and `fps`.
   - Zero hardcoded client branding inside 3D scenes; `ModularHeader`, `FourthWallHook`, and `SignatureEndCard` must accept drop-in logo images, banners, titles, and copy for both **Portrait (9:16)** and **Landscape (16:9)**.

---

## 4. Open-Source Tool Research Candidates (Evaluate — Do NOT Blind-Install)

Before integrating any external 3D tool on the workstation, verify repo activity, Blender version compatibility, license, dependencies, and Python/CLI/MCP automation, and record results in `DOCUMENTATION/TOOL_COMPATIBILITY_MATRIX.md`.

| Tool | Repo / Source | Role to Evaluate |
| --- | --- | --- |
| **MPFB2** | `github.com/makehumancommunity/mpfb2` | Human base mesh, anatomy, eyes, hair, Rigify inside Blender 4.2+ (primary hero character candidate) |
| **Humanoit** | `github.com/azakhary/humanoit` | Browser-based face/body sculpting, strand hair grooming, pattern-based clothing & sewing |
| **MakeHuman** | `github.com/makehumancommunity/makehuman` | Standalone human creator (only adopt if it adds value beyond MPFB2) |
| **Bob** | `github.com/bndrwe/bob` | AI-oriented procedural modeling/path-tracing/CLI/MCP preview engine (compare against Blender; do not replace Blender blindly) |
| **Physically Based API** | `physicallybased.info` / `github.com/AntonPalmqvist/physically-based-api` | Real-world IOR, roughness, metalness, albedo validation database |
| **AmbientCG** | `ambientcg.com` | CC0 PBR texture sets & HDRIs (check resolution & disk budget) |
| **Blender MCP** | `github.com/ahujasid/blender-mcp` | Live Blender bridge for Poly Haven/Sketchfab/automation (verify on GPU PC) |

---

## 5. Mandatory Visual QA Loop & Strict Engineering Rules

Every asset/scene change MUST follow:
```text
IMPLEMENT → TYPECHECK → RENDER STILLS/SLICE → VISUALLY INSPECT → LIST DEFECTS → FIX TOP DEFECTS → RE-RENDER → COMMIT
```

- **No fake implementations:** Never claim a tool, MCP bridge, shader, or export works unless tested.
- **No hiding defects:** Never angle the camera away to hide broken geometry, floating tires, clipped feet, or empty horizons.
- **Determinism:** All Three.js/Remotion animation uses `useCurrentFrame()` and `fps` — never `Date.now()`, `Math.random()`, or `useFrame(delta)`.
- **No premature optimization or destructive overwrites:** Keep existing working compositions (`WrapperScene3D`, `PropsShowcase3D`, `DiagnosticTimeline2D`, `ALifeInMotion`, `SuratStreet3D`) compiling and intact.
- **Verify exports:** Reopen any exported `.glb`/`.fbx`/`.mp4` before calling it done.
- **Check licenses:** Record source & license before adding any third-party mesh, HDRI, font, or audio WAV.
