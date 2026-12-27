# Domain Stage 1 Blockout Criteria: `organic_botanical`

Use these criteria to build and strictly self-evaluate your Stage 1 Macro Blockout for an **Organic / Botanical / Natural Landscape Form** (trees, bonsai, potted plants, shrubs, florals, terrariums, moss gardens, rockeries, organic sculptures).

## Stage 1 vs Stage 2–3 Scope Boundary
- **Stage 1 (`MACRO_BLOCKOUT`) owns**: authentic organic posture & tapering skeleton, ground-hugging curved roots/bases, flush surface-conforming features (deadwood/vines/epiphytes), **3D volumetric multi-lobe foliage silhouettes in species-authentic colors**, **recessed contoured substrate (if potted) OR clustered natural craggy `kit.sculptedRock` landforms (if growing on rocks/wild terrain)**, matte non-plastic base materials (`kit.makeMatteMaterial(hex, roughness)` matching the species' real colors — NEVER blindly paint crimson maples, cherry blossoms, or golden ginkgos pine green!), and complete `anchors`.
- **Stage 2–3 (`DETAIL_BUILD`) owns** (do NOT waste Stage 1 turns hand-coding these!): high-frequency bark/soil/stone normal & bump textures, thousands of instanced individual needles/leaves/petals, tiny 4th-order twigs, and fine moss fuzz.

## Mandatory Organic Macro-Form Standards (Use `kit` Builders!)
1. **Voluminous 3D Foliage Masses — NO Pancakes, Disks, or Raw Spheres**:
   - Build every canopy pad, leaf crown, shrub mass, or moss cushion with `kit.organicMassCluster({ center, radii: [rx, ry, rz], lobes: 5..8, bumpAmp: 0.18..0.25, flatBottom: 0.30..0.42, ... })` (layered 3D billowing crowns with varied lobe heights and tonal depth).
   - Maintain clear negative space (*ma* / sky gaps) between distinct canopy layers; every foliage cluster must be physically supported by a connected branch tip (`floatingCount == 0`).
2. **Curved Tapered Branches & Ground-Hugging Roots — NO Straight Spikes, Detached Gaps, or Collar Steps**:
   - Build trunks, primary/secondary branches, and surface roots with `kit.organicBranch(...)` (smooth `CatmullRomCurve3` S-flow, nonlinear taper, subtle longitudinal fluting `ridgeAmp: 0.06..0.12`). Give every primary branch `>= 3` control points with a natural organic arc/gravity curve (never a ruler-straight 2-point stick).
   - **MANDATORY CURVE SAMPLING**: NEVER hand-estimate `(x, y, z)` where a child branch or secondary fork attaches to a curved parent! ALWAYS call `const attach = parentBranch.userData.sampleAt(t)` (or `sampleAtY(y)`) and use `attach.point` as the child branch's exact first control point (`points[0] = attach.point`, with `radii[0] <= attach.radius * 0.78`) so the child embeds right into the parent centerline with ZERO air gap and ZERO step/collar seam!
   - For exposed surface roots / creeping stems, start at `trunk.userData.sampleAt(0.03..0.08).point`, pass `clampHeightFn: (x, z) => substrate.userData.sampleHeight(x, z)`, and curve each root gently in XZ (`>= 4` curved control points) so roots **grip and undulate over the contoured ground** — NEVER radiate straight stiff cone spikes ("spider legs") above flat soil!
   - Any surface feature (deadwood/shari strip, vine, bark scar) MUST be sampled directly from `trunk.userData.sampleSurface(t, angleRad, 0.004)` so it lies **flush along the trunk** and NEVER juts out like a detached white splinter/sheet.
3. **Container Substrate OR Natural Rock/Terrain Landform — NO Bulging Slabs or Concrete Cake Tiers**:
   - **If potted (pot, tray, planter, basin)**:
     - Model a real hollow container with distinct wall thickness, rim lip, and grounded feet/base (`y = 0`).
     - Use `kit.contouredSubstrate({ shapeType, width, depth, cornerR, rimY, recessBelowRim: 0.03..0.05, bottomY, moundLiftFn, ... })` sized slightly larger than the inner cavity (`+0.005` wall embed) so there are **ZERO dark perimeter slits**.
     - **Recessed Rim Rule**: Substrate perimeter MUST sit cleanly **below the container rim lip** (`recessBelowRim >= 0.03`) exposing a crisp inner rim wall! Mound lift (`moundLiftFn`) should gently rise ONLY beneath the trunk rootbase or behind accent stones — NEVER bulge the entire soil slab up flush with or above the rim like a smooth orange sponge pillow!
   - **If wild / rock-grown (rock reef, cliff, mossy boulder, bare terrain — NO pot)**:
     - Build the rock reef / outcrop by **overlapping and clustering multiple large, asymmetric `kit.sculptedRock(...)` boulders and crags** (varied `rx, ry, rz`, tilts, seeds, grounded solidly at `y = 0`) with organic mossy cushions (`kit.organicMassCluster`) tucked into crevices!
     - **NEVER build a natural rock reef out of stacked flat polygonal `extrudePlanYMesh` architectural plinths / stepped concrete cake tiers!**
   - Build accent rocks/pebbles with `kit.sculptedRock(...)` and embed their base cleanly into the supporting soil/reef.

## Visual Audit Scores & Auto-Fail Red Flags (All 4 must be >= 7.5 to pass!)
Inspect every rendered angle ruthlessly. If ANY Auto-Fail Red Flag is visible in the renders, you MUST cap that score below `6.0` and fix it before advancing:

1. **`foliageAndOrganicMass` (3D Organic Foliage Pads & Species Palette, >= 7.5)**:
   - Multi-lobe 3D billowing foliage silhouettes with depth variation, **species-authentic foliage color** (e.g., crimson/red for Japanese Red Maple, pink for cherry blossom, deep green for pine), and natural negative space across all 4 angles.
   - **AUTO-FAIL (<= 5.5)** if foliage pads look like **thin flat pancakes / lily pads / UFO disks** or smooth raw spheres/cones, OR if foliage color blatantly contradicts the requested species (e.g., green leaves on a red maple)!
2. **`branchingAndRootFlow` (Branching Rhythm, Root Flare & Conformal Seating, >= 7.5)**:
   - Smooth tapered curves, natural branching hierarchy, zero visible branch-to-trunk air gaps (verify carefully in Front Straight-On #2 and Front Close-Up #7!), zero collar step seams, curved ground-hugging roots, and flush deadwood/epiphytes.
   - **AUTO-FAIL (<= 5.5)** if ANY branch/twig has a visible air gap separating its base from the parent trunk/branch (note: curved trunk AABBs can hide detached branches from `floatingCount`, so you MUST inspect visually in views #2, #5, #6, #7!), OR if roots look like stiff straight spikes / spider legs, OR if deadwood/strips jut out detached from the trunk!
3. **`substrateAndGrounding` (Container Rim / Natural Rock Substrate & Grounding, >= 7.5)**:
   - Base/feet/rocks rest solidly on `y = 0` (`floatingCount == 0`); if potted, substrate perimeter sits visibly recessed below container rim with zero dark wall gaps; if rock-grown/wild, rocks form craggy asymmetric natural outcrops (`kit.sculptedRock` clusters) with tucked moss cushions.
   - **AUTO-FAIL (<= 5.5)** if a natural rock reef looks like **stacked flat polygonal concrete slabs / stepped wedding-cake tiers** (`extrudePlanYMesh`), OR if potted soil bulges up to/above the rim like a smooth foam slab, OR if dark wall slits appear, OR if rocks/moss float!
4. **`silhouetteAndAnchors` (Asymmetric Composition & Detail Anchor Readiness, >= 7.5)**:
   - Balanced asymmetric silhouette with pleasing negative space from front, sides, back, and top; `anchors` exports trunk/branch control points & tips, foliage cluster centers/radii/bounds (ready for Stage 2 instanced foliage), substrate/rock bounds, base perimeter, and `keepClearZones`.
