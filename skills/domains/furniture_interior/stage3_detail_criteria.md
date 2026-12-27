# Domain Stage 3 Detail Criteria: `furniture_interior`

Upgrade your graduated Stage 1 Furniture / Interior Fixture blockout into a **craftsman-grade joinery & upholstery showcase** while preserving all Stage 1 seating/ergonomic clearances and `groundOffsetY == 0`!

## Core Craft Standards (ALL Required)
1. **In-Place Procedural Wood / Fabric / Hardware PBR Upgrades**:
   - Upgrade Stage 1 timber legs, rails, aprons, and tabletops with directional wood-grain PBR (`kit.makeOrganicPBR('timber', ...)` or custom fine wood grain `map` + `bumpMap`).
   - Upgrade upholstered cushions/backrests with subtle woven linen/leather grain PBR (`makeCanvasTex` weave + bumpMap), piped seam beading (`kit.tubePath`), or subtle tufted button indents.
2. **Real Joinery, Moldings & Hardware Craft**:
   - Add carved mortise-and-tenon stretchers, chamfered apron moldings, brass corner brackets, recessed drawer pulls/escutcheons, slotted brass micro-screws (`kit.slottedScrew`), and protective brass ferrules/glides at leg tips.
   - Ensure drawers, shelves, and lamp shades retain real hollow depth and recessed shadows.
3. **All-Around 360° Finish**:
   - Finish back panels, underside frame bracing, and leg joints cleanly — zero raw untextured back faces or floating hardware.

## Evaluation Metrics (ALL >= 7.5 to graduate Stage 3)
1. **`woodworkAndMaterialCraft` (>= 7.5)**: Rich directional timber grain, woven/leather surface relief, crisp chamfered moldings, zero plastic look.
2. **`joineryAndHardwareDetail` (>= 7.5)**: Believable mortise/stretcher structure, brass pulls/ferrules/fasteners, piped seams or tufted upholstery.
3. **`ergonomicAndClearanceIntegrity` (>= 7.5)**: Preserves Stage 1 proportions, knee/seat clearances, and level grounding (`groundOffsetY == 0`).
4. **`cleanIntegrationAndDiagnostics` (>= 7.5)**: Zero errors, zero NaN, `floatingCount == 0`, `texturedMaterials >= 2`.
