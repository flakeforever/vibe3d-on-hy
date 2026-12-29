/**
 * Generic Object-Agnostic Hard-Surface & Sculpted CAD Toolkit for Three.js (v1.0)
 * Designed specifically for autonomous LLM 3D modeling agents (including 2.74bpw quantized models).
 *
 * Design Guarantees:
 * 1. 100% Object-Agnostic (works for machines, vehicles, architecture, gadgets, furniture, props).
 * 2. 100% Uniform Return Type: EVERY geometry builder returns a ready-to-add THREE.Mesh or THREE.Group!
 * 3. Defensive Input Normalization: Tolerates common LLM parameter variations (bevel objects, repeat booleans, etc.)
 *    so malformed options never produce NaN vertices.
 */

export function createGenericCadKit(THREE) {
  const hasDoc = typeof document !== 'undefined';

  function num(v, fallback) {
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  }

  function parseBevel(bevel, defaultVal = 0.004) {
    if (typeof bevel === 'number' && Number.isFinite(bevel)) return Math.max(0, bevel);
    if (bevel === false || bevel === null) return 0;
    if (bevel && typeof bevel === 'object') {
      if (bevel.enabled === false) return 0;
      const v = bevel.bevelThickness ?? bevel.bevelSize ?? bevel.size ?? bevel.radius ?? defaultVal;
      return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : defaultVal;
    }
    return defaultVal;
  }

  function makeCanvasTex(w, h, drawFn, opts = {}) {
    if (!hasDoc) return null;
    const width = Math.max(16, Math.round(num(w, 512)));
    const height = Math.max(16, Math.round(num(h, 512)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    if (!opts.linear && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    const clamp = opts.clamp === true;
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (Array.isArray(opts.repeat) && opts.repeat.length >= 2) {
      tex.repeat.set(num(opts.repeat[0], 1), num(opts.repeat[1], 1));
    }
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  // --- Generic Procedural PBR Maps ---
  const brushedMap = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#404040';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = 46 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, w, 1);
    }
  }, { linear: true, repeat: [2, 2] });

  const leatherBump = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#555555';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 1.5 + Math.random() * 2.3;
      const g = ctx.createRadialGradient(x, y, 0.2, x, y, r);
      g.addColorStop(0, '#ededed');
      g.addColorStop(0.65, '#8a8a8a');
      g.addColorStop(1, '#262626');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { linear: true, repeat: [4, 4] });

  const woodColor = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5a3822';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const y = (i / 160) * h;
      const v = Math.sin(i * 0.27) * 14 + (Math.random() - 0.5) * 12;
      ctx.strokeStyle = `rgb(${Math.round(84 + v)},${Math.round(50 + v * 0.65)},${Math.round(28 + v * 0.4)})`;
      ctx.lineWidth = 2 + Math.random() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.015 + i * 0.3) * 4);
      }
      ctx.stroke();
    }
  }, { repeat: [2, 2] });

  const materials = {
    brushedSteel: new THREE.MeshStandardMaterial({
      color: 0xd8dde3,
      metalness: 0.92,
      roughness: 0.24,
      roughnessMap: brushedMap,
      bumpMap: brushedMap,
      bumpScale: 0.0012,
    }),
    polishedChrome: new THREE.MeshStandardMaterial({
      color: 0xe8edf2,
      metalness: 0.97,
      roughness: 0.10,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      metalness: 0.86,
      roughness: 0.32,
    }),
    matteBlack: new THREE.MeshStandardMaterial({
      color: 0x17191d,
      metalness: 0.28,
      roughness: 0.56,
    }),
    glossBlack: new THREE.MeshStandardMaterial({
      color: 0x121418,
      metalness: 0.20,
      roughness: 0.18,
    }),
    paintedRed: new THREE.MeshStandardMaterial({
      color: 0xb82428,
      metalness: 0.18,
      roughness: 0.24,
    }),
    paintedCream: new THREE.MeshStandardMaterial({
      color: 0xe9e2d0,
      metalness: 0.08,
      roughness: 0.28,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xc9a24b,
      metalness: 0.92,
      roughness: 0.24,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xc2714a,
      metalness: 0.92,
      roughness: 0.25,
    }),
    walnutWood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodColor,
      metalness: 0.04,
      roughness: 0.48,
      bumpMap: woodColor,
      bumpScale: 0.003,
    }),
    darkLeather: new THREE.MeshStandardMaterial({
      color: 0x1c1e22,
      metalness: 0.05,
      roughness: 0.72,
      bumpMap: leatherBump,
      bumpScale: 0.008,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x16171a,
      metalness: 0.02,
      roughness: 0.90,
    }),
    clearGlass: new THREE.MeshPhysicalMaterial({
      color: 0xeaf4ff,
      metalness: 0.05,
      roughness: 0.04,
      transparent: true,
      opacity: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
    }),
    tintedGlass: new THREE.MeshPhysicalMaterial({
      color: 0x142c44,
      metalness: 0.15,
      roughness: 0.04,
      transparent: true,
      opacity: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    }),
    frostedGlass: new THREE.MeshStandardMaterial({
      color: 0xe4e8ec,
      metalness: 0.06,
      roughness: 0.65,
      transparent: true,
      opacity: 0.75,
    }),
    darkCavity: new THREE.MeshStandardMaterial({
      color: 0x07080a,
      metalness: 0.05,
      roughness: 0.96,
    }),
    emissiveWarm: new THREE.MeshStandardMaterial({
      color: 0xffd58a,
      emissive: 0xff9f2e,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    emissiveGreen: new THREE.MeshStandardMaterial({
      color: 0x70f5a0,
      emissive: 0x22c55e,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
    // Matte Natural / Organic Base Materials (Stage 1 non-plastic defaults)
    rawBark: new THREE.MeshStandardMaterial({
      color: 0x43372e,
      metalness: 0.02,
      roughness: 0.92,
    }),
    deadwood: new THREE.MeshStandardMaterial({
      color: 0xcfc6b6,
      metalness: 0.02,
      roughness: 0.86,
    }),
    foliageDeep: new THREE.MeshStandardMaterial({
      color: 0x1d4330,
      metalness: 0.02,
      roughness: 0.80,
    }),
    foliageMid: new THREE.MeshStandardMaterial({
      color: 0x2c5c3e,
      metalness: 0.02,
      roughness: 0.76,
    }),
    foliageLight: new THREE.MeshStandardMaterial({
      color: 0x45794d,
      metalness: 0.02,
      roughness: 0.72,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0x6e4a3a,
      metalness: 0.04,
      roughness: 0.82,
    }),
    soilBase: new THREE.MeshStandardMaterial({
      color: 0x6d523d,
      metalness: 0.01,
      roughness: 0.96,
    }),
    mossBase: new THREE.MeshStandardMaterial({
      color: 0x4a6b2f,
      metalness: 0.01,
      roughness: 0.94,
    }),
    naturalStone: new THREE.MeshStandardMaterial({
      color: 0x7b7f7b,
      metalness: 0.04,
      roughness: 0.88,
    }),
  };

  function makePaintedMetal(colorHex, roughness = 0.26, metalness = 0.22) {
    return new THREE.MeshStandardMaterial({ color: colorHex, roughness, metalness });
  }

  function makeMatteMaterial(colorHex, roughness = 0.82, metalness = 0.02) {
    return new THREE.MeshStandardMaterial({ color: colorHex, roughness: num(roughness, 0.82), metalness: num(metalness, 0.02) });
  }

  /**
   * Shift any Object3D vertically so its current world/transformed bounding box rests cleanly at targetY.
   * Useful after tilting rocks, furniture, vehicles, or stairs!
   */
  function groundToY(obj, targetY = 0) {
    if (!obj) return obj;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (Number.isFinite(box.min.y)) {
      obj.position.y += num(targetY, 0) - box.min.y;
      obj.updateMatrixWorld(true);
    }
    return obj;
  }

  // --- 2D Shape Builders (ALL strictly centered at (0,0)) ---

  function roundedRectShape(w, h, r = 0.01) {
    const ww = Math.max(0.002, num(w, 0.1));
    const hh = Math.max(0.002, num(h, 0.1));
    const cr = Math.min(Math.max(0.0002, num(r, 0.01)), ww / 2 - 0.0003, hh / 2 - 0.0003);
    const hw = ww / 2, hhh = hh / 2;
    const s = new THREE.Shape();
    s.moveTo(-hw + cr, -hhh);
    s.lineTo(hw - cr, -hhh);
    s.quadraticCurveTo(hw, -hhh, hw, -hhh + cr);
    s.lineTo(hw, hhh - cr);
    s.quadraticCurveTo(hw, hhh, hw - cr, hhh);
    s.lineTo(-hw + cr, hhh);
    s.quadraticCurveTo(-hw, hhh, -hw, hhh - cr);
    s.lineTo(-hw, -hhh + cr);
    s.quadraticCurveTo(-hw, -hhh, -hw + cr, -hhh);
    s.closePath();
    return s;
  }

  function stadiumShape(width, depth) {
    const ww = Math.max(0.004, num(width, 0.2));
    const dd = Math.max(0.004, num(depth, 0.1));
    const r = Math.min(dd / 2, ww / 2);
    const halfFlat = Math.max(0.0005, ww / 2 - r);
    const s = new THREE.Shape();
    s.moveTo(-halfFlat, -r);
    s.lineTo(halfFlat, -r);
    s.absarc(halfFlat, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-halfFlat, r);
    s.absarc(-halfFlat, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    s.closePath();
    return s;
  }

  function circleShape(radius) {
    const s = new THREE.Shape();
    s.absarc(0, 0, Math.max(0.001, num(radius, 0.05)), 0, Math.PI * 2, false);
    return s;
  }

  function polygonShape(points2D) {
    const s = new THREE.Shape();
    if (!Array.isArray(points2D) || points2D.length < 3) return roundedRectShape(0.1, 0.1, 0.005);
    s.moveTo(num(points2D[0][0], 0), num(points2D[0][1], 0));
    for (let i = 1; i < points2D.length; i++) {
      s.lineTo(num(points2D[i][0], 0), num(points2D[i][1], 0));
    }
    s.closePath();
    return s;
  }

  // --- Universal 3D Builders (ALL return THREE.Mesh or THREE.Group!) ---

  /**
   * Exact-envelope chamfered/rounded box.
   * Centered at x=0, z=0; rests from y=0 to y=height (unless centerY: true).
   */
  function roundedBox({
    width = 0.2,
    height = 0.2,
    depth = 0.2,
    radius = 0.012,
    bevel = null,
    centerY = false,
    material = materials.brushedSteel,
    name = 'RoundedBox',
  } = {}) {
    const ww = Math.max(0.004, num(width, 0.2));
    const hh = Math.max(0.004, num(height, 0.2));
    const dd = Math.max(0.004, num(depth, 0.2));
    const b = Math.min(parseBevel(bevel ?? radius, 0.01), ww * 0.25, hh * 0.35, dd * 0.25);
    const cr = Math.min(Math.max(0.001, num(radius, b)), (ww - b * 2) * 0.45, (dd - b * 2) * 0.45);
    const shape = roundedRectShape(Math.max(0.002, ww - b * 2), Math.max(0.002, dd - b * 2), cr);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, hh - b * 2),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3,
      curveSegments: 20,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, centerY ? (b - hh / 2) : b, 0);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Extrude any 2D Shape vertically along +Y from y=0 to y=height.
   * NOTE: shape (x, y_shape) maps to world (x, z = -y_shape).
   */
  function extrudePlanYMesh(shape, height, material = materials.brushedSteel, {
    bevel = 0.003,
    bevelSegs = 3,
    curveSegs = 32,
    name = 'ExtrudePlanY',
  } = {}) {
    const hh = Math.max(0.002, num(height, 0.05));
    const b = Math.min(parseBevel(bevel, 0.003), hh * 0.35);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, hh - b * 2),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: (bevel && typeof bevel === 'object' && num(bevel.bevelSegments, bevelSegs)) || bevelSegs,
      curveSegments: curveSegs,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, b, 0);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Extrude any 2D XY Shape forward along +Z from z=0 to z=depth.
   */
  function extrudeZMesh(shape, depth, material = materials.brushedSteel, {
    bevel = 0.002,
    bevelSegs = 3,
    curveSegs = 28,
    name = 'ExtrudeZ',
  } = {}) {
    const dd = Math.max(0.002, num(depth, 0.05));
    const b = Math.min(parseBevel(bevel, 0.002), dd * 0.35);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, dd - b * 2),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: (bevel && typeof bevel === 'object' && num(bevel.bevelSegments, bevelSegs)) || bevelSegs,
      curveSegments: curveSegs,
    });
    geo.translate(0, 0, b);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Revolve [[r, y], ...] around +Y vertical axis. Returns THREE.Mesh.
   * Note: THREE.LatheGeometry natively computes seamless blended normals across phi=0/2pi;
   * do NOT overwrite them with geo.computeVertexNormals() (which breaks the seam!).
   */
  function latheYMesh(profileRY, material = materials.brushedSteel, {
    segments = 56,
    name = 'LatheY',
  } = {}) {
    const pts = (profileRY || [[0.05, 0], [0.05, 0.1]]).map(([r, y]) =>
      new THREE.Vector2(Math.max(0.0005, num(r, 0.01)), num(y, 0))
    );
    const geo = new THREE.LatheGeometry(pts, Math.max(12, Math.round(num(segments, 56))));
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Revolve [[r, z], ...] around +Z axis (z maps directly to +Z). Returns THREE.Mesh.
   */
  function latheZMesh(profileRZ, material = materials.brushedSteel, {
    segments = 64,
    name = 'LatheZ',
  } = {}) {
    const pts = (profileRZ || [[0.05, 0], [0.05, 0.1]]).map(([r, z]) =>
      new THREE.Vector2(Math.max(0.0005, num(r, 0.01)), num(z, 0))
    );
    const geo = new THREE.LatheGeometry(pts, Math.max(12, Math.round(num(segments, 64))));
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * 3D pipe / cable / handle / polygonal frame from [[x,y,z], ...].
   * - Automatically deduplicates consecutive / closing duplicate points when closed=true.
   * - Uses crisp straight mitered segments (zero CatmullRom overshoot!) when sharpCorners=true,
   *   when points.length === 2, or for closed polygonal loops (3..10 unique vertices or
   *   tubularSegments <= points.length) unless sharpCorners=false is explicitly set.
   * - Uses smooth CatmullRomCurve3 spline otherwise (cables, handles, organic curves, >=11-pt loops).
   */
  function tubePath({
    points = [[0, 0, 0], [0, 0.2, 0.1]],
    radius = 0.015,
    tubularSegments = 40,
    radialSegments = 16,
    closed = false,
    capEnds = true,
    sharpCorners = undefined,
    material = materials.polishedChrome,
    name = 'TubePath',
  } = {}) {
    const rawVecs = (Array.isArray(points) ? points : [[0, 0, 0], [0, 0.2, 0.1]]).map((p) => Array.isArray(p)
      ? new THREE.Vector3(num(p[0], 0), num(p[1], 0), num(p[2], 0))
      : new THREE.Vector3(num(p?.x, 0), num(p?.y, 0), num(p?.z, 0))
    );
    const vecs = [];
    for (const v of rawVecs) {
      if (vecs.length === 0 || v.distanceTo(vecs[vecs.length - 1]) > 1e-5) {
        vecs.push(v);
      }
    }
    if (closed && vecs.length >= 3 && vecs[0].distanceTo(vecs[vecs.length - 1]) < 1e-4) {
      vecs.pop();
    }
    const r = Math.max(0.001, num(radius, 0.015));
    const radSegs = Math.max(6, Math.round(num(radialSegments, 16)));
    if (vecs.length < 2) {
      const fallback = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), material);
      if (vecs.length === 1) fallback.position.copy(vecs[0]);
      fallback.name = name;
      return fallback;
    }

    const rawTubSegs = Math.max(2, Math.round(num(tubularSegments, 40)));
    const useSharpPolyline =
      sharpCorners === true ||
      (sharpCorners !== false && (
        vecs.length === 2 ||
        (closed && vecs.length >= 3 && (vecs.length <= 10 || rawTubSegs <= vecs.length))
      ));

    let tube;
    if (useSharpPolyline) {
      const segCount = closed ? vecs.length : vecs.length - 1;
      const tangents = [];
      for (let i = 0; i < segCount; i++) {
        const a = vecs[i];
        const b = vecs[(i + 1) % vecs.length];
        tangents.push(new THREE.Vector3().subVectors(b, a).normalize());
      }
      const pos = [];
      const uvs = [];
      const indices = [];
      const tmpUp = new THREE.Vector3();
      const tmpN = new THREE.Vector3();
      const tmpB = new THREE.Vector3();
      const tmpV = new THREE.Vector3();
      const tmpP = new THREE.Vector3();

      for (let i = 0; i < segCount; i++) {
        const a = vecs[i];
        const b = vecs[(i + 1) % vecs.length];
        const T = tangents[i];
        const tPrev = (i > 0 || closed) ? tangents[(i - 1 + segCount) % segCount] : T;
        const tNext = (i < segCount - 1 || closed) ? tangents[(i + 1) % segCount] : T;

        const mA = new THREE.Vector3().addVectors(tPrev, T);
        if (mA.lengthSq() < 1e-6) mA.copy(T); else mA.normalize();
        const mB = new THREE.Vector3().addVectors(T, tNext);
        if (mB.lengthSq() < 1e-6) mB.copy(T); else mB.normalize();

        const denomA = Math.max(0.45, T.dot(mA));
        const denomB = Math.max(0.45, T.dot(mB));

        tmpUp.set(Math.abs(T.y) < 0.92 ? 0 : 1, Math.abs(T.y) < 0.92 ? 1 : 0, 0);
        tmpN.crossVectors(tmpUp, T).normalize();
        tmpB.crossVectors(T, tmpN).normalize(); // right-handed: N x B = T, B x T = N

        const baseIdx = pos.length / 3;
        for (let k = 0; k <= radSegs; k++) {
          const ang = (k / radSegs) * Math.PI * 2;
          const ca = Math.cos(ang) * r;
          const sa = Math.sin(ang) * r;
          tmpV.copy(tmpN).multiplyScalar(ca).addScaledVector(tmpB, sa);

          const sA = THREE.MathUtils.clamp(-tmpV.dot(mA) / denomA, -2.0 * r, 2.0 * r);
          tmpP.copy(a).add(tmpV).addScaledVector(T, sA);
          pos.push(tmpP.x, tmpP.y, tmpP.z);
          uvs.push(k / radSegs, 0);

          const sB = THREE.MathUtils.clamp(-tmpV.dot(mB) / denomB, -2.0 * r, 2.0 * r);
          tmpP.copy(b).add(tmpV).addScaledVector(T, sB);
          pos.push(tmpP.x, tmpP.y, tmpP.z);
          uvs.push(k / radSegs, 1);
        }

        for (let k = 0; k < radSegs; k++) {
          const iA0 = baseIdx + k * 2;
          const iB0 = iA0 + 1;
          const iA1 = baseIdx + (k + 1) * 2;
          const iB1 = iA1 + 1;
          indices.push(iA0, iA1, iB1, iA0, iB1, iB0);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      tube = new THREE.Mesh(geo, material);
      tube.name = name;
    } else {
      const curve = new THREE.CatmullRomCurve3(vecs, closed);
      const geo = new THREE.TubeGeometry(curve, rawTubSegs, r, radSegs, closed);
      tube = new THREE.Mesh(geo, material);
      tube.name = name;
    }

    if (!capEnds || closed) return tube;

    const grp = new THREE.Group();
    grp.name = name;
    grp.add(tube);
    const capGeo = new THREE.SphereGeometry(r, 14, 10);
    const c1 = new THREE.Mesh(capGeo, material);
    c1.position.copy(vecs[0]);
    const c2 = new THREE.Mesh(capGeo, material);
    c2.position.copy(vecs[vecs.length - 1]);
    grp.add(c1, c2);
    return grp;
  }

  /**
   * Mathematically guarantees outward-facing triangle winding on any closed or open BufferGeometry
   * using exact centroid-shifted signed volume (Divergence Theorem), preventing inside-out shells
   * where FrontSide backface culling makes the outer surface disappear.
   */
  function ensureOutwardWinding(geometry) {
    if (!geometry || !geometry.attributes || !geometry.attributes.position) return geometry;
    const pos = geometry.attributes.position;
    if (pos.count < 3) return geometry;

    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < pos.count; i++) {
      cx += pos.getX(i); cy += pos.getY(i); cz += pos.getZ(i);
    }
    cx /= pos.count; cy /= pos.count; cz /= pos.count;

    const index = geometry.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    let signedVol6 = 0;
    let radialAlign = 0;

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      const ax = pos.getX(i0) - cx, ay = pos.getY(i0) - cy, az = pos.getZ(i0) - cz;
      const bx = pos.getX(i1) - cx, by = pos.getY(i1) - cy, bz = pos.getZ(i1) - cz;
      const dx = pos.getX(i2) - cx, dy = pos.getY(i2) - cy, dz = pos.getZ(i2) - cz;

      const bcx = by * dz - bz * dy;
      const bcy = bz * dx - bx * dz;
      const bcz = bx * dy - by * dx;
      signedVol6 += ax * bcx + ay * bcy + az * bcz;

      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = dx - ax, e2y = dy - ay, e2z = dz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      radialAlign += ((ax + bx + dx) * nx + (ay + by + dy) * ny + (az + bz + dz) * nz) / 3;
    }

    const inverted = Math.abs(signedVol6) > 1e-8 ? signedVol6 < 0 : radialAlign < 0;
    if (inverted) {
      if (index) {
        for (let t = 0; t < triCount; t++) {
          const i1 = index.getX(t * 3 + 1);
          const i2 = index.getX(t * 3 + 2);
          index.setX(t * 3 + 1, i2);
          index.setX(t * 3 + 2, i1);
        }
        index.needsUpdate = true;
      } else {
        for (const attr of Object.values(geometry.attributes)) {
          if (!attr || !attr.itemSize) continue;
          const sz = attr.itemSize;
          for (let t = 0; t < triCount; t++) {
            const k1 = (t * 3 + 1) * sz;
            const k2 = (t * 3 + 2) * sz;
            for (let c = 0; c < sz; c++) {
              const tmp = attr.array[k1 + c];
              attr.array[k1 + c] = attr.array[k2 + c];
              attr.array[k2 + c] = tmp;
            }
          }
          attr.needsUpdate = true;
        }
      }
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  /**
   * Sweeps a rounded-rectangle (optionally grooved/molded) solid cross-section along any 3D spline
   * using parallel-transport frames (zero twisting!), uniform arc-length UVs, and guaranteed outward winding.
   */
  function sweptProfile({
    points = [],
    halfWidth = 0.025,
    halfHeight = 0.02,
    cornerRadius = 0.008,
    grooveDepth = 0,
    taper = null,
    radialSegments = 16,
    tubularSegments = 48,
    capEnds = true,
    closed = false,
    material = materials.walnutWood,
    name = 'SweptProfile',
  } = {}) {
    if (!Array.isArray(points) || points.length < 2) {
      return roundedBox({ width: halfWidth * 2, height: halfHeight * 2, depth: 0.1, material, name });
    }
    const ctrl = points.map((p) => new THREE.Vector3(num(p[0], 0), num(p[1], 0), num(p[2], 0)));
    const curve = new THREE.CatmullRomCurve3(ctrl, Boolean(closed), 'centripetal', 0.5);
    const nSteps = Math.max(8, Math.round(num(tubularSegments, 48)));
    const P = [];
    for (let i = 0; i <= nSteps; i++) P.push(curve.getPoint(i / nSteps));

    const hw = Math.max(0.001, num(halfWidth, 0.025));
    const hh = Math.max(0.001, num(halfHeight, 0.02));
    const r = Math.min(Math.max(0, num(cornerRadius, 0.006)), hw * 0.92, hh * 0.92);
    const gd = Math.max(0, num(grooveDepth, 0));
    const perCorner = Math.max(2, Math.floor(Math.max(8, radialSegments) / 4));
    const rawProfile = [];
    const cornerArc = (cx, cy, a0, a1) => {
      for (let i = 0; i <= perCorner; i++) {
        const a = a0 + (a1 - a0) * (i / perCorner);
        rawProfile.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    };
    const groovedFace = (u, inward, asc) => {
      const vMax = hh - r;
      if (vMax < 0.003) { rawProfile.push([u, 0]); return; }
      const gw = Math.min(0.0024, vMax * 0.18);
      const vg = Math.max(gw + 0.001, vMax - 0.004);
      for (const vc of (asc ? [-vg, vg] : [vg, -vg])) {
        const a = asc ? -gw : gw;
        const b = asc ? gw : -gw;
        rawProfile.push([u, vc + a]);
        rawProfile.push([u - inward * gd, vc]);
        rawProfile.push([u, vc + b]);
      }
    };
    cornerArc(hw - r, hh - r, 0, Math.PI / 2);
    rawProfile.push([0, hh]);
    cornerArc(-hw + r, hh - r, Math.PI / 2, Math.PI);
    if (gd > 0) groovedFace(-hw, -1, false);
    else rawProfile.push([-hw, 0]);
    cornerArc(-hw + r, -hh + r, Math.PI, 1.5 * Math.PI);
    rawProfile.push([0, -hh]);
    cornerArc(hw - r, -hh + r, 1.5 * Math.PI, 2 * Math.PI);
    if (gd > 0) groovedFace(hw, 1, true);
    else rawProfile.push([hw, 0]);

    const profile = [];
    for (const pt of rawProfile) {
      const prev = profile[profile.length - 1];
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-6) profile.push(pt);
    }
    const M = profile.length;

    const tangents = P.map((_, i) => {
      const prev = P[Math.max(0, i - 1)];
      const next = P[Math.min(P.length - 1, i + 1)];
      const t = new THREE.Vector3().subVectors(next, prev);
      return t.lengthSq() > 1e-10 ? t.normalize() : new THREE.Vector3(0, 1, 0);
    });
    const refUp = Math.abs(tangents[0].y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    let U = new THREE.Vector3().crossVectors(refUp, tangents[0]).normalize();
    let V = new THREE.Vector3().crossVectors(tangents[0], U).normalize();
    const rings = [{ P: P[0], U: U.clone(), V: V.clone(), t: 0 }];
    for (let i = 1; i < P.length; i++) {
      const q = new THREE.Quaternion().setFromUnitVectors(tangents[i - 1], tangents[i]);
      U = U.clone().applyQuaternion(q).normalize();
      V = new THREE.Vector3().crossVectors(tangents[i], U).normalize();
      U = new THREE.Vector3().crossVectors(V, tangents[i]).normalize();
      rings.push({ P: P[i], U: U.clone(), V: V.clone(), t: i / (P.length - 1) });
    }

    const arc = [0];
    for (let i = 1; i < rings.length; i++) arc.push(arc[i - 1] + rings[i].P.distanceTo(rings[i - 1].P));
    const totalArc = arc[arc.length - 1] || 1;

    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const s = typeof taper === 'function' ? Math.max(0.05, num(taper(ring.t), 1)) : 1;
      for (let j = 0; j < M; j++) {
        const [pu, pv] = profile[j];
        const v = ring.P.clone().addScaledVector(ring.U, pu * s).addScaledVector(ring.V, pv * s);
        positions.push(v.x, v.y, v.z);
        uvs.push(j / M, arc[i] / totalArc);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < M; j++) {
        const jn = (j + 1) % M;
        const a = i * M + j;
        const b = i * M + jn;
        const c = (i + 1) * M + j;
        const d = (i + 1) * M + jn;
        indices.push(a, b, c, b, d, c);
      }
    }
    if (capEnds && !closed) {
      const startCenter = positions.length / 3;
      positions.push(rings[0].P.x, rings[0].P.y, rings[0].P.z);
      uvs.push(0.5, 0);
      for (let j = 0; j < M; j++) indices.push(startCenter, j, (j + 1) % M);

      const endCenter = positions.length / 3;
      const last = rings[rings.length - 1];
      positions.push(last.P.x, last.P.y, last.P.z);
      uvs.push(0.5, 1);
      const base = (rings.length - 1) * M;
      for (let j = 0; j < M; j++) indices.push(endCenter, base + ((j + 1) % M), base + j);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    ensureOutwardWinding(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Smooth Multi-Section 3D Lofting!
   * sections: Array of { center: [x,y,z], rx, rz, ry?, shape?: 'ellipse'|'rect', rot?: [rx,ry,rz] }
   * Default cross-section lies in local XZ plane (stacked along Y), rotated by `rot`.
   */
  function loftMesh({
    sections = [],
    radialSegments = 32,
    capEnds = true,
    material = materials.brushedSteel,
    name = 'LoftMesh',
  } = {}) {
    if (!Array.isArray(sections) || sections.length < 2) {
      return roundedBox({ width: 0.1, height: 0.1, depth: 0.1, material, name });
    }
    const segs = Math.max(8, Math.round(num(radialSegments, 32)));
    const rings = sections.map((sec) => {
      const c = sec.center || [0, 0, 0];
      const cx = num(c[0], 0), cy = num(c[1], 0), cz = num(c[2], 0);
      const rx = Math.max(0.001, num(sec.rx ?? sec.r, 0.05));
      const rz = Math.max(0.001, num(sec.rz ?? sec.ry ?? sec.r, rx));
      const euler = new THREE.Euler(
        num(sec.rot?.[0], 0),
        num(sec.rot?.[1], 0),
        num(sec.rot?.[2], 0)
      );
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        let lx = Math.cos(a) * rx;
        let lz = Math.sin(a) * rz;
        if (sec.shape === 'rect') {
          // Superellipse (rounded rectangle cross-section)
          const p = 0.25;
          const ca = Math.cos(a), sa = Math.sin(a);
          lx = Math.sign(ca) * Math.pow(Math.abs(ca), p) * rx;
          lz = Math.sign(sa) * Math.pow(Math.abs(sa), p) * rz;
        }
        const v = new THREE.Vector3(lx, 0, lz).applyEuler(euler);
        v.x += cx; v.y += cy; v.z += cz;
        pts.push(v);
      }
      return { center: new THREE.Vector3(cx, cy, cz), pts };
    });

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let r = 0; r < rings.length; r++) {
      const vCoord = r / (rings.length - 1);
      for (let i = 0; i <= segs; i++) {
        const p = rings[r].pts[i % segs];
        positions.push(p.x, p.y, p.z);
        uvs.push(i / segs, vCoord);
      }
    }

    const rowLen = segs + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < segs; i++) {
        const a = r * rowLen + i;
        const b = a + 1;
        const c = (r + 1) * rowLen + i;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    if (capEnds) {
      // Bottom cap
      const botCenterIdx = positions.length / 3;
      const bc = rings[0].center;
      positions.push(bc.x, bc.y, bc.z);
      uvs.push(0.5, 0.5);
      for (let i = 0; i < segs; i++) {
        indices.push(botCenterIdx, i + 1, i);
      }
      // Top cap
      const topCenterIdx = positions.length / 3;
      const tc = rings[rings.length - 1].center;
      positions.push(tc.x, tc.y, tc.z);
      uvs.push(0.5, 0.5);
      const topStart = (rings.length - 1) * rowLen;
      for (let i = 0; i < segs; i++) {
        indices.push(topCenterIdx, topStart + i, topStart + i + 1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    ensureOutwardWinding(geo);
    const mat = material.clone ? material.clone() : material;
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    return mesh;
  }

  /**
   * Real 3D Knurled / Fluted / Geared Ring centered at 0 along axis ('x' | 'y' | 'z').
   */
  function knurledRing({
    axis = 'y',
    radius = 0.08,
    length = 0.04,
    teeth = 40,
    toothDepth = 0.004,
    toothWidthRatio = 0.52,
    chamfer = 0.003,
    material = materials.brushedSteel,
    name = 'KnurledRing',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const r = Math.max(0.004, num(radius, 0.08));
    const len = Math.max(0.004, num(length, 0.04));
    const nTeeth = Math.max(6, Math.round(num(teeth, 40)));
    const td = Math.max(0.0005, num(toothDepth, 0.004));
    const half = len / 2;
    const ch = Math.min(parseBevel(chamfer, 0.003), len * 0.25, r * 0.3);

    const coreProf = [
      [0.001, -half],
      [r - ch, -half],
      [r, -half + ch],
      [r, half - ch],
      [r - ch, half],
      [0.001, half],
    ];
    const innerGrp = new THREE.Group();
    const core = latheYMesh(coreProf, material, { segments: 48, name: `${name}_Core` });
    innerGrp.add(core);

    const pitch = (2 * Math.PI * r) / nTeeth;
    const ribW = Math.max(0.001, pitch * num(toothWidthRatio, 0.52));
    const ribLen = Math.max(0.002, len - ch * 2.1);
    const ribGeo = new THREE.BoxGeometry(ribW, ribLen, td * 2);
    const inst = new THREE.InstancedMesh(ribGeo, material, nTeeth);
    inst.name = `${name}_Flutes`;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nTeeth; i++) {
      const a = (i / nTeeth) * Math.PI * 2;
      dummy.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    innerGrp.add(inst);

    if (axis === 'z') innerGrp.rotation.x = Math.PI / 2;
    else if (axis === 'x') innerGrp.rotation.z = -Math.PI / 2;
    grp.add(innerGrp);
    return grp;
  }

  /**
   * Real 3D Slotted Micro-Screw protruding along axis ('x'|'y'|'z'|'-x'|'-y'|'-z').
   */
  function slottedScrew({
    radius = 0.008,
    headHeight = 0.004,
    axis = 'z',
    angle = 0.4,
    material = materials.polishedChrome,
    slotMaterial = materials.darkCavity,
    name = 'MicroScrew',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const r = Math.max(0.001, num(radius, 0.008));
    const h = Math.max(0.001, num(headHeight, 0.004));

    const inner = new THREE.Group();
    const prof = [
      [r, -0.003],
      [r, h * 0.65],
      [r * 0.78, h],
      [0.0004, h],
    ];
    inner.add(latheYMesh(prof, material, { segments: 18, name: `${name}_Head` }));
    const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.55, h * 0.45, r * 0.24), slotMaterial);
    slot.position.y = h * 0.88;
    slot.rotation.y = num(angle, 0.4);
    inner.add(slot);

    if (axis === 'z') inner.rotation.x = Math.PI / 2;
    else if (axis === '-z') inner.rotation.x = -Math.PI / 2;
    else if (axis === '-y') inner.rotation.x = Math.PI;
    else if (axis === 'x') inner.rotation.z = -Math.PI / 2;
    else if (axis === '-x') inner.rotation.z = Math.PI / 2;

    grp.add(inner);
    return grp;
  }

  /**
   * UV-Guaranteed Circular Dial / Gauge / Clock Face using CircleGeometry (UVs strictly [0,1]!).
   * facing: '+y' | '+z' | '-z' | '+x' | '-x'
   */
  function dialFace({
    radius = 0.06,
    facing = '+z',
    texture = null,
    color = 0xffffff,
    roughness = 0.35,
    metalness = 0.1,
    segments = 48,
    name = 'DialFace',
  } = {}) {
    const geo = new THREE.CircleGeometry(Math.max(0.002, num(radius, 0.06)), Math.max(16, Math.round(num(segments, 48))));
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texture || null,
      roughness,
      metalness,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    if (facing === '+y') mesh.rotation.x = -Math.PI / 2;
    else if (facing === '-y') mesh.rotation.x = Math.PI / 2;
    else if (facing === '-z') mesh.rotation.y = Math.PI;
    else if (facing === '+x') mesh.rotation.y = Math.PI / 2;
    else if (facing === '-x') mesh.rotation.y = -Math.PI / 2;
    return mesh;
  }

  /**
   * Generic Framed Recessed Window / Gauge / Display Bezel on +Z.
   */
  function recessedPanel({
    width = 0.16,
    height = 0.10,
    cornerR = 0.01,
    border = 0.01,
    protrude = 0.012,
    frameMat = materials.polishedChrome,
    backMat = materials.darkCavity,
    glassMat = materials.clearGlass,
    name = 'RecessedPanel',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const outer = roundedRectShape(width + border * 2, height + border * 2, cornerR + border * 0.4);
    outer.holes.push(roundedRectShape(width, height, cornerR));
    const frame = extrudeZMesh(outer, protrude + 0.01, frameMat, { bevel: 0.002, name: `${name}_Frame` });
    frame.position.z = -0.01;
    grp.add(frame);

    const back = extrudeZMesh(roundedRectShape(width + 0.004, height + 0.004, cornerR), 0.006, backMat, { bevel: 0, name: `${name}_Back` });
    back.position.z = -0.004;
    grp.add(back);

    if (glassMat) {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.002, height - 0.002), glassMat);
      glass.position.z = protrude * 0.65;
      glass.name = `${name}_Glass`;
      grp.add(glass);
    }
    return grp;
  }

  /**
   * Radial Array Helper: repeats buildItem(i, angle) around axis ('x' | 'y' | 'z') at radius.
   */
  function radialArray({
    buildItem,
    count = 8,
    radius = 0.1,
    axis = 'y',
    startAngle = 0,
    endAngle = Math.PI * 2,
    orientOutward = true,
    name = 'RadialArray',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const n = Math.max(1, Math.round(num(count, 8)));
    const r = num(radius, 0.1);
    const fullCircle = Math.abs(endAngle - startAngle - Math.PI * 2) < 1e-4;
    for (let i = 0; i < n; i++) {
      const t = fullCircle ? i / n : (n === 1 ? 0 : i / (n - 1));
      const a = startAngle + t * (endAngle - startAngle);
      const item = buildItem(i, a);
      if (!item) continue;
      if (axis === 'z') {
        item.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        if (orientOutward) item.rotation.z = a;
      } else if (axis === 'x') {
        item.position.set(0, Math.cos(a) * r, Math.sin(a) * r);
        if (orientOutward) item.rotation.x = a;
      } else {
        item.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
        if (orientOutward) item.rotation.y = a;
      }
      grp.add(item);
    }
    return grp;
  }

  /**
   * Linear Array Helper: repeats buildItem(i) from start [x,y,z] stepping by step [dx,dy,dz].
   */
  function linearArray({
    buildItem,
    count = 5,
    start = [0, 0, 0],
    step = [0.05, 0, 0],
    name = 'LinearArray',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const n = Math.max(1, Math.round(num(count, 5)));
    for (let i = 0; i < n; i++) {
      const item = buildItem(i);
      if (!item) continue;
      item.position.set(
        num(start[0], 0) + num(step[0], 0) * i,
        num(start[1], 0) + num(step[1], 0) * i,
        num(start[2], 0) + num(step[2], 0) * i
      );
      grp.add(item);
    }
    return grp;
  }

  // --- Organic & Contoured Substrate Builders (Stage 1 Macro Form) ---

  function seededRand(seed = 1) {
    let s = (Math.floor(num(seed, 1) * 100003) ^ 0x6d2b79f5) >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function smoothNoise3(x, y, z, seed = 1) {
    const s = num(seed, 1) * 1.37;
    const n1 = Math.sin(x * 2.1 + s) * Math.cos(y * 1.9 - s * 0.7) * Math.sin(z * 2.3 + s * 0.4);
    const n2 = Math.sin(x * 4.7 - z * 3.1 + s * 1.9) * Math.cos(y * 4.3 + x * 2.7 - s);
    const n3 = Math.sin((x + y - z) * 7.3 + s * 2.3) * Math.cos((x - y + z) * 6.9 - s * 1.3);
    return n1 * 0.55 + n2 * 0.30 + n3 * 0.15;
  }

  /**
   * Variable-radius curved organic trunk / branch / surface-hugging root.
   * Uses parallel-transport (Bishop) frames to prevent pinching/twisting on S-curves,
   * deterministic bark/root fluting, seamless radial normals, and optional clampHeightFn(x,z,t)
   * so surface roots & vines organically hug contoured ground surfaces.
   */
  function organicBranch({
    points = [[0, 0, 0], [0, 0.3, 0.05], [0.08, 0.6, 0]],
    radii = null,
    radiusStart = 0.06,
    radiusEnd = 0.015,
    radialSegs = 18,
    tubularSegs = 36,
    ridgeAmp = 0.08,
    ridgeFreq = 5,
    twist = 1.2,
    clampHeightFn = null,
    clampOffset = null,
    capStart = true,
    capEnd = true,
    material = materials.rawBark,
    name = 'OrganicBranch',
  } = {}) {
    const rawPts = (Array.isArray(points) && points.length >= 2) ? points : [[0, 0, 0], [0, 0.3, 0]];
    const vecs = rawPts.map((p) => Array.isArray(p)
      ? new THREE.Vector3(num(p[0], 0), num(p[1], 0), num(p[2], 0))
      : new THREE.Vector3(num(p.x, 0), num(p.y, 0), num(p.z, 0))
    );
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
    const tSegs = Math.max(6, Math.round(num(tubularSegs, 36)));
    const rSegs = Math.max(8, Math.round(num(radialSegs, 18)));
    const rAmp = Math.max(0, Math.min(0.35, num(ridgeAmp, 0.08)));
    const rFreq = Math.max(2, Math.round(num(ridgeFreq, 5)));
    const tw = num(twist, 1.2);

    const sampleRadius = (t) => {
      if (Array.isArray(radii) && radii.length >= 2) {
        const scaled = Math.max(0, Math.min(1, t)) * (radii.length - 1);
        const i0 = Math.floor(scaled);
        const i1 = Math.min(radii.length - 1, i0 + 1);
        const f = scaled - i0;
        return Math.max(0.0015, num(radii[i0], 0.02) * (1 - f) + num(radii[i1], 0.01) * f);
      }
      const r0 = Math.max(0.002, num(radiusStart, 0.06));
      const r1 = Math.max(0.0015, num(radiusEnd, 0.015));
      return r0 + (r1 - r0) * t;
    };

    const centers = [];
    const rList = [];
    for (let i = 0; i <= tSegs; i++) {
      const t = i / tSegs;
      const p = curve.getPoint(t);
      const r = sampleRadius(t);
      if (typeof clampHeightFn === 'function') {
        const gy = clampHeightFn(p.x, p.z, t);
        if (typeof gy === 'number' && Number.isFinite(gy)) {
          const off = clampOffset !== null && Number.isFinite(Number(clampOffset))
            ? Number(clampOffset)
            : r * 0.22;
          p.y = gy + off;
        }
      }
      centers.push(p);
      rList.push(r);
    }

    // Parallel-transport (Bishop) frames along sampled centers
    const tangents = [];
    for (let i = 0; i <= tSegs; i++) {
      const prev = centers[Math.max(0, i - 1)];
      const next = centers[Math.min(tSegs, i + 1)];
      const tan = new THREE.Vector3().subVectors(next, prev);
      if (tan.lengthSq() < 1e-10) tan.set(0, 1, 0);
      else tan.normalize();
      tangents.push(tan);
    }

    const normals = [];
    const binormals = [];
    const initRef = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const n0 = new THREE.Vector3().crossVectors(tangents[0], initRef).normalize();
    const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
    normals.push(n0);
    binormals.push(b0);

    for (let i = 1; i <= tSegs; i++) {
      const prevT = tangents[i - 1];
      const curT = tangents[i];
      const axis = new THREE.Vector3().crossVectors(prevT, curT);
      const prevN = normals[i - 1].clone();
      if (axis.lengthSq() > 1e-10) {
        axis.normalize();
        const dot = Math.max(-1, Math.min(1, prevT.dot(curT)));
        const angle = Math.acos(dot);
        prevN.applyAxisAngle(axis, angle);
      }
      prevN.addScaledVector(curT, -prevN.dot(curT)).normalize();
      const curB = new THREE.Vector3().crossVectors(curT, prevN).normalize();
      normals.push(prevN);
      binormals.push(curB);
    }

    const positions = [];
    const uvs = [];
    const indices = [];
    const rowLen = rSegs + 1;

    for (let i = 0; i <= tSegs; i++) {
      const t = i / tSegs;
      const c = centers[i];
      const r = rList[i];
      const N = normals[i];
      const B = binormals[i];
      for (let j = 0; j <= rSegs; j++) {
        const u = j / rSegs;
        const a = u * Math.PI * 2;
        const flute = rAmp > 0
          ? (0.65 * Math.sin(a * rFreq + t * tw * Math.PI * 2) + 0.35 * Math.cos(a * (rFreq + 2) - t * tw * 1.4))
          : 0;
        const rLocal = Math.max(0.001, r * (1 + rAmp * flute));
        const ca = Math.cos(a), sa = Math.sin(a);
        const px = c.x + (N.x * ca + B.x * sa) * rLocal;
        const py = c.y + (N.y * ca + B.y * sa) * rLocal;
        const pz = c.z + (N.z * ca + B.z * sa) * rLocal;
        positions.push(px, py, pz);
        uvs.push(u, t);
      }
    }

    for (let i = 0; i < tSegs; i++) {
      for (let j = 0; j < rSegs; j++) {
        const a = i * rowLen + j;
        const b = a + 1;
        const c = (i + 1) * rowLen + j;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    if (capStart) {
      const idx = positions.length / 3;
      const c0 = centers[0];
      positions.push(c0.x, c0.y, c0.z);
      uvs.push(0.5, 0);
      for (let j = 0; j < rSegs; j++) indices.push(idx, j + 1, j);
    }
    if (capEnd) {
      const idx = positions.length / 3;
      const c1 = centers[tSegs];
      positions.push(c1.x, c1.y, c1.z);
      uvs.push(0.5, 1);
      const base = tSegs * rowLen;
      for (let j = 0; j < rSegs; j++) indices.push(idx, base + j, base + j + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    ensureOutwardWinding(geo);

    // Weld seam normals across j=0 and j=rSegs for silky seamless organic lighting
    const normAttr = geo.getAttribute('normal');
    for (let i = 0; i <= tSegs; i++) {
      const i0 = i * rowLen;
      const i1 = i * rowLen + rSegs;
      const nx = normAttr.getX(i0) + normAttr.getX(i1);
      const ny = normAttr.getY(i0) + normAttr.getY(i1);
      const nz = normAttr.getZ(i0) + normAttr.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
      normAttr.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    normAttr.needsUpdate = true;

    const mat = material.clone ? material.clone() : material;
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;

    const sampleAt = (tRaw) => {
      const t = Math.max(0, Math.min(1, num(tRaw, 0)));
      const scaled = t * tSegs;
      const i0 = Math.floor(scaled);
      const i1 = Math.min(tSegs, i0 + 1);
      const f = scaled - i0;
      const p = new THREE.Vector3().lerpVectors(centers[i0], centers[i1], f);
      const r = rList[i0] * (1 - f) + rList[i1] * f;
      const tan = new THREE.Vector3().lerpVectors(tangents[i0], tangents[i1], f).normalize();
      const N = new THREE.Vector3().lerpVectors(normals[i0], normals[i1], f).normalize();
      const B = new THREE.Vector3().lerpVectors(binormals[i0], binormals[i1], f).normalize();
      return { point: [p.x, p.y, p.z], radius: r, tangent: [tan.x, tan.y, tan.z], _N: N, _B: B };
    };

    const sampleAtY = (targetY) => {
      const ty = num(targetY, centers[0].y);
      for (let i = 0; i < tSegs; i++) {
        const y0 = centers[i].y, y1 = centers[i + 1].y;
        if ((y0 <= ty && ty <= y1) || (y1 <= ty && ty <= y0)) {
          const denom = y1 - y0;
          const f = Math.abs(denom) > 1e-8 ? (ty - y0) / denom : 0;
          return sampleAt((i + Math.max(0, Math.min(1, f))) / tSegs);
        }
      }
      // Fallback to closest ring in Y
      let bestI = 0, bestD = Infinity;
      for (let i = 0; i <= tSegs; i++) {
        const d = Math.abs(centers[i].y - ty);
        if (d < bestD) { bestD = d; bestI = i; }
      }
      return sampleAt(bestI / tSegs);
    };

    const sampleSurface = (tRaw, angleRad = 0, embed = 0.004) => {
      const s = sampleAt(tRaw);
      const a = num(angleRad, 0);
      const rad = Math.max(0.001, s.radius - num(embed, 0.004));
      const ca = Math.cos(a), sa = Math.sin(a);
      return [
        s.point[0] + (s._N.x * ca + s._B.x * sa) * rad,
        s.point[1] + (s._N.y * ca + s._B.y * sa) * rad,
        s.point[2] + (s._N.z * ca + s._B.z * sa) * rad,
      ];
    };

    mesh.userData.sampleAt = (tRaw) => {
      const { point, radius, tangent } = sampleAt(tRaw);
      return { point, radius, tangent };
    };
    mesh.userData.sampleAtY = (targetY) => {
      const { point, radius, tangent } = sampleAtY(targetY);
      return { point, radius, tangent };
    };
    mesh.userData.sampleSurface = sampleSurface;
    return mesh;
  }

  /**
   * Voluminous, organically lumpy 3D multi-lobe mass for Stage 1 foliage clouds, shrubs, or moss cushions.
   * Explicitly prevents flat smooth pancake/UFO disk silhouettes!
   */
  function organicMassCluster({
    center = [0, 0, 0],
    radii = null,
    rx = 0.24,
    ry = 0.13,
    rz = 0.20,
    lobes = 6,
    bumpAmp = 0.20,
    flatBottom = 0.35,
    seed = 1,
    material = materials.foliageMid,
    colorVariation = 0.14,
    detail = 2,
    name = 'OrganicMassCluster',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const cx = Array.isArray(center) ? num(center[0], 0) : num(center?.x, 0);
    const cy = Array.isArray(center) ? num(center[1], 0) : num(center?.y, 0);
    const cz = Array.isArray(center) ? num(center[2], 0) : num(center?.z, 0);
    grp.position.set(cx, cy, cz);

    const RX = Math.max(0.02, Array.isArray(radii) ? num(radii[0], rx) : num(rx, 0.24));
    const RZ = Math.max(0.02, Array.isArray(radii) ? num(radii[2], rz) : num(rz, 0.20));
    const rawRY = Math.max(0.015, Array.isArray(radii) ? num(radii[1], ry) : num(ry, 0.13));
    // Enforce anti-pancake minimum 3D volume height
    const RY = Math.max(rawRY, Math.min(RX, RZ) * 0.32);

    const nLobes = Math.max(3, Math.min(12, Math.round(num(lobes, 6))));
    const bAmp = Math.max(0.06, Math.min(0.36, num(bumpAmp, 0.20)));
    const fBot = Math.max(0, Math.min(0.65, num(flatBottom, 0.35)));
    const det = Math.max(1, Math.min(3, Math.round(num(detail, 2))));
    const cVar = Math.max(0, Math.min(0.35, num(colorVariation, 0.14)));
    const rand = seededRand(seed);

    const baseColor = (material && material.color) ? material.color.clone() : new THREE.Color(0x2c5c3e);
    const hsl = { h: 0, s: 0, l: 0 };
    baseColor.getHSL(hsl);

    for (let k = 0; k < nLobes; k++) {
      const geo = new THREE.IcosahedronGeometry(1, det);
      const pos = geo.getAttribute('position');
      const isCrown = k === 0;
      const ang = (k / Math.max(1, nLobes - 1)) * Math.PI * 2 + (rand() - 0.5) * 0.65;
      const ringDist = isCrown ? 0.12 : (0.38 + rand() * 0.30);
      const ox = isCrown ? (rand() - 0.5) * RX * 0.16 : Math.cos(ang) * RX * ringDist;
      const oz = isCrown ? (rand() - 0.5) * RZ * 0.16 : Math.sin(ang) * RZ * ringDist;
      const oy = isCrown ? RY * 0.26 : (rand() - 0.42) * RY * 0.45;

      const sFactor = isCrown ? 0.68 : (0.44 + rand() * 0.26);
      const lrx = RX * sFactor * (0.88 + rand() * 0.26);
      const lry = RY * (isCrown ? 0.88 : (0.64 + rand() * 0.34));
      const lrz = RZ * sFactor * (0.88 + rand() * 0.26);

      const lobeSeed = num(seed, 1) * 13.7 + k * 5.31;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const n = smoothNoise3(vx * 1.45, vy * 1.45, vz * 1.45, lobeSeed);
        const disp = 1 + n * bAmp;
        let x = vx * disp * lrx;
        let y = vy * disp * lry;
        let z = vz * disp * lrz;
        if (y < 0) y *= (1 - fBot);
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();

      const mat = material.clone ? material.clone() : new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.78 });
      // Upper/crown lobes slightly brighter, lower/outer underside lobes slightly deeper
      const elevShade = (oy / Math.max(0.01, RY)) * cVar * 0.6 + (rand() - 0.5) * cVar * 0.5;
      mat.color.setHSL(
        (hsl.h + (rand() - 0.5) * 0.025 + 1) % 1,
        Math.max(0.08, Math.min(0.95, hsl.s + (rand() - 0.5) * 0.06)),
        Math.max(0.07, Math.min(0.75, hsl.l + elevShade))
      );

      const lobeMesh = new THREE.Mesh(geo, mat);
      lobeMesh.position.set(ox, oy, oz);
      lobeMesh.rotation.y = rand() * Math.PI * 2;
      lobeMesh.name = `${name}_Lobe${k}`;
      grp.add(lobeMesh);
    }
    return grp;
  }

  /**
   * Watertight concentric-ring contoured substrate (soil / moss bed / sand / water basin)
   * conforming strictly to roundedRect, ellipse, or circle interior with enforced rim recess!
   * Also attaches mesh.userData.sampleHeight(x, z) so roots & rocks hug the exact surface.
   */
  function contouredSubstrate({
    shapeType = 'roundedRect',
    width = 1.2,
    depth = 0.85,
    cornerR = 0.10,
    rimY = 0.28,
    recessBelowRim = 0.035,
    bottomY = 0.08,
    moundLiftFn = null,
    heightFn = null,
    bumpAmp = 0.008,
    rings = 14,
    segs = 64,
    seed = 1,
    material = materials.soilBase,
    name = 'ContouredSubstrate',
  } = {}) {
    const W = Math.max(0.04, num(width, 1.2));
    const D = Math.max(0.04, num(depth, 0.85));
    const hx = W / 2, hz = D / 2;
    const cr = Math.min(Math.max(0.002, num(cornerR, 0.10)), hx - 0.002, hz - 0.002);
    const rY = num(rimY, 0.28);
    const recess = Math.max(0.012, num(recessBelowRim, 0.035));
    const edgeY = rY - recess;
    const bY = Math.min(edgeY - 0.01, num(bottomY, 0.08));
    const nRings = Math.max(4, Math.round(num(rings, 14)));
    const nSegs = Math.max(16, Math.round(num(segs, 64)));
    const bAmp = Math.max(0, Math.min(0.03, num(bumpAmp, 0.008)));

    // Exact ray-distance R(theta) from origin to perimeter
    const perimeterDist = (theta) => {
      const dx = Math.cos(theta), dz = Math.sin(theta);
      if (shapeType === 'circle') return Math.min(hx, hz);
      if (shapeType === 'ellipse') {
        return 1 / Math.hypot(dx / hx, dz / hz);
      }
      // Analytical ray vs rounded rectangle
      const tx = Math.abs(dx) > 1e-8 ? hx / Math.abs(dx) : 1e9;
      const tz = Math.abs(dz) > 1e-8 ? hz / Math.abs(dz) : 1e9;
      let t = Math.min(tx, tz);
      const px = dx * t, pz = dz * t;
      const ix = hx - cr, iz = hz - cr;
      if (Math.abs(px) > ix && Math.abs(pz) > iz) {
        const cx = Math.sign(px) * ix;
        const cz = Math.sign(pz) * iz;
        // Solve |t*d - c|^2 = cr^2
        const bDot = dx * cx + dz * cz;
        const cSq = cx * cx + cz * cz - cr * cr;
        const disc = Math.max(0, bDot * bDot - cSq);
        t = bDot + Math.sqrt(disc);
      }
      return t;
    };

    const userFn = typeof moundLiftFn === 'function' ? moundLiftFn : (typeof heightFn === 'function' ? heightFn : null);
    const sampleHeight = (x, z) => {
      const theta = Math.atan2(z, x);
      const maxR = Math.max(1e-5, perimeterDist(theta));
      const u = Math.min(1, Math.hypot(x, z) / maxR);
      // Smooth envelope guarantees u=1 ALWAYS locks to edgeY (below rimY!)
      const edgeEnv = Math.max(0, 1 - Math.pow(u, 3.2));
      let lift = 0;
      if (userFn) {
        const raw = userFn(x, z, u);
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          // If caller passed world-Y via heightFn (> edgeY*0.65), convert to delta above edgeY
          lift = (typeof moundLiftFn !== 'function' && raw > edgeY * 0.65) ? (raw - edgeY) : raw;
        }
      }
      const micro = bAmp * smoothNoise3(x * 7.5, 0.3, z * 7.5, seed) * edgeEnv;
      return edgeY + lift * edgeEnv + micro;
    };

    const positions = [];
    const uvs = [];
    const indices = [];

    // Center vertex (index 0)
    const cy0 = sampleHeight(0, 0);
    positions.push(0, cy0, 0);
    uvs.push(0.5, 0.5);

    // Concentric surface rings (ring 1..nRings)
    for (let r = 1; r <= nRings; r++) {
      const u = r / nRings;
      for (let s = 0; s < nSegs; s++) {
        const theta = (s / nSegs) * Math.PI * 2;
        const dist = perimeterDist(theta) * u;
        const x = Math.cos(theta) * dist;
        const z = Math.sin(theta) * dist;
        const y = sampleHeight(x, z);
        positions.push(x, y, z);
        uvs.push(0.5 + x / W, 0.5 + z / D);
      }
    }

    // Center fan
    for (let s = 0; s < nSegs; s++) {
      const a = 1 + s;
      const b = 1 + ((s + 1) % nSegs);
      indices.push(0, b, a);
    }

    // Ring quads
    for (let r = 1; r < nRings; r++) {
      const startA = 1 + (r - 1) * nSegs;
      const startB = 1 + r * nSegs;
      for (let s = 0; s < nSegs; s++) {
        const sn = (s + 1) % nSegs;
        const a = startA + s, b = startA + sn;
        const c = startB + s, d = startB + sn;
        indices.push(a, b, d, a, d, c);
      }
    }

    // Closed outer vertical skirt down to bottomY (watertight seal inside container!)
    const topOuterStart = 1 + (nRings - 1) * nSegs;
    const botOuterStart = positions.length / 3;
    for (let s = 0; s < nSegs; s++) {
      const theta = (s / nSegs) * Math.PI * 2;
      const dist = perimeterDist(theta);
      const x = Math.cos(theta) * dist;
      const z = Math.sin(theta) * dist;
      positions.push(x, bY, z);
      uvs.push(s / nSegs, 0);
    }
    for (let s = 0; s < nSegs; s++) {
      const sn = (s + 1) % nSegs;
      const a = topOuterStart + s, b = topOuterStart + sn;
      const c = botOuterStart + s, d = botOuterStart + sn;
      indices.push(a, b, d, a, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    ensureOutwardWinding(geo);

    const mat = material.clone ? material.clone() : material;
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.userData.sampleHeight = sampleHeight;
    mesh.userData.edgeY = edgeY;
    return mesh;
  }

  /**
   * Faceted geological rock / accent stone / pebble with crag + strata displacement and flat grounded base.
   * Rests at y = 0 (when flatBottom=true) so placing at sampleHeight(x,z) - 0.02 embeds cleanly into soil.
   */
  function sculptedRock({
    rx = 0.14,
    ry = 0.10,
    rz = 0.12,
    radius = null,
    detail = 2,
    cragAmp = 0.24,
    strataAmp = 0.12,
    flatBottom = true,
    seed = 1,
    material = materials.naturalStone,
    name = 'SculptedRock',
  } = {}) {
    const RX = Math.max(0.01, num(radius ?? rx, 0.14));
    const RY = Math.max(0.01, num(radius ?? ry, 0.10));
    const RZ = Math.max(0.01, num(radius ?? rz, 0.12));
    const det = Math.max(1, Math.min(3, Math.round(num(detail, 2))));
    const cAmp = Math.max(0.05, Math.min(0.45, num(cragAmp, 0.24)));
    const sAmp = Math.max(0, Math.min(0.30, num(strataAmp, 0.12)));

    const baseGeo = new THREE.IcosahedronGeometry(1, det);
    const pos = baseGeo.getAttribute('position');
    let minY = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const crag = smoothNoise3(vx * 1.7, vy * 1.7, vz * 1.7, seed);
      const strata = Math.sin(vy * 6.5 + vx * 1.8 + seed) * sAmp;
      const disp = 1 + crag * cAmp + strata;
      let x = vx * disp * RX;
      let y = vy * disp * RY;
      let z = vz * disp * RZ;
      if (flatBottom && y < -RY * 0.35) y = -RY * 0.35 + (y + RY * 0.35) * 0.12;
      pos.setXYZ(i, x, y, z);
      if (y < minY) minY = y;
    }
    if (flatBottom && Number.isFinite(minY)) {
      baseGeo.translate(0, -minY, 0);
    }
    const facetedGeo = baseGeo.toNonIndexed();
    baseGeo.dispose();
    facetedGeo.computeVertexNormals();

    const mesh = new THREE.Mesh(facetedGeo, material);
    mesh.name = name;
    return mesh;
  }

  // --- Architectural Stage 1 Macro-Form Builders (Universal) ---

  /**
   * Watertight, thick-shelled polygonal / hipped / pyramidal / conical roof with optional
   * true CONCAVE swooping profile (concave > 0) and upturned flying-eave corners (eaveLift > 0).
   * Guarantees shared hip vertices (ZERO flaps or seam cracks), crisp per-facet hip creases,
   * closed underside soffit + outer fascia + inner collar, and optional hip ridges.
   */
  function polygonalRoof({
    sides = 6,
    rInner = 0.0,
    rOuter = 0.9,
    yBottom = 0.8,
    yTop = 1.2,
    concave = 0.25,
    eaveLift = 0.08,
    thickness = 0.035,
    ridgeRadius = 0.014,
    phaseAngle = 0,
    radialSegs = 14,
    facetSegs = 8,
    material = materials.darkSteel,
    ridgeMaterial = null,
    soffitMaterial = null,
    name = 'PolygonalRoof',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const N = Math.max(3, Math.min(48, Math.round(num(sides, 6))));
    const rIn = Math.max(0, num(rInner, 0));
    const rOut = Math.max(rIn + 0.04, num(rOuter, 0.9));
    const yBot = num(yBottom, 0.8);
    const yHi = Math.max(yBot + 0.04, num(yTop, 1.2));
    const H = yHi - yBot;
    const conc = Math.max(0, Math.min(0.6, num(concave, 0.25)));
    const lift = Math.max(0, Math.min(H * 0.65, num(eaveLift, 0.08)));
    const thick = Math.max(0.008, num(thickness, 0.035));
    const rRad = Math.max(0, num(ridgeRadius, 0.014));
    const phase = num(phaseAngle, 0);
    const uSegs = Math.max(4, Math.min(24, Math.round(num(radialSegs, 14))));
    const vSegs = Math.max(2, Math.min(16, Math.round(num(facetSegs, 8))));
    const powExp = 1 + conc * 3.0; // 1.0 = straight hip slope; >1.0 = strictly concave swoop!

    const vertexDirs = [];
    for (let k = 0; k < N; k++) {
      const a = phase + (k / N) * Math.PI * 2;
      vertexDirs.push([Math.cos(a), Math.sin(a)]);
    }

    const evalFacetPoint = (k, u, v, yOffset = 0) => {
      const p0 = vertexDirs[k % N];
      const p1 = vertexDirs[(k + 1) % N];
      const px = p0[0] * (1 - v) + p1[0] * v;
      const pz = p0[1] * (1 - v) + p1[1] * v;
      const cornerProx = Math.pow(Math.abs(2 * v - 1), 2.2); // 1 at hips, 0 at mid-eave
      const rBase = rIn + (rOut - rIn) * u;
      const flare = lift > 0 ? lift * 0.45 * Math.pow(u, 2.8) * cornerProx : 0;
      const r = rBase + flare;
      const yConcave = yBot + H * Math.pow(Math.max(0, 1 - u), powExp);
      const yCorner = lift * Math.pow(u, 2.4) * cornerProx;
      return [px * r, yConcave + yCorner + yOffset, pz * r];
    };

    // Build top shell, bottom soffit, outer fascia, and inner collar per facet
    // (per-facet vertices give razor-sharp architectural hip creases while keeping each slope silky smooth!)
    const topPos = [], topUv = [], topIdx = [];
    const botPos = [], botUv = [], botIdx = [];
    const rimPos = [], rimUv = [], rimIdx = [];

    const addQuad = (arrPos, arrUv, arrIdx, pA, pB, pC, pD) => {
      const base = arrPos.length / 3;
      arrPos.push(...pA, ...pB, ...pC, ...pD);
      arrUv.push(0, 0, 1, 0, 1, 1, 0, 1);
      arrIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    for (let k = 0; k < N; k++) {
      const tBase = topPos.length / 3;
      const bBase = botPos.length / 3;
      const row = vSegs + 1;
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        for (let iv = 0; iv <= vSegs; iv++) {
          const v = iv / vSegs;
          const ptTop = evalFacetPoint(k, u, v, 0);
          const ptBot = evalFacetPoint(k, u, v, -thick);
          topPos.push(ptTop[0], ptTop[1], ptTop[2]);
          topUv.push(v, u);
          botPos.push(ptBot[0], ptBot[1], ptBot[2]);
          botUv.push(v, u);
        }
      }
      for (let iu = 0; iu < uSegs; iu++) {
        for (let iv = 0; iv < vSegs; iv++) {
          const a = tBase + iu * row + iv;
          const b = a + 1;
          const c = tBase + (iu + 1) * row + iv;
          const d = c + 1;
          // Outward (+Y) winding: +v is clockwise from +Y, +u is outward -> (+v) x (+u) = +Y
          topIdx.push(a, b, d, a, d, c);

          const ba = bBase + iu * row + iv;
          const bb = ba + 1;
          const bc = bBase + (iu + 1) * row + iv;
          const bd = bc + 1;
          // Downward (-Y) soffit winding
          botIdx.push(ba, bd, bb, ba, bc, bd);
        }
      }

      // Closed outer eave fascia at u = 1
      for (let iv = 0; iv < vSegs; iv++) {
        const v0 = iv / vSegs, v1 = (iv + 1) / vSegs;
        addQuad(
          rimPos, rimUv, rimIdx,
          evalFacetPoint(k, 1, v0, 0),
          evalFacetPoint(k, 1, v0, -thick),
          evalFacetPoint(k, 1, v1, -thick),
          evalFacetPoint(k, 1, v1, 0)
        );
      }

      // Closed inner collar rim at u = 0 (when open-centered tiered roof)
      if (rIn > 0.005) {
        for (let iv = 0; iv < vSegs; iv++) {
          const v0 = iv / vSegs, v1 = (iv + 1) / vSegs;
          addQuad(
            rimPos, rimUv, rimIdx,
            evalFacetPoint(k, 0, v0, 0),
            evalFacetPoint(k, 0, v1, 0),
            evalFacetPoint(k, 0, v1, -thick),
            evalFacetPoint(k, 0, v0, -thick)
          );
        }
      }
    }

    const makePart = (pos, uv, idx, mat, partName) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = mat.clone ? mat.clone() : mat;
      m.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(g, m);
      mesh.name = partName;
      return mesh;
    };

    grp.add(makePart(topPos, topUv, topIdx, material, `${name}_TopShell`));
    grp.add(makePart(botPos, botUv, botIdx, soffitMaterial || material, `${name}_Soffit`));
    grp.add(makePart(rimPos, rimUv, rimIdx, ridgeMaterial || material, `${name}_Fascia`));

    // Raised hip ridges along each corner line (only for polygonal roofs N <= 16)
    const eaveVertices = [];
    const collarVertices = [];
    for (let k = 0; k < N; k++) {
      eaveVertices.push(evalFacetPoint(k, 1, 0, 0));
      collarVertices.push(evalFacetPoint(k, 0, 0, 0));
      if (rRad > 0 && N <= 16) {
        const ridgePts = [];
        for (let iu = 0; iu <= uSegs; iu++) {
          ridgePts.push(evalFacetPoint(k, iu / uSegs, 0, rRad * 0.45));
        }
        grp.add(tubePath({
          points: ridgePts,
          radius: rRad,
          tubularSegments: uSegs * 2,
          radialSegments: 10,
          capEnds: true,
          material: ridgeMaterial || material,
          name: `${name}_HipRidge${k}`,
        }));
      }
    }

    grp.userData.eaveVertices = eaveVertices;
    grp.userData.collarVertices = collarVertices;
    grp.userData.eaveMidY = yBot;
    grp.userData.eaveCornerY = yBot + lift;
    grp.userData.topY = yHi;
    return grp;
  }

  /**
   * Watertight thick-shelled pitched gable roof centered on XZ, wall-plate at y=0, ridge peak at y=ridgeHeight.
   */
  function gableRoof({
    width = 1.2,
    depth = 1.4,
    ridgeHeight = 0.45,
    overhangX = 0.12,
    overhangZ = 0.12,
    thickness = 0.04,
    ridgeAlong = 'z',
    material = materials.darkSteel,
    gableMaterial = null,
    name = 'GableRoof',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const W = Math.max(0.1, num(width, 1.2));
    const D = Math.max(0.1, num(depth, 1.4));
    const rh = Math.max(0.05, num(ridgeHeight, 0.45));
    const ox = Math.max(0, num(overhangX, 0.12));
    const oz = Math.max(0, num(overhangZ, 0.12));
    const t = Math.max(0.01, num(thickness, 0.04));

    const spanX = ridgeAlong === 'z' ? W : D;
    const lenZ = ridgeAlong === 'z' ? D : W;
    const ohSpan = ridgeAlong === 'z' ? ox : oz;
    const ohLen = ridgeAlong === 'z' ? oz : ox;
    const halfSpan = spanX / 2;
    const totalHalfSpan = halfSpan + ohSpan;
    const eaveDrop = (ohSpan / Math.max(0.05, halfSpan)) * rh;

    const inner = new THREE.Group();
    // Cross-section shape of roof shell in XY extruded along Z.
    // Wall-plate UNDERSIDE rests cleanly at y = 0 at x = +-halfSpan (so wall cornices NEVER poke through the roof!).
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-totalHalfSpan, -eaveDrop + t);
    roofShape.lineTo(0, rh + t);
    roofShape.lineTo(totalHalfSpan, -eaveDrop + t);
    roofShape.lineTo(totalHalfSpan, -eaveDrop);
    roofShape.lineTo(0, rh);
    roofShape.lineTo(-totalHalfSpan, -eaveDrop);
    roofShape.closePath();

    const totalLen = lenZ + ohLen * 2;
    const shell = extrudeZMesh(roofShape, totalLen, material, { bevel: 0.003, name: `${name}_Shell` });
    shell.position.z = -totalLen / 2;
    inner.add(shell);

    if (gableMaterial) {
      const tri = new THREE.Shape();
      tri.moveTo(-halfSpan, 0);
      tri.lineTo(halfSpan, 0);
      tri.lineTo(0, rh);
      tri.closePath();
      const gFront = extrudeZMesh(tri, 0.02, gableMaterial, { bevel: 0, name: `${name}_GableFront` });
      gFront.position.z = lenZ / 2 - 0.02;
      const gBack = extrudeZMesh(tri, 0.02, gableMaterial, { bevel: 0, name: `${name}_GableBack` });
      gBack.position.z = -lenZ / 2;
      inner.add(gFront, gBack);
    }

    if (ridgeAlong === 'x') inner.rotation.y = Math.PI / 2;
    grp.add(inner);
    return grp;
  }

  /**
   * Grounded architectural staircase (y = 0..height).
   * `facing` is the side where the person steps ONTO the lowest bottom step:
   * - facing: '+z' (default) -> bottom step at +Z, ascending inward toward -Z
   * - facing: '-z' -> bottom step at -Z, ascending toward +Z
   * - facing: '+x' -> bottom step at +X, ascending toward -X
   * - facing: '-x' -> bottom step at -X, ascending toward +X
   */
  function staircase({
    width = 0.45,
    height = 0.16,
    depth = 0.24,
    steps = 3,
    cheekWidth = 0.045,
    cheekHeight = 0.028,
    facing = null,
    direction = null,
    material = materials.naturalStone,
    name = 'Staircase',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const W = Math.max(0.06, num(width, 0.45));
    const H = Math.max(0.02, num(height, 0.16));
    const D = Math.max(0.05, num(depth, 0.24));
    const nSteps = Math.max(1, Math.min(30, Math.round(num(steps, 3))));
    const cw = Math.max(0, num(cheekWidth, 0.045));
    const ch = Math.max(0, num(cheekHeight, 0.028));

    const inner = new THREE.Group();
    const stepD = D / nSteps;
    const stepH = H / nSteps;
    const treadW = Math.max(0.03, W - cw * 2);

    for (let i = 0; i < nSteps; i++) {
      // i=0 is lowest front step (+Z), i=nSteps-1 is highest back step (-Z)
      const hCur = stepH * (i + 1);
      const tread = roundedBox({
        width: treadW,
        height: hCur,
        depth: stepD + 0.004,
        radius: Math.min(0.004, stepH * 0.15),
        bevel: Math.min(0.003, stepH * 0.12),
        material,
        name: `${name}_Step${i}`,
      });
      tread.position.set(0, 0, D / 2 - stepD * (i + 0.5));
      inner.add(tread);
    }

    if (cw > 0.004) {
      // Sloped side cheek walls resting cleanly on y=0
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(-D / 2, 0);
      cheekShape.lineTo(D / 2, 0);
      cheekShape.lineTo(D / 2, stepH + ch);
      cheekShape.lineTo(-D / 2, H + ch);
      cheekShape.closePath();
      for (const side of [-1, 1]) {
        const cheek = extrudeZMesh(cheekShape, cw, material, { bevel: 0.003, name: `${name}_Cheek${side > 0 ? 'R' : 'L'}` });
        cheek.rotation.y = -Math.PI / 2;
        cheek.position.set(side * (treadW / 2 + cw / 2) + cw / 2, 0, 0);
        inner.add(cheek);
      }
    }

    // Default geometry has bottom step facing +Z (ascending toward -Z)
    const faceDir = facing || (direction === '-z' ? '+z' : direction === '+z' ? '-z' : direction === '-x' ? '+x' : direction === '+x' ? '-x' : '+z');
    if (faceDir === '-z') inner.rotation.y = Math.PI;
    else if (faceDir === '+x') inner.rotation.y = Math.PI / 2;
    else if (faceDir === '-x') inner.rotation.y = -Math.PI / 2;
    grp.add(inner);
    return grp;
  }

  /**
   * Exact span-fitted architectural balustrade / lattice screen / window frame between start & end.
   * Mathematically clamps every vertical mullion strictly INSIDE the top & bottom rails
   * so pickets NEVER poke out above the handrail!
   */
  function bayFrame({
    start = [-0.25, 0.14, 0.45],
    end = [0.25, 0.14, 0.45],
    height = 0.22,
    railThickness = 0.024,
    bottomRailOffset = 0.015,
    mullions = 5,
    mullionRadius = 0.009,
    style = 'balustrade',
    material = materials.paintedRed,
    infillMaterial = materials.walnutWood,
    name = 'BayFrame',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const x1 = num(start?.[0], -0.25), y1 = num(start?.[1], 0.14), z1 = num(start?.[2], 0.45);
    const x2 = num(end?.[0], 0.25), y2 = num(end?.[1], y1), z2 = num(end?.[2], 0.45);
    const dx = x2 - x1, dz = z2 - z1;
    const span = Math.max(0.02, Math.hypot(dx, dz));
    const H = Math.max(0.04, num(height, 0.22));
    const rt = Math.min(H * 0.22, Math.max(0.006, num(railThickness, 0.024)));
    const bOff = Math.max(0, Math.min(H * 0.25, num(bottomRailOffset, 0.015)));
    const nMul = Math.max(0, Math.min(24, Math.round(num(mullions, 5))));
    const mRad = Math.max(0.003, Math.min(rt * 0.48, num(mullionRadius, 0.009)));

    const frame = new THREE.Group();
    frame.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    frame.rotation.y = -Math.atan2(dz, dx);

    const botRailY = bOff;
    const topRailY = H - rt;
    const innerBotY = botRailY + rt * 0.85;
    const innerTopY = topRailY + rt * 0.15;
    const innerH = Math.max(0.01, innerTopY - innerBotY);

    // Top & bottom horizontal rails
    const botRail = roundedBox({ width: span, height: rt, depth: rt, radius: rt * 0.2, bevel: rt * 0.1, material, name: `${name}_BotRail` });
    botRail.position.y = botRailY;
    const topRail = roundedBox({ width: span, height: rt, depth: rt * 1.15, radius: rt * 0.22, bevel: rt * 0.12, material, name: `${name}_TopRail` });
    topRail.position.y = topRailY;
    frame.add(botRail, topRail);

    // Optional mid horizontal bar for lattice windows
    if (style === 'lattice' && innerH > rt * 2.2) {
      const midRail = roundedBox({ width: span - rt, height: rt * 0.65, depth: rt * 0.65, radius: rt * 0.12, bevel: 0.001, material: infillMaterial || material, name: `${name}_MidRail` });
      midRail.position.y = (innerBotY + innerTopY) / 2 - rt * 0.32;
      frame.add(midRail);
    }

    // Vertical mullions strictly clamped inside [innerBotY, innerTopY]
    const usableSpan = Math.max(0.01, span - rt * 1.6);
    for (let i = 0; i < nMul; i++) {
      const t = (i + 1) / (nMul + 1);
      const lx = -usableSpan / 2 + t * usableSpan;
      const bar = roundedBox({
        width: mRad * 2,
        height: innerH,
        depth: mRad * 1.6,
        radius: mRad * 0.25,
        bevel: 0.001,
        material: infillMaterial || material,
        name: `${name}_Mullion${i}`,
      });
      bar.position.set(lx, innerBotY, 0);
      frame.add(bar);
    }

    grp.add(frame);
    return grp;
  }

  /**
   * Exact span-fitted architectural wall segment from start [x1,yBase,z1] to end [x2,yBase,z2].
   * Guarantees exact alignment along any angled or polygonal footprint (apses, bay windows, towers)
   * with optional 2D cutout `holes` (THREE.Path[] in local x in [-span/2, span/2], y in [0, height]).
   */
  function wallSpan({
    start = [-0.3, 0, 0],
    end = [0.3, 0, 0],
    height = 0.6,
    thickness = 0.08,
    holes = [],
    bevel = 0.002,
    material = materials.paintedCream,
    name = 'WallSpan',
  } = {}) {
    const x1 = num(start?.[0], -0.3), y1 = num(start?.[1], 0), z1 = num(start?.[2], 0);
    const x2 = num(end?.[0], 0.3), y2 = num(end?.[1], y1), z2 = num(end?.[2], 0);
    const dx = x2 - x1, dz = z2 - z1;
    const span = Math.max(0.02, Math.hypot(dx, dz));
    const H = Math.max(0.02, num(height, 0.6));
    const T = Math.max(0.01, num(thickness, 0.08));

    const shape = new THREE.Shape();
    shape.moveTo(-span / 2, 0);
    shape.lineTo(span / 2, 0);
    shape.lineTo(span / 2, H);
    shape.lineTo(-span / 2, H);
    shape.closePath();

    const makeDeclarativeHole = (h) => {
      const wRaw = num(h.width ?? (h.radius ? h.radius * 2 : 0.12), 0.12);
      const hRaw = num(h.height ?? (h.radius ? h.radius * 2 : 0.24), 0.24);
      const hw = Math.min(Math.max(0.01, wRaw / 2), span * 0.44);
      const hh = Math.min(Math.max(0.01, hRaw), H - 0.02);
      // Horizontal center: supports u in [0,1] along start->end OR local x in [-span/2, span/2]
      let cx = 0;
      if (typeof h.x === 'number' && Number.isFinite(h.x)) cx = h.x;
      else if (typeof h.u === 'number' && Number.isFinite(h.u)) {
        cx = h.u >= 0 && h.u <= 1 ? (-span / 2 + h.u * span) : h.u;
      }
      cx = Math.max(-span / 2 + hw + 0.008, Math.min(span / 2 - hw - 0.008, cx));

      // Vertical bottom: supports yBottom (relative to wall base) OR v/yCenter (center relative to wall base)
      let yBot = (H - hh) / 2;
      if (typeof h.yBottom === 'number' && Number.isFinite(h.yBottom)) yBot = h.yBottom;
      else if (typeof h.v === 'number' && Number.isFinite(h.v)) yBot = h.v - hh / 2;
      else if (typeof h.yCenter === 'number' && Number.isFinite(h.yCenter)) yBot = h.yCenter - hh / 2;
      yBot = Math.max(0.006, Math.min(H - hh - 0.008, yBot));
      const yTop = yBot + hh;

      const kind = String(h.shape || h.type || 'rect').toLowerCase();
      const p = new THREE.Path();
      if (kind === 'circle' || kind === 'round' || kind === 'oculus') {
        const rad = Math.min(hw, hh / 2);
        p.absarc(cx, (yBot + yTop) / 2, rad, 0, Math.PI * 2, true);
      } else if (kind === 'pointed' || kind === 'gothic' || kind === 'lancet') {
        const springY = yBot + hh * 0.56;
        p.moveTo(cx - hw, yBot);
        p.lineTo(cx - hw, springY);
        p.quadraticCurveTo(cx - hw, springY + (yTop - springY) * 0.62, cx, yTop);
        p.quadraticCurveTo(cx + hw, springY + (yTop - springY) * 0.62, cx + hw, springY);
        p.lineTo(cx + hw, yBot);
        p.closePath();
      } else if (kind === 'arch' || kind === 'arched' || kind === 'romanesque') {
        const archR = Math.min(hw, hh * 0.45);
        const springY = yTop - archR;
        p.moveTo(cx - hw, yBot);
        p.lineTo(cx - hw, springY);
        p.absarc(cx, springY, archR, Math.PI, 0, true);
        p.lineTo(cx + hw, yBot);
        p.closePath();
      } else {
        p.moveTo(cx - hw, yBot);
        p.lineTo(cx + hw, yBot);
        p.lineTo(cx + hw, yTop);
        p.lineTo(cx - hw, yTop);
        p.closePath();
      }
      return p;
    };

    if (Array.isArray(holes)) {
      for (const h of holes) {
        if (!h) continue;
        if (typeof h.getPoints === 'function') shape.holes.push(h);
        else if (typeof h === 'object') shape.holes.push(makeDeclarativeHole(h));
      }
    }

    const wall = extrudeZMesh(shape, T, material, { bevel: parseBevel(bevel, 0.002), name: `${name}_Body` });
    wall.position.z = -T / 2;

    const grp = new THREE.Group();
    grp.name = name;
    grp.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    grp.rotation.y = -Math.atan2(dz, dx);
    grp.add(wall);
    return grp;
  }

  // --- Stage 3 Micro-Craft & Graphics Helpers (Universal) ---

  /**
   * Annular ring face with exact centered-disk UVs (matching dialFace Canvas2D layout:
   * center at (w/2, h/2), outerR maps to canvas radius w/2). Ideal for engraved lens bezels,
   * gauge collars, compass/clock rings, and rotary dial scales.
   */
  function polarRingFace({
    innerR = 0.14,
    outerR = 0.22,
    facing = '+z',
    texture = null,
    color = 0xffffff,
    roughness = 0.35,
    metalness = 0.2,
    segments = 64,
    name = 'PolarRingFace',
  } = {}) {
    const rIn = Math.max(0.002, num(innerR, 0.14));
    const rOut = Math.max(rIn + 0.004, num(outerR, 0.22));
    const segs = Math.max(24, Math.round(num(segments, 64)));
    const geo = new THREE.RingGeometry(rIn, rOut, segs, 1);
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      uv.setXY(i, 0.5 + x / (2 * rOut), 0.5 + y / (2 * rOut));
    }
    uv.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texture || null,
      roughness: num(roughness, 0.35),
      metalness: num(metalness, 0.2),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    if (facing === '+y') mesh.rotation.x = -Math.PI / 2;
    else if (facing === '-y') mesh.rotation.x = Math.PI / 2;
    else if (facing === '-z') mesh.rotation.y = Math.PI;
    else if (facing === '+x') mesh.rotation.y = Math.PI / 2;
    else if (facing === '-x') mesh.rotation.y = -Math.PI / 2;
    return mesh;
  }

  /**
   * Open cylindrical wraparound scale/label sleeve along axis ('z' | 'y' | 'x') with seamless [0,1] UVs.
   * Ideal for barrel distance/aperture markings, dial collars, bottle/canister labels, and gauge bands.
   */
  function cylindricalLabelBand({
    radius = 0.20,
    height = 0.06,
    axis = 'z',
    texture = null,
    color = 0xffffff,
    roughness = 0.42,
    metalness = 0.15,
    segments = 64,
    name = 'CylindricalLabelBand',
  } = {}) {
    const r = Math.max(0.004, num(radius, 0.20));
    const h = Math.max(0.004, num(height, 0.06));
    const geo = new THREE.CylinderGeometry(r, r, h, Math.max(24, Math.round(num(segments, 64))), 1, true);
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: texture || null,
      roughness: num(roughness, 0.42),
      metalness: num(metalness, 0.15),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    else if (axis === 'x') mesh.rotation.z = -Math.PI / 2;
    return mesh;
  }

  /**
   * Overlapping mechanical iris / aperture diaphragm blades centered at (0,0,0) facing '+z' or '+y'.
   */
  function irisBlades({
    outerR = 0.18,
    innerR = 0.09,
    blades = 9,
    thickness = 0.003,
    facing = '+z',
    material = materials.matteBlack,
    name = 'IrisBlades',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const rOut = Math.max(0.01, num(outerR, 0.18));
    const rIn = Math.max(0.004, Math.min(rOut * 0.85, num(innerR, 0.09)));
    const n = Math.max(5, Math.min(18, Math.round(num(blades, 9))));
    const th = Math.max(0.001, num(thickness, 0.003));
    const step = (Math.PI * 2) / n;

    const inner = new THREE.Group();
    const bladeShape = new THREE.Shape();
    const a0 = -step * 0.55, a1 = step * 0.72;
    bladeShape.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
    bladeShape.lineTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
    bladeShape.absarc(0, 0, rOut, a0, a1, false);
    bladeShape.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    bladeShape.absarc(0, 0, rIn, a1, a0, true);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: th, bevelEnabled: false, curveSegments: 10 });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(bladeGeo, material);
      m.rotation.z = i * step;
      // Micro axial stagger so overlapping leaves catch crisp shadow edges without Z-fighting
      m.position.z = (i % 2) * (th * 0.35);
      m.name = `${name}_Blade${i}`;
      inner.add(m);
    }
    if (facing === '+y') inner.rotation.x = -Math.PI / 2;
    else if (facing === '-z') inner.rotation.y = Math.PI;
    grp.add(inner);
    return grp;
  }

  // --- Stage 3 Organic & Architectural High-Craft Helpers (Universal) ---

  /**
   * High-density InstancedMesh botanical foliage / moss / blossom cluster (1 draw call!).
   * style: 'needle_fan' | 'broadleaf' | 'frond' | 'petal' | 'moss_tuft'
   * Automatically shades inner core darker (colors[0]), midtone (colors[1]), and sunlit outer tips (colors[2]).
   */
  function foliageCluster({
    style = 'needle_fan',
    center = [0, 0, 0],
    radii = [0.26, 0.14, 0.22],
    rx = null,
    ry = null,
    rz = null,
    count = 360,
    elementSize = 0.055,
    colors = [0x153524, 0x265438, 0x437a4e],
    flatBottom = 0.42,
    roughness = 0.72,
    seed = 1,
    name = 'FoliageCluster',
  } = {}) {
    const cx = Array.isArray(center) ? num(center[0], 0) : num(center?.x, 0);
    const cy = Array.isArray(center) ? num(center[1], 0) : num(center?.y, 0);
    const cz = Array.isArray(center) ? num(center[2], 0) : num(center?.z, 0);
    const RX = Math.max(0.02, num(rx ?? (Array.isArray(radii) ? radii[0] : radii), 0.26));
    const RY = Math.max(0.015, num(ry ?? (Array.isArray(radii) ? radii[1] : radii * 0.55), 0.14));
    const RZ = Math.max(0.02, num(rz ?? (Array.isArray(radii) ? radii[2] : radii), 0.22));
    const n = Math.max(20, Math.min(2500, Math.round(num(count, 360))));
    const sz = Math.max(0.008, num(elementSize, 0.055));
    const fBot = Math.max(0, Math.min(0.75, num(flatBottom, 0.42)));
    const rand = seededRand(seed);

    // Build reusable botanical element geometry for 1-draw-call InstancedMesh
    const buildElementGeo = () => {
      const pos = [];
      const addTri = (a, b, c) => { pos.push(...a, ...b, ...c); };
      if (style === 'needle_fan') {
        // 5-needle radiating 3D pine/conifer fascicle starburst
        const rays = 5;
        const w = sz * 0.14;
        const len = sz;
        for (let k = 0; k < rays; k++) {
          const az = (k / rays) * Math.PI * 2 + (k % 2) * 0.25;
          const pitch = 0.45 + (k % 3) * 0.22;
          const dx = Math.cos(az) * Math.cos(pitch);
          const dy = Math.sin(pitch);
          const dz = Math.sin(az) * Math.cos(pitch);
          const px = -Math.sin(az) * w;
          const pz = Math.cos(az) * w;
          const tip = [dx * len, dy * len, dz * len];
          addTri([-px * 0.6, 0, -pz * 0.6], [px * 0.6, 0, pz * 0.6], tip);
          // Cross-fin for 3D volume from all viewing angles
          addTri([0, -w * 0.5, 0], [0, w * 0.5, 0], tip);
        }
      } else if (style === 'broadleaf' || style === 'petal') {
        // Cupped organic leaf/petal blade (2 angled halves with central vein crease)
        const w = sz * (style === 'petal' ? 0.58 : 0.46);
        const l = sz;
        const cup = sz * 0.14;
        const base = [0, 0, 0];
        const mid = [0, cup * 0.35, l * 0.52];
        const tip = [0, -cup * 0.25, l];
        const left = [-w, cup, l * 0.48];
        const right = [w, cup, l * 0.48];
        addTri(base, left, mid);
        addTri(mid, left, tip);
        addTri(base, mid, right);
        addTri(mid, tip, right);
      } else if (style === 'frond') {
        // Arched narrow grass/fern blade
        const w = sz * 0.18;
        const l = sz * 1.4;
        const bL = [-w, 0, 0], bR = [w, 0, 0];
        const mL = [-w * 0.65, l * 0.45, l * 0.38], mR = [w * 0.65, l * 0.45, l * 0.38];
        const tip = [0, l * 0.62, l];
        addTri(bL, bR, mR); addTri(bL, mR, mL);
        addTri(mL, mR, tip);
      } else {
        // moss_tuft: compact 3D micro-tuft tetra-dome
        const g = new THREE.IcosahedronGeometry(sz * 0.55, 0);
        return g;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      // Compute clean normalized [0,1] UVs per leaf blade so custom leaf textures (map/bumpMap/alphaMap) work!
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        if (pos[i] < minX) minX = pos[i];
        if (pos[i] > maxX) maxX = pos[i];
        if (pos[i + 2] < minZ) minZ = pos[i + 2];
        if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
      }
      const spanX = Math.max(1e-5, maxX - minX);
      const spanZ = Math.max(1e-5, maxZ - minZ);
      const uvs = [];
      for (let i = 0; i < pos.length; i += 3) {
        uvs.push((pos[i] - minX) / spanX, (pos[i + 2] - minZ) / spanZ);
      }
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const elGeo = buildElementGeo();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: num(roughness, 0.72),
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(elGeo, mat, n);
    inst.name = name;
    inst.position.set(cx, cy, cz);

    const colArr = Array.isArray(colors) && colors.length >= 2 ? colors : [0x153524, 0x265438, 0x437a4e];
    const cInner = new THREE.Color(colArr[0]);
    const cMid = new THREE.Color(colArr[Math.min(1, colArr.length - 1)]);
    const cTip = new THREE.Color(colArr[colArr.length - 1]);
    const tmpCol = new THREE.Color();

    // Generate 5 asymmetric sub-mound centers so canopy has natural billowing lobes
    const subLobes = [];
    for (let l = 0; l < 5; l++) {
      const a = (l / 5) * Math.PI * 2 + (rand() - 0.5) * 0.6;
      const d = l === 0 ? 0.08 : (0.35 + rand() * 0.28);
      subLobes.push({
        x: Math.cos(a) * RX * d,
        y: (l === 0 ? 0.25 : (rand() - 0.4) * 0.42) * RY,
        z: Math.sin(a) * RZ * d,
        sx: RX * (l === 0 ? 0.68 : (0.45 + rand() * 0.25)),
        sy: RY * (l === 0 ? 0.85 : (0.62 + rand() * 0.30)),
        sz: RZ * (l === 0 ? 0.68 : (0.45 + rand() * 0.25)),
      });
    }

    const dummy = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const lobe = subLobes[i % subLobes.length];
      // Uniform direction on sphere, biased toward outer shell (0.45..1.0) for lush dense silhouette
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      const shellR = Math.pow(0.28 + rand() * 0.72, 0.52);
      let lx = sq * Math.cos(theta) * lobe.sx * shellR;
      let ly = u * lobe.sy * shellR;
      let lz = sq * Math.sin(theta) * lobe.sz * shellR;
      if (ly < 0) ly *= (1 - fBot);

      const px = lobe.x + lx;
      const py = lobe.y + ly;
      const pz = lobe.z + lz;
      dummy.position.set(px, py, pz);

      // Orient outward/upward with organic jitter
      const outYaw = Math.atan2(px, pz) + (rand() - 0.5) * 1.4;
      const outPitch = style === 'needle_fan'
        ? (rand() - 0.5) * 1.0
        : (0.25 - (py / Math.max(0.02, RY)) * 0.35 + (rand() - 0.5) * 0.6);
      dummy.rotation.set(outPitch, outYaw, (rand() - 0.5) * 1.2);
      const sc = 0.72 + rand() * 0.62;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      // Depth & elevation color gradient (dark interior/underside -> bright upper tips!)
      const elevT = Math.max(0, Math.min(1, (py / Math.max(0.02, RY)) * 0.55 + 0.45));
      const radialT = Math.max(0, Math.min(1, shellR));
      const bright = Math.max(0, Math.min(1, elevT * 0.65 + radialT * 0.35 + (rand() - 0.5) * 0.16));
      if (bright < 0.5) tmpCol.copy(cInner).lerp(cMid, bright * 2);
      else tmpCol.copy(cMid).lerp(cTip, (bright - 0.5) * 2);
      inst.setColorAt(i, tmpCol);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  }

  /**
   * Procedural organic/natural PBR material with deterministic CanvasTexture map + bumpMap!
   * preset: 'bark' | 'deadwood' | 'soil' | 'moss' | 'stone' | 'terracotta' | 'timber'
   */
  function makeOrganicPBR(preset = 'bark', opts = {}) {
    const seedVal = (Math.round(num(opts.seed, 17)) * 2654435761) >>> 0;
    const rep = Array.isArray(opts.repeat) && opts.repeat.length >= 2 ? opts.repeat : [2, 2];
    const defaults = {
      bark:       { c1: '#493a2e', rough: 0.90, normal: 1.35 },
      deadwood:   { c1: '#cec3b0', rough: 0.84, normal: 0.95 },
      soil:       { c1: '#755940', rough: 0.94, normal: 0.90 },
      fineSoil:   { c1: '#644e3b', rough: 0.95, normal: 0.65 },
      moss:       { c1: '#4d7238', rough: 0.94, normal: 0.78 },
      stone:      { c1: '#6c7378', rough: 0.80, normal: 1.35 },
      terracotta: { c1: '#7c533e', rough: 0.78, normal: 0.45 },
      timber:     { c1: '#7a2c22', rough: 0.44, normal: 0.42 },
    };
    const cfg = defaults[preset] || defaults.stone;
    const baseCol = new THREE.Color(opts.colorHex !== undefined ? opts.colorHex : cfg.c1);
    const hsl = { h: 0, s: 0, l: 0 };
    baseCol.getHSL(hsl);

    const cLight = new THREE.Color().setHSL(
      (hsl.h + (preset === 'stone' ? -0.025 : 0.018) + 1) % 1,
      Math.min(1, hsl.s * 0.92 + 0.02),
      Math.min(0.86, hsl.l * 1.32 + 0.05)
    );
    const cMid = baseCol.clone();
    const cDark = new THREE.Color().setHSL(
      (hsl.h + (preset === 'stone' ? 0.018 : -0.012) + 1) % 1,
      Math.min(1, hsl.s * 1.08 + 0.02),
      Math.max(0.06, hsl.l * 0.60)
    );
    const cCrevice = new THREE.Color().setHSL(
      hsl.h,
      Math.min(1, hsl.s * 0.85),
      Math.max(0.03, hsl.l * 0.34)
    );
    const cAccent = preset === 'stone'
      ? new THREE.Color().setHSL(0.10, 0.24, Math.min(0.68, hsl.l * 1.12 + 0.04))
      : (preset === 'soil' || preset === 'fineSoil')
        ? new THREE.Color().setHSL(0.095, 0.34, Math.min(0.68, hsl.l * 1.28 + 0.05))
        : new THREE.Color().setHSL(0.24, 0.40, Math.min(0.62, hsl.l * 1.18));
    const cMossHint = new THREE.Color().setHSL(0.26, 0.36, Math.max(0.14, hsl.l * 0.72));

    const fbm = (u, v, basePeriod, octaves, s, stretchX = 1, stretchY = 1) => {
      let sum = 0, amp = 0.5, norm = 0;
      let px = Math.max(2, Math.round(basePeriod * stretchX));
      let py = Math.max(2, Math.round(basePeriod * stretchY));
      for (let o = 0; o < octaves; o++) {
        const fx = u * px, fy = v * py;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const os = (s + o * 1013904223) >>> 0;
        const h = (gx, gy) => {
          const wx = ((gx % px) + px) % px;
          const wy = ((gy % py) + py) % py;
          let n = Math.imul(wx, 374761393) ^ Math.imul(wy, 668265263) ^ os;
          n = Math.imul(n ^ (n >>> 13), 1274126177);
          return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
        };
        const v00 = h(ix, iy), v10 = h(ix + 1, iy), v01 = h(ix, iy + 1), v11 = h(ix + 1, iy + 1);
        const val = (v00 + (v10 - v00) * sx) + ((v01 + (v11 - v01) * sx) - (v00 + (v10 - v00) * sx)) * sy;
        sum += val * amp;
        norm += amp;
        amp *= 0.5;
        px *= 2;
        py *= 2;
      }
      return sum / (norm || 1);
    };

    const texSize = opts.fullRes ? 512 : 256;
    const N = texSize * texSize;
    const heightField = new Float32Array(N);
    const roughField = new Float32Array(N);
    const colBuf = new Uint8ClampedArray(N * 4);
    const tCol = new THREE.Color();

    for (let py = 0; py < texSize; py++) {
      const v = py / texSize;
      for (let px = 0; px < texSize; px++) {
        const u = px / texSize;
        const idx = py * texSize + px;
        let hVal = 0.5;
        let rVal = cfg.rough;
        let r = cMid.r, g = cMid.g, b = cMid.b;

        if (preset === 'stone') {
          const wX = fbm(u, v, 4, 3, seedVal + 11) - 0.5;
          const wY = fbm(u, v, 4, 3, seedVal + 23) - 0.5;
          const wu = u + wX * 0.14;
          const wv = v + wY * 0.14;
          const macro = fbm(wu, wv, 4, 4, seedVal + 37);
          const strata = 0.5 + 0.5 * Math.sin((v * 5.0 + wY * 1.45 + macro * 0.72) * Math.PI * 2);
          const ridgeA = 1.0 - Math.abs(fbm(wu, wv, 6, 3, seedVal + 53) * 2.0 - 1.0);
          const ridgeB = 1.0 - Math.abs(fbm(u + wY * 0.08, v - wX * 0.08, 10, 2, seedVal + 71) * 2.0 - 1.0);
          const crack = Math.pow(Math.max(ridgeA, ridgeB * 0.88), 5.2);
          const micro = fbm(u, v, 24, 2, seedVal + 89);

          hVal = Math.max(0, Math.min(1, macro * 0.44 + strata * 0.30 + micro * 0.26 - crack * 0.64));
          const strataMix = strata * 0.52 + macro * 0.48;
          tCol.copy(cDark).lerp(cMid, Math.min(1, strataMix * 1.42)).lerp(cLight, Math.max(0, (strataMix - 0.50) * 1.65));
          const warmPatch = Math.max(0, (fbm(u, v, 3, 2, seedVal + 109) - 0.52) * 1.35);
          tCol.lerp(cAccent, Math.min(0.30, warmPatch));
          const mossPatch = Math.max(0, (fbm(u, v, 4, 2, seedVal + 131) - 0.58) * 1.8) * Math.min(1, crack * 1.8 + (1 - strataMix) * 0.35);
          tCol.lerp(cMossHint, Math.min(0.32, mossPatch));
          tCol.lerp(cCrevice, Math.min(0.86, crack * 1.15));
          const mShift = (micro - 0.5) * 0.09;
          r = Math.max(0, Math.min(1, tCol.r + mShift));
          g = Math.max(0, Math.min(1, tCol.g + mShift));
          b = Math.max(0, Math.min(1, tCol.b + mShift));
          rVal = Math.max(0.50, Math.min(0.98, 0.78 - (hVal - 0.5) * 0.40 + crack * 0.28));
        } else if (preset === 'soil' || preset === 'fineSoil') {
          const isFine = preset === 'fineSoil';
          const wX = fbm(u, v, 3, 2, seedVal + 13) - 0.5;
          const wY = fbm(u, v, 3, 2, seedVal + 29) - 0.5;
          const damp = fbm(u + wX * 0.14, v + wY * 0.14, 3, 3, seedVal + 41);
          const clump = fbm(u + wX * 0.06, v + wY * 0.06, isFine ? 9 : 7, 4, seedVal + 59);
          const fine = fbm(u, v, isFine ? 28 : 22, 2, seedVal + 83);
          const crease = Math.pow(1.0 - Math.abs(fbm(u + wY * 0.07, v - wX * 0.07, 5, 2, seedVal + 101) * 2.0 - 1.0), 5.5);

          hVal = Math.max(0, Math.min(1, clump * 0.52 + damp * 0.24 + fine * 0.24 - crease * 0.28));
          const dryMask = Math.max(0, Math.min(1, (damp - 0.26) * 1.48));
          tCol.copy(cDark).lerp(cMid, 0.32 + dryMask * 0.68);
          tCol.lerp(cLight, Math.max(0, (clump - 0.50) * (isFine ? 0.90 : 1.18)));
          tCol.lerp(cAccent, Math.max(0, (dryMask * clump - 0.34) * (isFine ? 0.52 : 0.72)));
          tCol.lerp(cCrevice, Math.min(0.58, crease * 0.58 + Math.max(0, (0.38 - clump) * 0.65)));
          const microShift = (fine - 0.5) * (isFine ? 0.06 : 0.09);
          r = Math.max(0, Math.min(1, tCol.r + microShift));
          g = Math.max(0, Math.min(1, tCol.g + microShift));
          b = Math.max(0, Math.min(1, tCol.b + microShift));
          rVal = Math.max(0.68, Math.min(0.98, 0.78 + dryMask * 0.18 + (fine - 0.5) * 0.06));
        } else if (preset === 'moss') {
          const wX = fbm(u, v, 4, 2, seedVal + 17) - 0.5;
          const wY = fbm(u, v, 4, 2, seedVal + 31) - 0.5;
          const pillow = fbm(u + wX * 0.10, v + wY * 0.10, 6, 4, seedVal + 47);
          const tuft = fbm(u, v, 24, 2, seedVal + 67);
          hVal = Math.max(0, Math.min(1, pillow * 0.68 + tuft * 0.32));
          tCol.copy(cCrevice).lerp(cMid, Math.min(1, hVal * 1.35)).lerp(cLight, Math.max(0, (hVal - 0.55) * 1.7));
          tCol.lerp(cAccent, Math.max(0, (pillow - 0.60) * 0.85));
          r = tCol.r; g = tCol.g; b = tCol.b;
          rVal = Math.max(0.84, Math.min(0.98, 0.96 - hVal * 0.08));
        } else if (preset === 'bark' || preset === 'deadwood' || preset === 'timber') {
          const isTimber = preset === 'timber';
          const warp = (fbm(u, v, 4, 2, seedVal + 19) - 0.5) * (isTimber ? 0.03 : 0.09);
          const grain = fbm(u + warp, v, isTimber ? 10 : 8, 4, seedVal + 43, 3.0, 0.5);
          const ridge = 1.0 - Math.abs(fbm(u + warp, v, isTimber ? 8 : 6, 3, seedVal + 61, 3.0, 0.5) * 2.0 - 1.0);
          const fissure = Math.pow(ridge, isTimber ? 6.0 : 3.5);
          const crossCrack = preset === 'bark' ? Math.pow(1.0 - Math.abs(fbm(u, v, 8, 2, seedVal + 97, 0.5, 2.5) * 2.0 - 1.0), 5.0) : 0;
          hVal = Math.max(0, Math.min(1, grain * 0.72 - fissure * (isTimber ? 0.18 : 0.48) - crossCrack * 0.28));
          tCol.copy(cDark).lerp(cMid, Math.min(1, grain * 1.3)).lerp(cLight, Math.max(0, (grain - 0.58) * 1.5));
          tCol.lerp(cCrevice, Math.min(0.85, fissure * (isTimber ? 0.35 : 0.85) + crossCrack * 0.55));
          r = tCol.r; g = tCol.g; b = tCol.b;
          rVal = Math.max(0.32, Math.min(0.98, cfg.rough + fissure * 0.15 - (grain - 0.5) * 0.12));
        } else {
          const m = fbm(u, v, 6, 4, seedVal + 23);
          const gFine = fbm(u, v, 24, 2, seedVal + 59);
          hVal = m * 0.6 + gFine * 0.4;
          tCol.copy(cDark).lerp(cMid, 0.4 + m * 0.6).lerp(cLight, Math.max(0, (hVal - 0.58) * 0.9));
          r = tCol.r; g = tCol.g; b = tCol.b;
          rVal = Math.max(0.55, Math.min(0.95, cfg.rough + (0.5 - hVal) * 0.14));
        }

        heightField[idx] = hVal;
        roughField[idx] = rVal;
        const p4 = idx * 4;
        colBuf[p4]     = Math.round(r * 255);
        colBuf[p4 + 1] = Math.round(g * 255);
        colBuf[p4 + 2] = Math.round(b * 255);
        colBuf[p4 + 3] = 255;
      }
    }

    const normBuf = new Uint8ClampedArray(N * 4);
    const roughBuf = new Uint8ClampedArray(N * 4);
    const bumpHint = opts.bumpScale !== undefined ? Math.min(3.0, Math.max(0.45, num(opts.bumpScale, 0.02) * 48)) : 1.35;
    const strength = bumpHint * cfg.normal;
    const sampleH = (x, y) => heightField[((y + texSize) % texSize) * texSize + ((x + texSize) % texSize)];

    for (let py = 0; py < texSize; py++) {
      for (let px = 0; px < texSize; px++) {
        const idx = py * texSize + px;
        const tl = sampleH(px - 1, py - 1), tc = sampleH(px, py - 1), tr = sampleH(px + 1, py - 1);
        const ml = sampleH(px - 1, py),                               mr = sampleH(px + 1, py);
        const bl = sampleH(px - 1, py + 1), bc = sampleH(px, py + 1), br = sampleH(px + 1, py + 1);
        const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
        const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
        let nx = -dx * strength, ny = -dy * strength, nz = 1.0;
        const invLen = 1.0 / Math.hypot(nx, ny, nz);
        nx *= invLen; ny *= invLen; nz *= invLen;

        const p4 = idx * 4;
        normBuf[p4]     = Math.round((nx * 0.5 + 0.5) * 255);
        normBuf[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normBuf[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normBuf[p4 + 3] = 255;

        const rv = Math.round(Math.max(0, Math.min(1, roughField[idx])) * 255);
        roughBuf[p4] = roughBuf[p4 + 1] = roughBuf[p4 + 2] = rv;
        roughBuf[p4 + 3] = 255;
      }
    }

    const makeBufTex = (buf, linear) => {
      if (!hasDoc) return null;
      const canvas = document.createElement('canvas');
      canvas.width = texSize;
      canvas.height = texSize;
      const ctx = canvas.getContext('2d');
      ctx.putImageData(new ImageData(buf, texSize, texSize), 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      if (!linear && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(num(rep[0], 2), num(rep[1], 2));
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      return tex;
    };

    const colorTex = makeBufTex(colBuf, false);
    const normalTex = makeBufTex(normBuf, true);
    const roughTex = makeBufTex(roughBuf, true);
    const nScale = preset === 'fineSoil' ? 0.60 : (preset === 'soil' ? 0.85 : (preset === 'stone' ? 1.15 : 0.90));

    return new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: colorTex,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(nScale, nScale),
      roughnessMap: roughTex,
      roughness: 1.0,
      metalness: num(opts.metalness, preset === 'stone' ? 0.04 : 0.01),
    });
  }

  /**
   * Architectural procedural PBR material with map + bumpMap!
   * preset: 'roofTile' | 'stoneAshlar' | 'lacquerWood' | 'paintedFrieze' | 'plaster'
   */
  function makeArchPBR(preset = 'stoneAshlar', opts = {}) {
    const rand = seededRand(num(opts.seed, 29));
    const rep = Array.isArray(opts.repeat) && opts.repeat.length >= 2 ? opts.repeat : [2, 2];
    const colorTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      if (preset === 'stoneAshlar') {
        ctx.fillStyle = opts.colorHex || '#cfcac0';
        ctx.fillRect(0, 0, w, h);
        const rows = 8, cols = 4, rh = h / rows, cw = w / cols;
        for (let r = 0; r < rows; r++) {
          const xOff = (r % 2) * (cw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const v = Math.round((rand() - 0.5) * 18);
            ctx.fillStyle = `rgb(${205 + v},${200 + v},${190 + v})`;
            ctx.fillRect(c * cw + xOff + 2, r * rh + 2, cw - 4, rh - 4);
          }
        }
        ctx.strokeStyle = '#7e7970';
        ctx.lineWidth = 3;
        for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(w, r * rh); ctx.stroke(); }
      } else if (preset === 'roofTile') {
        ctx.fillStyle = opts.colorHex || '#3c4148';
        ctx.fillRect(0, 0, w, h);
        const cols = 12, rows = 14, cw = w / cols, rh = h / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const v = Math.round((rand() - 0.5) * 16);
            ctx.fillStyle = `rgb(${62 + v},${67 + v},${74 + v})`;
            ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(c * cw, (r + 1) * rh - 4, cw, 4);
          }
        }
      } else if (preset === 'paintedFrieze') {
        // Traditional ornamental teal-blue-gold architectural frieze band
        ctx.fillStyle = opts.colorHex || '#1e4b45';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1d3659';
        ctx.fillRect(0, h * 0.18, w, h * 0.64);
        ctx.strokeStyle = '#d4aa4c';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 12, w - 16, h - 24);
        ctx.lineWidth = 4;
        for (let i = 0; i < 8; i++) {
          const x = (i + 0.5) * (w / 8);
          ctx.beginPath(); ctx.arc(x, h * 0.5, h * 0.18, 0, Math.PI * 2); ctx.stroke();
        }
      } else {
        // lacquerWood or plaster
        ctx.fillStyle = opts.colorHex || (preset === 'lacquerWood' ? '#8c221d' : '#ded9cf');
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 180; i++) {
          ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.10)';
          ctx.lineWidth = 2 + rand() * 3;
          const y = rand() * h;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + (rand() - 0.5) * 8); ctx.stroke();
        }
      }
    }, { repeat: rep });

    const bumpTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, w, h);
      if (preset === 'stoneAshlar') {
        const rows = 8, cols = 4, rh = h / rows, cw = w / cols;
        ctx.strokeStyle = '#202020'; ctx.lineWidth = 4;
        for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(w, r * rh); ctx.stroke(); }
        for (let r = 0; r < rows; r++) {
          const xOff = (r % 2) * (cw * 0.5);
          for (let c = 0; c <= cols; c++) { ctx.beginPath(); ctx.moveTo(c * cw + xOff, r * rh); ctx.lineTo(c * cw + xOff, (r + 1) * rh); ctx.stroke(); }
        }
      } else if (preset === 'roofTile') {
        const cols = 12, rows = 14, cw = w / cols, rh = h / rows;
        for (let c = 0; c < cols; c++) {
          const g = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
          g.addColorStop(0, '#303030'); g.addColorStop(0.5, '#e8e8e8'); g.addColorStop(1, '#303030');
          ctx.fillStyle = g; ctx.fillRect(c * cw, 0, cw, h);
        }
        ctx.fillStyle = 'rgba(20,20,20,0.45)';
        for (let r = 1; r <= rows; r++) ctx.fillRect(0, r * rh - 4, w, 4);
      }
    }, { linear: true, repeat: rep });

    const roughMap = { stoneAshlar: 0.86, roofTile: 0.52, lacquerWood: 0.34, paintedFrieze: 0.48, plaster: 0.88 };
    return new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: colorTex,
      bumpMap: bumpTex,
      bumpScale: num(opts.bumpScale, preset === 'roofTile' ? 0.015 : 0.010),
      roughness: num(opts.roughness, roughMap[preset] ?? 0.72),
      metalness: num(opts.metalness, preset === 'roofTile' ? 0.08 : 0.03),
    });
  }

  /**
   * Real 3D radial cylindrical roof tile courses + eave roundels seated exactly on top
   * of kit.polygonalRoof using identical concave/eaveLift math (zero floating, zero clipping!).
   */
  function roofTileCourses({
    sides = 6,
    rInner = 0.0,
    rOuter = 0.9,
    yBottom = 0.8,
    yTop = 1.2,
    concave = 0.25,
    eaveLift = 0.08,
    phaseAngle = 0,
    coursesPerFacet = 7,
    tileRadius = 0.011,
    material = materials.darkSteel,
    capMaterial = null,
    name = 'RoofTileCourses',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const N = Math.max(3, Math.min(16, Math.round(num(sides, 6))));
    const rIn = Math.max(0, num(rInner, 0));
    const rOut = Math.max(rIn + 0.04, num(rOuter, 0.9));
    const yBot = num(yBottom, 0.8);
    const yHi = Math.max(yBot + 0.04, num(yTop, 1.2));
    const H = yHi - yBot;
    const conc = Math.max(0, Math.min(0.6, num(concave, 0.25)));
    const lift = Math.max(0, Math.min(H * 0.65, num(eaveLift, 0.08)));
    const phase = num(phaseAngle, 0);
    const nCourses = Math.max(2, Math.min(14, Math.round(num(coursesPerFacet, 7))));
    const tRad = Math.max(0.004, num(tileRadius, 0.011));
    const powExp = 1 + conc * 3.0;

    const vertexDirs = [];
    for (let k = 0; k < N; k++) {
      const a = phase + (k / N) * Math.PI * 2;
      vertexDirs.push([Math.cos(a), Math.sin(a)]);
    }

    const evalPt = (k, u, v) => {
      const p0 = vertexDirs[k % N];
      const p1 = vertexDirs[(k + 1) % N];
      const px = p0[0] * (1 - v) + p1[0] * v;
      const pz = p0[1] * (1 - v) + p1[1] * v;
      const cornerProx = Math.pow(Math.abs(2 * v - 1), 2.2);
      const rBase = rIn + (rOut - rIn) * u;
      const flare = lift > 0 ? lift * 0.45 * Math.pow(u, 2.8) * cornerProx : 0;
      const r = rBase + flare;
      const yConcave = yBot + H * Math.pow(Math.max(0, 1 - u), powExp);
      const yCorner = lift * Math.pow(u, 2.4) * cornerProx;
      return [px * r, yConcave + yCorner + tRad * 0.45, pz * r];
    };

    // Instanced eave end-cap roundels along outer eaves
    const capGeo = new THREE.CylinderGeometry(tRad * 1.15, tRad * 1.15, tRad * 0.9, 12);
    capGeo.rotateX(Math.PI / 2);
    const totalCaps = N * nCourses;
    const capInst = new THREE.InstancedMesh(capGeo, capMaterial || material, totalCaps);
    capInst.name = `${name}_EaveCaps`;
    const dummy = new THREE.Object3D();
    let capIdx = 0;

    for (let k = 0; k < N; k++) {
      for (let c = 1; c <= nCourses; c++) {
        const v = c / (nCourses + 1);
        const pts = [];
        const steps = 8;
        for (let s = 0; s <= steps; s++) {
          const u = 0.04 + (s / steps) * 0.96;
          pts.push(evalPt(k, u, v));
        }
        grp.add(tubePath({
          points: pts,
          radius: tRad,
          tubularSegments: 14,
          radialSegments: 7,
          capEnds: false,
          material,
          name: `${name}_F${k}_C${c}`,
        }));

        // Place eave roundel cap at outer tip
        const endPt = pts[pts.length - 1];
        const prevPt = pts[pts.length - 2];
        dummy.position.set(endPt[0], endPt[1], endPt[2]);
        dummy.lookAt(
          endPt[0] + (endPt[0] - prevPt[0]),
          endPt[1] + (endPt[1] - prevPt[1]),
          endPt[2] + (endPt[2] - prevPt[2])
        );
        dummy.updateMatrix();
        capInst.setMatrixAt(capIdx++, dummy.matrix);
      }
    }
    capInst.instanceMatrix.needsUpdate = true;
    grp.add(capInst);
    return grp;
  }

  /**
   * Sculpted Watertight Terrain / Cliff / Floating Island Mass!
   * - Supports both flat-bottomed diorama bases (undersideTaper: 0) and craggy tapering
   *   floating sky islands (undersideTaper: 0.88..0.95).
   * - Declaratively flattens build pads (`flatPads`), carves ponds (`basins`), and carves
   *   creeks/waterfall spillways (`channels`) right into the top heightfield (zero Z-fighting!).
   * - Exposes exact `grp.userData.sampleHeight(x, z)` and `grp.userData.isInsideTop(x, z)`!
   */
  function sculptedTerrainMass({
    radiusX = 2.6,
    radiusZ = 2.3,
    topY = 2.2,
    bottomY = 0.0,
    rimIrregularity = 0.15,
    undersideTaper = 0.90,
    cliffStrata = 0.14,
    turfOverhang = 0.045,
    turfThickness = 0.11,
    flatPads = [],
    basins = [],
    channels = [],
    rings = 18,
    segs = 64,
    bellyRings = 16,
    seed = 17,
    topMaterial = materials.mossBase,
    cliffMaterial = materials.naturalStone,
    name = 'SculptedTerrainMass',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    const rx = Math.max(0.3, num(radiusX, 2.6));
    const rz = Math.max(0.3, num(radiusZ, 2.3));
    const yTop = num(topY, 2.2);
    const yBot = num(bottomY, 0.0);
    const bodyH = Math.max(0.15, yTop - yBot);
    const irreg = Math.max(0, Math.min(0.32, num(rimIrregularity, 0.15)));
    const taper = Math.max(0, Math.min(0.98, num(undersideTaper, 0.90)));
    const strata = Math.max(0, Math.min(0.35, num(cliffStrata, 0.14)));
    const overhang = Math.max(0, num(turfOverhang, 0.045));
    const tThick = Math.max(0.03, num(turfThickness, 0.11));
    const nRings = Math.max(8, Math.min(36, Math.round(num(rings, 18))));
    const nSegs = Math.max(24, Math.min(96, Math.round(num(segs, 64))));
    const nBelly = Math.max(6, Math.min(28, Math.round(num(bellyRings, 16))));

    const rand = seededRand(num(seed, 17));
    const ph1 = rand() * Math.PI * 2;
    const ph2 = rand() * Math.PI * 2;
    const ph3 = rand() * Math.PI * 2;
    const ph4 = rand() * Math.PI * 2;

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 || 1e-6)));
      return t * t * (3 - 2 * t);
    };

    const rimScale = (theta) => {
      const s =
        1.0 +
        irreg * 0.55 * Math.sin(theta * 2 + ph1) +
        irreg * 0.35 * Math.cos(theta * 3 + ph2) +
        irreg * 0.22 * Math.sin(theta * 5 + ph3);
      return Math.max(0.62, Math.min(1.32, s));
    };

    const distToSeg2D = (px, pz, ax, az, bx, bz) => {
      const abx = bx - ax, abz = bz - az;
      const lenSq = abx * abx + abz * abz;
      let t = lenSq > 1e-8 ? ((px - ax) * abx + (pz - az) * abz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + abx * t, cz = az + abz * t;
      return Math.hypot(px - cx, pz - cz);
    };

    const padsArr = Array.isArray(flatPads) ? flatPads : [];
    const basinsArr = Array.isArray(basins) ? basins : [];
    const channelsArr = Array.isArray(channels) ? channels : [];

    const sampleHeight = (x, z) => {
      let h =
        yTop +
        0.045 * Math.sin(x * 1.15 + ph1) * Math.cos(z * 1.15 + ph2) +
        0.025 * Math.sin((x + z) * 2.1 + ph3);

      // Gentle crown slope slightly lower near outer edge unless overridden by pad
      const theta = Math.atan2(z, x);
      const rs = rimScale(theta);
      const uNorm = Math.hypot(x / (rx * rs), z / (rz * rs));
      h -= 0.08 * Math.pow(Math.min(1.15, uNorm), 2.4);

      for (const p of padsArr) {
        if (!p) continue;
        const px = num(p.x, 0), pz = num(p.z, 0);
        const pr = Math.max(0.08, num(p.radius, 0.8));
        const pBlend = Math.max(0.12, num(p.blend, pr * 0.55));
        const py = num(p.y, yTop);
        const d = Math.hypot(x - px, z - pz);
        const w = 1 - smoothstep(pr, pr + pBlend, d);
        h = h * (1 - w) + py * w;
      }

      for (const b of basinsArr) {
        if (!b) continue;
        const bx = num(b.x, 0), bz = num(b.z, 0);
        const brx = Math.max(0.08, num(b.radiusX ?? b.radius, 0.6));
        const brz = Math.max(0.08, num(b.radiusZ ?? b.radius, 0.5));
        const bDepth = Math.max(0.02, num(b.depth, 0.18));
        const ang = num(b.angle, 0);
        const dx = x - bx, dz = z - bz;
        const ca = Math.cos(-ang), sa = Math.sin(-ang);
        const lx = dx * ca - dz * sa;
        const lz = dx * sa + dz * ca;
        const dn = Math.hypot(lx / brx, lz / brz);
        const w = 1 - smoothstep(0.68, 1.18, dn);
        h -= bDepth * w;
      }

      for (const ch of channelsArr) {
        if (!ch || !Array.isArray(ch.points) || ch.points.length < 2) continue;
        const cw = Math.max(0.06, num(ch.width, 0.35));
        const cd = Math.max(0.02, num(ch.depth, 0.14));
        let minD = Infinity;
        for (let i = 0; i < ch.points.length - 1; i++) {
          const p0 = ch.points[i], p1 = ch.points[i + 1];
          const d = distToSeg2D(x, z, num(p0[0], 0), num(p0[1], 0), num(p1[0], 0), num(p1[1], 0));
          if (d < minD) minD = d;
        }
        const w = 1 - smoothstep(cw * 0.42, cw * 0.95, minD);
        h -= cd * w;
      }

      return h;
    };

    const isInsideTop = (x, z, margin = 0) => {
      const theta = Math.atan2(z, x);
      const rs = rimScale(theta);
      const uNorm = Math.hypot(x / Math.max(0.05, rx * rs - margin), z / Math.max(0.05, rz * rs - margin));
      return uNorm <= 1.0;
    };

    // 1. Build Top Turf Cap + Overhanging Turf Lip Skirt
    const topPos = [];
    const topUV = [];
    const topIdx = [];
    const topCenterY = sampleHeight(0, 0);
    topPos.push(0, topCenterY, 0);
    topUV.push(0.5, 0.5);

    const rimPts = [];
    for (let r = 1; r <= nRings; r++) {
      const u = r / nRings;
      for (let s = 0; s < nSegs; s++) {
        const theta = (s / nSegs) * Math.PI * 2;
        const rs = rimScale(theta);
        const x = rx * rs * u * Math.cos(theta);
        const z = rz * rs * u * Math.sin(theta);
        const y = sampleHeight(x, z);
        topPos.push(x, y, z);
        topUV.push(0.5 + x / (rx * 2.4), 0.5 + z / (rz * 2.4));
        if (r === nRings) rimPts.push({ x, y, z, theta, rs });
      }
    }
    // Overhanging beveled turf lip (2 extra skirt rings)
    const skirtRing1Start = 1 + nRings * nSegs;
    for (let s = 0; s < nSegs; s++) {
      const p = rimPts[s];
      const ox = p.x + Math.cos(p.theta) * overhang;
      const oz = p.z + Math.sin(p.theta) * overhang;
      const oy = p.y - tThick * 0.35;
      topPos.push(ox, oy, oz);
      topUV.push(0.5 + ox / (rx * 2.4), 0.5 + oz / (rz * 2.4));
    }
    const skirtRing2Start = skirtRing1Start + nSegs;
    for (let s = 0; s < nSegs; s++) {
      const p = rimPts[s];
      const droop = tThick * (0.95 + 0.35 * Math.sin(p.theta * 7 + ph4));
      const ix = p.x * 0.985;
      const iz = p.z * 0.985;
      const iy = p.y - droop;
      topPos.push(ix, iy, iz);
      topUV.push(0.5 + ix / (rx * 2.4), 0.5 + iz / (rz * 2.4));
    }

    // Center fan (outward +Y)
    for (let s = 0; s < nSegs; s++) {
      const a = 1 + s;
      const b = 1 + ((s + 1) % nSegs);
      topIdx.push(0, b, a);
    }
    const totalTopRings = nRings + 2;
    for (let r = 0; r < totalTopRings - 1; r++) {
      const r0 = 1 + r * nSegs;
      const r1 = 1 + (r + 1) * nSegs;
      for (let s = 0; s < nSegs; s++) {
        const sn = (s + 1) % nSegs;
        topIdx.push(r0 + s, r0 + sn, r1 + sn, r0 + s, r1 + sn, r1 + s);
      }
    }

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUV, 2));
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();
    const topMesh = new THREE.Mesh(topGeo, topMaterial);
    topMesh.name = `${name}_TopTurf`;
    grp.add(topMesh);

    // 2. Build Faceted Stratified Cliff & Underside Rock Body
    const cliffPos = [];
    const cliffUV = [];
    const cliffIdx = [];

    for (let b = 0; b <= nBelly; b++) {
      const v = b / nBelly; // 0 at top rim, 1 at bottom apex/base
      // Nonlinear rocky profile: fuller upper cliff, dramatic tapering spire below
      const baseTaper = taper > 0.1
        ? Math.max(0.03, 1.0 - taper * Math.pow(v, 0.78))
        : (1.0 - 0.08 * v);
      // Geological sedimentary strata ledges
      const ledge = strata * 0.45 * Math.sin(v * Math.PI * 5.0 + ph2) * (1 - 0.65 * v);

      for (let s = 0; s < nSegs; s++) {
        const p = rimPts[s];
        const crag =
          strata * 0.72 * Math.sin(p.theta * 5 + v * 6.5 + ph1) * Math.sin(v * Math.PI) +
          strata * 0.48 * Math.cos(p.theta * 9 - v * 5.0 + ph3) * Math.sin(v * Math.PI) +
          strata * 0.30 * Math.sin(p.theta * 13 + v * 9.0 + ph4) * Math.sin(v * Math.PI);
        const rMul = b === 0 ? 0.992 : Math.max(0.025, baseTaper + ledge + crag);
        const x = p.x * rMul;
        const z = p.z * rMul;
        const yRim = p.y - tThick * 0.45;
        const y = b === 0
          ? yRim
          : yRim - (yRim - yBot) * Math.pow(v, 1.05);
        cliffPos.push(x, y, z);
        cliffUV.push((s / nSegs) * 4, v * 2.5);
      }
    }
    const bottomCenterIdx = cliffPos.length / 3;
    cliffPos.push(0, yBot, 0);
    cliffUV.push(0.5, 1.0);

    for (let b = 0; b < nBelly; b++) {
      const r0 = b * nSegs;
      const r1 = (b + 1) * nSegs;
      for (let s = 0; s < nSegs; s++) {
        const sn = (s + 1) % nSegs;
        cliffIdx.push(r0 + s, r0 + sn, r1 + sn, r0 + s, r1 + sn, r1 + s);
      }
    }
    const lastRing = nBelly * nSegs;
    for (let s = 0; s < nSegs; s++) {
      const sn = (s + 1) % nSegs;
      cliffIdx.push(lastRing + s, lastRing + sn, bottomCenterIdx);
    }

    const indexedCliff = new THREE.BufferGeometry();
    indexedCliff.setAttribute('position', new THREE.Float32BufferAttribute(cliffPos, 3));
    indexedCliff.setAttribute('uv', new THREE.Float32BufferAttribute(cliffUV, 2));
    indexedCliff.setIndex(cliffIdx);
    // Crisp faceted geological rock normals!
    const cliffGeo = indexedCliff.toNonIndexed();
    cliffGeo.computeVertexNormals();
    const cliffMesh = new THREE.Mesh(cliffGeo, cliffMaterial);
    cliffMesh.name = `${name}_CliffBody`;
    grp.add(cliffMesh);

    grp.userData.sampleHeight = sampleHeight;
    grp.userData.isInsideTop = isInsideTop;
    grp.userData.rimScale = rimScale;
    grp.userData.pads = padsArr;
    return grp;
  }

  /**
   * Glossy Translucent Water Stream / Cascading Waterfall Ribbon along 3D points!
   * Handles both horizontal creeks and vertical cliff waterfall plunges cleanly without twist.
   */
  function waterRibbon({
    points = [[0, 1, 0], [0, 0.8, 0.8], [0, 0, 1.0]],
    widthStart = 0.28,
    widthEnd = 0.42,
    segs = 36,
    waterColor = 0x2f9fa3,
    foamColor = 0xeaf9fa,
    opacity = 0.84,
    allowFloating = false,
    name = 'WaterRibbon',
  } = {}) {
    const vecs = (Array.isArray(points) ? points : [[0, 1, 0], [0, 0, 1]]).map((p) =>
      Array.isArray(p) ? new THREE.Vector3(num(p[0], 0), num(p[1], 0), num(p[2], 0)) : new THREE.Vector3(num(p?.x, 0), num(p?.y, 0), num(p?.z, 0))
    );
    if (vecs.length < 2) vecs.push(new THREE.Vector3(0, 0, 0.5));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const nSegs = Math.max(8, Math.round(num(segs, 36)));
    const w0 = Math.max(0.02, num(widthStart, 0.28));
    const w1 = Math.max(0.02, num(widthEnd, 0.42));

    const pos = [];
    const uvs = [];
    const idx = [];
    const upRef = new THREE.Vector3(0, 1, 0);
    let prevRight = new THREE.Vector3(1, 0, 0);

    for (let i = 0; i <= nSegs; i++) {
      const t = i / nSegs;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      let right = new THREE.Vector3().crossVectors(upRef, tan);
      if (right.lengthSq() < 0.04) {
        // Near-vertical waterfall segment: project previous horizontal right axis orthogonal to tan
        right.copy(prevRight).addScaledVector(tan, -prevRight.dot(tan));
        if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      }
      right.normalize();
      if (i > 0 && right.dot(prevRight) < 0) right.negate();
      prevRight.copy(right);

      const halfW = (w0 + (w1 - w0) * t) * 0.5;
      const leftPt = pt.clone().addScaledVector(right, -halfW);
      const rightPt = pt.clone().addScaledVector(right, halfW);
      pos.push(leftPt.x, leftPt.y, leftPt.z, rightPt.x, rightPt.y, rightPt.z);
      uvs.push(0, t * 3.0, 1, t * 3.0);
    }
    for (let i = 0; i < nSegs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, d, a, d, b);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const baseCol = new THREE.Color(waterColor);
    const foamCol = new THREE.Color(foamColor);
    const tex = makeCanvasTex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = `#${baseCol.getHexString()}`;
      ctx.fillRect(0, 0, w, h);
      const r = seededRand(43);
      for (let i = 0; i < 42; i++) {
        const x = r() * w;
        const y = r() * h;
        const sw = 4 + r() * 14;
        const sh = 40 + r() * 140;
        ctx.fillStyle = `rgba(${Math.round(foamCol.r * 255)},${Math.round(foamCol.g * 255)},${Math.round(foamCol.b * 255)},${0.18 + r() * 0.42})`;
        ctx.fillRect(x, y, sw, sh);
      }
      // Bright foam edges
      const gL = ctx.createLinearGradient(0, 0, w * 0.16, 0);
      gL.addColorStop(0, `rgba(255,255,255,0.65)`);
      gL.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.fillStyle = gL; ctx.fillRect(0, 0, w * 0.16, h);
      const gR = ctx.createLinearGradient(w, 0, w * 0.84, 0);
      gR.addColorStop(0, `rgba(255,255,255,0.65)`);
      gR.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.fillStyle = gR; ctx.fillRect(w * 0.84, 0, w * 0.16, h);
    }, { repeat: [1, 2] });

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.14,
      metalness: 0.06,
      transparent: true,
      opacity: Math.max(0.25, Math.min(1, num(opacity, 0.84))),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    if (allowFloating) mesh.userData.allowFloating = true;
    return mesh;
  }

  /**
   * Soft sculptural multi-lobe stylized cloud cluster (tagged allowFloating=true automatically!).
   */
  function stylizedCloud({
    center = [0, 0, 0],
    radii = [0.65, 0.22, 0.38],
    puffs = 6,
    seed = 19,
    colorHex = 0xf4f7fb,
    name = 'StylizedCloud',
  } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    grp.userData.allowFloating = true;
    const rand = seededRand(num(seed, 19));
    const [rx, ry, rz] = radii;
    const count = Math.max(3, Math.min(12, Math.round(num(puffs, 6))));
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    });
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const pr = Math.max(0.08, ry * (0.75 + (1 - Math.abs(t)) * 0.65) * (0.85 + rand() * 0.3));
      const geo = new THREE.IcosahedronGeometry(pr, 2);
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(1.15 + rand() * 0.35, 0.62 + rand() * 0.22, 0.95 + rand() * 0.3);
      m.position.set(
        t * rx * 0.68 + (rand() - 0.5) * rx * 0.18,
        (1 - Math.abs(t)) * ry * 0.28 + (rand() - 0.5) * ry * 0.14,
        (rand() - 0.5) * rz * 0.55
      );
      m.name = `${name}_Puff${i}`;
      grp.add(m);
    }
    grp.position.set(num(center[0], 0), num(center[1], 0), num(center[2], 0));
    return grp;
  }

  return {
    materials,
    makePaintedMetal,
    makeMatteMaterial,
    groundToY,
    makeCanvasTex,
    roundedRectShape,
    stadiumShape,
    circleShape,
    polygonShape,
    roundedBox,
    extrudePlanYMesh,
    extrudeZMesh,
    latheYMesh,
    latheZMesh,
    tubePath,
    sweptProfile,
    ensureOutwardWinding,
    loftMesh,
    knurledRing,
    slottedScrew,
    dialFace,
    recessedPanel,
    radialArray,
    linearArray,
    organicBranch,
    organicMassCluster,
    contouredSubstrate,
    sculptedRock,
    polygonalRoof,
    gableRoof,
    staircase,
    bayFrame,
    wallSpan,
    polarRingFace,
    cylindricalLabelBand,
    irisBlades,
    foliageCluster,
    makeOrganicPBR,
    makeArchPBR,
    roofTileCourses,
    sculptedTerrainMass,
    waterRibbon,
    stylizedCloud,
  };
}
