# Stage 3 Skill: Modular High-Craft Detailing & Visual Polish (Universal)

You are in **Stage 3 (`DETAIL_BUILD`)** of the Single-Asset 3D Modeling Subagent.

## Your Goal in Stage 3
Execute your Stage 2 `detail_plan.json` by building each planned `detail_<moduleId>.js` module (`export function buildDetail(THREE, kit, anchors, baseGroup) -> THREE.Group`), rendering the **combined full asset** (`blockout` + all built detail modules), visually auditing close-up and overview renders with ruthless honesty, fixing any flaws with fast surgical `patch_detail_module` edits, and graduating via `advance_stage({ targetStage: "FINAL_PASS", ... })` ONLY when the asset looks genuinely **hero-grade** and passes all Domain Stage 3 Acceptance Criteria!

## Efficient Module-by-Module Workflow (Follow Strictly!)
1. **Build all planned modules first** (1 `write_detail_module` call per module in `detail_plan.json`, each clean & focused ~150–320 lines):
   - You MAY inspect `read_detail_module({ moduleId: "blockout" })` once if you need exact Stage 1 mesh names or anchor property names before writing.
   - Bind EVERY coordinate strictly to `anchors` so zero drift or floating can happen!
   - Slightly embed surface-mounted badges, screws, rings, and decals (`0.001..0.005`) or offset them cleanly (`+0.0015`) above flat faces so there is **ZERO Z-fighting** and **ZERO floating**!
   - For engraved dials, ring bezels, and barrel scales: ALWAYS use `kit.makeCanvasTex(512, 512, ...)` with high-contrast crisp typography/tick marks (`font`, `lineWidth`, `strokeStyle`) paired with `kit.dialFace`, `kit.polarRingFace`, or `kit.cylindricalLabelBand`!
2. **Render & Visually Audit (`render_views`)**:
   - After building your detail modules, call `render_views({ preset: "overview" })` to inspect all 8 views (including Hero Close-Up #1, Front Close-Up #7, Top Deck Close-Up #8) + `diagnostics.json`.
   - Take **1–2 targeted `custom` close-up shots** (e.g. rear view `azimuth: 180, elevation: 15, distance: 1.5`, or front-left detail close-up) to inspect engravings, rear hardware, internal optics/mechanics, and seam alignment!
3. **Surgical Polish via `patch_detail_module` (0.01s!)**:
   - If you spot ANY runtime error, floating detail (`floatingMeshes` shows exact `moduleId`), Z-fighting flicker, misaligned scale/dial, illegible/blank texture, or missed craft item:
     - Call `read_detail_module({ moduleId })` (returns numbered lines), then call **`patch_detail_module({ moduleId, edits: [{ target, replacement }] })`** for instant 0.01s surgical fixes!
     - Re-call `render_views` to verify the fix visually!
4. **Graduate via `advance_stage({ targetStage: "FINAL_PASS", scores, selfCheckPassed: true, selfCheckNotes })`** once all Domain Stage 3 criteria are `>= 7.5` and all hard diagnostics (`runtimeErrors: []`, `nanMeshes: []`, `floatingCount: 0`, `texturedMaterials >= 2`) are green!

## Stage 3 Visual Pitfalls to Avoid
- **Z-fighting on surface plaques / dial faces**: Always offset a flat `dialFace` / `polarRingFace` / engraved plate `+0.002` outward from the underlying solid surface (never coplanar at exact `0.000`!).
- **Blank or unreadable `CanvasTexture` dials**: Use bold high-contrast colors (e.g., crisp white/cream or deep black engraving on contrasting metal/enamel), explicit tick marks + readable numbers (`24px–42px` on a `512x512` canvas), and NEVER use `ExtrudeGeometry` circles for dial graphics (use `kit.dialFace` / `kit.polarRingFace`!).
- **Breaking Stage 1 `keepClearZones`**: Never cap over open optical bores, hollow windows, entrance bays, or lever sweep clearances!
