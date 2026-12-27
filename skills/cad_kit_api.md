# Generic CAD Kit API Reference (`lib/generic_cad_kit.mjs`)

Every geometry builder on `kit` returns a **ready-to-add `THREE.Mesh` or `THREE.Group`** (NEVER pass a `kit.*` result into `new THREE.Mesh(...)`!).

## Materials (`kit.materials`)
- Metals: `brushedSteel`, `polishedChrome`, `darkSteel`, `brass`, `copper`
- Paints & Matte: `matteBlack`, `glossBlack`, `paintedRed`, `paintedCream`
- Organic / Soft / Cavity: `walnutWood`, `darkLeather`, `rubber`, `darkCavity`
- Matte Natural / Botanical Base (non-plastic Stage 1 defaults): `rawBark`, `deadwood`, `foliageDeep`, `foliageMid`, `foliageLight`, `terracotta`, `soilBase`, `mossBase`, `naturalStone`
- Glass & Emissive: `clearGlass`, `tintedGlass`, `frostedGlass`, `emissiveWarm`, `emissiveGreen`
- Custom paint helper: `kit.makePaintedMetal(colorHex, roughness = 0.26, metalness = 0.22)`
- Custom matte natural/organic helper: `kit.makeMatteMaterial(colorHex, roughness = 0.82)` — ALWAYS use this when an organic species has non-green foliage or distinctive bark/stone colors (e.g. crimson/scarlet red maple `#A8241C`, pink blossom, golden autumn leaves, pale grey bark, dark slate)!
- Procedural texture helper: `kit.makeCanvasTex(w, h, (ctx, w, h) => {...}, { linear?, clamp?, repeat?: [rx, ry] })`

## 2D Shapes (strictly centered at `(0, 0)`)
- `kit.roundedRectShape(w, h, r)`
- `kit.stadiumShape(width, depth)` — horizontal capsule/pill with semicircular ends (`r = depth/2`)
- `kit.circleShape(radius)`
- `kit.polygonShape([[x, y], ...])`

## 3D Geometry Builders (ALL return `THREE.Mesh` or `THREE.Group`)
- `kit.roundedBox({ width, height, depth, radius, bevel?, centerY?, material, name })` — exact outer bbox `width × height × depth`, resting `y = 0..height` (unless `centerY: true`).
- `kit.extrudePlanYMesh(shape, height, material, { bevel, bevelSegs?, curveSegs?, name })` — extrudes vertically `+Y` from `y = 0` to `y = height`. **SIGN RULE**: `shape.y` maps to **`-z_world`** (`y_shape = -z_world`). Note: `bevel` expands XZ slightly by `2*bevel`; pass `shape` inset by `2*bevel` if you want exact outer XZ, or use `roundedBox` / `stadiumShape(W - 2*b, D - 2*b)`.
- `kit.extrudeZMesh(shape, depth, material, { bevel, bevelSegs?, curveSegs?, name })` — extrudes along `+Z` from `z = 0` to `z = depth`.
- `kit.latheYMesh(profileRY, material, { segments, name })` — revolves `[[r, y], ...]` around `+Y`. Use for turned vertical parts, cups, domes, columns, knobs, hollow vertical cavities.
- `kit.latheZMesh(profileRZ, material, { segments, name })` — revolves `[[r, z], ...]` around `+Z` (`z` IS world `+Z`). Use for hollow stepped barrels, nozzles, lenses, wheels, bezels, recessed rings.
- `kit.tubePath({ points: [[x,y,z], ...], radius, tubularSegments, radialSegments, closed, capEnds, sharpCorners?, material, name })` — 3D pipe/handle/cable/polygonal frame. Automatically renders crisp mitered straight segments (zero spline overshoot!) for closed polygonal loops (3–10 unique corners) or when `sharpCorners: true`, and smooth CatmullRom splines for curved pipes/handles/organic loops.
- `kit.loftMesh({ sections: [{ center:[x,y,z], rx, rz, shape?:'ellipse'|'rect', rot?:[rx,ry,rz] }, ...], radialSegments, capEnds, material, name })` — smooth multi-section curved/tapered shell or hull.
- `kit.knurledRing({ axis:'x'|'y'|'z', radius, length, teeth, toothDepth, chamfer, material, name })` — real 3D fluted/knurled ring centered at 0.
- `kit.slottedScrew({ radius, headHeight, axis:'x'|'y'|'z'|'-x'|'-y'|'-z', angle, material, slotMaterial, name })` — real 3D slotted micro-screw.
- `kit.dialFace({ radius, facing:'+y'|'+z'|'-z'|'+x'|'-x', texture, color, roughness, metalness, name })` — UV-guaranteed circular dial/gauge (`CircleGeometry`, native `[0,1]` UVs!).
- `kit.recessedPanel({ width, height, cornerR, border, protrude, frameMat, backMat, glassMat, name })` — framed recessed window/display housing on `+Z`, auto-embedded into `-Z`.
- `kit.radialArray({ buildItem:(i,a)=>obj, count, radius, axis:'x'|'y'|'z', startAngle, endAngle, orientOutward, name })`
- `kit.linearArray({ buildItem:(i)=>obj, count, start:[x,y,z], step:[dx,dy,dz], name })`

