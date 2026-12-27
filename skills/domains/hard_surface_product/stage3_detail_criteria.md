# Domain Stage 3 Detail & Craft Criteria: `hard_surface_product`

Use these criteria to plan (Stage 2) and strictly self-evaluate (Stage 3) high-craft detailing for a **Hard-Surface Precision Product** (cameras, espresso machines, watches, instruments, audio gear, tools, optical devices).

## Mandatory High-Craft Stage 3 Upgrades (Generic Across All Precision Products!)
1. **Crisp Engraved Graphics, Scales, Dials & Brand/Model Markings (`texturedMaterials >= 3`)**:
   - Every rotary dial, gauge, meter, bezel ring, or barrel scale MUST display crisp, readable procedural `CanvasTexture` graduations, numerals, index markers, and accent indicators (using `kit.dialFace`, `kit.polarRingFace`, or `kit.cylindricalLabelBand` with `512×512` high-contrast artwork — NEVER leave functional dials, gauges, or bezels blank!).
   - Add subtle engraved/printed typography, model/serial script, indicator arrows, or status icons where authentic for the product class.
2. **Internal Depth & Precision Mechanical Sub-Components**:
   - Inside hollow optical/mechanical bores or windowed housings: add genuine internal structure (e.g., overlapping `kit.irisBlades` aperture/diaphragm leaves, multi-element AR-tinted coated glass lenses with retaining rings, recessed optical prisms/Fresnel ribbed glazing, or internal gauge needles + glass covers).
   - Add fine ergonomic & mechanical secondary parts: chamfered locking tabs, selector/preview levers, knurled collars, threaded cable/port sockets, hinged latches, eyelet rings, rubber/knurled grip sleeves, and vent louvers.
3. **Real 3D Fasteners, Micro-Hardware & Seam Discipline**:
   - Place subtle, realistically scaled 3D fasteners (`kit.slottedScrew`, recessed hex/socket pins, bayonet/flange alignment dots) at authentic structural joints (flanges, side plates, hinges, top/bottom covers).
   - Eliminate any micro-gaps, floating trim, or Z-fighting plaques; ensure rear and underside views (e.g., back door latches, reminder dials, rear vents, tripod/base sockets, serial plates) have the same craft standard as the hero front!
4. **Material Contrast & Specular Realism**:
   - Contrast brushed satin metal, mirror chrome highlights, deep matte cavities, textured elastomer/leather grips, warm brass/copper accents, and tinted AR-coated glass so close-up views (#1, #7, #8 + rear custom view) read like a collector-grade industrial product.

## Stage 3 Visual Audit Scores & Auto-Fail Red Flags (All 4 must be >= 7.5 to pass!)
1. **`graphicsAndDialCraft` (Dial Scales, Engraving Textures & Legibility, >= 7.5)**:
   - Rotary dials, bezel rings, barrel scales, gauges, and plaques show crisp, properly oriented, legible procedural markings (`texturedMaterials >= 3`).
   - **AUTO-FAIL (<= 5.5)** if primary dials/bezels/gauges remain blank solid colors, if text is mirrored/clipped/garbled, or if Z-fighting flickers across any dial/plaque!
2. **`mechanicalAndOpticalDepth` (Internal Mechanical/Optical Depth & Micro-Structure, >= 7.5)**:
   - Recessed apertures, optics, and mechanisms show genuine layered internal depth (iris/baffles/AR tint/needles/ribbed glass) and crisp secondary controls/levers.
   - **AUTO-FAIL (<= 6.0)** if optical bores or gauges look like flat opaque stickers, or if any detail module obstructs a `keepClearZone`!
3. **`fastenersAndAllAroundFinish` (Micro-Fasteners & All-Around Rear/Top Finish, >= 7.5)**:
   - Real 3D screws/pins/dots/eyelets/hinges seated cleanly at structural joints; top, side, and rear faces (verified via custom rear close-up!) match front hero quality.
   - **AUTO-FAIL (<= 6.0)** if rear/side panels are bare slabs or if any screw/trim floats or clips awkwardly!
4. **`cleanIntegrationAndDiagnostics` (Zero Clipping, Zero Errors & Overall Craftsmanship, >= 7.5)**:
   - `floatingCount == 0`, `nanMeshes == []`, `runtimeErrors == []`, `|groundOffsetY| <= 0.015`, cohesive industrial aesthetic with clear visual jump over Stage 1 blockout.
