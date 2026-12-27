# Domain Stage 3 Detail & Craft Criteria: `architecture`

Use these criteria to plan (Stage 2) and strictly self-evaluate (Stage 3) high-craft detailing for an **Architectural Structure** (pavilions, temples, chapels, villas, towers, halls, bridges).

## Mandatory High-Craft Stage 3 Upgrades (Generic Across All Architectural Styles!)
1. **Real 3D Roof Surface Craft & Ridge Ornaments**:
   - Upgrade smooth Stage 1 roof shells with authentic 3D architectural roofing:
     - For polygonal/sweeping East Asian or classical hip roofs -> add **`kit.roofTileCourses(...)`** (real 3D radial cylindrical tile ribs + instanced eave end-cap roundels), corner ridge ornaments/finials, and **`kit.makeArchPBR('roofTile')`** textured slate/clay roofing on the shell!
     - For European pitched/slate roofs -> add ridge cresting, standing seams or overlapping tile PBR (`kit.makeArchPBR('roofTile')`), bargeboards, and eaves fascia trim.
2. **Structural Brackets, Exposed Rafters & Ornamental Entablature**:
   - Under eaves & entablatures: add multi-stepped 3D bracket clusters (dougong / carved corbels), exposed under-eave soffit rafters radiating cleanly beneath roof overhangs, and ornamental frieze/beam bands using **`kit.makeArchPBR('paintedFrieze')`** or carved stone moldings!
3. **Masonry, Timber & Opening Trim Craft (`texturedMaterials >= 3`)**:
   - Upgrade Stage 1 plinths, walls, stairs, and columns in-place via `baseGroup.traverse(...)` with **`kit.makeArchPBR('stoneAshlar')`** (chiseled ashlar masonry with mortar lines + bump) and **`kit.makeArchPBR('lacquerWood')`** (grained lacquered timber).
   - Add crisp opening details: carved column base moldings (plinth bases), decorative window tracery/lattice mullions, spandrel brackets, recessed door panels/hardware, or interior focal fixtures (e.g., suspended hexagonal palace lantern inside a pavilion, altar/bell inside a chapel) strictly respecting `keepClearZones`!
4. **All-Around Architectural Integrity**:
   - Front, rear, sides, roof overhead, and under-eave views must all exhibit cohesive structural craft with ZERO blocked entrances/stairs and ZERO floating ornaments.

## Stage 3 Visual Audit Scores & Auto-Fail Red Flags (All 4 must be >= 7.5 to pass!)
1. **`roofAndOrnamentCraft` (Roof Tile Courses, Ridges & Finial Ornaments, >= 7.5)**:
   - Roofs show real 3D tile courses/seams, eave roundels/trim, crisp ridge crests/finials, and textured roof PBR (no smooth untextured grey plastic roof!).
   - **AUTO-FAIL (<= 5.5)** if roofs remain bare smooth untextured shells or if tile courses float/clip awkwardly!
2. **`entablatureAndStructuralDetail` (Brackets, Corbels, Rafters & Beam Detailing, >= 7.5)**:
   - Rich multi-stepped brackets/corbels, exposed soffit rafters, and textured painted/carved entablature clearly bridge columns/walls to roof overhangs.
   - **AUTO-FAIL (<= 6.0)** if under-eave zones remain bare flat boxes!
3. **`masonryTimberAndOpenings` (Masonry/Timber Normal Relief & Opening Details, >= 7.5)**:
   - Plinth/walls/stairs show crisp ashlar stone bump, columns/beams show wood grain (`texturedMaterials >= 3`), and openings/balustrades gain refined tracery/mullions/trim without blocking any entrance!
   - **AUTO-FAIL (<= 6.0)** if any ornament/fixture blocks a doorway/stair in `keepClearZones`!
4. **`cleanIntegrationAndDiagnostics` (Zero Errors, Zero Floating & Architectural Cohesion, >= 7.5)**:
   - `floatingCount == 0`, `nanMeshes == []`, `runtimeErrors == []`, `|groundOffsetY| <= 0.015`, dramatic collector-grade leap over Stage 1 blockout.
