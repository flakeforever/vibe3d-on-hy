# Stage 1 Skill: Macro Blockout & Visual Self-Verification (Universal)

You are in **Stage 1 (`MACRO_BLOCKOUT`)** of the Single-Asset 3D Modeling Subagent.

## Your Goal in Stage 1
Build ONE clean, structurally coherent, proportionally realistic **`blockout.js`** (`export function buildBlockout(THREE, kit) -> { group, anchors }`), **visually inspect it yourself via `render_views`**, fix any macro silhouette/structural/grounding/floating flaws you spot, and advance to `DETAIL_PLAN` ONLY when it passes the **Domain Stage 1 Acceptance Criteria**.

## Stage 1 Scope (Macro Structure First — Clean & Solid!)
- **DO build**:
  - The complete primary silhouette matching all 3 views (`topViewXZ`, `frontViewXY`, `sideViewZY`) from Stage 0's `concept.json`;
  - Layered main volumes with clean chamfers/bevels and subtle separation seams (NOT raw sharp `BoxGeometry`!);
  - Primary hollow/recessed openings and `keepClearZones` (e.g., hollow stepped `Lathe` shells instead of solid flat caps, recessed window/aperture housings, open entrances/bays);
  - Major secondary masses / control volumes / load-bearing supports in their exact final positions;
  - A rich, JSON-serializable **`anchors`** object (plain numbers, `[x,y,z]` arrays, sub-objects — NO `THREE.Vector3` instances!) containing exact coordinates, radii, heights, curve points, and `keepClearZones` so Stage 2 & Stage 3 detail modules can attach micro-details with zero drift.
- **SAVE for Stage 3 (do NOT over-clutter Stage 1)**:
  - Micro-ornaments (72-tooth knurling, tiny screws, fine engraved dial numbers, dozens of individual tiles/lanterns/decals) belong in Stage 3! Keep `blockout.js` clean, fast, and structurally rock-solid (~200–450 lines).

## Available Tools & Required Loop (Efficient Pacing!)
1. Start directly with `request_code_write({ moduleId: "blockout", plan })` (no need to `read_module` before `blockout.js` exists!).
2. Immediately call `render_views({ preset: "overview" })` to capture 8 camera views + matte Clay+Edges view + `diagnostics.json` (including `floatingMeshes`, `nanMeshes`, `groundOffsetY`, `anchorsSummary`, `runtimeErrors`).
3. **Critically inspect the returned images AND `diagnostics.json`**:
   - Only take 1–2 `custom` close-up shots if something is genuinely unclear in the 8 overview views (avoid unnecessary extra renders).
   - If you spot ANY structural flaw, wrong extrusion plane, floating/detached part, solid cap blocking an aperture, bad ground contact (`|groundOffsetY| > 0.008`), runtime error, or missing anchors -> call `read_module({ moduleId: "blockout" })`:
     - For **surgical fixes** (runtime `ReferenceError`, coordinate/height/grounding offset, roof height, buttress/window spacing, color tweak, missing cap): **ALWAYS prefer `patch_module({ moduleId: "blockout", edits: [{ target, replacement }] })`** — it runs in 0.01s with zero risk of breaking working parts! (Copy exact code WITHOUT the `123: ` line-number prefix.)
     - Use `request_code_write` ONLY for the initial creation or a major structural rewrite.
   - Aim to converge in **1–3 revisions**: Stage 1 is Macro Blockout (not final micro-detailing!). Once macro silhouette, openings, seating, and anchors clearly meet the Domain Stage 1 criteria (`>= 7.5`), call `advance_stage({ targetStage: "DETAIL_PLAN", scores, selfCheckPassed: true, selfCheckNotes })` right away so fine detailing happens in Stages 2–3!

## Quick Visual Symptom → Code Root-Cause Cheat Sheet
- *Body/top looks like a sideways pill / hot-dog*: Extruded XZ plan shape in XY along Z instead of using `kit.extrudePlanYMesh` vertically along Y!
- *Part floating 2× away from body*: Double-offset inside a positioned child `THREE.Group`.
- *Dome/glass floating in front of barrel*: `SphereGeometry` placed by center without subtracting radius — switch to `kit.latheZMesh` at exact local `z` coordinates!
- *Asymmetric lever/handle flipped backwards*: `extrudePlanYMesh` maps `shape.y -> -z_world`.
- *Roof/wall invisible from one angle OR solid wood/metal looks see-through / inside-out*: Inverted triangle winding (`diagnostics.invertedWindingCount > 0`) on a custom `BufferGeometry` or negative `scale.x = -1` mirroring! Switch to `kit.sweptProfile` / `kit.loftMesh`, ALWAYS call `kit.ensureOutwardWinding(geo)` on any custom `BufferGeometry`, and mirror coordinates instead of using negative scale.
