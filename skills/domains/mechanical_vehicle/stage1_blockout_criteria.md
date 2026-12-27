# Domain Stage 1 Blockout Criteria: `mechanical_vehicle`

Use these criteria to self-evaluate your Stage 1 Macro Blockout for a **Mechanical Vehicle / Electromechanical Assembly**:

1. **`silhouetteCoherence` (Contoured Hull & 3-View Silhouette, >= 7.5)**:
   - Main chassis/hull/fuselage uses contoured `loftMesh` / `extrudePlanYMesh` / `lathe` volumes (NOT a crude sharp box).
   - Left-right symmetry is crisp and consistent.
2. **`groundingAndClearances` (Even Grounding & Motion Clearances, >= 7.5)**:
   - All wheels, tracks, skids, or landing gear touch `y = 0` evenly (`|groundOffsetY| <= 0.01`, `floatingCount == 0`).
   - Wheel wells, rotor arcs, cockpit glazing, and articulation joints (`keepClearZones`) have clean mechanical clearance with zero clipping.
3. **`proportionsAndBalance` (Massing Proportions & Mechanical Logic, >= 7.5)**:
   - Wheelbase/wingspan/limb-to-body ratios look balanced and mechanically connected via visible chassis/axles/mounts.
4. **`anchorReadiness` (Anchor Readiness, >= 7.5)**:
   - `anchors` exports hull bounds, wheel/rotor/joint center `[x,y,z]` arrays, cockpit/light/exhaust mount points, and `keepClearZones`.
