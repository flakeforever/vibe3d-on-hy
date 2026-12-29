import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { PROJECT_ROOT, loadConfig, saveConfig } from './core/config_store.mjs';
import { testApiConnection } from './core/llm_client.mjs';
import { findBrowserBinary } from './core/renderer_tool.mjs';
import { DOMAIN_TAXONOMY } from './core/domains.mjs';
import { exportAssetStandaloneHtml } from './core/export_html.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function sendJson(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data, null, 2));
}

function readBody(req, limitBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > limitBytes) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function safeName(raw, fallback = 'asset') {
  const s = String(raw || fallback).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return s || fallback;
}

function saveDataUrlImage(dataUrl, destDir, prefix = 'img') {
  fs.mkdirSync(destDir, { recursive: true });
  const m = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!m) throw new Error('Invalid image data URL');
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  const outPath = path.join(destDir, `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`);
  fs.writeFileSync(outPath, Buffer.from(m[2], 'base64'));
  return outPath;
}

// =============================================================================
// ACTIVE JOB MANAGER + SSE BROADCASTER
// =============================================================================

const sseClients = new Set();
let activeJob = null; // Single-GPU local modeling queue: 1 active job at a time
const jobHistory = [];

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

function parseStageHint(line) {
  if (line.includes('STAGE 0')) return 'STAGE_0';
  if (line.includes('STAGE 1: MACRO_BLOCKOUT')) return 'STAGE_1';
  if (line.includes('STAGE 2: DETAIL_PLAN')) return 'STAGE_2';
  if (line.includes('STAGE 3: DETAIL_BUILD')) return 'STAGE_3';
  if (line.includes('INTERACTIVE FEEDBACK REVISION')) return 'FEEDBACK';
  if (line.includes('FINAL_PASS')) return 'FINAL_PASS';
  return null;
}

function startSubagentJob({ runName, kind, cliArgs, promptSummary }) {
  if (activeJob && activeJob.status === 'running') {
    throw new Error(`Another job is already running (${activeJob.runName}). Stop it first or wait for completion.`);
  }
  const id = `job_${Date.now()}`;
  const job = {
    id,
    runName,
    kind,
    promptSummary,
    status: 'running',
    stage: kind === 'feedback' ? 'FEEDBACK' : 'STAGE_0',
    startedAt: new Date().toISOString(),
    endedAt: null,
    exitCode: null,
    logs: [],
    child: null,
  };

  const scriptPath = path.join(PROJECT_ROOT, 'core', 'run_subagent.mjs');
  const child = spawn(process.execPath, [scriptPath, ...cliArgs], {
    cwd: PROJECT_ROOT,
    env: { ...process.env },
  });
  job.child = child;
  activeJob = job;

  const pushLog = (text, isErr = false) => {
    const lines = String(text).split(/\r?\n/);
    for (const line of lines) {
      if (!line) continue;
      const entry = { ts: new Date().toISOString(), text: line, isErr };
      job.logs.push(entry);
      if (job.logs.length > 2000) job.logs.shift();
      const stageHint = parseStageHint(line);
      if (stageHint) job.stage = stageHint;
      broadcast('log', { jobId: job.id, runName: job.runName, stage: job.stage, entry });
    }
  };

  child.stdout.on('data', (buf) => pushLog(buf.toString('utf8'), false));
  child.stderr.on('data', (buf) => pushLog(buf.toString('utf8'), true));
  child.on('close', (code) => {
    job.status = code === 0 ? 'completed' : (job.status === 'stopped' ? 'stopped' : 'failed');
    job.exitCode = code;
    job.endedAt = new Date().toISOString();
    job.child = null;
    jobHistory.unshift({
      id: job.id, runName: job.runName, kind: job.kind, status: job.status,
      startedAt: job.startedAt, endedAt: job.endedAt, exitCode: code,
    });
    if (jobHistory.length > 30) jobHistory.pop();
    broadcast('job_status', serializeJob(job));
  });

  broadcast('job_status', serializeJob(job));
  return job;
}

