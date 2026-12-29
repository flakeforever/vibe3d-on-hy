# Vibe3D on Hy

**Wish-style, training-free single-asset 3D-as-Code modeling studio tailored for Hy4.1 Flash — turn a single casual sentence into collector-grade Three.js models via domain-classified skills, a parametric CAD kit, and closed-loop visual self-audit.**

![Node.js >= 18](docs/badges/node.svg)
![Zero npm Dependencies](docs/badges/zero-deps.svg)
![Tailored for Hy4.1 Flash](docs/badges/hy41-flash.svg)
![Three.js WebGL](docs/badges/threejs.svg)
![OpenAI Compatible API](docs/badges/openai-api.svg)

---

## Showcase — Autonomous Single-Asset Modeling

> **Single-Sentence Wish Prompt:** *"A classic 19th-century steam locomotive engine with slatted cowcatcher, spoked driving wheels and side connecting rods, horizontal boiler with smokestack and brass domes, front headlamp, and open-windowed cab"* *(no dimensions, no coordinates, no Three.js instructions)*
> **Model Used:** `Hy4.1-flash-EXL3-2.74bpw` (local EXL3 2.74bpw quantized checkpoint)
> Modeled end-to-end inside the Vibe3D WebUI (followed by a few casual natural-language visual revisions to refine wheel spacing, rail track gauge alignment & curved-hull seating) — **zero manual coding** and **no model post-training**.

<table>
  <tr>
    <th width="50%">Stage 1 — Macro Blockout & Proportion Audit</th>
    <th width="50%">Stage 3 — Final Modular Detail Build</th>
  </tr>
  <tr>
    <td><img src="docs/images/train_stage1.png" alt="Steam Locomotive Stage 1 Macro Blockout" /></td>
    <td><img src="docs/images/train_stage3_hero.png" alt="Steam Locomotive Stage 3 Final Detail" /></td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/train_stage3_multiview.png" alt="Steam Locomotive 4-View Shaded Inspection" width="100%" />
</p>

<p align="center">
  <sub>
    <b>Verified Diagnostics:</b> 2,222 meshes · 553,548 triangles · 49 procedural PBR & canvas textures · 0 floating parts · 0 runtime errors · Ground offset: 0.000
  </sub>
</p>

---

## Why Vibe3D on Hy?

Modern multimodal reasoning LLMs already possess strong spatial reasoning and code-generation abilities, yet **one-shot prompt-to-3D code generation** hits two stubborn walls:
- If you give a short, casual prompt, the model tends to take geometric shortcuts (primitive boxes/spheres, blank faces, missing back sides).
- Trying to compensate by hand-writing massive, ultra-detailed technical prompts still suffers from blind coordinate drift because the model never *sees* its own render.

**Vibe3D on Hy makes "wish-style" 3D modeling actually work — with no model post-training required.** Just state what you want in a single casual sentence (no CAD specs, dimensions, or material lists required), and whenever you want to polish or adjust the finished result, a casual follow-up prompt or hand-drawn redline screenshot handles targeted refinements effortlessly. Built and calibrated specifically for **Hy4.1 Flash**, the agent autonomously expands your wish into a complete structural blueprint and iterates until it looks right through four lightweight layers:

1. **Staged Engineering Pipeline** — Separates *domain triage*, *macro blockout*, *modular detail planning*, and *high-craft detailing* so global proportions are locked before fine details are added.
2. **Domain-Classified Skills** — Modular Markdown playbooks that encode domain-specific structural logic, craftsmanship conventions, and quantitative acceptance rubrics.
3. **Universal Parametric CAD Kit** — Reusable Three.js builders for chamfered profiles, stepped lathes, multi-section lofts, mitered/spline tubes, instanced foliage, tileable procedural PBR maps, and crisp 512×512 canvas dials/engravings.
4. **Closed-Loop Visual Self-Audit** — Headless Chrome/Edge renders 8-view grids and custom close-ups after every iteration, feeding real screenshots and mesh diagnostics (floating count, grounding, NaN checks, runtime errors) back to the model until every criterion passes.

---

## Why Model-Specific Calibration?

Rather than relying on generic, one-size-fits-all prompting, **Vibe3D on Hy is intentionally engineered and calibrated for Hy4.1 Flash**. Designing the agent harness around one target model's exact behavior delivers clear practical advantages:

