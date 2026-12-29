import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from './config_store.mjs';

// =============================================================================
// TOKEN USAGE LEDGER (Tracks Builder vs. External Vision Critic accurately)
// =============================================================================

let ledgerPath = null;
let activeStage = 'STAGE_0';
let ledger = null;

function makeEmptyBucket() {
  return {
    calls: 0,
    promptTokens: 0,
    cachedTokens: 0,
    completionTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    estimatedCompletionTokens: 0,
    elapsedSec: 0,
  };
}

export function initTokenLedger(runDir) {
  fs.mkdirSync(runDir, { recursive: true });
  ledgerPath = path.join(runDir, 'token_usage.json');
  if (fs.existsSync(ledgerPath)) {
    try {
      ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
    } catch {
      ledger = null;
    }
  }
  if (!ledger || !ledger.builder || !ledger.critic) {
    const cfg = loadConfig();
    ledger = {
      updatedAt: new Date().toISOString(),
      builderModel: cfg.model,
      criticModel: cfg.criticBaseUrl && cfg.criticModel ? cfg.criticModel : null,
      builder: makeEmptyBucket(),
      critic: makeEmptyBucket(),
      byStage: {},
      criticReviews: [],
    };
  }
  persistLedger();
}

export function setTokenStage(stageName) {
  activeStage = stageName || 'UNKNOWN';
}

export function getTokenLedger() {
  return ledger;
}

function addToBucket(bucket, { promptTokens = 0, cachedTokens = 0, completionTokens = 0, reasoningTokens = 0, totalTokens = 0, estimatedCompletionTokens = 0, elapsedSec = 0 }) {
  bucket.calls += 1;
  bucket.promptTokens += promptTokens;
  bucket.cachedTokens += cachedTokens;
  bucket.completionTokens += completionTokens;
  bucket.reasoningTokens += reasoningTokens;
  bucket.totalTokens += totalTokens;
  bucket.estimatedCompletionTokens += estimatedCompletionTokens;
  bucket.elapsedSec = Number((bucket.elapsedSec + elapsedSec).toFixed(1));
}

function recordUsage(role, modelName, usage, elapsedSec = 0, fallbackCompletionChars = 0, reviewMeta = null) {
  if (!ledger) return;
  const promptTokens = Number(usage?.prompt_tokens || 0);
  const cachedTokens = Number(usage?.prompt_tokens_details?.cached_tokens || 0);
  let completionTokens = Number(usage?.completion_tokens || 0);
  const reasoningTokens = Number(usage?.completion_tokens_details?.reasoning_tokens || 0);
  let estimatedCompletionTokens = 0;
  if (completionTokens === 0 && fallbackCompletionChars > 0) {
    estimatedCompletionTokens = Math.max(1, Math.round(fallbackCompletionChars / 4));
    completionTokens = estimatedCompletionTokens;
  }
  const totalTokens = Number(usage?.total_tokens || (promptTokens + completionTokens));

  const delta = { promptTokens, cachedTokens, completionTokens, reasoningTokens, totalTokens, estimatedCompletionTokens, elapsedSec };
  if (role === 'critic') {
    ledger.criticModel = modelName || ledger.criticModel;
    addToBucket(ledger.critic, delta);
    if (reviewMeta) ledger.criticReviews.push({ ts: new Date().toISOString(), stage: activeStage, ...reviewMeta, tokens: delta });
  } else {
    ledger.builderModel = modelName || ledger.builderModel;
    addToBucket(ledger.builder, delta);
  }

  if (!ledger.byStage[activeStage]) {
    ledger.byStage[activeStage] = { builder: makeEmptyBucket(), critic: makeEmptyBucket() };
  }
  addToBucket(ledger.byStage[activeStage][role === 'critic' ? 'critic' : 'builder'], delta);
  ledger.updatedAt = new Date().toISOString();
  persistLedger();
}

function persistLedger() {
  if (!ledgerPath || !ledger) return;
  try {
    fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2), 'utf8');
  } catch {}
}

export function imageFileToPart(filePath) {
  const ext = path.extname(filePath).toLowerCase().replace('.', '') || 'png';
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
  const b64 = fs.readFileSync(filePath).toString('base64');
  return {
    type: 'image_url',
    image_url: { url: `data:${mime};base64,${b64}` },
  };
}

