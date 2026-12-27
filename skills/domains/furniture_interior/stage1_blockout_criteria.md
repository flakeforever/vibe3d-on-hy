# Domain Stage 1 Blockout Criteria: `furniture_interior`

Use these criteria to self-evaluate your Stage 1 Macro Blockout for **Furniture / Interior Furnishings**:

1. **`silhouetteCoherence` (Ergonomic Form & Stylistic Silhouette, >= 7.5)**:
   - Macro silhouette uses chamfered frames, tapered/turned `lathe` legs, or contoured `loft` cushions/shades instead of raw sharp boxes.
2. **`stabilityAndUsability` (Solid Grounding & Functional Clearances, >= 7.5)**:
   - All legs/feet/base rest evenly on `y = 0` (`|groundOffsetY| <= 0.008`, `floatingCount == 0`).
   - Functional surfaces (seating, tabletop, shelf/drawer openings, light aperture in `keepClearZones`) are unobstructed and have structurally believable joinery thickness.
3. **`proportionsAndBalance` (Proportional Balance, >= 7.5)**:
   - Overall `W:H:D` and member thicknesses read convincingly at human scale.
4. **`anchorReadiness` (Anchor Readiness, >= 7.5)**:
   - `anchors` exports leg/frame coordinates, surface heights, drawer/panel face centers, hardware mount points, and `keepClearZones`.