## Organic & Contoured Substrate Builders (Stage 1 Macro Form)
- `kit.organicBranch({ points: [[x,y,z],...], radii?: [r0,r1,...], radiusStart?, radiusEnd?, radialSegs?, tubularSegs?, ridgeAmp?, ridgeFreq?, twist?, clampHeightFn?: (x,z,t)=>y, clampOffset?, capStart?, capEnd?, material, name })` — seamless tapered curved organic trunk, branch, or ground-hugging root/vine using Bishop frames + deterministic longitudinal fluting (ZERO pinching or radial seam). Pass `clampHeightFn: (x, z) => substrate.userData.sampleHeight(x, z)` so exposed surface roots organically grip and undulate along the contoured ground! **CURVE ATTACHMENT SAMPLERS**: every returned branch exposes:
  - `branch.userData.sampleAt(t)` (`t` in `0..1`) -> `{ point: [x,y,z], radius, tangent }`
  - `branch.userData.sampleAtY(targetY)` -> `{ point: [x,y,z], radius, tangent }`
  - `branch.userData.sampleSurface(t, angleRad, embed)` -> `[x,y,z]` embedded on the exact curved bark surface (for flush deadwood/shari/vines!)
  **CRITICAL**: NEVER hand-guess a child branch's attachment `[x,y,z]` on a curved parent trunk! ALWAYS start every child branch at `trunk.userData.sampleAt(t).point` (or `sampleAtY(y).point`) with start radius `<= attach.radius * 0.78` so branch-to-trunk gaps are mathematically impossible!
- `kit.organicMassCluster({ center:[x,y,z], radii:[rx,ry,rz], lobes?, bumpAmp?, flatBottom?, seed?, material, colorVariation?, detail?, name })` — voluminous 3D multi-lobe organically bumpy cloud/canopy/shrub/moss mass with automatic anti-pancake vertical volume and subtle depth shading across lobes. NEVER use flat smooth disks/pancakes or raw spheres for foliage!
- `kit.contouredSubstrate({ shapeType:'roundedRect'|'ellipse'|'circle', width, depth, cornerR?, rimY, recessBelowRim?, bottomY?, moundLiftFn?: (x,z,u)=>deltaY, bumpAmp?, rings?, segs?, seed?, material, name })` — watertight concentric-ring contoured soil/sand/moss/water bed that seals seamlessly against ANY curved container inner wall AND strictly enforces `edgeY = rimY - recessBelowRim` at the perimeter so substrate NEVER bulges above the rim! Exposes `mesh.userData.sampleHeight(x, z)` for grounding roots, moss, and rocks.
- `kit.sculptedRock({ rx, ry, rz, detail?, cragAmp?, strataAmp?, flatBottom?, seed?, material, name })` — crisp faceted geological rock/boulder/pebble with flat base resting at `y = 0` (if you tilt/rotate a rock, call `kit.groundToY(rock, 0)` so it still rests cleanly on `y = 0`!).
- `kit.groundToY(obj, targetY = 0)` — shifts any mesh/group vertically after rotation/placement so its exact bounding box bottom rests cleanly at `targetY`.

