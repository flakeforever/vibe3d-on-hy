import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { PROJECT_ROOT, loadConfig } from './config_store.mjs';

export function findBrowserBinary(customPath = '') {
  const candidates = [
    customPath,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge/Chromium binary found for headless WebGL rendering. Set browserPath in Settings.');
}

/**
 * Zero-install Headless Chrome/Edge WebGL Renderer Tool!
 * Opens viewer.html on local server.mjs, waits until diagnostics.json is freshly written,
 * then terminates headless browser cleanly and returns diagnostics + image file paths.
 */
export async function renderModelViews({
  baseDir,
  customCamera = null,
  port = null,
  timeoutMs = 45000,
}) {
  const cfg = loadConfig();
  const activePort = port || cfg.port || 3460;
  const cleanBase = String(baseDir).replace(/\\/g, '/').replace(/^\/+/, '');
  const absDir = path.resolve(PROJECT_ROOT, cleanBase);
  const diagPath = path.join(absDir, 'diagnostics.json');
  const rendersDir = path.join(absDir, 'renders');
  fs.mkdirSync(rendersDir, { recursive: true });

  const startTime = Date.now();
  const prevMtime = fs.existsSync(diagPath) ? fs.statSync(diagPath).mtimeMs : 0;

  const qs = new URLSearchParams({
    baseDir: cleanBase,
    autocapture: '1',
    t: String(startTime),
  });
  if (customCamera) {
    const az = Number(customCamera.azimuth ?? 30);
    const el = Number(customCamera.elevation ?? 20);
    const dist = Number(customCamera.distance ?? 2.0);
    const mode = customCamera.mode || 'shaded';
    const name = (customCamera.name || 'custom_shot').replace(/[^a-zA-Z0-9_-]/g, '');
    qs.set('custom', `${az},${el},${dist},${mode},${name}`);
  }

  const url = `http://127.0.0.1:${activePort}/viewer.html?${qs.toString()}`;
  const browser = findBrowserBinary(cfg.browserPath);
  const userDataDir = path.join(PROJECT_ROOT, '.tmp_browser_profile');
  fs.mkdirSync(userDataDir, { recursive: true });

  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--window-size=1280,960',
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      url,
    ],
    { stdio: 'ignore', windowsHide: true }
  );

  let ok = false;
  let diagnostics = null;
  try {
    const deadline = startTime + timeoutMs;
    while (Date.now() < deadline) {
      if (fs.existsSync(diagPath)) {
        const st = fs.statSync(diagPath);
        if (st.mtimeMs > prevMtime && st.size > 10) {
          await new Promise((r) => setTimeout(r, 250));
          try {
            diagnostics = JSON.parse(fs.readFileSync(diagPath, 'utf8'));
            ok = true;
            break;
          } catch {}
        }
      }
      await new Promise((r) => setTimeout(r, 300));
    }
  } finally {
    try { child.kill('SIGKILL'); } catch {}
  }

  if (!ok) {
    throw new Error(`Headless render timed out after ${timeoutMs}ms for ${cleanBase} (URL: ${url})`);
  }

  const images = {};
  for (const name of ['shaded_grid', 'clay_grid', 'hero_closeup', 'detail_grid']) {
    const p = path.join(rendersDir, `${name}.png`);
    if (fs.existsSync(p)) images[name] = p;
  }
  if (customCamera?.name) {
    const safe = customCamera.name.replace(/[^a-zA-Z0-9_-]/g, '');
    const p = path.join(rendersDir, `${safe}.png`);
    if (fs.existsSync(p)) images[safe] = p;
  }

  return {
    ok: true,
    baseDir: cleanBase,
    diagnostics,
    images,
    elapsedSec: Number(((Date.now() - startTime) / 1000).toFixed(1)),
  };
}
