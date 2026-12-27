# Domain Stage 3 Detail & Craft Criteria: `organic_botanical`

Use these criteria to plan (Stage 2) and strictly self-evaluate (Stage 3) high-craft detailing for an **Organic / Botanical / Natural Landscape Asset** (bonsai, trees, shrubs, potted plants, florals, moss gardens, rockeries).

## Mandatory High-Craft Stage 3 Upgrades (Generic Across All Botanical Assets!)
1. **Replace Low-Poly Foliage Placeholders with Dense `THREE.InstancedMesh` Botanical Clusters**:
   - Locate Stage 1's low-poly faceted `organicMassCluster` canopy placeholders in `baseGroup` (by name/traversal) and set their `.visible = false` (keeping `anchors` intact!).
   - Replace EVERY foliage pad/crown with high-density **`kit.foliageCluster({ style, center, radii, count: 400..800, elementSize, colors: [innerDark, midTone, brightTip], flatBottom, seed })`** matching the exact species (`'needle_fan'` for pine/juniper/conifers, `'broadleaf'` for maple/oak/ficus, `'frond'` for ferns/bamboo, `'petal'` for blossoms) so the silhouette transforms from faceted low-poly blocks into lush, ruffled, realistic botanical foliage!
2. **Deep Bark, Deadwood, Soil, Rock & Container Surface Relief (`kit.makeOrganicPBR`, `texturedMaterials >= 3`)**:
   - Upgrade Stage 1's smooth matte base materials directly on `baseGroup` meshes (via `baseGroup.traverse(...)`) AND on new Stage 3 geometry using **`kit.makeOrganicPBR(...)`** (which provides BOTH `map` and `bumpMap`!):
     - Trunk, branches, and surface roots -> furrowed `'bark'` PBR with high `bumpScale` (`0.018..0.028`);
     - Exposed deadwood (`shari`/`jin`) -> fibrous `'deadwood'` PBR;
     - Soil/substrate -> granular multi-tone `'soil'` PBR + scattered small embedded pebbles (`kit.sculptedRock`) & dense velvet `'moss_tuft'` `kit.foliageCluster` cushions;
     - Accent stones/rock reef -> speckled weathered `'stone'` PBR;
     - Ceramic pot/container (if present) -> kiln-speckled `'terracotta'` PBR + subtle darker rim accent.
3. **Fine 3rd-Order Branching & Twig Architecture**:
   - Add fine tapered secondary/tertiary support twigs (`kit.organicBranch` sampled cleanly via `parent.userData.sampleAt` or exact `anchors.branches` tips) reaching up into the undersides of every foliage cloud so underside & close-up views reveal authentic botanical ramification (ZERO floating clouds!).
4. **Natural Surface Micro-Ecology**:
   - Tuck layered `'moss_tuft'` clusters around root collars and stone bases, scatter subtle fallen needles/leaves or mineral grit accents on the substrate without violating `keepClearZones` (e.g., keep pot rim lip and drainage holes clear).

## Stage 3 Visual Audit Scores & Auto-Fail Red Flags (All 4 must be >= 7.5 to pass!)
1. **`instancedFoliageCraft` (High-Density Instanced Foliage & Natural Silhouette, >= 7.5)**:
   - Every canopy mass reads as lush, airy, ruffled botanical foliage (`kit.foliageCluster`) with rich dark-to-bright tonal depth and preserved sky gaps (*ma*).
   - **AUTO-FAIL (<= 5.5)** if Stage 1's low-poly faceted geometric `organicMassCluster` blocks are still visible instead of dense instanced foliage!
2. **`barkAndSurfaceRelief` (Bark, Soil, Stone & Pot Normal Relief, >= 7.5)**:
   - Trunk, roots, substrate, rocks, and container show unmistakable procedural texture & bump relief (`texturedMaterials >= 3`) with zero shiny plastic sheen.
   - **AUTO-FAIL (<= 6.0)** if trunk or soil still looks like flat untextured solid plastic color!
3. **`ramificationAndMicroEcology` (Tertiary Twig Support & Moss/Stone Micro-Ecology, >= 7.5)**:
   - Fine twigs physically connect branch tips into foliage clouds; moss tufts and small gravel/pebbles ground naturally into the substrate.
   - **AUTO-FAIL (<= 6.0)** if twigs detach from branches or if moss/pebbles float above the soil!
4. **`cleanIntegrationAndDiagnostics` (Zero Errors, Zero Floating & Artistic Cohesion, >= 7.5)**:
   - `floatingCount == 0`, `nanMeshes == []`, `runtimeErrors == []`, `|groundOffsetY| <= 0.015`, dramatic visual leap over Stage 1 blockout across front, back, side, and close-up views.
