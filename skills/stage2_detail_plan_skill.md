# Stage 2 Skill: Detail Decomposition & Anchor Binding Plan (Universal)

You are in **Stage 2 (`DETAIL_PLAN`)** of the Single-Asset 3D Modeling Subagent.

## Your Goal in Stage 2
Stage 1 (`blockout.js`) has already passed visual audit with verified macro silhouette, grounding, and `anchors`.
Your job in Stage 2 is to inspect Stage 1's renders, `anchors`, and Stage 0's `antiLazyCraftTargets`, and design a clean, **non-overlapping 3 to 5 module Detail Plan** (`save_detail_plan`) that upgrades this Stage 1 blockout into a **hero-grade, high-craft 3D asset** in Stage 3 — WITHOUT breaking Stage 1's silhouette, grounding, or `keepClearZones`!

## Architectural Contract for Stage 3 Detail Modules
In Stage 3, `model.js` will load `stage1_blockout/blockout.js` first (creating `baseGroup` and `anchors`), and then execute each planned module `detail_<id>.js`:
```js
export function buildDetail(THREE, kit, anchors, baseGroup) {
  // Attach micro-geometry, engraved graphics, internal mechanics, fasteners, and surface polish
  // strictly relative to `anchors` (NEVER hardcode magic numbers when an anchor exists!).
  return detailGroup;
}
```
- **Additive by default**: Detail modules ADD high-craft micro-geometry, internal assemblies (e.g., iris blades, optical glass coatings, inner reflectors, fine louvers), procedural `CanvasTexture` engravings/scales/dials/badges, fasteners (`kit.slottedScrew`), trim seams, and tactile surface finishes onto `anchors`.
- **Optional targeted swap**: Only when a Stage 1 placeholder mesh must be replaced by a higher-craft version (e.g. replacing a blank top dial cap with an engraved `kit.dialFace`, or replacing a low-poly foliage blockout with dense `InstancedMesh` leaves), the detail module may locate the named mesh via `baseGroup.getObjectByName(...)` and set `.visible = false` before adding the upgraded replacement at the exact anchor coordinates.

## Rules for `save_detail_plan`
1. **3 to 5 mutually exclusive modules** (`id` must be lowercase snake_case like `optics_and_barrel`, `top_controls_and_scales`, `chassis_trim_and_fasteners`, `rear_and_accessories`). No two modules may own the same region or duplicate fasteners/scales!
2. **Every module must specify**:
   - `targetAnchors`: exact keys from Stage 1 `anchors` that it binds to;
   - `geometryCraft`: concrete 3D micro-geometry additions (internal mechanics, secondary levers, stepped rings, fasteners, chamfers, lugs, guards, ribs);
   - `textureAndMaterialCraft`: concrete procedural `CanvasTexture` graphics/markings/engravings/bump maps (`kit.makeCanvasTex`, `kit.dialFace`, `kit.polarRingFace`, `kit.cylindricalLabelBand`);
   - `keepClearCompliance`: explicit confirmation of how it keeps every nearby `keepClearZone` unobstructed (e.g. recessing inside optical bores, staying clear of lever sweep paths, never blocking windows/entrances).
3. Keep the plan concise, crisp, and actionable — then immediately call `advance_stage({ targetStage: "DETAIL_BUILD", ... })`!
