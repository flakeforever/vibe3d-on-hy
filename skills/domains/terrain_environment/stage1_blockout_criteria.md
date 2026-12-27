# Domain Stage 1 Blockout Criteria: `terrain_environment`

Use these criteria to build and self-evaluate your Stage 1 Macro Blockout for a **Terrain, Cliff, Garden Plot, or Floating Island Environment Base**:

## Mandatory Geometry & Anti-Lazy-Primitive Rules
1. **Use `kit.sculptedTerrainMass(...)` for the Main Landform**:
   - NEVER approximate an island, cliff, hill, or garden ground with a raw `ConeGeometry`, `CylinderGeometry`, or flat `BoxGeometry`!
   - Use `kit.sculptedTerrainMass` with:
     - Organic multi-harmonic perimeter (`rimIrregularity: 0.14..0.22`)
     - Explicit `flatPads: [{ x, z, radius, y, blend }]` wherever buildings, pavilions, trees, or viewing decks will sit!
     - Explicit `basins` (for ponds/lakes) and `channels` (for creeks/spillways) carved INTO the top surface so water sits inside genuine recessed depressions!
     - For floating islands: `undersideTaper: 0.88..0.95`, `cliffStrata: 0.14..0.20`, bottom apex resting cleanly at `y = 0` (`bottomY: 0`).
     - For tabletop/ground dioramas: `undersideTaper: 0`, flat bottom resting cleanly at `y = 0`.
2. **Ground-Snap Every Secondary Landform Element**:
   - Add layered sculptural boulders (`kit.sculptedRock`), retaining stone ledges, stepped terrace paths (`kit.staircase` or stepped stone blocks), and (for floating islands) hanging gnarled cliff roots (`kit.organicBranch`) emerging directly from the underside rock strata.
   - ALWAYS query `terrain.userData.sampleHeight(x, z)` so every boulder, path stone, retaining wall, and bridge abutment embeds cleanly (`-0.02..-0.05`) into the ground — ZERO floating rocks or buried stairs!
   - Intentional floating elements (satellite floating rock shards, stylized clouds via `kit.stylizedCloud`) MUST be explicitly tagged `obj.userData.allowFloating = true` so the floating detector still catches accidental gaps on grounded elements!
3. **Water & Waterfall Discipline**:
   - Place recessed pond water planes `0.04..0.08` BELOW the surrounding bank rim and ABOVE the carved basin floor — NEVER flush with grass (eliminates Z-fighting!).
   - Use `kit.waterRibbon` for creeks and cascading waterfalls plunging cleanly over a carved cliff notch!
4. **Export Scene-Assembly Anchors (`anchors`)**:
   - MUST export `anchors.buildPads` (exact `{ id, center: [x, y, z], radius, facingDeg, purpose }`), `anchors.waterBasins`, `anchors.bridgeSpan` (if a creek exists, exact `{ start: [x,y,z], end: [x,y,z], waterY }`), `anchors.propSpots` (paths/corners for lanterns/benches/animals), and `anchors.keepClearZones`.
   - ALSO attach `group.userData.sampleHeight = terrain.userData.sampleHeight` directly onto the returned root `group` so downstream Scene Assemblers can snap any imported asset to the exact millimeter!

## Visual Auto-Fail Red Flags (Score <= 6.0 if ANY appear!)
- Raw smooth inverted cone or cylinder for an island/cliff underside (must have faceted geological rock strata & protruding ledges!).
- Flat water sheet Z-fighting with grass or spilling outside its bank without a carved waterfall channel.
- Accidental floating boulders, steps, or hanging roots detached from the cliff body (`floatingCount > 0`).
- Missing `buildPads` or uneven bumpy terrain right where the hero building is supposed to sit!

## Evaluation Metrics (ALL >= 7.5 to graduate Stage 1)
1. **`landformCoherence` (>= 7.5)**: Sculpted multi-tiered landform with believable geological cliff strata, clean turf overhang lip, terraced pads, and dramatic silhouette from all 8 angles.
2. **`waterAndElevationLogic` (>= 7.5)**: Recessed water basins, continuous terrace transitions/steps, cleanly carved spillway/waterfall path, zero Z-fighting, zero accidental floating.
3. **`proportionsAndScale` (>= 7.5)**: Natural human/architectural scale hierarchy; flat building pads comfortably fit their planned structures with breathing room and sightlines.
4. **`anchorReadiness` (>= 7.5)**: Complete `anchors.buildPads`, `bridgeSpan`, `propSpots`, `keepClearZones`, and `group.userData.sampleHeight` ready for multi-asset assembly.