export function extractJsCode(markdown) {
  const regex = /```(?:js|javascript|mjs|module)?\s*\n([\s\S]*?)```/gi;
  let best = '';
  let m;
  while ((m = regex.exec(markdown || '')) !== null) {
    if (m[1].length > best.length) best = m[1];
  }
  return best.trim();
}

export async function testApiConnection(overrideCfg = null) {
  const cfg = overrideCfg ? { ...loadConfig(), ...overrideCfg } : loadConfig();
  const baseUrl = String(cfg.baseUrl || '').replace(/\/+$/, '');
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cfg.apiKey || 'sk-local'}` },
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    let models = [];
    try {
      const j = JSON.parse(text);
      if (Array.isArray(j.data)) models = j.data.map((m) => m.id).filter(Boolean);
    } catch {}
    return {
      ok: res.ok,
      status: res.status,
      elapsedMs: Date.now() - start,
      models,
      error: res.ok ? null : text.slice(0, 300),
    };
  } catch (err) {
    return { ok: false, status: 0, elapsedMs: Date.now() - start, models: [], error: err.message };
  }
}

/**
 * Compact decision / tool-calling / visual-review turn (non-streaming for clean tool_calls).
 */
export async function callAgentTurn({
  messages,
  tools = null,
  toolChoice = 'auto',
  reasoningEffort = undefined,
  temperature = 0.3,
  maxTokens = 6144,
}) {
  const cfg = loadConfig();
  const start = Date.now();
  const effort = reasoningEffort === undefined ? cfg.reasoningEffort : reasoningEffort;
  const body = {
    model: cfg.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: false,
  };
  if (effort && effort !== 'omit') body.reasoning_effort = effort;
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = toolChoice;
  }

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey || 'sk-local'}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`API HTTP ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const choice = json.choices?.[0];
  if (!choice) throw new Error(`Empty API response: ${JSON.stringify(json)}`);

  const msg = choice.message || {};
  const elapsedSec = Number(((Date.now() - start) / 1000).toFixed(1));
  recordUsage('builder', cfg.model, json.usage || null, elapsedSec, (msg.content || '').length);
  return {
    message: msg,
    content: msg.content || '',
    reasoning: msg.reasoning_content || msg.reasoning || '',
    toolCalls: Array.isArray(msg.tool_calls) ? msg.tool_calls : [],
    finishReason: choice.finish_reason,
    usage: json.usage || null,
    elapsedSec,
  };
}

/**
 * Dedicated fast streaming code-writing turn (reasoningEffort='none', no JSON escaping risk!).
 */
export async function callCodeTurn({
  messages,
  temperature = 0.25,
  maxTokens = 16384,
  reasoningEffort = 'none',
}) {
  const cfg = loadConfig();
  const start = Date.now();
  const body = {
    model: cfg.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: true,
  };
  if (cfg.reasoningEffort !== 'omit' && reasoningEffort && reasoningEffort !== 'omit') {
    body.reasoning_effort = reasoningEffort;
  }

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey || 'sk-local'}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Code API HTTP ${res.status}: ${errText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let usage = null;
  let finishReason = null;
  let lastLog = Date.now();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const chunk = JSON.parse(dataStr);
        if (chunk.usage) usage = chunk.usage;
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        if (choice.finish_reason) finishReason = choice.finish_reason;
        if (choice.delta?.content) content += choice.delta.content;
        const now = Date.now();
        if (now - lastLog >= 15000) {
          lastLog = now;
          console.log(`    [CODE STREAM ${((now - start) / 1000).toFixed(0)}s] chars=${content.length}`);
        }
      } catch {}
    }
  }

  const elapsedSec = Number(((Date.now() - start) / 1000).toFixed(1));
  recordUsage('builder', cfg.model, usage, elapsedSec, content.length);
  return { content, usage, finishReason, elapsedSec };
}

/**
 * Optional External Vision Critic (Dual-Model QA):
 * Inspects rendered screenshots ONLY (zero source code!) at Stage 1 / Stage 3 gates,
 * returning concise actionable defects for the local Builder model to patch.
 */
