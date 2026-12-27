import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from './config_store.mjs';

function stripExports(jsCode) {
  return jsCode
    .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
    .replace(/\bexport\s+default\s+/g, '')
    .replace(/\bexport\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/g, '');
}

function escapeScriptClose(str) {
  return str.replace(/<\/script>/gi, '<\\/script>');
}

/**
 * Export any graduated single asset (Stage 3 or Stage 1) as a 100% self-contained standalone HTML file!
 */
export function exportAssetStandaloneHtml(runName, stage = 'auto') {
  const safeName = String(runName || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const runDir = path.join(PROJECT_ROOT, 'runs', safeName);
  const s3Dir = path.join(runDir, 'stage3_detail');
  const s1Dir = path.join(runDir, 'stage1_blockout');
  const useS3 = stage === 'stage3' || (stage === 'auto' && fs.existsSync(path.join(s3Dir, 'model.js')));

  const blockoutPath = path.join(s1Dir, 'blockout.js');
  if (!fs.existsSync(blockoutPath)) {
    throw new Error(`Asset blockout not found: runs/${safeName}/stage1_blockout/blockout.js`);
  }

  let title = safeName;
  const conceptPath = path.join(runDir, 'concept.json');
  if (fs.existsSync(conceptPath)) {
    try { title = JSON.parse(fs.readFileSync(conceptPath, 'utf8')).objectName || safeName; } catch {}
  }

  const kitSrc = stripExports(fs.readFileSync(path.join(PROJECT_ROOT, 'lib', 'generic_cad_kit.mjs'), 'utf8'));
  const boSrc = stripExports(fs.readFileSync(blockoutPath, 'utf8'));
  const detailFiles = useS3 && fs.existsSync(s3Dir)
    ? fs.readdirSync(s3Dir).filter((f) => /^detail_.*\.js$/.test(f)).sort()
    : [];

  const detailSnippets = detailFiles.map((f) => {
    const src = stripExports(fs.readFileSync(path.join(s3Dir, f), 'utf8'));
    const id = path.basename(f, '.js').replace(/^detail_/, '');
    return `
      (() => {
        ${src}
        try {
          const dRes = buildDetail(THREE, kit, anchors, baseGroup);
          const dGrp = dRes?.group || dRes;
          if (dGrp && dGrp.isObject3D) { dGrp.name = dGrp.name || ${JSON.stringify('Detail_' + id)}; root.add(dGrp); }
        } catch (e) { console.error('[DETAIL_ERR ${id}]', e); }
      })();`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Vibe3D Showcase</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #dce1e8; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    #wrap { width: 100%; height: 100%; }
    #hud {
      position: fixed; left: 16px; top: 16px; z-index: 10;
      background: rgba(17, 24, 39, 0.82); color: #f8fafc; backdrop-filter: blur(8px);
      border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; padding: 12px 14px; font-size: 12px;
    }
    #hud h1 { font-size: 14px; margin-bottom: 4px; }
    #hud .meta { color: #94a3b8; font-family: ui-monospace, Consolas, monospace; margin-top: 4px; }
    .btns { display: flex; gap: 6px; margin-top: 8px; }
    .btns button { background: rgba(255,255,255,0.12); color: #fff; border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; padding: 4px 8px; cursor: pointer; font-size: 11px; }
    .btns button:hover { background: #3b82f6; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="wrap"></div>
  <div id="hud">
    <h1>${title}</h1>
    <div>Left-drag orbit · Scroll zoom · Right-drag pan</div>
    <div class="btns">
      <button id="bHero">Hero</button>
      <button id="bTop">Top</button>
      <button id="bBack">Back</button>
      <button id="bSpin">Auto-Rotate</button>
    </div>
    <div id="meta" class="meta">Building...</div>
  </div>
  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    ${escapeScriptClose(kitSrc)}

    function buildAsset(THREE) {
      const kit = createGenericCadKit(THREE);
      const root = new THREE.Group();
      let baseGroup = null, anchors = {};
      (() => {
        ${escapeScriptClose(boSrc)}
        const res = buildBlockout(THREE, kit);
        baseGroup = res?.group || res;
        if (baseGroup && baseGroup.isObject3D) root.add(baseGroup);
        if (res?.anchors && typeof res.anchors === 'object') anchors = res.anchors;
      })();
      ${escapeScriptClose(detailSnippets)}
      return root;
    }

    const wrap = document.getElementById('wrap');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    wrap.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdce1e8);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(35, wrap.clientWidth / wrap.clientHeight, 0.01, 200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8594, 0.55));
    const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);
    const fill = new THREE.DirectionalLight(0xcfe0ff, 0.9); fill.position.set(-5, 3, 2); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(-2, 4, -5); scene.add(rim);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.22 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const grid = new THREE.GridHelper(6, 24, 0x9aa4b2, 0xc3cbd6); grid.position.y = -0.001; scene.add(grid);

    const model = buildAsset(THREE);
    let meshes = 0, tris = 0;
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; meshes++;
        const g = o.geometry, mult = o.isInstancedMesh ? Math.max(1, o.count || 1) : 1;
        if (g?.index) tris += (g.index.count / 3) * mult;
        else if (g?.attributes?.position) tris += (g.attributes.position.count / 3) * mult;
      }
    });
    scene.add(model);

    model.updateMatrixWorld(true);
    const sphere = new THREE.Sphere();
    new THREE.Box3().setFromObject(model).getBoundingSphere(sphere);
    const ctr = sphere.center, rad = Math.max(sphere.radius, 0.25);
    const sd = Math.max(3.5, rad * 1.8);
    keyLight.position.set(ctr.x + rad * 2.4, ctr.y + rad * 3.4, ctr.z + rad * 2.8);
    keyLight.target.position.copy(ctr); keyLight.target.updateMatrixWorld();
    keyLight.shadow.camera.left = -sd; keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd; keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.camera.updateProjectionMatrix();

    function setCam(az, el, dist = 2.45) {
      const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el), d = rad * dist;
      camera.position.set(ctr.x + d * Math.cos(e) * Math.sin(a), ctr.y + d * Math.sin(e), ctr.z + d * Math.cos(e) * Math.cos(a));
      controls.target.copy(ctr); controls.update();
    }
    setCam(32, 20, 2.45);
    document.getElementById('meta').textContent = \`Meshes: \${meshes} | Tris: \${Math.round(tris).toLocaleString()}\`;
    document.getElementById('bHero').onclick = () => setCam(32, 20, 2.45);
    document.getElementById('bTop').onclick = () => setCam(18, 66, 2.55);
    document.getElementById('bBack').onclick = () => setCam(-145, 22, 2.5);
    document.getElementById('bSpin').onclick = () => { controls.autoRotate = !controls.autoRotate; };
    window.addEventListener('resize', () => {
      camera.aspect = wrap.clientWidth / wrap.clientHeight; camera.updateProjectionMatrix();
      renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    });
    (function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); })();
  </script>
</body>
</html>`;
}
