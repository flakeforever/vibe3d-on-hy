/**
 * Professional 6-Class 3D Asset Domain Taxonomy for Vide3D on Hy.
 * Categorized by distinct 3D geometry techniques, physical/structural logic, and visual acceptance criteria.
 */
export const DOMAIN_TAXONOMY = {
  hard_surface_product: {
    id: 'hard_surface_product',
    name: 'Precision Hard-Surface & Industrial Product',
    examples: 'Cameras, watches, coffee machines, desk lamps, headphones, typewriters, audio gear, scientific/sci-fi devices',
    dominantGeometry: 'Chamfered shells, hollow stepped Lathe barrels/bezels, real 3D knurling/fluting, recessed framed panels/displays, micro-fasteners, engraved dials/scales, crisp multi-material PBR contrast',
    keyChecks: '3-view silhouette consistency (plan vs front), crisp chamfers & shadow seams, genuinely hollow/recessed apertures, readable high-contrast markings, zero-gap mechanical seating',
  },
  mechanical_vehicle: {
    id: 'mechanical_vehicle',
    name: 'Mechanical Vehicle & Electromechanical Assembly',
    examples: 'Cars, locomotives, airplanes, drones, mechs, bicycles, robotic arms, boats, turrets',
    dominantGeometry: 'Multi-section Loft contoured hulls, symmetric wheel/rotor/joint sub-assemblies, tubular chassis/exhausts/linkages (TubePath), cockpit/intake clearances',
    keyChecks: 'Strict left-right symmetry, all ground-contact wheels/skids resting evenly on y=0, unobstructed wheel-well/rotor/joint clearances, smooth contoured hulls (no raw box bodies)',
  },
  architecture: {
    id: 'architecture',
    name: 'Architecture & Structural Edifice',
    examples: 'Pavilions, traditional/modern houses, temples, bridges, towers, gates, arches, street kiosks',
    dominantGeometry: 'Watertight polygonal/faceted double-sided roofs & swept eaves, column-beam-bracket load paths, stepped plinths/foundations, modular bays/fenestration, repeating tile/louver cladding',
    keyChecks: 'Complete gravity load path (roof -> beams -> columns -> foundation on y=0), unobstructed human circulation clearances (stairs -> open entrances), watertight surfaces from all angles, balanced story/tier proportions',
  },
  furniture_interior: {
    id: 'furniture_interior',
    name: 'Furniture & Interior Furnishings',
    examples: 'Chairs, tables, cabinets, sofas, bookshelves, beds, floor lamps, chandeliers, ceramics/tableware',
    dominantGeometry: 'Ergonomic joinery frames, turned/tapered legs (Lathe), contoured cushions/upholstery (Loft), recessed drawers/doors with hardware pulls, slatted/woven arrays, wood/fabric/ceramic PBR finishes',
    keyChecks: 'Human-scale ergonomic proportions, all legs/base resting flush on y=0, structurally believable thickness & joinery, usable unobstructed surfaces/seating/openings',
  },
  organic_botanical: {
    id: 'organic_botanical',
    name: 'Organic, Botanical & Sculptural Forms',
    examples: 'Trees, bonsai, flowers, rock formations, cliffs, coral, mushrooms, stylized statues/creatures',
    dominantGeometry: 'Tapered branching TubePath splines, multi-section organic Loft trunks/petals/canopies, irregular faceted/clustered foliage or stone volumes, natural silhouette breakup',
    keyChecks: 'Natural non-repetitive asymmetry (anti-plastic-cone trees), believable structural taper from root/base to tips, layered silhouette depth, organic material/roughness variation',
  },
  terrain_environment: {
    id: 'terrain_environment',
    name: 'Terrain & Site Environment Base',
    examples: 'Courtyards, garden ponds, stone walkways, terraced hillsides, islands, plazas, road segments',
    dominantGeometry: 'Contoured double-sided ground/heightfield meshes, stepped retaining walls/curbs, water surfaces with shore transitions, flat buildPads exported in anchors for scene assembly',
    keyChecks: 'Clean outer boundaries for modular scene assembly, believable slope/shore transitions, explicit flat buildPads in anchors where other subagent assets can sit cleanly',
  },
};

export const DOMAIN_IDS = Object.keys(DOMAIN_TAXONOMY);