- **Matched Reasoning / Coding Split** — Visual inspection, spatial planning, and tool decisions run with `reasoning_effort: "high"`, while full-file Three.js generation runs on a dedicated streaming channel with `reasoning_effort: "none"`. This maximizes KV-cache reuse, avoids reasoning-token cutoffs on large modules, and keeps turn latency predictable.
- **Empirical Skill & CAD Kit Co-Design** — Instead of bloated generic instructions, every rule in `skills/` and every helper in `lib/generic_cad_kit.mjs` directly addresses real geometric and visual edge cases observed during iterative testing on Hy4.1 Flash.
- **Strong Results Even Under Heavy Quantization** — Tight harness calibration unlocks collector-grade, multi-hundred-mesh 3D assets even on heavily quantized local weights (as shown in the `EXL3 2.74bpw` showcase above), with zero post-training and zero cloud dependency.
- **Portable Architecture** — Although tuned out of the box for **Hy4.1 Flash**, the runtime talks to any OpenAI-compatible multimodal `/v1/chat/completions` endpoint, and all skills live in plain Markdown files editable in the WebUI—making it easy to re-calibrate for other reasoning/vision models.

---

## Supported Asset Domains

In **Stage 0**, the agent automatically classifies each prompt into one of **6 single-asset domains** and loads its dedicated Stage 1 (blockout) & Stage 3 (detailing) skill criteria:

| Domain ID | Category | Typical Assets | Key Craft & Engineering Checks |
| :--- | :--- | :--- | :--- |
| `hard_surface_product` | **Industrial & Consumer Products** | Cameras, espresso machines, watches, audio gear, lamps | 3-view silhouette consistency, hollow apertures/recesses, readable dials/plaques, micro-fasteners, finished rear faces |
| `architecture` | **Architecture & Structures** | Pavilions, chapels, bridges, gates, towers, lanterns | Gravity load paths (roof → beams → columns → plinth), polygon roof alignment, real 3D tile courses, open circulation clearances |
| `organic_botanical` | **Organic & Botanical Forms** | Bonsai, gnarled trees, rockwork, flowers, stylized flora | Tapered branching rhythm, instanced leaf/needle clusters (no primitive spheres/cones), fissured bark & soil normal relief |
| `furniture_interior` | **Furniture & Interior Pieces** | Armchairs, tables, cabinets, sofas, fixtures, ceramics | Human-scale ergonomic proportions, believable joinery thickness, flush 4-leg grounding, unobstructed usable surfaces |
| `mechanical_vehicle` | **Mechanical Vehicles & Assemblies** | Scooters, cars, locomotives, aircraft, drones, mechs | Strict left-right symmetry, contoured hulls (Loft), even wheel/skid grounding on `y = 0`, unobstructed wheel-well/joint clearances |
| `terrain_environment` | **Terrain & Site Bases** | Courtyard plots, rocky bases, terraced islands, walkways | Sculpted double-sided terrain mass, tileable multi-octave PBR rock/soil, clean borders & explicit flat `buildPads` anchors |

---

## How the Pipeline Works

```text
User Prompt (+ Optional Style Reference Images)
  │
  ▼
Stage 0: Domain Triage & Concept ──► Auto-classifies domain + generates 3-view concept card
  │
  ▼
Stage 1: Macro Blockout Loop     ──► Writes blockout.js + exports spatial anchors
  │                                  Renders 8-view Shaded/Clay/Wireframe + diagnostics
  │                                  Self-audits & revises until domain Stage 1 criteria pass
  ▼
Stage 2: Detail Decomposition    ──► Splits asset into 3–5 non-overlapping detail modules
  │
  ▼
Stage 3: High-Craft Detail Loop  ──► Builds detail_*.js anchored to Stage 1 coordinates
  │                                  Renders hero + multi-view + custom rear/detail close-ups
  │                                  Applies surgical patches until FINAL_PASS
  ▼
Interactive Visual Revision      ──► Draw red/green annotations on any 3D screenshot + casual feedback
  │                                  Agent reads exact modules, patches surgically, re-renders to verify
  ▼
One-Click Standalone HTML Export ──► Portable, self-contained .html 3D showcase (zero server required)
```

---

## Key Features

- **Wish-Style Prompting & Casual Revisions** — Start with a single natural sentence (no sprawling engineering prompts needed) and refine Stage 1 blockouts or Stage 3 models with casual feedback or a quick hand-drawn red circle on any 3D angle.
- **Optional External Vision Critic & Token Ledger** — Keep 99%+ of heavy code generation on your local Hy4.1 Flash while optionally enabling an external vision API (per-job checkbox in WebUI or `--use-critic` in CLI) to audit Stage 1, Stage 3, and revision renders (~0.5% token share, zero code sent). Full Builder vs. Critic token usage is logged to `token_usage.json` and displayed live in the WebUI.
- **Automated Solid-Shell Geometry QA** — Programmatic headless checks catch floating parts, NaN geometry, grounding drift, negative-scale mirroring, and inverted/inside-out triangle winding (`invertedWindingCount`), backed by outward-guaranteed CAD builders (`kit.sweptProfile`, `kit.loftMesh`, `kit.ensureOutwardWinding`).
- **Zero External npm Dependencies** — Built purely on Node.js (`>= 18`) standard libraries + Three.js ES modules.
- **Full-Featured Dark WebUI** — Live 4-stage pipeline stepper, real-time SSE reasoning/build log stream, embedded interactive Three.js viewport (`Stage 1 / Stage 3` switcher, `Shaded / Clay / Wireframe`), and multi-view render gallery.
- **Built-in Redline Screenshot Annotator** — Capture any angle from the 3D viewport, circle or point to issues with red/green brushes (with Undo), and let the model patch the exact source modules.
- **Live Domain Skills Editor** — Inspect and customize workflow instructions, CAD Kit API docs, and domain acceptance checklists directly in the browser.
- **Standalone HTML Export** — Package any finished single asset into a single portable `.html` file you can share or open locally with a double-click.