function serializeJob(job) {
  if (!job) return null;
  return {
    id: job.id,
    runName: job.runName,
    kind: job.kind,
    promptSummary: job.promptSummary,
    status: job.status,
    stage: job.stage,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
    exitCode: job.exitCode,
    logCount: job.logs.length,
  };
}

// =============================================================================
// RUNS & SKILLS INSPECTORS
// =============================================================================

function readJsonSafe(p) {
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

function listRuns() {
  const runsRoot = path.join(PROJECT_ROOT, 'runs');
  if (!fs.existsSync(runsRoot)) return [];
  const dirs = fs.readdirSync(runsRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
  const out = [];
  for (const d of dirs) {
    const runDir = path.join(runsRoot, d.name);
    const s0 = readJsonSafe(path.join(runDir, 'stage0_state.json'));
    const s1 = readJsonSafe(path.join(runDir, 'stage1_state.json'));
    const s2 = readJsonSafe(path.join(runDir, 'stage2_state.json'));
    const s3 = readJsonSafe(path.join(runDir, 'stage3_state.json'));
    const concept = readJsonSafe(path.join(runDir, 'concept.json'));
    const hasS3 = fs.existsSync(path.join(runDir, 'stage3_detail', 'model.js'));
    const hasS1 = fs.existsSync(path.join(runDir, 'stage1_blockout', 'model.js'));
    const activeStageDir = hasS3 ? 'stage3_detail' : (hasS1 ? 'stage1_blockout' : null);
    const diag = activeStageDir ? readJsonSafe(path.join(runDir, activeStageDir, 'diagnostics.json')) : null;
    const heroRel = activeStageDir && fs.existsSync(path.join(runDir, activeStageDir, 'renders', 'hero_closeup.png'))
      ? `/runs/${d.name}/${activeStageDir}/renders/hero_closeup.png`
      : null;

    let statusLabel = 'STAGE_0';
    if (s3?.stage === 'FINAL_PASS') statusLabel = 'FINAL_PASS';
    else if (hasS3) statusLabel = 'STAGE_3';
    else if (s2?.stage === 'DETAIL_BUILD') statusLabel = 'STAGE_2';
    else if (s1?.stage === 'DETAIL_PLAN') statusLabel = 'STAGE_1_PASS';
    else if (hasS1) statusLabel = 'STAGE_1';

    const mtime = fs.statSync(runDir).mtimeMs;
    out.push({
      name: d.name,
      objectName: concept?.objectName || s0?.prompt || d.name,
      prompt: s0?.prompt || '',
      domain: s0?.domainSelection?.primaryDomain || 'pending',
      status: statusLabel,
      hasStage1: hasS1,
      hasStage3: hasS3,
      heroUrl: heroRel,
      isRunning: Boolean(activeJob && activeJob.status === 'running' && activeJob.runName === d.name),
      metrics: diag ? {
        meshes: diag.meshCount,
        tris: diag.totalTriangles,
        texturedMaterials: diag.texturedMaterials,
        floating: diag.floatingCount,
        errors: (diag.runtimeErrors || []).length,
        size: diag.boundingBox?.size,
      } : null,
      mtime,
    });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

function getRunDetail(runName) {
  const safe = safeName(runName, '');
  const runDir = path.join(PROJECT_ROOT, 'runs', safe);
  if (!safe || !fs.existsSync(runDir)) return null;
  const s0 = readJsonSafe(path.join(runDir, 'stage0_state.json'));
  const s1 = readJsonSafe(path.join(runDir, 'stage1_state.json'));
  const s2 = readJsonSafe(path.join(runDir, 'stage2_state.json'));
  const s3 = readJsonSafe(path.join(runDir, 'stage3_state.json'));
  const fb = readJsonSafe(path.join(runDir, 'feedback_revision_state.json'));
  const concept = readJsonSafe(path.join(runDir, 'concept.json'));
  const detailPlan = readJsonSafe(path.join(runDir, 'detail_plan.json'));
  const diagS1 = readJsonSafe(path.join(runDir, 'stage1_blockout', 'diagnostics.json'));
  const diagS3 = readJsonSafe(path.join(runDir, 'stage3_detail', 'diagnostics.json'));
  const tokenUsage = readJsonSafe(path.join(runDir, 'token_usage.json'));

  const listRenders = (sub) => {
    const rDir = path.join(runDir, sub, 'renders');
    if (!fs.existsSync(rDir)) return [];
    return fs.readdirSync(rDir)
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => ({ name: f, url: `/runs/${safe}/${sub}/renders/${f}?t=${fs.statSync(path.join(rDir, f)).mtimeMs}` }));
  };

  return {
    name: safe,
    domain: s0?.domainSelection || null,
    prompt: s0?.prompt || '',
    concept,
    detailPlan,
    hasStage1: fs.existsSync(path.join(runDir, 'stage1_blockout', 'model.js')),
    hasStage3: fs.existsSync(path.join(runDir, 'stage3_detail', 'model.js')),
    stage1Eval: s1?.stage1Eval || null,
    stage3Eval: s3?.stage3Eval || null,
    lastFeedback: fb || null,
    diagnostics: { stage1: diagS1, stage3: diagS3 },
    tokenUsage,
    renders: { stage1: listRenders('stage1_blockout'), stage3: listRenders('stage3_detail') },
  };
}

function listSkillFiles() {
  const skillsRoot = path.join(PROJECT_ROOT, 'skills');
  const results = [];
  const walk = (dir, relBase = '') => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, rel);
      else if (ent.name.endsWith('.md')) results.push(rel);
    }
  };
  if (fs.existsSync(skillsRoot)) walk(skillsRoot);
  return results.sort();
}

