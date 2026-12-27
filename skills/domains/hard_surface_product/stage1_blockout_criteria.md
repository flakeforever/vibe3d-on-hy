# Domain Stage 1 Blockout Criteria: `hard_surface_product`

Use these criteria to self-evaluate your Stage 1 Macro Blockout for a **Precision Hard-Surface / Industrial Product**:

1. **`silhouetteCoherence` (3-View Silhouette Authenticity, >= 7.5)**:
   - Top (XZ), Front (XY), and Side (ZY) views clearly match the Stage 0 concept card.
   - Main housing uses the true extrusion axis (e.g., horizontal rounded-end/stadium/beveled plan extruded along Y, NOT a hot-dog/boxy extrusion error) with clean panel separation steps.
2. **`apertureAndRecessIntegrity` (Hollow Aperture & Recess Integrity, >= 7.5)**:
   - Primary optical barrels, nozzles, cavities, vents, or recessed panels are genuinely hollow/recessed (built via stepped `latheZMesh`/`latheYMesh` or `recessedPanel`), NEVER plugged with flat solid cylinder caps or flat painted planes.
   - All `keepClearZones` remain unobstructed.
3. **`mechanicalSeatingAndProportions` (Mechanical Seating & Proportions, >= 7.5)**:
   - Every attached sub-volume (barrel, dials, levers, handle, brackets, base feet) overlaps its parent cleanly with zero floating pieces (`floatingCount == 0`) and rests evenly on `y = 0` (`|groundOffsetY| <= 0.008`).
   - Primary-to-secondary volume proportions look purposeful and engineered (not clumsy primitive blocks).
4. **`anchorReadiness` (Anchor Readiness, >= 7.5)**:
   - `anchors` exports exact numeric coordinates/dimensions for: main chassis planes (`frontZ`, `backZ`, `topY`, `baseY`), focal mechanism center/axis/extents, control mount positions, recessed window centers/sizes, and `keepClearZones`.