---

## Quick Start

### Prerequisites
1. **Node.js >= 18** (Node 20 or 24 recommended)
2. **Google Chrome**, **Microsoft Edge**, or **Chromium** installed locally (for headless WebGL rendering)
3. Any **OpenAI-compatible `/v1/chat/completions` API** supporting **tool calling (`tools`) + vision image inputs** (supports `reasoning_effort` for reasoning models)

### Launch the WebUI
```bash
git clone https://github.com/flakeforever/vibe3d-on-hy.git
cd vibe3d-on-hy
npm start
# or: node server.mjs
```

Open **`http://127.0.0.1:3460`** in your browser:
1. Click the **API pill** in the top-right corner, configure your `Base URL`, `API Key`, `Model ID`, and `reasoning_effort`, then click **Test API Connection** and **Save**.
2. Click **+ New Asset**, pick one of the 6 starter templates or write your own prompt, and launch **Stage 0 → Stage 1** (fast structure check) or **Stage 0 → Stage 3** (full collector-grade build).
3. Orbit the finished asset in the embedded 3D viewport, refine any detail using **Capture 3D View & Redline**, or click **Export HTML** to download a standalone showcase.

---

## CLI Usage (Optional)

```bash
# Run full Stage 0 -> Stage 3 single-asset pipeline (add --use-critic for External Vision Critic QA)
node core/run_subagent.mjs \
  --name espresso_01 \
  --prompt "A vintage Italian semi-automatic espresso machine with dual pressure gauges and E61 group head" \
  --stop-after stage3

# Guide style consistency with reference image(s)
node core/run_subagent.mjs \
  --name lantern_01 \
  --prompt "Classical hexagonal carved bluestone garden lantern" \
  --ref-image "./style_ref.png" \
  --stop-after stage3

# Interactive visual revision (works on both Stage 1 blockouts and Stage 3 models)
node core/run_subagent.mjs \
  --name espresso_01 \
  --feedback "Rotate the right pressure gauge dial markings upright." \
  --image "./redline.jpg"
```

### Environment Variable Overrides
`VIBE3D_BASE_URL` · `VIBE3D_API_KEY` · `VIBE3D_MODEL` · `VIBE3D_REASONING_EFFORT` · `VIBE3D_BROWSER_PATH` · `VIBE3D_CRITIC_BASE_URL` · `VIBE3D_CRITIC_API_KEY` · `VIBE3D_CRITIC_MODEL` · `VIBE3D_CRITIC_REASONING_EFFORT` · `PORT`

---

## Project Structure

```text
vibe3d-on-hy/
├── package.json                # Zero external dependencies (npm start)
├── config.default.json         # Safe default config template (local edits saved to gitignored config.json)
├── server.mjs                  # WebUI host, REST API, SSE job stream & headless capture endpoint
├── core/
│   ├── config_store.mjs        # Dynamic config loader/saver with env overrides
│   ├── domains.mjs             # 6-domain single-asset taxonomy
│   ├── llm_client.mjs          # OpenAI-compatible reasoning + streaming code-gen client
│   ├── renderer_tool.mjs       # Headless Chrome/Edge WebGL multi-view capture tool
│   ├── run_subagent.mjs        # Stage 0 -> 1 -> 2 -> 3 + interactive revision state machine
│   └── export_html.mjs         # Self-contained single-asset HTML exporter
├── lib/
│   └── generic_cad_kit.mjs     # Universal parametric 3D CAD & procedural PBR library
├── skills/                     # Workflow skills, CAD Kit API reference & 6-domain Stage 1/3 criteria
├── public/
│   ├── index.html              # WebUI studio (pipeline stepper, SSE logs, redline canvas annotator)
│   └── viewer.html             # Embedded Three.js viewport & headless render engine
├── docs/images/                # README showcase renders
└── runs/                       # Generated single-asset outputs (gitignored)
```