// =============================================================================
// HTTP SERVER
// =============================================================================

const server = http.createServer(async (req, res) => {
  try {
    const cfg = loadConfig();
    const url = new URL(req.url, `http://127.0.0.1:${cfg.port}`);
    const pathname = decodeURIComponent(url.pathname);

    // --- API: Config ---
    if (pathname === '/api/config' && req.method === 'GET') {
      let detectedBrowser = null;
      let browserError = null;
      try { detectedBrowser = findBrowserBinary(cfg.browserPath); } catch (e) { browserError = e.message; }
      return sendJson(res, 200, { config: cfg, detectedBrowser, browserError });
    }
    if (pathname === '/api/config' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const next = saveConfig(body);
      return sendJson(res, 200, { ok: true, config: next });
    }
    if (pathname === '/api/config/test' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req) || '{}');
      const result = await testApiConnection(body);
      return sendJson(res, 200, result);
    }

    // --- API: Domains & Skills ---
    if (pathname === '/api/domains' && req.method === 'GET') {
      return sendJson(res, 200, { domains: Object.values(DOMAIN_TAXONOMY), skillFiles: listSkillFiles() });
    }
    if (pathname === '/api/skills' && req.method === 'GET') {
      const rel = String(url.searchParams.get('file') || '').replace(/\\/g, '/').replace(/\.\./g, '').replace(/^\/+/, '');
      const full = path.resolve(PROJECT_ROOT, 'skills', rel);
      if (!full.startsWith(path.join(PROJECT_ROOT, 'skills')) || !fs.existsSync(full)) {
        return sendJson(res, 404, { error: 'Skill file not found' });
      }
      return sendJson(res, 200, { file: rel, content: fs.readFileSync(full, 'utf8') });
    }
    if (pathname === '/api/skills' && req.method === 'PUT') {
      const body = JSON.parse(await readBody(req));
      const rel = String(body.file || '').replace(/\\/g, '/').replace(/\.\./g, '').replace(/^\/+/, '');
      const full = path.resolve(PROJECT_ROOT, 'skills', rel);
      if (!full.startsWith(path.join(PROJECT_ROOT, 'skills')) || !rel.endsWith('.md')) {
        return sendJson(res, 403, { error: 'Invalid skill path' });
      }
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, String(body.content ?? ''), 'utf8');
      return sendJson(res, 200, { ok: true, file: rel });
    }

    // --- API: Runs ---
    if (pathname === '/api/runs' && req.method === 'GET') {
      return sendJson(res, 200, { runs: listRuns(), activeJob: serializeJob(activeJob), jobHistory });
    }
    const exportMatch = pathname.match(/^\/api\/runs\/([^/]+)\/export-html$/);
    if (exportMatch && req.method === 'GET') {
      const rName = safeName(exportMatch[1], '');
      const stage = url.searchParams.get('stage') || 'auto';
      const html = exportAssetStandaloneHtml(rName, stage);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="${rName}_3d_showcase.html"`,
      });
      return res.end(html);
    }
    const runMatch = pathname.match(/^\/api\/runs\/([^/]+)$/);
    if (runMatch && req.method === 'GET') {
      const detail = getRunDetail(runMatch[1]);
      if (!detail) return sendJson(res, 404, { error: 'Run not found' });
      return sendJson(res, 200, detail);
    }
    if (runMatch && req.method === 'DELETE') {
      const rName = safeName(runMatch[1], '');
      if (activeJob && activeJob.status === 'running' && activeJob.runName === rName) {
        return sendJson(res, 409, { error: 'Cannot delete an actively running asset. Stop it first.' });
      }
      const runDir = path.resolve(PROJECT_ROOT, 'runs', rName);
      if (!rName || !runDir.startsWith(path.join(PROJECT_ROOT, 'runs')) || !fs.existsSync(runDir)) {
        return sendJson(res, 404, { error: 'Run not found' });
      }
      fs.rmSync(runDir, { recursive: true, force: true });
      return sendJson(res, 200, { ok: true, deleted: rName });
    }

    // --- API: Jobs (SSE + Create + Feedback + Stop) ---
    if (pathname === '/api/jobs/stream' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`event: init\ndata: ${JSON.stringify({
        activeJob: serializeJob(activeJob),
        recentLogs: activeJob ? activeJob.logs.slice(-200) : [],
      })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }
    if (pathname === '/api/jobs/create' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const prompt = String(body.prompt || '').trim();
      if (!prompt) return sendJson(res, 400, { error: 'Prompt is required' });
      const runName = safeName(body.name || `asset_${Date.now().toString(36)}`, `asset_${Date.now().toString(36)}`);
      const stopAfter = ['stage0', 'stage1', 'stage2', 'stage3'].includes(body.stopAfter) ? body.stopAfter : 'stage3';
      const cliArgs = ['--name', runName, '--prompt', prompt, '--stop-after', stopAfter];
      if (body.force) cliArgs.push('--force');
      if (body.useCritic) cliArgs.push('--use-critic');
      if (Array.isArray(body.refImages) && body.refImages.length > 0) {
        const upDir = path.join(PROJECT_ROOT, 'runs', runName, 'uploads');
        for (const dataUrl of body.refImages) {
          const saved = saveDataUrlImage(dataUrl, upDir, 'ref');
          cliArgs.push('--ref-image', saved);
        }
      }
      if (body.refNote) cliArgs.push('--ref-note', String(body.refNote).trim());

      const job = startSubagentJob({ runName, kind: 'generate', cliArgs, promptSummary: prompt });
      return sendJson(res, 200, { ok: true, job: serializeJob(job) });
    }
    if (pathname === '/api/jobs/feedback' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const runName = safeName(body.name || '', '');
      const feedback = String(body.feedback || '').trim();
      if (!runName || !feedback) return sendJson(res, 400, { error: 'name and feedback are required' });
      const cliArgs = ['--name', runName, '--feedback', feedback];
      if (body.useCritic) cliArgs.push('--use-critic');
      if (body.imageDataUrl) {
        const upDir = path.join(PROJECT_ROOT, 'runs', runName, 'uploads');
        const saved = saveDataUrlImage(body.imageDataUrl, upDir, 'redline');
        cliArgs.push('--image', saved);
      }
      const job = startSubagentJob({ runName, kind: 'feedback', cliArgs, promptSummary: feedback });
      return sendJson(res, 200, { ok: true, job: serializeJob(job) });
    }
    if (pathname === '/api/jobs/stop' && req.method === 'POST') {
      if (activeJob && activeJob.child) {
        activeJob.status = 'stopped';
        try { activeJob.child.kill('SIGKILL'); } catch {}
        return sendJson(res, 200, { ok: true, stopped: activeJob.id });
      }
      return sendJson(res, 200, { ok: false, message: 'No active job' });
    }

    // --- API: Legacy Viewer Version List (empty for standalone single-asset mode) ---
    if (pathname === '/api/versions' && req.method === 'GET') {
      return sendJson(res, 200, { versions: [] });
    }

    // --- API: Headless Capture Receiver ---
    if (pathname === '/api/save-capture' && req.method === 'POST') {
      const payload = JSON.parse(await readBody(req));
      const cleanRel = String(payload.baseDir || '').replace(/\\/g, '/').replace(/\.\./g, '').replace(/^\/+/, '');
      if (!cleanRel || !cleanRel.startsWith('runs/')) {
        return sendJson(res, 400, { error: 'Invalid baseDir' });
      }
      const vDir = path.resolve(PROJECT_ROOT, cleanRel);
      if (!vDir.startsWith(PROJECT_ROOT)) return sendJson(res, 403, { error: 'Forbidden baseDir' });
      const rDir = path.join(vDir, 'renders');
      fs.mkdirSync(rDir, { recursive: true });
      const savedFiles = [];
      if (payload.images && typeof payload.images === 'object') {
        for (const [name, dataUrl] of Object.entries(payload.images)) {
          const safe = name.replace(/[^a-zA-Z0-9_-]/g, '');
          const base64 = String(dataUrl).replace(/^data:image\/\w+;base64,/, '');
          const outPath = path.join(rDir, `${safe}.png`);
          fs.writeFileSync(outPath, Buffer.from(base64, 'base64'));
          savedFiles.push(outPath);
        }
      }
      if (payload.diagnostics) {
        fs.writeFileSync(path.join(vDir, 'diagnostics.json'), JSON.stringify(payload.diagnostics, null, 2), 'utf8');
      }
      broadcast('capture_saved', { baseDir: cleanRel, files: savedFiles.length });
      return sendJson(res, 200, { ok: true, target: cleanRel, savedFiles });
    }

    // --- Static Files ---
    let absPath;
    if (pathname === '/' || pathname === '/index.html') {
      absPath = path.join(PROJECT_ROOT, 'public', 'index.html');
    } else if (pathname === '/viewer.html') {
      absPath = path.join(PROJECT_ROOT, 'public', 'viewer.html');
    } else if (pathname.startsWith('/runs/') || pathname.startsWith('/lib/')) {
      absPath = path.resolve(PROJECT_ROOT, '.' + pathname);
    } else {
      absPath = path.resolve(PROJECT_ROOT, 'public', pathname.replace(/^\/+/, ''));
    }

    if (!absPath.startsWith(PROJECT_ROOT) || !fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }

    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(absPath).pipe(res);
  } catch (err) {
    console.error('[SERVER_ERR]', err);
    sendJson(res, 500, { error: err.message });
  }
});

const cfg = loadConfig();
server.listen(cfg.port, '127.0.0.1', () => {
  console.log(`\n=============================================================`);
  console.log(`  Vibe3D on Hy WebUI running at http://127.0.0.1:${cfg.port}`);
  console.log(`  Builder API:   ${cfg.baseUrl} (${cfg.model})`);
  console.log(`  Vision Critic: ${cfg.criticBaseUrl && cfg.criticModel ? `${cfg.criticBaseUrl} (${cfg.criticModel})` : 'disabled (single-model mode)'}`);
  console.log(`=============================================================\n`);
});
