# Domain Stage 1 Blockout Criteria: `mechanical_vehicle`

Use these criteria to self-evaluate your Stage 1 Macro Blockout for a **Mechanical Vehicle / Electromechanical Assembly**:

1. **`silhouetteCoherence` (Contoured Hull & 3-View Silhouette, >= 7.5)**:
   - Main chassis/hull/fuselage uses contoured `loftMesh` / `extrudePlanYMesh` / `lathe` volumes (NOT a crude sharp box).
   - Left-right symmetry is crisp and consistent.
2. **`groundingAndClearances` (Even Grounding, Axle Spacing & Curved-Hull Seating, >= 7.5)**:
   - All wheels, tracks, skids, or landing gear touch `y = 0` evenly (`|groundOffsetY| <= 0.01`, `floatingCount == 0`).
   - **Adjacent Axle Spacing & Track Alignment**: Inline wheels on the same side MUST satisfy `|axisPos_i - axisPos_j| >= R_i + R_j + clearance` (at least `1.08 * (R_i + R_j)` including tire flanges) — adjacent wheel rims must NEVER touch or overlap! Multi-axle rail vehicles and standard wheeled vehicles must also share consistent left/right track gauge (`|x|`) across front and rear axles unless explicitly staggered by design.
   - **Curved-Hull Saddle Seating**: Fixtures mounted on cylindrical or contoured hulls (domes, stacks, fairings, turrets, nacelles) MUST sink their base collars/skirts below the curved shoulder chord (`baseY <= axisY + sqrt(hullR^2 - rBase^2) - 0.005`) so their outer edges seat flush with zero visible gaps from side views.
   - Wheel wells, rotor arcs, cockpit glazing, and articulation joints (`keepClearZones`) have clean mechanical clearance with zero clipping.
3. **`proportionsAndBalance` (Massing Proportions & Mechanical Logic, >= 7.5)**:
   - Wheelbase/wingspan/limb-to-body ratios look balanced and mechanically connected via visible chassis/axles/mounts.
4. **`anchorReadiness` (Anchor Readiness, >= 7.5)**:
   - `anchors` exports hull bounds, wheel/rotor/joint center `[x,y,z]` arrays, cockpit/light/exhaust mount points, and `keepClearZones`.
