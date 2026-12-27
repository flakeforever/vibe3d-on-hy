# Domain Stage 3 Detail Criteria: `mechanical_vehicle`

Upgrade your graduated Stage 1 Mechanical / Vehicle blockout into a **collector-grade scale-model engineering showcase** while preserving Stage 1 wheel/chassis clearances and `groundOffsetY == 0`!

## Core Craft Standards (ALL Required)
1. **Real Mechanical & Wheel-Well Depth**:
   - Add multi-spoke rims, brake calipers/rotors, tire sidewall tread & lettering (`kit.polarRingFace` / `kit.knurledRing`), suspension coil springs/shocks (`kit.tubePath`), lug nuts, exhaust pipes, and recessed radiator grilles or louvered vents.
2. **Crisp Instrumentation, Headlights & Livery Graphics**:
   - Upgrade headlamps/taillamps with recessed parabolic reflectors (`kit.latheZMesh`), optical lens glass, and bezel trim rings.
   - Add legible cockpit/dashboard gauges (`kit.dialFace`), license plates / serial badges / side trim strips, and crisp `kit.slottedScrew` / rivet rows along body seams (`makeCanvasTex` + `bumpMap`).
3. **Painted Metal & Industrial PBR Contrast**:
   - Differentiate clear-coated body enamel (`makePaintedMetal`), brushed steel/chrome bumpers, matte vulcanized rubber tires, tinted cabin glazing, and weathered dark steel underbody.

## Evaluation Metrics (ALL >= 7.5 to graduate Stage 3)
1. **`drivetrainAndWheelCraft` (>= 7.5)**: Detailed wheel hubs, treaded tires, brakes, suspension, and undercarriage depth with zero tire-fender clipping.
2. **`opticsAndSurfaceGraphics` (>= 7.5)**: Recessed multi-layer lamps, readable badges/dials/plates, panel-line relief and riveted/bolted mechanical trim.
3. **`materialContrastAndAllAroundFinish` (>= 7.5)**: Cohesive 360° finish across front, sides, rear, cockpit, and underside.
4. **`cleanIntegrationAndDiagnostics` (>= 7.5)**: Zero errors, zero NaN, `floatingCount == 0`, `texturedMaterials >= 2`, `groundOffsetY == 0`.