export async function callCriticReview({
  stage,
  domainId,
  objectName,
  prompt,
  revisionPrompt = '',
  hasAnnotatedRef = false,
  criteriaText,
  diagnostics,
  imagePaths = [],
}) {
  const cfg = loadConfig();
  if (!cfg.criticBaseUrl || !cfg.criticModel) {
    return { enabled: false };
  }

  const validImages = imagePaths.filter((p) => p && fs.existsSync(p));
  if (validImages.length === 0) {
    return { enabled: false, error: 'No render images available for critic review' };
  }

  const start = Date.now();
  const isFeedback = stage === 'FEEDBACK';
  const sysPrompt = [
    'You are a strict, eagle-eyed Senior 3D Technical Art Director inspecting multi-view WebGL renders of a procedurally built 3D asset.',
    isFeedback
      ? 'You are auditing a targeted user visual revision. Verify carefully whether EVERY item requested in the User Revision Request has been genuinely and cleanly fixed in the post-revision renders without introducing new floating parts, clipping, or regressions.'
      : 'Inspect ONLY what is actually visible in the attached renders against the user prompt and stage criteria. Be honest, concrete, and surgical — do not nitpick tiny cosmetic preferences when the asset looks genuinely strong, and do NOT miss clear geometric defects (overlapping/intersecting wheels or parts, mismatched track gauge/symmetry, floating fixtures above curved surfaces, obstructed openings, upside-down text, unfinished rear side, or primitive blob shortcuts).',
    'Output ONLY a strict JSON object with no extra prose:',
    '{ "pass": true|false, "score": 1..10, "defects": ["concise actionable visual defect 1", ...], "notes": "1-sentence verdict" }',
    'Rules: set pass=true if score >= 7.5 and there are zero major geometric/visual defects (defects=[]). If pass=false, list 1 to 4 concrete, spatially specific defects so the builder agent can fix them immediately.',
  ].join('\n');

  const userParts = validImages.map((p) => imageFileToPart(p));
  userParts.push({
    type: 'text',
    text: [
      `Stage: **${stage}** | Domain: **${domainId || 'general'}** | Asset: **${objectName || '3D Asset'}**`,
      prompt ? `Original Asset Prompt: "${prompt}"` : null,
      revisionPrompt ? `User Revision Request (MUST verify all items resolved): "${revisionPrompt}"` : null,
      hasAnnotatedRef ? 'Note: Image 1 is the user\'s BEFORE redline screenshot showing what to fix; the remaining images are the AFTER post-revision multi-view renders.' : null,
      `Diagnostics: meshes=${diagnostics?.meshCount}, tris=${diagnostics?.totalTriangles}, texturedMaterials=${diagnostics?.texturedMaterials}, floatingCount=${diagnostics?.floatingCount}, groundOffsetY=${diagnostics?.groundOffsetY}, runtimeErrors=${(diagnostics?.runtimeErrors || []).length}`,
      '',
      '### Criteria:',
      criteriaText,
      '',
      'Inspect all attached views carefully and return ONLY the JSON verdict.',
    ].filter((l) => l !== null).join('\n'),
  });

  const body = {
    model: cfg.criticModel,
    messages: [
      { role: 'system', content: sysPrompt },
      { role: 'user', content: userParts },
    ],
    temperature: 0.15,
    max_tokens: 1024,
    stream: false,
  };
  if (cfg.criticReasoningEffort && cfg.criticReasoningEffort !== 'omit') {
    body.reasoning_effort = cfg.criticReasoningEffort;
  }

  const res = await fetch(`${cfg.criticBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.criticApiKey || 'sk-local'}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Critic API HTTP ${res.status}: ${errText.slice(0, 400)}`);
  }

  const json = await res.json();
  const rawContent = json.choices?.[0]?.message?.content || '';
  const elapsedSec = Number(((Date.now() - start) / 1000).toFixed(1));

  // Extract JSON robustly
  let parsed = null;
  const fenced = rawContent.match(/```(?:json)?\s*\n?([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : rawContent.trim();
  const braceStart = candidate.indexOf('{');
  const braceEnd = candidate.lastIndexOf('}');
  if (braceStart !== -1 && braceEnd > braceStart) {
    try { parsed = JSON.parse(candidate.slice(braceStart, braceEnd + 1)); } catch {}
  }

  const pass = Boolean(parsed ? parsed.pass : true);
  const score = Number(parsed?.score ?? (pass ? 8.0 : 6.0));
  const defects = Array.isArray(parsed?.defects) ? parsed.defects.map(String).filter(Boolean) : [];
  const notes = String(parsed?.notes || rawContent.slice(0, 240));

  recordUsage('critic', cfg.criticModel, json.usage || null, elapsedSec, rawContent.length, {
    pass,
    score,
    defects,
    notes,
  });

  return {
    enabled: true,
    model: cfg.criticModel,
    pass,
    score,
    defects,
    notes,
    usage: json.usage || null,
    elapsedSec,
  };
}