## Architectural Stage 1 Builders (Universal — Pavilions, Chapels, Villas, Towers)
- `kit.polygonalRoof({ sides, rInner, rOuter, yBottom, yTop, concave?, eaveLift?, thickness?, ridgeRadius?, phaseAngle?, radialSegs?, facetSegs?, material, ridgeMaterial?, soffitMaterial?, name })` — 100% watertight thick-shelled polygonal/hipped/pyramidal/conical roof (`sides=4/6/8/32`) with shared hip vertices (ZERO flaps or seams!), closed underside soffit & fascia, crisp per-facet hip creases, optional raised hip ridges, **strictly concave sweeping slope** (`concave=0` straight European hip/spire, `concave=0.22..0.32` classical East Asian concave swoop), and upturned flying eaves (`eaveLift`). **CRITICAL**: set **`rInner: 0`** for ALL pointed spires, pyramids, cones, and upper-tier roofs (so the peak closes to a sharp point!); ONLY set `rInner > 0` for a lower-tier roof whose inner collar wraps tightly around an upper story/drum! Exposes `userData.eaveVertices` & `userData.collarVertices`.
- `kit.gableRoof({ width, depth, ridgeHeight, overhangX?, overhangZ?, thickness?, ridgeAlong?:'z'|'x', material, gableMaterial?, name })` — watertight thick-shelled pitched gable roof whose underside sits cleanly at `y=0` on the wall-plate edges `±width/2` (so place `gableRoof.position.y = wallTopY` and cornices will NEVER poke through the roof!).
- `kit.staircase({ width, height, depth, steps, cheekWidth?, cheekHeight?, facing?:'+z'|'-z'|'+x'|'-x', material, name })` — grounded stepped stone/timber stair (`y = 0..height`) with optional sloped side cheek walls (`facing: '+z'` means bottom step faces `+Z` outward and ascends inward toward `-Z`).
- `kit.bayFrame({ start:[x1,y1,z1], end:[x2,y2,z2], height, railThickness?, bottomRailOffset?, mullions?, mullionRadius?, style?:'balustrade'|'lattice', material, infillMaterial?, name })` — span-fitted balustrade or lattice window frame between two columns, mathematically clamping all vertical mullions strictly INSIDE top & bottom rails (ZERO protruding pickets!).
- `kit.wallSpan({ start:[x1,yBase,z1], end:[x2,yBase,z2], height, thickness, holes?, bevel?, material, name })` — exact span-fitted architectural wall segment between ANY two XZ corners (use for **ALL** straight front/back/left/right walls AND angled polygonal wings/apses/bay windows so walls ALWAYS align strictly along edges and NEVER rotate 90° outward!). `holes` accepts plain declarative objects **`{ u: 0..1 (fraction along span), yBottom (or v: centerY above yBase), width, height, shape: 'rect'|'arch'|'pointed'|'circle' }`** (or `THREE.Path`), cleanly cutting real through-openings for doors, lancet windows, belfry arches, and moon gates without hand-coding spandrels!

