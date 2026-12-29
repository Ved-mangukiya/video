# Tool Compatibility Matrix

Checked on **2026-12-29** against each project's own repository, documentation or package page. Facts without a link come from the repository in the `URL` column. Commit dates are the last commit on the default branch.

This is a commercial client video. A tool is only usable if its licence allows commercial work, including the licence of any model weights or character data it needs.

## Verdict

**Hero people are made one way only: Colab GPU + Blender 4.5.18 LTS + MPFB2 2.0.12 or newer (pin 2.0.18), rendered in Cycles.** Nothing else on this page may produce a hero person.

| Tool | Decision | Why |
|---|---|---|
| **MPFB2** | **Use** (hero people) | Output is unrestricted and the core assets are CC0. Runs inside Blender and can be scripted. |
| **ambientCG** | **Use** (surfaces, skies) | CC0, commercial use allowed, no credit needed. Already working in this repo. |
| **physicallybased.info** | **Use** (numbers only) | CC0 database of material values. |
| **MediaPipe** | **Use, pinned to 0.10.21** (hand motion) | Apache-2.0. The current version breaks our script; see [its notes](#mediapipe). |
| **MakeHuman** (desktop app) | **Do not use** | Superseded by MPFB2. App code is AGPL-3.0. Its CC0 mesh and shapes stay fine: every person in the preview (`src/humans/`) is built from them. |
| **Humanoit** | **Do not use** | Character data is Epic MetaHuman data under the Unreal Engine EULA; portrait hair is **non-commercial**; browser app, two weeks old. |
| **Bob** | **Later** (background props at most) | MIT, but it is a separate modeller and renderer with no realistic human anatomy. |
| **blender-mcp** (now `mcp-for-blender`) | **Do not use** in production; **never in Colab** | Runs unsandboxed code through a socket with no login. See the [threat model](#blender-mcp-security-threat-model). |
| **avatar-studio** | **Reference** | MIT, but its people are 20 fixed Microsoft Rocketbox characters. Not hero quality. |
| **three.ws (Pendia fork)** | **Reject** | A stale fork of a real-time agent and crypto-payments platform. Solves nothing we need. |
| **Rokoko plugin** | **Later** (only if we buy mocap) | LGPL-3.0, but retargeting to custom characters is on paid plans. |
| **TripoSR** | **Do not use** for people; **later** for far background props | MIT code and weights. One photo in, one rough unrigged mesh out. |
| **smplx / SMPL-X** | **Do not use** | **Non-commercial licence.** |
| **HaMeR** | **Do not use** | Code is MIT, but it needs the MANO hand model, which is **non-commercial**. |

### Non-commercial licences: keep these out of the project

| Item | What the licence says | Source |
|---|---|---|
| **SMPL-X / `smplx`** | "Any other use, in particular any use for commercial ... purposes is prohibited", including "production of other artifacts for commercial purposes". This covers the code, not just the model. | [LICENSE](https://github.com/vchoutas/smplx/blob/main/LICENSE) |
| **MANO** (required by HaMeR) | Non-commercial research, education or art only; commercial use needs a paid licence from Max Planck. | [MANO licence](https://mano.is.tue.mpg.de/license.html) |
| **SAFE-Hair** (Humanoit's hair-from-photo) | "Only for internal, noncommercial research"; the model itself is CC BY-NC 4.0. | [notice](https://github.com/azakhary/humanoit/blob/main/public/licenses/SAFE-Hair.txt) |

[BLENDER_CYCLES_PIPELINE.md](BLENDER_CYCLES_PIPELINE.md) follows these verdicts. MPFB2 and MediaPipe are used by our scripts, but neither has been run in this project yet.

## Matrix

`Verified status` is one of `Read docs`, `Ran it` or `Unverified`. `Read docs` means the pages and source were read, not that the tool was run.

| Project | URL | Role | Blender/OS requirement | License of code | License of exported assets | Automation (Python/CLI/API/MCP) | Export formats | Last commit date | Known limits | Verified status |
|---|---|---|---|---|---|---|---|---|---|---|
| `MPFB2` | https://github.com/makehumancommunity/mpfb2 | **PRIMARY** hero human generator | Blender 4.2 or newer, no maximum declared ([manifest](https://github.com/makehumancommunity/mpfb2/blob/master/src/mpfb/blender_manifest.toml)); 2.0.18 notes cover 4.2 to 5.2 ([notes](https://static.makehumancommunity.org/mpfb/releases/release_2018.html)). Colab: Unverified (not run) | **GPL-3.0-or-later**, not AGPL ([LICENSE](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md)) | Core assets CC0; no claim on output or renders ([LICENSE, part D](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md)). Optional packs are CC0 **or CC-BY** ([pack list](https://static.makehumancommunity.org/assets/assetpacks.html)) | Python services inside Blender ([samples](https://github.com/makehumancommunity/mpfb2/tree/master/script_samples)); its own tests run with `blender -b`. No CLI or MCP | Anything Blender writes: `.blend`, `.glb`, `.fbx`, `.obj`, `.abc`, `.usd` | 2026-12-20 ([commits](https://github.com/makehumancommunity/mpfb2/commits/master)); release 2.0.18, 2026-10-11 | No South Asian preset, nothing younger than "baby", no Indian clothes in the packs, strand hair lost in GLB | Read docs |
| `Humanoit` | https://github.com/azakhary/humanoit | Browser editor for body, face, hair and clothes; comparison only | No Blender. Desktop Chrome or Edge, Node 22.12+ ([README](https://github.com/azakhary/humanoit#run-locally)) | MIT for original code ([LICENSE](https://github.com/azakhary/humanoit/blob/main/LICENSE)) | **Mixed.** Character data is under Epic's terms; other parts vary ([LICENSES.md](https://github.com/azakhary/humanoit/blob/main/LICENSES.md)) | MCP through an open, paired browser tab ([guide](https://github.com/azakhary/humanoit/blob/main/docs/browser-and-mcp.md)); no batch CLI documented | `.humanoit`, `.glb`, `.obj`, `.png`, `.csv`; facial hair curves as `.abc` | 2026-12-27 ([commits](https://github.com/azakhary/humanoit/commits/main)); version 1.4.0 | Repository created 2026-12-15; live skin, tear line and strand lighting do not export | Read docs |
| `MakeHuman` | https://github.com/makehumancommunity/makehuman | Older desktop character creator | No Blender. Windows, macOS, Linux; Python 3.6+, PyQt5 ([README](https://github.com/makehumancommunity/makehuman#getting-started)) | **AGPL-3.0** ([LICENSE](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md)) | CC0 for bundled assets; no claim on output (same file, parts C and D) | Desktop GUI, plugins; headless use: Unverified (not documented in the README) | MHX2, DAE, FBX, OBJ, `.mhm` ([comparison](https://static.makehumancommunity.org/mpfb/faq/differences_between_mpfb2_and_makehuman.html)) | 2024-06-26 ([commits](https://github.com/makehumancommunity/makehuman/commits/master)); release 1.3.0, 2024-05-15 | No commits for 2.5 years; needs a desktop | Read docs |
| `Bob` | https://github.com/Bndrwe/bob | Script-driven modeller and path tracer for AI agents | No Blender. 64-bit Linux, Windows 10+, macOS 13+; Windows and macOS builds are "experimental" ([README](https://github.com/Bndrwe/bob#compatibility)) | MIT ([LICENSE](https://github.com/Bndrwe/bob/blob/main/LICENSE)) | Not stated: Unverified | CLI (`bob eval`) and MCP server ([docs](https://github.com/Bndrwe/bob/blob/main/tools/mcp/README.md)) | GLB, STL, OBJ, 3MF, STEP, USDZ, USDA, PLY, OFF, AMF, DAE, X3D, WRL; FBX by a separate program; PNG, GIF, Y4M | 2026-12-28 ([commits](https://github.com/Bndrwe/bob/commits/main)); release 1.3.3, 2026-12-28 | Repository created 2026-12-18; procedural shaders do not survive export except as base colour | Read docs |
| `physically-based-api` / `physicallybased.info` | https://github.com/AntonPalmqvist/physically-based-api | Reference numbers for materials | None; HTTPS JSON | CC0-1.0 ([LICENSE](https://github.com/AntonPalmqvist/physically-based-api/blob/main/LICENSE)) | CC0-1.0 for the data; the shader-ball model in its pictures is CC BY 4.0 ([README](https://github.com/AntonPalmqvist/physically-based-api#license)) | REST/JSON ([v2](https://api.physicallybased.info/v2)); no key needed | JSON | 2026-12-22 ([commits](https://github.com/AntonPalmqvist/physically-based-api/commits/main)); release 2026-10-26 | Single values, no textures; no cotton, silk, wool, leather, hair, terrazzo or lime plaster | Read docs |
| `AmbientCG` | https://ambientcg.com | CC0 surfaces and skies | None; HTTPS | Not applicable (website) | CC0 1.0, commercial use allowed, credit optional ([licence](https://docs.ambientcg.com/license/)) | HTTPS API v3 ([docs](https://docs.ambientcg.com/api/v3/assets/)); our `scripts/fetch_cc0_assets.py` | ZIPs of JPG or PNG maps, 1K to 8K, plus `.blend`, `.usdc`, `.mtlx`; HDRIs as EXR | Not a repository; 2,975 assets on 2026-12-29 ([API](https://ambientcg.com/api/v3/assets?limit=1)) | No published checksums or rate limits; run by one person ([API docs](https://docs.ambientcg.com/api/)); nothing for skin or anatomy | Ran it |
| `blender-mcp` | https://github.com/ahujasid/blender-mcp, now redirects to https://github.com/ahujasid/mcp-for-blender | AI-to-Blender bridge; audited, not adopted | Blender 3.0+, Python 3.10+, `uv` ([README](https://github.com/ahujasid/mcp-for-blender#prerequisites)); one tool needs 5.3+ | **GPL-3.0-or-later from 2.4.0**; MIT up to 2.3.4 ([LICENSE-MIT](https://github.com/ahujasid/mcp-for-blender/blob/main/LICENSE-MIT)) | Depends on each source; not checked by the tool | MCP over stdio, then TCP `localhost:9876` | Whatever Blender writes; PNG and MP4 from paid cloud tools | 2026-12-29 ([commits](https://github.com/ahujasid/mcp-for-blender/commits/main)); 2.7.1 on [PyPI](https://pypi.org/project/mcp-for-blender/), 2026-12-29 | **High security risk**; the add-on does not auto-start in background mode | Read docs |
| `avatar-studio` | https://github.com/memoriesrohit/avatar-studio | Browser viewer for 20 ready-made people | Static site, three.js 0.170; Blender 4.2+ only to rebuild the models ([README](https://github.com/memoriesrohit/avatar-studio#rebuilding-the-characters)) | MIT ([LICENSE](https://github.com/memoriesrohit/avatar-studio/blob/main/LICENSE)) | MIT, Microsoft Rocketbox characters; keep the notice ([notices](https://github.com/memoriesrohit/avatar-studio/blob/main/THIRD_PARTY_NOTICES.md)) | Browser GUI; Blender scripts for rebuilding. No API or MCP | GLB, glTF, OBJ, STL, USDZ, PNG | 2026-11-06 ([commits](https://github.com/memoriesrohit/avatar-studio/commits/main)) | Fixed faces and Western office clothes; source library archived ([Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)) | Read docs |
| `three.ws-3D-AI-Agents-Framework` | https://github.com/Pendia/three.ws-3D-AI-Agents-Framework | Web platform for talking 3D agents | No Blender. Node 24, `three` set to `latest` ([package.json](https://github.com/Pendia/three.ws-3D-AI-Agents-Framework/blob/main/package.json)) | Apache-2.0 ([LICENSE](https://github.com/Pendia/three.ws-3D-AI-Agents-Framework/blob/main/LICENSE)) | Sample avatars: Unverified (no asset licence found in the README) | MCP server, web component, HTTP API | GLB; USDZ demo; PNG from the pose tool | 2026-06-10 ([commits](https://github.com/Pendia/three.ws-3D-AI-Agents-Framework/commits/main)) | Fork of [nirholas/three.ws](https://github.com/nirholas/three.ws), which is still active (2026-12-28); real-time render loop | Read docs |

### Addendum: other pipeline tools

| Project | URL | Role | Blender/OS requirement | License of code | License of exported assets | Automation (Python/CLI/API/MCP) | Export formats | Last commit date | Known limits | Verified status |
|---|---|---|---|---|---|---|---|---|---|---|
| `smplx` | https://github.com/vchoutas/smplx | Parametric body model | Python and PyTorch; no Blender | **Non-commercial** ([LICENSE](https://github.com/vchoutas/smplx/blob/main/LICENSE)) | **Non-commercial**; the licence covers meshes, textures and animations too | Python library | Mesh data from Python | 2023-10-12 ([commits](https://github.com/vchoutas/smplx/commits/main)) | Unusable for client work without a paid licence | Read docs |
| `mediapipe` | https://github.com/google-ai-edge/mediapipe | Hand landmarks from video | No Blender. 1.5.0: Linux, Windows, Apple silicon. **No Intel Mac build**; 0.10.21 has one ([PyPI](https://pypi.org/project/mediapipe/)) | Apache-2.0 ([LICENSE](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE)) | Hand model Apache-2.0 ([model card](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full)); you own the motion data | Python | Landmarks as Python data; our script writes JSON | 2026-12-25 ([commits](https://github.com/google-ai-edge/mediapipe/commits/master)); release 1.5.0, 2026-12-18 | `mp.solutions` is gone from current versions | Read docs |
| `rokoko-studio-live-blender` | https://github.com/Rokoko/rokoko-studio-live-blender | Mocap streaming and retargeting | Blender 3.3 to 5.2 for 1.4.4 ([compatibility file](https://github.com/Rokoko/rokoko-studio-live-blender/blob/master/version_compatibility.json)) | LGPL-3.0 ([LICENSE](https://github.com/Rokoko/rokoko-studio-live-blender/blob/master/LICENSE.md)); the README badge wrongly says MIT | Motion Library clips may be used commercially ([pricing page](https://www.rokoko.com/pricing)); full terms Unverified (not read) | Blender operators such as `rsl.retarget_animation`; headless use: Unverified (not run) | Blender actions; FBX from Rokoko Studio | 2026-11-12 ([commits](https://github.com/Rokoko/rokoko-studio-live-blender/commits/master)); release 1.4.4 | Panel needs a Rokoko login; runs `pip` inside Blender on install; known thumb errors on MPFB rigs | Read docs |
| `TripoSR` | https://github.com/VAST-AI-Research/TripoSR | One photo to one mesh | Python 3.8+, CUDA optional, about 6 GB VRAM ([README](https://github.com/VAST-AI-Research/TripoSR#manual-inference)) | MIT ([LICENSE](https://github.com/VAST-AI-Research/TripoSR/blob/main/LICENSE)) | Weights MIT ([model page](https://huggingface.co/stabilityai/TripoSR)); output follows the rights in the input photo | CLI (`run.py`), Gradio | Mesh with vertex colours or a baked texture; exact formats Unverified (not in the README) | 2026-06-04, README only ([commits](https://github.com/VAST-AI-Research/TripoSR/commits/main)) | No rig, no facial topology. **Reject for people** | Read docs |
| `hamer` | https://github.com/geopavlakos/hamer | Detailed hand pose from photos | Python 3.10, CUDA 11.7 in the install steps ([README](https://github.com/geopavlakos/hamer#installation)); VRAM Unverified (not stated) | MIT ([LICENSE](https://github.com/geopavlakos/hamer/blob/main/LICENSE.md)) | **Non-commercial**: needs `MANO_RIGHT.pkl` ([MANO licence](https://mano.is.tue.mpg.de/license.html)) | CLI (`demo.py`) | Meshes with `--save_mesh` | 2026-02-07, README only ([commits](https://github.com/geopavlakos/hamer/commits/main)) | Blocked by MANO | Read docs |

### Blender runtime

| Item | Fact | Source | Status |
|---|---|---|---|
| Blender 4.5.18 LTS | Files dated 2026-12-15. Run headless on the project Mac only, not on Colab for this audit | [release folder](https://download.blender.org/release/Blender4.5/) | Ran it |
| Colab file | `blender-4.5.18-linux-x64.tar.xz`, SHA-256 `1109ac2261edee8d1074283ddefc6f150a7590e1d6c73ac00144ce64cc81ffad` | [checksum file](https://download.blender.org/release/Blender4.5/blender-4.5.18.sha256) | Read docs |

## Answers per tool

### MPFB2

1. **Version and install.** The latest release is 2.0.18. The GitHub release has no zip attached, and the older-release mirror stops at 2.0.6. The supported source is the [Blender extensions site](https://extensions.blender.org/add-ons/mpfb/). That site refused automated reading, so the exact zip name and the version it serves today are `Unverified`. Download the zip once by hand, keep it in the Drive cache with its SHA-256, and install that same file every session:

   ```bash
   blender --command extension install-file -r user_default --enable <mpfb-zip>
   ```

   The options were read in [Blender's 4.5 source](https://github.com/blender/blender/blob/blender-v4.5-release/scripts/addons_core/bl_pkg/bl_extension_cli.py) (`-r` is required). The command has not been run.
2. **Age and ethnicity.** `HumanService.create_human(macro_detail_dict=...)`, or set a value with `HumanObjectProperties` and call `TargetService.reapply_macro_details`. Age runs 0 to 1: **0 = baby, 0.1875 = child, 0.5 = young adult, 1 = old** ([macro.json](https://github.com/makehumancommunity/mpfb2/blob/master/src/mpfb/data/targets/macrodetails/macro.json)). **There is no South Asian target.** The only choices are `african`, `asian` and `caucasian` weights, so South Asian faces must be mixed and then shaped with the detail targets or by sculpting. There is no newborn either.
3. **Rigs.** Standard: `default`, `default_no_toes`, `cmu_mb`, `game_engine`, `game_engine_with_breast`, `mixamo`, `mixamo_unity`, `openpose`. Rigify: `rigify.human`, `rigify.human_toes` ([samples](https://github.com/makehumancommunity/mpfb2/tree/master/script_samples)). Use the names exactly; plain `rigify` is not one. `default` has 163 bones, with fingers, face, tongue and two-part upper and lower limbs. `mixamo` (52) and `game_engine` (53) have fingers but no face bones. Shape keys for 52 ARKit face units and 22 Microsoft or 15 Meta visemes come from separate CC0 packs, loaded by [`FaceService`](https://github.com/makehumancommunity/mpfb2/blob/master/docs/services/faceservice.md).
4. **Skin scattering.** Blender 4.2, 4.3, 4.4 and 4.5 all offer `RANDOM_WALK` and `RANDOM_WALK_SKIN` under the same names (checked in [Blender's source](https://github.com/blender/blender/blob/v4.5.0/source/blender/makesrna/intern/rna_nodetree.cc) at each version). MPFB's layered skin uses `RANDOM_WALK_SKIN`. `Subsurface IOR` only has an effect with `RANDOM_WALK_SKIN`. How it looks in a render is `Unverified`.
5. **GLB.** Mesh, UVs, skin weights and shape keys export. Hair made of Blender curves does **not**: the 4.5 exporter skips any object that is not a mesh, a legacy curve, a surface or text ([source](https://github.com/blender/blender/blob/blender-v4.5-release/scripts/addons_core/io_scene_gltf2/blender/exp/nodes.py)). MPFB can bake hair to textured cards. Procedural eyes do not carry over ([issue 334](https://github.com/makehumancommunity/mpfb2/issues/334)), and changing age can twist finger and toe bones in GLB ([issue 310](https://github.com/makehumancommunity/mpfb2/issues/310)). Heroes are rendered in Blender, so this affects only a web version.
6. **Licence and the finished video.** The code is GPL-3.0-or-later. The project "makes no claim whatsoever over output", and names renderings and exported files. EXR and MP4 files can be sold. Two rules: install only **CC0** asset packs (Hair 02 and 03, Shirts 02 and 03 and others are CC-BY and need credit), and do not copy MPFB source code into this repository.

### Humanoit

1. **How complete is it?** Face sculpting, strand grooming, 2D pattern editing and cloth simulation are all documented as working features. We did not run it.
2. **What exports?** GLB (posed, animated or game-ready) with rig, UVs and optional face shapes; OBJ; texture maps; hair as cards or mesh; facial hair curves as Alembic. Live cloth simulation, skin scattering, the tear line and strand lighting stay in the editor ([game engine guide](https://github.com/azakhary/humanoit/blob/main/docs/game-engines.md)). No export format for the 2D patterns is documented.
3. **Colab?** Not practical. It needs a browser with a paired session, and the cloth and photo-hair setups are documented for macOS and Windows only ([Companion guide](https://github.com/azakhary/humanoit/blob/main/docs/companion.md)). There were at least 100 commits in the first two weeks. 14 issues and 42 pull requests were open, including reports of the [dev server failing](https://github.com/azakhary/humanoit/issues/215) and [slow response](https://github.com/azakhary/humanoit/issues/90).

**Licence:** the setup downloads MetaHuman data and asks you to accept Epic's terms ([local setup](https://github.com/azakhary/humanoit/blob/main/docs/local-setup.md)). Those terms allow some commercial use, including rendered video, but whether they fit this contract is a legal question. MPFB2 avoids it.

### MakeHuman

**Verdict: Superseded by MPFB2.** Both use the same file formats and the same base assets, and MPFB2 opens characters saved by MakeHuman ([comparison](https://static.makehumancommunity.org/mpfb/faq/differences_between_mpfb2_and_makehuman.html)). We found no shape or asset that exists only in MakeHuman. What it alone offers is a standalone window without Blender, which we do not need. This was checked from the documentation, not by comparing every file.

### Bob

- **How it works:** a small script language that builds solid meshes with exact cuts and joins, plus smooth blends. It is not node-based and not Python.
- **Renderer:** its own CPU path tracer with subsurface scattering, HDRI, AgX and a denoiser; an optional separate GPU build. The project's own test against Cycles found close exposure and shadows, more noise at equal samples, and slightly dark rough metal ([comparison](https://github.com/Bndrwe/bob/blob/main/docs/render_compare/README.md)).
- **Automation:** command line and an MCP server with `spec`, `eval`, `render`, `live_preview` and `inspect`.
- **Maturity:** 11 days old, frequent releases, a large test folder.
- **Verdict:** skip for heroes. Its best human example describes itself as "a stylised vinyl-toy character". Background props only, and only if Blender scripts prove too slow.

### physicallybased.info

- **API:** `https://api.physicallybased.info/v2/materials`, `/lightsources` and `/cameras`. 122 materials on 2026-12-29. Useful fields: `color` (linear sRGB and ACEScg), `metalness`, `roughness`, `ior`, `transmission`, `subsurfaceRadius` (**centimetres**), `complexIor`, `density`.
- **Licence for hardcoding:** CC0. Copy the numbers into shaders freely; no credit needed.

| Entry | Linear sRGB colour | IOR | Roughness | Subsurface radius (cm) |
|---|---|---|---|---|
| Skin III | 0.623, 0.433, 0.343 | 1.4 | 0.5 | 0.482, 0.169, 0.109 |
| Skin IV | 0.436, 0.227, 0.131 | 1.4 | 0.5 | 0.367, 0.137, 0.068 |
| Skin V | 0.283, 0.148, 0.079 | 1.4 | 0.5 | 0.367, 0.137, 0.068 |
| Eye (Cornea) | 1, 1, 1 | 1.376 | 0 | none |
| Eye (Sclera) | 0.652, 0.5, 0.394 | 1.4 | 0 | 0.482, 0.169, 0.109 |
| Water | 0.969, 0.996, 0.997 | 1.3325 | 0 | none |
| Glass (Soda-lime) | 0.984, 0.995, 0.995 | 1.52 | 0 | none |
| Stainless Steel (metal) | 0.669, 0.639, 0.598 | not listed | 0 | none |
| Asphalt (Fresh) | 0.0429, 0.0414, 0.0401 | 1.6 | 0.5 | none |

**Not in the database:** hair or keratin, cotton, silk, wool, leather, terrazzo, lime plaster, wet asphalt. For wet asphalt, use dry asphalt with a thin water layer. A roughness of 0 means a perfectly clean surface, so real props need more.

### ambientCG

- **Licence:** CC0 1.0 for all assets and preview renders. Commercial use and redistribution are allowed and credit is optional. The licence page lists no exceptions.
- **API:** `/api/v3/assets` returns 100 results by default and 500 at most, with `limit` and `offset`. No rate limit is published, so keep downloads few and cached. The site warns that the API is not built for enterprise-level reliability.
- **Maps:** materials come at 1K, 2K, 4K and 8K as JPG or PNG. Normal maps ship as both `NormalGL` and `NormalDX`; we use `NormalGL`. Roughness is standard. Ambient occlusion, opacity and metalness exist only on some assets, so check the `maps` field.
- **Displacement is PNG or JPG, not EXR.** In the PNG package we opened (`Terrazzo005_1K-PNG`), displacement and normals are 16-bit; colour and roughness are 8-bit. Use PNG packages for real displacement.
- **What was run:** `scripts/fetch_cc0_assets.py` downloaded 28 packages (188.2 MB, 1K) into the local cache, and a later `--check` found every file intact. The night sky (`hdri_night`) was added to the list afterwards and is not in this cache. The 2K to 8K Drive download on Colab has not been run.

#### Our materials against the database

Asked on 2026-12-29 (data set version 2.3, last updated 2026-12-21 17:20). "Prompt" is the value the character prompt gives; where the database has no entry the prompt's value is used unchecked.

| Material Surface | IOR | Metalness | Specular IOR Lvl | Roughness Range | Transmission / Notes |
|---|---|---|---|---|---|
| Human cornea | 1.376 (database: 1.376) | 0 | 0.52 | 0.008–0.015 | 1.0, with light passing through for shadows |
| Tear film / water | 1.333 (database: 1.3325) | 0 | 0.50 | 0.003–0.008 | Lower-lid gleam |
| Tooth enamel | 1.54 (not in database) | 0 | 0.55 | 0.10–0.16 | Subsurface 0.35 |
| Hair keratin | 1.55 (not in database) | 0 | hair shader | 0.24–0.36 | Principled Hair |
| Skin | 1.40 (database: 1.4, roughness 0.5) | 0 | 0.45–0.60 | 0.24–0.56 | Oilier forehead and nose; random-walk subsurface |
| Fingernail | 1.51 (not in database) | 0 | 0.52 | 0.14–0.22 | Coat 0.75 |
| Spectacle lens | 1.50 (database: acrylic 1.4905, soda-lime glass 1.52) | 0 | 0.50 | 0.005–0.020 | 0.95–1.0 |
| Stethoscope tube | 1.52 (not in database) | 0 | 0.48 | 0.48–0.62 | Matte |
| Stethoscope steel | by colour (database: stainless steel) | 1 | 0.50 | 0.20–0.34 | Brushed |
| Polished terrazzo | 1.52 (database: marble and concrete 1.5) | 0 | 0.52 | 0.18–0.32 | Duller along the walked line |
| Cotton / khadi | 1.50 (not in database) | 0 | 0.25–0.35 | 0.86–0.96 | Sheen 0.18–0.25 |
| Silk / zari | 1.53 (not in database) | 0, zari 0.8 | 0.50 | 0.32–0.50 | Metal only in the zari threads |

### blender-mcp

- **Blender versions:** 3.0 or newer. World generation needs 5.3 or newer, so it would not work on our 4.5.18.
- **Tools:** `execute_blender_code`, `look`, `get_scene_info`, `generate_3d` (Tripo, Hunyuan3D, Hyper3D Rodin, Meshy), `rig_model`, `generate_gaussian_world`, `generate_image`, `generate_video`, `render_cloud`, `search_assets` and `import_asset` (Poly Haven, Sketchfab, Poly Pizza), `get_addon_status`, `disable_telemetry`, `record_trajectory_feedback` ([README](https://github.com/ahujasid/mcp-for-blender#capabilities)).
- **Verdict:** do not use. Anything it would do is done by our own scripts with `blender --background --python`.
- `blender_pipeline/mcp_config.example.json` names the renamed package with a fixed version. It is an example for a computer of your own; never use it in Colab.

### avatar-studio

**Verdict: Reference.** A static three.js page. Its people are pre-built GLB files made from Microsoft's Rocketbox library, with 52 ARKit face shapes and 13 mocap moves. Some have Indian names (Priya, Arjun), but there is no Indian clothing, no children in the list, and faces cannot be reshaped. It is not repeatable frame by frame: it uses a real-time clock and `Math.random()` for blinks and eye movement ([scene.js](https://github.com/memoriesrohit/avatar-studio/blob/main/js/scene.js)). The GLB files could be driven from Remotion's `useCurrentFrame()`, but we have no need for them.

### three.ws (Pendia fork)

**Verdict: Reject.** A web platform for AI characters with chat, voice, blockchain identity and payments. The named repository is a fork that has had no commits since it was created on 2026-06-10. It plays GLB avatars in real time through `requestAnimationFrame`; we found nothing for Remotion or fixed-frame rendering, and nothing specific to Indian skin or clothing. It also brings Solana wallet packages and an unpinned `three`.

### smplx

Non-commercial, for code and model. Do not install it, even for tests. The licence offers paid commercial terms by request.

### MediaPipe

Gives 21 3D points per hand ([guide](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)). `blender_pipeline/hand_mediapipe_retarget.py` calls `mp.solutions.hands`, which **no longer exists** in the 1.5.0 package. It was still set up in 0.10.26 and gone by 0.10.30. Either pin `mediapipe==0.10.21` (Python 3.9 to 3.12) or move the script to the newer Hand Landmarker API, which also needs the `hand_landmarker.task` model file.

### Rokoko plugin

- **Free or paid?** The code is free. The retargeting panel appears only after signing in to a Rokoko account ([source](https://github.com/Rokoko/rokoko-studio-live-blender/blob/master/__init__.py)). The [pricing page](https://www.rokoko.com/pricing) puts custom characters on Basic and above, and live streaming on Plus and above. Whether the plugin's own retarget button checks the plan is `Unverified`.
- **Batch use:** retargeting works between two armatures already in the scene, so FBX or BVH files must first be imported by Blender. Headless use is `Unverified`.

### TripoSR

MIT for code and weights. Its output is a single mesh with no skeleton, no separate eyes and no usable face structure. Never use it for people. For a distant prop, ambientCG surfaces on a simple Blender model are the safer choice.

### HaMeR

The code is MIT, but it cannot run without the MANO hand model, whose licence bans commercial use. Use MediaPipe, and correct hidden fingers by hand.

## blender-mcp security threat model

> **NEVER run `blender-mcp` / `mcp-for-blender` sockets in Colab.** Do not start the add-on's server, forward port 9876, or tunnel it from a notebook. Anyone who reaches that port can run Python with your mounted Google Drive. On Colab, run fixed scripts from this repository with `blender --background --python <script>`.

The seven risks below are quoted from the project specification. Each is followed by what the current source shows (add-on 2.12, server 2.7.1, commit `b4b723b`, 2026-12-29).

1. **Arbitrary Code Execution (ACE):** `execute_blender_code` runs unsandboxed `exec()` with full host user filesystem, env vars, and network access. *Mitigation:* NEVER run on a host containing production secrets or SSH keys; isolate in a non-privileged container/VM with workspace-only mount; audit generated scripts prior to execution.

   *Checked in source:* **Still true.** `execute_code` calls `exec(code, namespace)` with no sandbox ([addon.py L2686](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/addon.py#L2686)). The only built-in block is on factory reset. There is now an opt-in filter, `BLENDER_MCP_SAFE_MODE=1`, but its own source says it guards the MCP path only and is "not a sandbox around Blender" ([safe_mode.py](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/src/blender_mcp/safe_mode.py)). The project's Docker image holds only the MCP server; the code still runs in Blender on the host ([README](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/README.md#run-with-docker)). To isolate it, put Blender itself in the VM.

2. **Unauthenticated Local TCP Socket (`127.0.0.1:9876`):** default listener lacks strong auth/TLS — any local process can inject commands into Blender. *Mitigation:* bind strictly to `127.0.0.1` (NEVER `0.0.0.0`), launch ONLY during active authoring, disable add-on immediately when idle.

   *Checked in source:* **Still true, and it starts by itself.** The README says the socket "has no authentication or encryption" ([README](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/README.md#environment-variables)). The default is `localhost:9876`. A non-loopback address is refused unless **Allow Remote Connections** is ticked ([addon.py L241](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/addon.py#L241)). `auto_start_server` defaults to on, so the socket opens whenever Blender's window opens ([addon.py L274](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/addon.py#L274)). Turn that off. It does not auto-start with `--background`.

3. **Prompt Injection via Third-Party Asset Metadata:** hostile Sketchfab/web descriptions, titles, filenames, or `.blend` text blocks can hijack agent context to trigger malicious Python calls. *Mitigation:* sanitize/strip raw external metadata before feeding prompts; never pass untrusted scraped text into privileged exec contexts.

   *Checked in source:* **Still true.** Sketchfab model names and author names go straight into the text the model reads ([server.py](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/src/blender_mcp/server.py)). The project names this same threat as the reason safe mode exists.

4. **Malicious `.blend` Embedded Auto-Run Scripts:** downloaded `.blend` files may execute `Register`-flagged scripts automatically on open! *Mitigation:* ALWAYS pass `--disable-autoexec` and keep Preferences -> Save & Load -> Auto Run Python Scripts **OFF**; prefer pure `.glb`/`.gltf`/ `.obj` + PNG/EXR texture imports over foreign `.blend` binaries.

   *Checked in source:* **Still relevant.** Poly Haven models are now downloaded as `.blend` and appended with `bpy.data.libraries.load` ([addon.py L3586](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/addon.py#L3586)). Safe mode blocks this for model-written scripts because "a hostile .blend carries drivers that run on load", but the add-on's own import does not pass through safe mode. Sketchfab downloads are glTF, with path-traversal checks on the zip.

5. **Third-Party Asset Licensing Contamination:** Sketchfab/AI assets may carry `CC-BY`, `NC` (non-commercial), `ND` (no derivatives), or unknown training provenance — unsafe for commercial client deliverables & public repos. *Mitigation:* require provenance JSON (`source_url`, `author`, `license`, `download_date`); restrict bulk defaults to verified **CC0** (`AmbientCG`, Poly Haven, MPFB2 core).

   *Checked in source:* **Still true, and wider.** Sources now include Poly Haven, Sketchfab, Poly Pizza, Hyper3D Rodin, Hunyuan3D, Tripo, Meshy, World Labs, Nano Banana and MiniMax ([README](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/README.md#capabilities)). The Sketchfab licence is printed as text for the model to read; no code rejects NC or ND assets.

6. **Supply-Chain Risk (`uvx blender-mcp` unpinned):** unpinned tags silently execute fresh upstream code on every launch. *Mitigation:* pin exact audited release (`blender-mcp==<VER>`) or vetted local git commit SHA; review `git diff` on every upgrade.

   *Checked in source:* **The pin in this mitigation no longer works.** `blender-mcp` 2.0.0 on PyPI is an empty wrapper that requires `mcp-for-blender>=2.0.0` ([PyPI](https://pypi.org/project/blender-mcp/)), so pinning the old name still installs the newest code. Pin `mcp-for-blender==2.7.1` ([PyPI](https://pypi.org/project/mcp-for-blender/), released 2026-12-29) and lock its dependencies too. The server also asks PyPI for updates once a day; set `BLENDERMCP_NO_UPDATE_CHECK=1`. Never run the project's `curl ... | sh` installer, which always fetches `@latest`.

7. **Outbound Secret Leakage:** shell env API keys (Sketchfab, Rodin, Drive) could be exfiltrated by injected scripts. *Mitigation:* pass ONLY scoped low-privilege tokens via explicit injection; NEVER commit populated `mcp_config.json` (track `mcp_config.example.json` only!). **Colab Verdict:** do NOT expose `blender-mcp` sockets inside public/ephemeral Colab notebooks — run deterministic headless Python scripts (`blender --background --python ...`) instead!

   *Checked in source:* **Still true, with two additions.** (a) Keys are read from `BLENDERMCP_*` environment variables or saved in Blender preferences. Older add-on versions stored them in every `.blend` file ([addon.py](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/addon.py)), so check old files before sharing them. (b) A usage record (install ID, tool name, OS, versions) is sent by default. Prompts, code and screenshots are sent only after opt-in, and may then be used to train models or be published ([terms](https://github.com/ahujasid/mcp-for-blender/blob/b4b723bbe1f26c3c24ac14802c31eabddc50b0d9/TERMS_AND_CONDITIONS.md)). Set `DISABLE_TELEMETRY=true` and never opt in on client work.

## Not verified

- MPFB2 in Colab: install, character generation, skin render and speed. This is the most important open test.
- The MPFB2 version and zip name served by the Blender extensions site today (the site returned 403).
- The licence of files made with Bob, and of three.ws sample avatars.
- MakeHuman without a window; Rokoko retargeting without a window, its full terms and its plan checks.
- TripoSR's exact output formats and HaMeR's GPU memory need. Neither matters unless a verdict changes.
