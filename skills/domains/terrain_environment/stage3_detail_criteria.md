# Domain Stage 3 Detail Criteria: `terrain_environment`

Upgrade your graduated Stage 1 Terrain / Environment Base into a **collector-grade miniature diorama landscape** while preserving EVERY Stage 1 `buildPad`, `bridgeSpan`, and `group.userData.sampleHeight` contract!

## Core Craft Standards (ALL Required)
1. **In-Place Procedural PBR Material Upgrades (NEVER leave flat untextured plastic surfaces!)**:
   - Upgrade the Stage 1 top turf mesh with lush mottled moss/grass PBR (`kit.makeOrganicPBR('moss', ...)` or custom high-detail grass/moss canvas `map` + `bumpMap` with subtle floral/clover variation).
   - Upgrade the Stage 1 cliff underside & rocks with deeply striated geological stone PBR (`kit.makeOrganicPBR('stone', ...)` with rock-strata horizontal banding + crevice darkening).
   - Upgrade stone retaining walls & stair treads with weathered ashlar stone PBR (`kit.makeArchPBR('stoneAshlar', ...)`).
2. **Micro-Landform Dressing & Edge Blending (Zero harsh CG seams!)**:
   - Line pond shorelines, cliff rims, and terrace steps with clusters of smooth river pebbles & mossy stones (`kit.sculptedRock` + `kit.foliageCluster({ style: 'moss_tuft', ... })`) strictly snapped to `sampleHeight(x, z)`.
   - Scatter dense low-lying instanced grass/fern/moss tufts and tiny wildflower clusters around boulders, stairs, and cliff edges — while strictly respecting `anchors.buildPads` and `anchors.keepClearZones` (keep building pads & stairways clean and flat!).
   - For floating islands: add secondary cliff-edge rock buttresses, draped creeping vines & gnarled dangling roots (`kit.organicBranch` rooted directly inside cliff strata), splash foam pools at waterfall ledges, and 2–4 detailed satellite floating rock shards + soft stylized clouds (`userData.allowFloating = true`).
3. **Water & Atmospheric Craft**:
   - Add translucent layered water surface with darker deep-center / turquoise-shallow shore gradient, subtle ripple rings, submerged river stones visible through the shallow water, and layered white mist/foam plumes where waterfalls crest and drop!
4. **Strict Grounding & Contract Preservation**:
   - NEVER raise or clutter `anchors.buildPads` (buildings/bridges/trees will sit directly on them during scene assembly!).
   - Keep `floatingCount == 0` (tag intentional floating satellite rocks & clouds with `userData.allowFloating = true`), `runtimeErrors == []`, `texturedMaterials >= 3`.

## Evaluation Metrics (ALL >= 7.5 to graduate Stage 3)
1. **`terrainSurfaceAndRockCraft` (>= 7.5)**: Rich layered geological cliff strata, weathered stone PBR, mossy turf texture, zero plastic look.
2. **`microFoliageAndEdgeBlending` (>= 7.5)**: Instanced moss tufts, shoreline stones, cliff roots/vines, and clean transitions along banks, steps, and ledges.
3. **`waterAndAtmosphereCraft` (>= 7.5)**: Believable translucent pond/creek/waterfall with foam, depth gradient, and crisp diorama atmosphere.
4. **`cleanIntegrationAndDiagnostics` (>= 7.5)**: Zero errors, zero NaN, `floatingCount == 0`, all Stage 1 `buildPads` & `sampleHeight` preserved cleanly for scene assembly.