## Stage 3 Micro-Craft, Engraved Graphics & Mechanical Helpers (Universal)
- `kit.polarRingFace({ innerR, outerR, facing:'+z'|'+y'|'-z'|'+x'|'-x', texture, color?, roughness?, metalness?, segments?, name })` — annular ring face with exact centered-disk UVs matching `dialFace` (draw on a square `makeCanvasTex(512,512,...)` around center `(w/2, h/2)` at radius `rMid/outerR * w/2` for crisp engraved lens bezels, gauge rings, rotary collars, and compass markings!).
- `kit.cylindricalLabelBand({ radius, height, axis:'z'|'y'|'x', texture, color?, roughness?, metalness?, segments?, name })` — open cylindrical sleeve with seamless `[0,1]` wraparound UVs for barrel distance/aperture scales, pressure collars, dial rims, and wraparound labels.
- `kit.irisBlades({ outerR, innerR, blades?, thickness?, facing:'+z'|'+y'|'-z', material?, name })` — overlapping staggered mechanical diaphragm/aperture/vent blades with crisp edge shadows and zero Z-fighting.
- `kit.foliageCluster({ style:'needle_fan'|'broadleaf'|'frond'|'petal'|'moss_tuft', center:[x,y,z], radii:[rx,ry,rz], count?, elementSize?, colors:[innerHex, midHex, tipHex], flatBottom?, roughness?, seed?, name })` — high-density 1-draw-call `THREE.InstancedMesh` botanical foliage/moss/blossom cloud with automatic inner-to-tip tonal shading and lush ruffled silhouettes! In Stage 3, hide Stage 1 low-poly `organicMassCluster` placeholders (`obj.visible = false`) and replace them with dense `kit.foliageCluster` clouds!
- `kit.makeOrganicPBR(preset:'bark'|'deadwood'|'soil'|'moss'|'stone'|'terracotta'|'timber', { colorHex?, repeat?:[rx,ry], bumpScale?, roughness?, seed? })` — ready-to-use procedural PBR material with BOTH `map` and `bumpMap`! Use in Stage 3 to upgrade Stage 1 trunk/roots/soil/rock/pot materials in-place (`mesh.material = ...`) so bark has deep fissures and soil/stone/ceramic have real surface relief!
- `kit.makeArchPBR(preset:'roofTile'|'stoneAshlar'|'lacquerWood'|'paintedFrieze'|'plaster', { colorHex?, repeat?:[rx,ry], bumpScale?, roughness?, seed? })` — ready-to-use architectural PBR material with `map` + `bumpMap` (chiseled ashlar masonry, overlapping roof tiles, lacquered timber, painted decorative frieze).
- `kit.roofTileCourses({ sides, rInner, rOuter, yBottom, yTop, concave?, eaveLift?, phaseAngle?, coursesPerFacet?, tileRadius?, material, capMaterial?, name })` — real 3D radial cylindrical roof tile ribs + instanced eave end-cap roundels mathematically aligned to `kit.polygonalRoof` (zero floating, zero clipping!).

## Terrain, Cliff, Water & Floating Diorama Builders (Universal)
- `kit.sculptedTerrainMass({ radiusX, radiusZ, topY, bottomY, rimIrregularity?, undersideTaper?, cliffStrata?, turfOverhang?, turfThickness?, flatPads?: [{ x, z, radius, y, blend? }], basins?: [{ x, z, radiusX, radiusZ, depth, angle? }], channels?: [{ points:[[x,z],...], width, depth }], rings?, segs?, bellyRings?, seed?, topMaterial, cliffMaterial, name })` — 100% watertight sculpted landmass/cliff/floating-island base (`undersideTaper: 0` for flat diorama plinth, `0.85..0.95` for dramatic craggy tapering floating island!). Smoothly flattens `flatPads` to exact elevation `y`, carves recessed `basins` (ponds) and `channels` (creeks/waterfall spillways) right into the top heightfield (ZERO Z-fighting!), adds overhanging turf lip + faceted stratified cliff underside, AND exposes **`mesh.userData.sampleHeight(x, z)`** + `isInsideTop(x, z)` so every rock, tree, stair, or building sits flush to the exact millimeter!
- `kit.waterRibbon({ points: [[x,y,z], ...], widthStart, widthEnd, segs?, waterColor?, foamColor?, opacity?, allowFloating?, name })` — glossy translucent curved stream / vertical cascading waterfall ribbon with procedural white-foam flow streaks (zero twist on vertical drops!).
- `kit.stylizedCloud({ center:[x,y,z], radii:[rx,ry,rz], puffs?, seed?, colorHex?, name })` — sculptural multi-lobe stylized cloud puff automatically tagged `userData.allowFloating = true` (won't trigger false floating-mesh errors!).

## Universal Three.js Pitfall Rules
1. Any custom `BufferGeometry` or open shell MUST call `geo.computeVertexNormals()` and use `side: THREE.DoubleSide`.
2. Inside any child `THREE.Group`, use ONLY local coordinates relative to `(0,0,0)` (NEVER double-add the parent's offset!).
3. Slightly embed attached parts into their parent surface (`0.004 ~ 0.012`) so zero hairline gaps appear, and keep the bottom resting cleanly on `y = 0` (never below `y = -0.002`).
4. Never place a `SphereGeometry` cap by its sphere center without subtracting its radius — prefer `latheZMesh`/`latheYMesh` directly at exact axial coordinates so curved glass/domes can NEVER float!
