# Domain Stage 1 Blockout Criteria: `architecture`

Use these criteria to build and strictly self-evaluate your Stage 1 Macro Blockout for an **Architectural Structure** (pavilions, temples, chapels, villas, towers, lighthouses, bridges, halls).

## Stage 1 vs Stage 2–3 Scope Boundary
- **Stage 1 (`MACRO_BLOCKOUT`) owns**: strict plan-polygon alignment across foundation/columns/entablature/roofs, authentic roof curvature & watertight thick shells, convincing structural load path (plinth → columns/walls → substantial lintel/beam/bracket entablature → roof), unobstructed entrances/stairs/openings, clean span-fitted balustrades & window frames, and complete `anchors`.
- **Stage 2–3 (`DETAIL_BUILD`) owns** (do NOT waste Stage 1 turns hand-coding hundreds of individual tiles!): individual roof tile courses, ornate carved dougong micro-blocks, roof ridge beasts, masonry brick bump maps, and hanging interior ornaments.

## Mandatory Architectural Macro-Form Standards (Use `kit` Builders!)
1. **Watertight Authentic Roofs & Angled Walls — NEVER Hand-Code Raw Curved Roof `BufferGeometry`!**:
   - For polygonal/hipped/pyramidal/conical/sweeping roofs, ALWAYS use `kit.polygonalRoof({ sides, rInner, rOuter, yBottom, yTop, concave, eaveLift, thickness, ridgeRadius, phaseAngle, ... })` (`concave = 0` for straight European hip/pyramid spires; `concave = 0.22..0.32` for authentic concave swooping East Asian roofs). **Set `rInner: 0` for EVERY pointed spire, steeple, pyramid, or top-tier roof** (NEVER leave an open hollow chimney/bucket top on a pointed spire!).
   - For **ALL** vertical walls with window/door cutouts (front, back, left, right, AND angled/polygonal wings/apses/bay windows), ALWAYS use `kit.wallSpan({ start, end, height, thickness, holes, ... })` — NEVER manually rotate `extrudeZMesh` for side walls!
   - For rectangular pitched roofs, use ONE clean continuous `kit.gableRoof(...)` centered over the main hall centerline (its underside sits at `y = 0` at `±width/2`, so place `gableRoof.position.y = wallTopY`). When a taller solid tower or chimney intersects a corner of the pitched roof, let the tower shaft rise cleanly through the continuous roof instead of carving jagged split roof patches.
   - **Complete Roofing & Tier-to-Tier Continuity**: EVERY enclosed building wing, hall, tower, or apse MUST have a watertight roof cap (NEVER leave an open roofless apse, wing, or triangular gable gap!). When an upper roof or clerestory drum sits above a lower roof collar, make `rInner` tightly embrace the upper wall at `yTop` so ZERO gap appears.
   - **Wall-Element Non-Collision**: Along any exterior wall, stagger buttresses/pilasters/columns cleanly **between** window and door openings (strictly separated coordinates along the wall — NEVER place a buttress across a window!). Align main portals, steps, and gable rose/oculus windows cleanly with their gable centerline.
2. **Convincing Load Path & Entablature Band**:
   - Every roof must transfer load visually through a substantial **entablature / tie-beam / frieze / bracket band** (`height >= 0.06..0.10`) seated firmly on top of the columns or walls — NEVER drop a massive roof directly onto thin bare posts with an empty gap!
   - Ground the foundation/plinth and exterior stairs solidly at `y = 0` (`|groundOffsetY| <= 0.01`, `floatingCount == 0`). Use `kit.staircase(...)` for clean grounded entrance steps.
3. **Clean Span-Fitted Openings & Frames — ZERO Protruding Pickets or Blocked Entrances**:
   - Keep EVERY entrance, doorway, stair, and open passage in `keepClearZones` 100% unobstructed.
   - Use `kit.bayFrame({ start, end, height, style: 'balustrade'|'lattice', ... })` for balustrades, railings, and lattice windows so vertical mullions stay mathematically clamped inside the top and bottom rails (NEVER poking out above the handrail!).

## Visual Audit Scores & Auto-Fail Red Flags (All 4 must be >= 7.5 to pass!)
Inspect every rendered angle ruthlessly. If ANY Auto-Fail Red Flag is visible, cap that score below `6.0` and fix it before advancing:

1. **`silhouetteAndRoofForm` (Architectural Form, Polygon Alignment & Roof Curvature, >= 7.5)**:
   - Plan polygon/footprint is strictly consistent across plinth, columns, entablature, drum, and roofs; ALL wings/apses/towers have complete watertight roofs with crisp creases and authentic slope/curvature.
   - **AUTO-FAIL (<= 5.0)** if ANY side wall or angled wall sticks out **90° sideways like airplane wings / radial fins** or leaves a hall side open/hollow, if a pointed spire/steeple/upper roof has an **open hollow chimney/bucket top** (forgot `rInner: 0`!), if a wall/cornice pokes through a sloping roof plane, if ANY gable/wing/apse has an open roofless hole or misaligned off-center roof ridge, if a concave/pitched roof bulges into a convex mushroom dome, or if facet boundary flaps/collar gaps appear!
2. **`loadPathAndCirculation` (Structural Load Path, Facade Clearances & Entry Circulation, >= 7.5)**:
   - Solid load path from roof → substantial beam/frieze/bracket entablature → columns/walls → grounded plinth (`y = 0`, `floatingCount == 0`); all entrances/stairs genuinely open and aligned; buttresses/pilasters cleanly staggered between windows.
   - **AUTO-FAIL (<= 6.0)** if any entrance/stairway is fenced or blocked, if a buttress/pilaster overlaps or blocks a window/door opening, OR if a heavy roof sits directly on bare spindly columns with no substantial beam/entablature transition!
3. **`proportionsAndFrameCraft` (Tier Proportions & Structural Framing Craft, >= 7.5)**:
   - Harmonious width-to-height ratio, tier tapering, plinth proportion, and clean balustrade/window framing.
   - **AUTO-FAIL (<= 6.0)** if balustrade spindles/pickets poke out above the top rail, or if stairs/plinth/columns misalign!
4. **`anchorReadiness` (Detail Anchor Readiness, >= 7.5)**:
   - `anchors` exports exact plinth heights, column base/top `[x,y,z]` arrays, roof `eaveVertices` & `collarVertices`, bay spans, `openBayIndices`, and `keepClearZones`.
