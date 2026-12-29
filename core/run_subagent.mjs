import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  callAgentTurn,
  callCodeTurn,
  callCriticReview,
  extractJsCode,
  imageFileToPart,
  initTokenLedger,
  setTokenStage,
  getTokenLedger,
} from './llm_client.mjs';
import { loadConfig } from './config_store.mjs';
import { DOMAIN_TAXONOMY, DOMAIN_IDS } from './domains.mjs';
import { renderModelViews } from './renderer_tool.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const next = argv[i + 1];
      let val = true;
      if (next && !next.startsWith('--')) {
        val = next;
        i++;
      }
      if (k === 'ref-image') {
        if (!Array.isArray(args[k])) args[k] = [];
        if (typeof val === 'string') {
          for (const part of val.split(',').map((s) => s.trim()).filter(Boolean)) {
            args[k].push(part);
          }
        }
      } else {
        args[k] = val;
      }
    }
  }
  return args;
}

function buildRefImageParts(refImages = [], refNote = '') {
  const parts = [];
  const loaded = [];
  for (const rawPath of refImages || []) {
    const abs = path.isAbsolute(rawPath) ? rawPath : path.resolve(WORKSPACE_ROOT, rawPath);
    if (fs.existsSync(abs)) {
      parts.push(imageFileToPart(abs));
      loaded.push(path.basename(abs));
    }
  }
  if (parts.length === 0) return [];
  parts.push({
    type: 'text',
    text: [
      `[Style & Visual Cohesion Reference Images (${loaded.length} attached)]`,
      refNote ? `Reference Note: ${refNote}` : 'The attached images show existing reference renders representing the target visual style.',
      'Carefully study the reference images for their **color palette, material finishes, value contrast, geometric detail density, and proportional language**, ensuring that your newly modeled single asset harmonizes seamlessly in style, materials, and aesthetic quality!',
    ].join('\n'),
  });
  return parts;
}

function checkJsSyntax(filePath) {
  try {
    execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err.stderr || err.message || '').toString() };
  }
}

/**
 * Strip old image_url parts from earlier user observation turns so the 220B model
 * ALWAYS sees only the freshest rendered views without visual confusion across turns.
 */
function pruneOldImages(messages) {
  for (const m of messages) {
    if (m.role === 'user' && Array.isArray(m.content) && m._isVisualObservation) {
      const textParts = m.content.filter((p) => p.type === 'text');
      m.content = textParts.map((p) => p.text).join('\n') + '\n[Earlier render images pruned; inspect latest render below]';
      delete m._isVisualObservation;
    }
  }
}

/**
 * Clean copy of messages without internal `_` flags for API submission.
 */
function sanitizeMessages(messages) {
  return messages.map(({ _isVisualObservation, ...rest }) => rest);
}

// =============================================================================
// STAGE 0: TRIAGE_AND_CONCEPT
// =============================================================================

const STAGE0_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_domains',
      description: 'List all 6 official 3D asset domains with their dominant geometry techniques and validation focus.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'select_domain',
      description: 'Select the primary (and optional secondary) 3D asset domain to load appropriate downstream skills.',
      parameters: {
        type: 'object',
        properties: {
          primaryDomain: { type: 'string', enum: DOMAIN_IDS },
          secondaryDomain: { type: 'string', enum: [...DOMAIN_IDS, 'none'] },
          reason: { type: 'string' },
        },
        required: ['primaryDomain', 'reason'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_concept',
      description: 'Save the structured 3-View Spatial & Anti-Lazy-Geometry Concept Card for Stage 0.',
      parameters: {
        type: 'object',
        properties: {
          objectName: { type: 'string' },
          summary: { type: 'string' },
          threeViewProjection: {
            type: 'object',
            properties: {
              topViewXZ: { type: 'string' },
              frontViewXY: { type: 'string' },
              sideViewZY: { type: 'string' },
            },
            required: ['topViewXZ', 'frontViewXY', 'sideViewZY'],
          },
          proportions: {
            type: 'object',
            properties: { W: { type: 'number' }, H: { type: 'number' }, D: { type: 'number' } },
            required: ['W', 'H', 'D'],
          },
          handednessLayout: { type: 'string' },
          keepClearZones: { type: 'array', items: { type: 'string' } },
          subAssemblies: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, title: { type: 'string' }, components: { type: 'string' } },
              required: ['id', 'title', 'components'],
            },
          },
          antiLazyCraftTargets: { type: 'array', items: { type: 'string' } },
          materialPalette: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'objectName', 'summary', 'threeViewProjection', 'proportions',
          'handednessLayout', 'keepClearZones', 'subAssemblies', 'antiLazyCraftTargets', 'materialPalette',
        ],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'advance_stage',
      description: 'Request state machine transition to MACRO_BLOCKOUT after verifying all Stage 0 Acceptance Criteria.',
      parameters: {
        type: 'object',
        properties: {
          targetStage: { type: 'string', enum: ['MACRO_BLOCKOUT'] },
          selfCheckPassed: { type: 'boolean' },
          selfCheckNotes: { type: 'string' },
        },
        required: ['targetStage', 'selfCheckPassed', 'selfCheckNotes'],
      },
    },
  },
];

function validateConcept(c) {
  const errs = [];
  if (!c || typeof c !== 'object') return ['Concept must be an object'];
  const p = c.proportions || {};
  const maxDim = Math.max(Number(p.W) || 0, Number(p.H) || 0, Number(p.D) || 0);
  const minDim = Math.min(Number(p.W) || 0, Number(p.H) || 0, Number(p.D) || 0);
  if (minDim <= 0.05 || maxDim < 0.8 || maxDim > 2.6) {
    errs.push(`proportions {W:${p.W}, H:${p.H}, D:${p.D}} must be positive and normalized so max dimension is ~1.3..2.0`);
  }
  const tv = c.threeViewProjection || {};
  if (!tv.topViewXZ || tv.topViewXZ.length < 15) errs.push('threeViewProjection.topViewXZ is too brief or missing');
  if (!tv.frontViewXY || tv.frontViewXY.length < 15) errs.push('threeViewProjection.frontViewXY is too brief or missing');
  if (!tv.sideViewZY || tv.sideViewZY.length < 15) errs.push('threeViewProjection.sideViewZY is too brief or missing');
  if (!Array.isArray(c.keepClearZones) || c.keepClearZones.length < 2) errs.push('keepClearZones needs >= 2 items');
  if (!Array.isArray(c.subAssemblies) || c.subAssemblies.length < 3 || c.subAssemblies.length > 6) errs.push('subAssemblies needs 3..6 items');
  if (!Array.isArray(c.antiLazyCraftTargets) || c.antiLazyCraftTargets.length < 5) errs.push('antiLazyCraftTargets needs >= 5 items');
  if (!Array.isArray(c.materialPalette) || c.materialPalette.length < 3) errs.push('materialPalette needs >= 3 items');
  return errs;
}

async function runStage0(runName, prompt, force = false, refOpts = {}) {
  const runDir = path.join(WORKSPACE_ROOT, 'runs', runName);
  fs.mkdirSync(runDir, { recursive: true });
  const statePath = path.join(runDir, 'stage0_state.json');
  setTokenStage('STAGE_0');

  if (!force && fs.existsSync(statePath)) {
    const existing = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (existing.stage === 'MACRO_BLOCKOUT' && existing.concept && existing.domainSelection) {
      console.log(`\n=== [STAGE 0] CACHED (${existing.domainSelection.primaryDomain} | ${existing.concept.objectName}) ===`);
      return existing;
    }
  }

  const skillText = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'stage0_triage_skill.md'), 'utf8');
  const state = {
    runName,
    prompt,
    stage: 'TRIAGE_AND_CONCEPT',
    domainSelection: null,
    concept: null,
    stage0SelfCheck: null,
    trace: [],
  };

  const s0RefParts = buildRefImageParts(refOpts.refImages, refOpts.refNote);
  const s0Text = `Execute Stage 0 (Domain Triage & Spatial Concept) for the following single-asset 3D modeling task:\n\nTarget Asset: **${prompt}**\n\nAutonomously call \`select_domain\` to classify the asset and \`save_concept\` to store the 3-view & anti-shortcut concept card, then call \`advance_stage\` to proceed to MACRO_BLOCKOUT.`;
  const s0UserContent = s0RefParts.length > 0 ? [...s0RefParts, { type: 'text', text: s0Text }] : s0Text;

  const messages = [
    { role: 'system', content: skillText },
    { role: 'user', content: s0UserContent },
  ];

  console.log(`\n=== [SUBAGENT3D STAGE 0] run=${runName} prompt="${prompt}" ===`);
  let forceEffortNoneNext = false;
  for (let turn = 1; turn <= 8; turn++) {
    const effort = forceEffortNoneNext ? 'none' : 'high';
    forceEffortNoneNext = false;
    const res = await callAgentTurn({
      messages: sanitizeMessages(messages),
      tools: STAGE0_TOOLS,
      toolChoice: 'auto',
      reasoningEffort: effort,
      temperature: effort === 'none' ? 0.2 : 0.3,
      maxTokens: 8192,
    });
    console.log(`[S0 Turn ${turn}] effort=${effort} elapsed=${res.elapsedSec}s finish=${res.finishReason} toolCalls=${res.toolCalls.length} rTok=${res.usage?.completion_tokens_details?.reasoning_tokens ?? 0}`);
    state.trace.push({
      turn,
      effort,
      elapsedSec: res.elapsedSec,
      finishReason: res.finishReason,
      usage: res.usage,
      toolCalls: res.toolCalls.map((tc) => tc.function?.name),
    });

    const aMsg = { role: 'assistant', content: res.content || null };
    if (res.toolCalls.length > 0) aMsg.tool_calls = res.toolCalls;
    messages.push(aMsg);

    if (res.toolCalls.length === 0) {
      if (res.finishReason === 'length') {
        console.log('  [AUTO-RECOVER] Stage 0 hit length limit during reasoning -> retrying next turn with reasoningEffort=none');
        forceEffortNoneNext = true;
      }
      messages.push({ role: 'user', content: 'Please directly call the next tool (`select_domain` / `save_concept` / `advance_stage`) with concise, accurate arguments.' });
      continue;
    }

    let advanced = false;
    for (const tc of res.toolCalls) {
      const fnName = tc.function?.name;
      let fnArgs = {};
      try { fnArgs = JSON.parse(tc.function?.arguments || '{}'); } catch (e) {
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: `Invalid JSON: ${e.message}` }) });
        continue;
      }
      console.log(`  -> Tool: ${fnName}`);
      let toolResult;
      if (fnName === 'list_domains') {
        toolResult = { ok: true, domains: Object.values(DOMAIN_TAXONOMY) };
      } else if (fnName === 'select_domain') {
        if (!DOMAIN_IDS.includes(fnArgs.primaryDomain)) {
          toolResult = { ok: false, error: `Unknown primaryDomain: ${fnArgs.primaryDomain}` };
        } else {
          state.domainSelection = {
            primaryDomain: fnArgs.primaryDomain,
            secondaryDomain: fnArgs.secondaryDomain && fnArgs.secondaryDomain !== 'none' ? fnArgs.secondaryDomain : null,
            reason: fnArgs.reason,
          };
          toolResult = { ok: true, selected: state.domainSelection };
        }
      } else if (fnName === 'save_concept') {
        const errs = validateConcept(fnArgs);
        if (errs.length > 0) toolResult = { ok: false, validationErrors: errs };
        else {
          state.concept = fnArgs;
          fs.writeFileSync(path.join(runDir, 'concept.json'), JSON.stringify(fnArgs, null, 2), 'utf8');
          toolResult = { ok: true, saved: 'concept.json' };
        }
      } else if (fnName === 'advance_stage') {
        const blockedBy = [];
        if (!state.domainSelection) blockedBy.push('Must call select_domain first');
        if (!state.concept) blockedBy.push('Must call save_concept first');
        if (!fnArgs.selfCheckPassed) blockedBy.push('selfCheckPassed must be true');
        if (blockedBy.length > 0) toolResult = { ok: false, blockedBy };
        else {
          state.stage0SelfCheck = { passed: true, notes: fnArgs.selfCheckNotes };
          state.stage = 'MACRO_BLOCKOUT';
          advanced = true;
          toolResult = { ok: true, newStage: 'MACRO_BLOCKOUT' };
        }
      } else {
        toolResult = { ok: false, error: `Unknown tool: ${fnName}` };
      }
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(toolResult) });
    }
    if (advanced) break;
  }

  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
  return state;
}

// =============================================================================
// STAGE 1: MACRO_BLOCKOUT (Unified Blockout + Live Headless Vision Self-Check)
// =============================================================================

const STAGE1_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'request_code_write',
      description: 'Invoke the dedicated fast code-writing mode to generate or revise `blockout.js` (no JSON escaping risk). Automatically verifies JS syntax and updates the 3D scene wrapper.',
      parameters: {
        type: 'object',
        properties: {
          moduleId: { type: 'string', enum: ['blockout'] },
          plan: { type: 'string', description: 'Concise 5-10 bullet implementation or fix plan (under 250 words; do NOT write JS code inside plan).' },
        },
        required: ['moduleId', 'plan'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_module',
      description: 'Read the current source code of `blockout.js` (with line numbers) to inspect coordinates, geometry builders, runtime error lines, or anchors.',
      parameters: {
        type: 'object',
        properties: {
          moduleId: { type: 'string', enum: ['blockout'] },
        },
        required: ['moduleId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'patch_module',
      description: 'Apply 1+ exact find-and-replace text edits to `blockout.js` in 0.01s (MUCH faster & more accurate than full rewrite!). Use this for surgical fixes: runtime ReferenceErrors, grounding offsets, coordinate/height/color tweaks, or small geometry adjustments.',
      parameters: {
        type: 'object',
        properties: {
          moduleId: { type: 'string', enum: ['blockout'] },
          edits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                target: { type: 'string', description: 'Exact existing substring in blockout.js (include 1-2 surrounding lines so it is unique).' },
                replacement: { type: 'string', description: 'Exact drop-in replacement text.' },
              },
              required: ['target', 'replacement'],
            },
          },
        },
        required: ['moduleId', 'edits'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'render_views',
      description: 'Render the current 3D model in real WebGL! Returns diagnostics.json AND feeds multi-angle shaded + matte clay renders (or a custom close-up angle) directly into your vision.',
      parameters: {
        type: 'object',
        properties: {
          preset: { type: 'string', enum: ['overview', 'custom'] },
          customCamera: {
            type: 'object',
            description: 'Required when preset="custom".',
            properties: {
              azimuth: { type: 'number', description: 'Horizontal angle in degrees (0=front +Z, 90=right +X, -90=left -X, 180=back -Z)' },
              elevation: { type: 'number', description: 'Vertical angle in degrees (0=eye level, 65=overhead)' },
              distance: { type: 'number', description: 'Distance multiplier (1.5=close-up, 2.5=medium)' },
              mode: { type: 'string', enum: ['shaded', 'clay', 'wire'] },
            },
          },
        },
        required: ['preset'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'advance_stage',
      description: 'Request state machine transition to DETAIL_PLAN after visually verifying Stage 1 Blockout against the Domain Blockout Acceptance Criteria.',
      parameters: {
        type: 'object',
        properties: {
          targetStage: { type: 'string', enum: ['DETAIL_PLAN'] },
          scores: {
            type: 'object',
            description: 'Scores (1-10) for each criterion in the Domain Stage 1 Blockout Criteria.',
            additionalProperties: { type: 'number' },
          },
          selfCheckPassed: { type: 'boolean' },
          selfCheckNotes: { type: 'string' },
        },
        required: ['targetStage', 'scores', 'selfCheckPassed', 'selfCheckNotes'],
      },
    },
  },
];

function writeBlockoutWrapper(stageDir, objectLabel) {
  const code = `import { createGenericCadKit } from '../../../lib/generic_cad_kit.mjs';
import { buildBlockout } from './blockout.js';

export function createModel(THREE) {
  const kit = createGenericCadKit(THREE);
  const root = new THREE.Group();
  root.name = ${JSON.stringify(objectLabel)};
  const partErrors = [];
  try {
    const res = buildBlockout(THREE, kit);
    const boGrp = res?.group || res;
    if (boGrp && boGrp.isObject3D) {
      boGrp.name = boGrp.name || 'BlockoutCore';
      boGrp.userData.moduleId = 'blockout';
      root.add(boGrp);
    }
    if (res?.anchors && typeof res.anchors === 'object') {
      root.userData.anchors = res.anchors;
    }
    if (typeof boGrp?.userData?.sampleHeight === 'function') {
      root.userData.sampleHeight = boGrp.userData.sampleHeight;
    }
    if (boGrp?.userData?.sceneEnv) {
      root.userData.sceneEnv = boGrp.userData.sceneEnv;
    }
  } catch (err) {
    const stackMatch = String(err?.stack || '').match(/blockout\.js:\d+:\d+/);
    const loc = stackMatch ? \` at \${stackMatch[0]}\` : '';
    const msg = \`blockout: \${err?.name || 'Error'}: \${err?.message || err}\${loc}\`;
    console.error('[PART_BUILD_ERR]', msg);
    partErrors.push(msg);
  }
  root.userData.partErrors = partErrors;
  return root;
}
`;
  fs.writeFileSync(path.join(stageDir, 'model.js'), code, 'utf8');
}

async function runStage1(runName, s0State, force = false, refOpts = {}, useCritic = false) {
  const runDir = path.join(WORKSPACE_ROOT, 'runs', runName);
  const stageDir = path.join(runDir, 'stage1_blockout');
  fs.mkdirSync(stageDir, { recursive: true });
  const relBaseDir = `runs/${runName}/stage1_blockout`;
  const statePath = path.join(runDir, 'stage1_state.json');

  if (!force && fs.existsSync(statePath)) {
    const existing = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (existing.stage === 'DETAIL_PLAN' && fs.existsSync(path.join(stageDir, 'blockout.js'))) {
      console.log(`\n=== [STAGE 1] CACHED (passed, revisions=${existing.codeRevisions}) ===`);
      return existing;
    }
  }

  if (force) {
    // Clean previous Stage 1 workspace files so re-run is 100% fresh!
    for (const f of fs.readdirSync(stageDir)) {
      fs.rmSync(path.join(stageDir, f), { recursive: true, force: true });
    }
  }

  setTokenStage('STAGE_2');
  const domainId = s0State.domainSelection.primaryDomain;
  const stage1Skill = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'stage1_blockout_skill.md'), 'utf8');
  setTokenStage('FEEDBACK');
  const cadKitDoc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'cad_kit_api.md'), 'utf8');
  const domainCriteriaPath = path.join(WORKSPACE_ROOT, 'skills', 'domains', domainId, 'stage1_blockout_criteria.md');
  const domainCriteria = fs.readFileSync(domainCriteriaPath, 'utf8');

  const systemPrompt = [
    stage1Skill,
    '',
    '---',
    '',
    domainCriteria,
    '',
    '---',
    '',
    cadKitDoc,
  ].join('\n');

  setTokenStage('STAGE_1');
  const state = {
    runName,
    domainId,
    stage: 'MACRO_BLOCKOUT',
    codeRevisions: 0,
    rendersCount: 0,
    renderedSinceLastWrite: false,
    lastCodeOk: false,
    lastDiagnostics: null,
    lastRenderImages: null,
    stage1Eval: null,
    criticRejects: 0,
    criticReviews: [],
    trace: [],
  };

  const s1RefParts = buildRefImageParts(refOpts.refImages, refOpts.refNote);
  const s1Text = [
    `You have entered **Stage 1 (MACRO_BLOCKOUT)**. This asset has been classified as **\`${domainId}\`**, and its domain-specific blockout acceptance criteria have been loaded.`,
    '',
    '### Stage 0 Concept Card (`concept.json`):',
    '```json',
    JSON.stringify(s0State.concept, null, 2),
    '```',
    '',
    '### Existing workspace code files: none (`blockout.js` has not been created yet — start directly with `request_code_write`).',
    '',
    'Proceed autonomously through Stage 1:',
    '1. First call `request_code_write({ moduleId: "blockout", plan: "..." })` to generate your unified macro blockout `blockout.js` (exporting `{ group, anchors }`);',
    '2. Immediately call `render_views({ preset: "overview" })` to inspect the multi-view shaded renders, clay wireframe views, and `diagnostics.json`;',
    '3. If you spot any misaligned silhouettes, floating parts, solid-capped openings, clipping, unstable grounding, or missing anchors, fix them and re-render to verify;',
    '4. Once every domain Stage 1 acceptance criterion is met, call `advance_stage` to proceed to `DETAIL_PLAN`!',
  ].join('\n');
  const s1UserContent = s1RefParts.length > 0 ? [...s1RefParts, { type: 'text', text: s1Text }] : s1Text;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: s1UserContent },
  ];

  console.log(`\n=== [SUBAGENT3D STAGE 1: MACRO_BLOCKOUT] run=${runName} domain=${domainId} ===`);

  const MAX_TURNS = 18;
  let forceDirectNextTurn = false;
  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    // Keep effort='high' consistently to preserve 98% KV prefix cache; only fall back to 'none' on [AUTO-RECOVER].
    const useEffort = forceDirectNextTurn ? 'none' : 'high';
    forceDirectNextTurn = false;
    const res = await callAgentTurn({
      messages: sanitizeMessages(messages),
      tools: STAGE1_TOOLS,
      toolChoice: 'auto',
      reasoningEffort: useEffort,
      temperature: 0.28,
      maxTokens: 8192,
    });

    console.log(`[S1 Turn ${turn}] effort=${useEffort} elapsed=${res.elapsedSec}s finish=${res.finishReason} toolCalls=${res.toolCalls.length} rTok=${res.usage?.completion_tokens_details?.reasoning_tokens ?? 0} cache=${res.usage?.prompt_tokens_details?.cached_tokens ?? 0}/${res.usage?.prompt_tokens ?? 0}`);
    state.trace.push({
      turn,
      effort: useEffort,
      elapsedSec: res.elapsedSec,
      finishReason: res.finishReason,
      usage: res.usage,
      reasoningPreview: (res.reasoning || '').slice(0, 500),
      toolCalls: res.toolCalls.map((tc) => tc.function?.name),
    });

    // If basalt hit 75% reasoning cutoff and truncated before emitting tool_calls, auto-recover next turn with effort='none'!
    if (res.toolCalls.length === 0 && res.finishReason === 'length') {
      console.log('  [AUTO-RECOVER] Hit length limit during reasoning -> retrying next turn with reasoningEffort=none');
      forceDirectNextTurn = true;
      continue;
    }

    const aMsg = { role: 'assistant', content: res.content || null };
    if (res.toolCalls.length > 0) aMsg.tool_calls = res.toolCalls;
    messages.push(aMsg);

    if (res.toolCalls.length === 0) {
      messages.push({ role: 'user', content: 'Please directly call a Stage 1 tool to continue (`request_code_write` / `render_views` / `read_module` / `advance_stage`).' });
      continue;
    }

    let advanced = false;
    let pendingVisualMsg = null;

    for (const tc of res.toolCalls) {
      const fnName = tc.function?.name;
      let fnArgs = {};
      try { fnArgs = JSON.parse(tc.function?.arguments || '{}'); } catch (e) {
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: `Invalid JSON: ${e.message}` }) });
        continue;
      }

      console.log(`  -> Tool: ${fnName}`);
      let toolResult;

      if (fnName === 'request_code_write') {
        if (state.codeRevisions > 0 && !state.renderedSinceLastWrite && state.lastCodeOk) {
          toolResult = { ok: false, error: 'Your previous code compiled cleanly. You MUST call render_views FIRST to visually inspect it before calling request_code_write again!' };
          messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(toolResult) });
          continue;
        }
        state.codeRevisions++;
        state.lastCodeOk = false;
        const rev = state.codeRevisions;
        const boPath = path.join(stageDir, 'blockout.js');
        const existingCode = fs.existsSync(boPath) ? fs.readFileSync(boPath, 'utf8') : null;

        const codeUserParts = [];
        // Attach latest renders if this is a visual-guided revision!
        if (state.lastRenderImages && existingCode) {
          for (const k of ['shaded_grid', 'clay_grid', 'detail_grid']) {
            if (state.lastRenderImages[k] && fs.existsSync(state.lastRenderImages[k])) {
              codeUserParts.push(imageFileToPart(state.lastRenderImages[k]));
            }
          }
        }

        const codePromptText = [
          `Write${existingCode ? ' and revise' : ''} the Stage 1 unified macro blockout \`blockout.js\` (\`export function buildBlockout(THREE, kit)\` returning \`{ group, anchors }\`).`,
          '',
          `### Your Build / Revision Plan:`,
          fnArgs.plan,
          '',
          '### Stage 0 Concept Card (`concept.json`):',
          '```json',
          JSON.stringify(s0State.concept, null, 2),
          '```',
          ...(existingCode ? [
            '',
            '### Current Version of `blockout.js` (apply your exact fixes on top of this and output the complete, closed module):',
            '```javascript',
            existingCode,
            '```',
          ] : []),
          '',
          'Use the universal `kit` CAD primitives strictly (all builders directly return a `Mesh/Group` — NEVER wrap them in `new THREE.Mesh(...)`), and export a complete JSON-serializable `anchors` object (plain numbers and `[x,y,z]` arrays, never `THREE.Vector3` instances). Output ONLY one complete, properly closed ```javascript ... ``` code block!',
        ].join('\n');

        codeUserParts.push({ type: 'text', text: codePromptText });

        const codeRes = await callCodeTurn({
          messages: [
            { role: 'system', content: `${cadKitDoc}\n\n---\n\n${domainCriteria}` },
            { role: 'user', content: codeUserParts.length > 1 ? codeUserParts : codePromptText },
          ],
          temperature: 0.25,
          maxTokens: 16384,
          reasoningEffort: 'none',
        });

        fs.writeFileSync(path.join(stageDir, `blockout_rev${rev}_raw.txt`), codeRes.content || '', 'utf8');
        const extracted = extractJsCode(codeRes.content);
        if (!extracted) {
          toolResult = { ok: false, error: 'Code turn did not produce a complete ```javascript``` block. Retry with a clearer concise plan.' };
        } else {
          fs.writeFileSync(boPath, extracted, 'utf8');
          fs.writeFileSync(path.join(stageDir, `blockout_rev${rev}.js`), extracted, 'utf8');
          const syn = checkJsSyntax(boPath);
          if (!syn.ok) {
            toolResult = { ok: false, revision: rev, lines: extracted.split('\n').length, syntaxOk: false, syntaxError: syn.error };
          } else {
            writeBlockoutWrapper(stageDir, `${s0State.concept.objectName || runName}_Blockout`);
            state.renderedSinceLastWrite = false;
            state.lastCodeOk = true;
            toolResult = {
              ok: true,
              revision: rev,
              elapsedSec: codeRes.elapsedSec,
              lines: extracted.split('\n').length,
              syntaxOk: true,
              nextHint: 'Now call render_views({ preset: "overview" }) to visually inspect your blockout!',
            };
          }
        }
        console.log(`     Code rev=${rev} ok=${toolResult.ok} lines=${toolResult.lines || 0} elapsed=${toolResult.elapsedSec || 0}s`);
      } else if (fnName === 'read_module') {
        const boPath = path.join(stageDir, 'blockout.js');
        if (!fs.existsSync(boPath)) toolResult = { ok: false, error: 'blockout.js does not exist yet' };
        else {
          const raw = fs.readFileSync(boPath, 'utf8');
          const numbered = raw.split('\n').map((l, idx) => `${idx + 1}: ${l}`).join('\n');
          toolResult = { ok: true, lines: raw.split('\n').length, codeWithLineNumbers: numbered };
        }
      } else if (fnName === 'patch_module') {
        const boPath = path.join(stageDir, 'blockout.js');
        if (!fs.existsSync(boPath)) {
          toolResult = { ok: false, error: 'blockout.js does not exist yet; call request_code_write first.' };
        } else if (!Array.isArray(fnArgs.edits) || fnArgs.edits.length === 0) {
          toolResult = { ok: false, error: 'edits must be a non-empty array of { target, replacement }' };
        } else {
          const orig = fs.readFileSync(boPath, 'utf8');
          let updated = orig;
          const failed = [];
          for (let ei = 0; ei < fnArgs.edits.length; ei++) {
            const ed = fnArgs.edits[ei];
            if (!ed || typeof ed.target !== 'string' || typeof ed.replacement !== 'string' || !ed.target) {
              failed.push(`edit[${ei}]: missing target/replacement`);
            } else if (!updated.includes(ed.target)) {
              failed.push(`edit[${ei}]: target not found in blockout.js`);
            } else {
              updated = updated.replace(ed.target, ed.replacement);
            }
          }
          if (failed.length > 0) {
            toolResult = { ok: false, failedEdits: failed, hint: 'Call read_module and copy exact target lines (without line-number prefixes!).' };
          } else {
            fs.writeFileSync(boPath, updated, 'utf8');
            const syn = checkJsSyntax(boPath);
            if (!syn.ok) {
              fs.writeFileSync(boPath, orig, 'utf8');
              toolResult = { ok: false, syntaxOk: false, syntaxError: syn.error, reverted: true };
            } else {
              state.codeRevisions++;
              fs.writeFileSync(path.join(stageDir, `blockout_rev${state.codeRevisions}.js`), updated, 'utf8');
              writeBlockoutWrapper(stageDir, `${s0State.concept.objectName || runName}_Blockout`);
              state.renderedSinceLastWrite = false;
              state.lastCodeOk = true;
              toolResult = {
                ok: true,
                revision: state.codeRevisions,
                editsApplied: fnArgs.edits.length,
                lines: updated.split('\n').length,
                syntaxOk: true,
                nextHint: 'Patched cleanly! Now call render_views({ preset: "overview" }) to verify.',
              };
            }
          }
        }
        console.log(`     Patch ok=${toolResult.ok} rev=${state.codeRevisions} lines=${toolResult.lines || 0}`);
      } else if (fnName === 'render_views') {
        const boPath = path.join(stageDir, 'blockout.js');
        if (!fs.existsSync(boPath)) {
          toolResult = { ok: false, error: 'Cannot render before blockout.js is written' };
        } else {
          state.rendersCount++;
          const customCam = fnArgs.preset === 'custom' && fnArgs.customCamera
            ? { ...fnArgs.customCamera, name: `custom_${state.rendersCount}` }
            : null;
          try {
            const renderOut = await renderModelViews({
              baseDir: relBaseDir,
              customCamera: customCam,
            });
            state.renderedSinceLastWrite = true;
            state.lastDiagnostics = renderOut.diagnostics;
            state.lastRenderImages = renderOut.images;

            // Archive revision renders for post-run audit
            const revSnapDir = path.join(stageDir, `renders_r${state.rendersCount}`);
            fs.mkdirSync(revSnapDir, { recursive: true });
            for (const [k, p] of Object.entries(renderOut.images)) {
              fs.copyFileSync(p, path.join(revSnapDir, `${k}.png`));
            }

            toolResult = {
              ok: true,
              renderIndex: state.rendersCount,
              elapsedSec: renderOut.elapsedSec,
              diagnostics: renderOut.diagnostics,
              capturedViews: Object.keys(renderOut.images),
            };

            // Attach freshly rendered images right after tool responses for direct visual inspection!
            const imgParts = [];
            if (customCam && renderOut.images[customCam.name]) {
              imgParts.push(imageFileToPart(renderOut.images[customCam.name]));
              imgParts.push({
                type: 'text',
                text: `[VISUAL OBSERVATION #${state.rendersCount}] Custom camera view (${JSON.stringify(customCam)}). Inspect carefully and decide whether to revise blockout.js or advance_stage.`,
              });
            } else {
              for (const k of ['shaded_grid', 'clay_grid', 'detail_grid']) {
                if (renderOut.images[k]) imgParts.push(imageFileToPart(renderOut.images[k]));
              }
              imgParts.push({
                type: 'text',
                text: `[VISUAL OBSERVATION #${state.rendersCount}] Attached: 1) shaded_grid (4 views), 2) clay_grid (matte clay + edges), 3) detail_grid (sides + close-ups). Inspect BOTH the images and diagnostics.json against the Domain Stage 1 Blockout Criteria. If anything is floating, mis-projected, solid-capped, or missing anchors, revise blockout.js; otherwise call advance_stage.`,
              });
            }
            pendingVisualMsg = { role: 'user', content: imgParts, _isVisualObservation: true };
            console.log(`     Render #${state.rendersCount} ok=true (${renderOut.elapsedSec}s) meshes=${renderOut.diagnostics.meshCount} tris=${renderOut.diagnostics.totalTriangles} floating=${renderOut.diagnostics.floatingCount} errors=${(renderOut.diagnostics.runtimeErrors || []).length}`);
          } catch (err) {
            toolResult = { ok: false, error: `Render failed: ${err.message}` };
            console.error('     Render error:', err.message);
          }
        }
      } else if (fnName === 'advance_stage') {
        const blockedBy = [];
        if (state.codeRevisions === 0) blockedBy.push('No blockout.js written yet');
        if (!state.renderedSinceLastWrite) blockedBy.push('Must call render_views AFTER your latest code write to visually inspect the latest model!');
        const d = state.lastDiagnostics;
        if (!d) {
          blockedBy.push('Missing diagnostics from render_views');
        } else {
          if ((d.runtimeErrors || []).length > 0) blockedBy.push(`Runtime errors present: ${d.runtimeErrors.join('; ')}`);
          if ((d.nanMeshes || []).length > 0) blockedBy.push(`NaN meshes present: ${d.nanMeshes.map((m) => m.name).join(', ')}`);
          if ((d.invertedWindingCount || 0) > 0) blockedBy.push(`Inside-out / inverted-winding solid meshes (${d.invertedWindingCount}) — call kit.ensureOutwardWinding(geo), use kit.sweptProfile/loftMesh, or avoid negative scale mirroring: ${JSON.stringify(d.invertedWindingMeshes?.slice(0, 6))}`);
          if ((d.floatingCount || 0) > 0) blockedBy.push(`Floating meshes detected (${d.floatingCount}): ${JSON.stringify(d.floatingMeshes?.slice(0, 5))}`);
          if (!d.anchorsSummary || Object.keys(d.anchorsSummary).length === 0) blockedBy.push('blockout.js must export a non-empty `anchors` object');
          if (Math.abs(Number(d.groundOffsetY || 0)) > 0.02) blockedBy.push(`Ground offset too large (groundOffsetY=${d.groundOffsetY}); base must rest cleanly on y=0`);
        }
        const scoreVals = Object.values(fnArgs.scores || {}).filter((v) => typeof v === 'number');
        if (scoreVals.length < 3) blockedBy.push('Provide numeric scores for all Domain Stage 1 criteria');
        if (scoreVals.some((v) => v < 7.0)) blockedBy.push(`One or more self-eval scores < 7.0 (${JSON.stringify(fnArgs.scores)}); fix flaws before advancing`);
        if (!fnArgs.selfCheckPassed) blockedBy.push('selfCheckPassed must be true to advance');

        if (blockedBy.length > 0) {
          toolResult = { ok: false, blockedBy };
          console.log('     Advance BLOCKED:', blockedBy.join(' | '));
        } else {
          // Optional External Vision Critic Gate (only when --use-critic is enabled for this job)
          let criticBlocked = false;
          if (useCritic && state.criticRejects < 2) {
            try {
              const criticImgs = ['hero_closeup', 'shaded_grid', 'detail_grid']
                .map((k) => state.lastRenderImages?.[k])
                .filter((p) => p && fs.existsSync(p));
              const criticRes = await callCriticReview({
                stage: 'STAGE_1',
                domainId,
                objectName: s0State.concept.objectName,
                prompt: s0State.prompt,
                criteriaText: domainCriteria,
                diagnostics: state.lastDiagnostics,
                imagePaths: criticImgs,
              });
              if (criticRes.enabled) {
                state.criticReviews.push(criticRes);
                const cIn = criticRes.usage?.prompt_tokens ?? 0;
                const cOut = criticRes.usage?.completion_tokens ?? 0;
                console.log(`     [EXTERNAL CRITIC STAGE_1] model=${criticRes.model} pass=${criticRes.pass} score=${criticRes.score}/10 (${criticRes.elapsedSec}s) tokens=${cIn + cOut} (in=${cIn} out=${cOut})`);
                if (criticRes.notes) console.log(`       Notes: ${criticRes.notes}`);
                if (!criticRes.pass && criticRes.defects.length > 0) {
                  state.criticRejects++;
                  criticBlocked = true;
                  toolResult = {
                    ok: false,
                    blockedBy: [
                      `EXTERNAL VISION CRITIC (${criticRes.model}) REJECTED Stage 1 (score ${criticRes.score}/10). Fix ALL visual defects below in blockout.js, re-render, and advance again:`,
                      ...criticRes.defects,
                    ],
                  };
                  console.log('       Defects:', criticRes.defects.join(' | '));
                }
              }
            } catch (err) {
              console.log(`     [EXTERNAL CRITIC WARN] ${err.message} (proceeding with local audit)`);
            }
          }
          if (!criticBlocked) {
            state.stage1Eval = {
              scores: fnArgs.scores,
              passed: true,
              notes: fnArgs.selfCheckNotes,
              externalCritic: state.criticReviews[state.criticReviews.length - 1] || null,
            };
            state.stage = 'DETAIL_PLAN';
            advanced = true;
            toolResult = { ok: true, newStage: 'DETAIL_PLAN' };
            console.log('     Stage 1 PASSED! Scores:', JSON.stringify(fnArgs.scores));
          }
        }
      } else {
        toolResult = { ok: false, error: `Unknown tool: ${fnName}` };
      }

      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(toolResult) });
    }

    if (pendingVisualMsg) {
      // Preserve KV prefix cache across turns (400K ctx easily holds a stage's renders!)
      messages.push(pendingVisualMsg);
    }

    if (advanced) break;
  }

  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
  fs.writeFileSync(path.join(runDir, 'stage1_transcript.json'), JSON.stringify(
    messages.map((m) => Array.isArray(m.content) ? { ...m, content: m.content.map((p) => p.type === 'image_url' ? { type: 'image_url', url: '[base64_omitted]' } : p) } : m),
    null,
    2
  ), 'utf8');

  console.log('\n=== [STAGE 1 COLLECTED ARTIFACT SUMMARY] ===');
  console.log(JSON.stringify({
    stageAfter: state.stage,
    codeRevisions: state.codeRevisions,
    rendersCount: state.rendersCount,
    diagnostics: state.lastDiagnostics ? {
      meshCount: state.lastDiagnostics.meshCount,
      totalTriangles: state.lastDiagnostics.totalTriangles,
      primitiveRatio: state.lastDiagnostics.primitiveRatio,
      groundOffsetY: state.lastDiagnostics.groundOffsetY,
      floatingCount: state.lastDiagnostics.floatingCount,
      nanCount: (state.lastDiagnostics.nanMeshes || []).length,
      runtimeErrors: state.lastDiagnostics.runtimeErrors,
      anchorKeys: Object.keys(state.lastDiagnostics.anchorsSummary || {}),
    } : null,
    stage1Eval: state.stage1Eval,
    previewUrl: `http://127.0.0.1:${loadConfig().port}/viewer.html?baseDir=${relBaseDir}`,
  }, null, 2));
  return state;
}

// =============================================================================
// STAGE 2: DETAIL_PLAN
// =============================================================================

const STAGE2_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'save_detail_plan',
      description: 'Save a non-overlapping 3-to-5 module Stage 3 Detail Plan bound strictly to Stage 1 anchors.',
      parameters: {
        type: 'object',
        properties: {
          modules: {
            type: 'array',
            description: '3 to 5 mutually exclusive detail modules (id: lowercase snake_case).',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Short lowercase snake_case ID (e.g. optics_and_barrel, top_controls, chassis_fasteners, rear_details).' },
                title: { type: 'string' },
                targetAnchors: { type: 'array', items: { type: 'string' }, description: 'Exact top-level or dot-path keys from Stage 1 anchors.' },
                geometryCraft: { type: 'string', description: 'Concrete 3D micro-geometry, internal mechanics, levers, ribs, and fasteners to build.' },
                textureAndMaterialCraft: { type: 'string', description: 'Concrete procedural CanvasTexture dials, scales, engravings, or micro-relief maps to build.' },
                keepClearCompliance: { type: 'string', description: 'How this module keeps all nearby keepClearZones unobstructed.' },
              },
              required: ['id', 'title', 'targetAnchors', 'geometryCraft', 'textureAndMaterialCraft', 'keepClearCompliance'],
            },
          },
          globalTextureCountTarget: { type: 'number', description: 'Target number of distinct procedural textured materials (>= 3).' },
          expectedHeroUpgrades: { type: 'array', items: { type: 'string' } },
        },
        required: ['modules', 'globalTextureCountTarget', 'expectedHeroUpgrades'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'advance_stage',
      description: 'Advance from DETAIL_PLAN to DETAIL_BUILD once detail_plan.json is saved and verified.',
      parameters: {
        type: 'object',
        properties: {
          targetStage: { type: 'string', enum: ['DETAIL_BUILD'] },
          selfCheckPassed: { type: 'boolean' },
          selfCheckNotes: { type: 'string' },
        },
        required: ['targetStage', 'selfCheckPassed', 'selfCheckNotes'],
      },
    },
  },
];

function loadDomainStage3Criteria(domainId) {
  const p = path.join(WORKSPACE_ROOT, 'skills', 'domains', domainId, 'stage3_detail_criteria.md');
  if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  return `# Domain Stage 3 Detail Criteria: \`${domainId}\`\nAdd crisp procedural textures/markings, layered internal/surface micro-craft, and all-around finish polish with 0 floating, 0 NaN, 0 runtime errors, and all 4 scores >= 7.5.`;
}

function validateDetailPlan(plan) {
  const errs = [];
  if (!plan || !Array.isArray(plan.modules)) return ['modules must be an array'];
  if (plan.modules.length < 3 || plan.modules.length > 5) errs.push(`modules must have 3..5 items (got ${plan.modules.length})`);
  const seen = new Set();
  for (const m of plan.modules) {
    if (typeof m.id === 'string') {
      m.id = m.id.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      if (!/^[a-z]/.test(m.id)) m.id = `mod_${m.id}`;
      m.id = m.id.slice(0, 28);
    }
    if (!m.id || !/^[a-z][a-z0-9_]{1,28}$/.test(m.id)) errs.push(`Invalid module id "${m.id}"`);
    if (seen.has(m.id)) errs.push(`Duplicate module id "${m.id}"`);
    seen.add(m.id);
    if (!Array.isArray(m.targetAnchors) || m.targetAnchors.length === 0) errs.push(`Module "${m.id}" needs targetAnchors`);
    if (!m.geometryCraft || m.geometryCraft.length < 10) errs.push(`Module "${m.id}" geometryCraft too brief`);
    if (!m.textureAndMaterialCraft || m.textureAndMaterialCraft.length < 8) errs.push(`Module "${m.id}" textureAndMaterialCraft too brief`);
  }
  return errs;
}

async function runStage2(runName, s0State, s1State, force = false, refOpts = {}) {
  const runDir = path.join(WORKSPACE_ROOT, 'runs', runName);
  const statePath = path.join(runDir, 'stage2_state.json');
  const planPath = path.join(runDir, 'detail_plan.json');

  if (!force && fs.existsSync(statePath) && fs.existsSync(planPath)) {
    const existing = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (existing.stage === 'DETAIL_BUILD' && existing.detailPlan) {
      console.log(`\n=== [STAGE 2] CACHED (${existing.detailPlan.modules.length} detail modules) ===`);
      return existing;
    }
  }

  setTokenStage('STAGE_2');
  const domainId = s0State.domainSelection.primaryDomain;
  const stage2Skill = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'stage2_detail_plan_skill.md'), 'utf8');
  const domainStage3Criteria = loadDomainStage3Criteria(domainId);

  const systemPrompt = [stage2Skill, '', '---', '', domainStage3Criteria].join('\n');

  const userParts = [...buildRefImageParts(refOpts.refImages, refOpts.refNote)];
  const s1RenderDir = path.join(runDir, 'stage1_blockout', 'renders');
  for (const imgName of ['hero_closeup.png', 'detail_grid.png']) {
    const imgPath = path.join(s1RenderDir, imgName);
    if (fs.existsSync(imgPath)) userParts.push(imageFileToPart(imgPath));
  }
  userParts.push({
    type: 'text',
    text: [
      `Create a Stage 2 detail decomposition plan (3–5 non-overlapping detail modules) for **${s0State.concept.objectName}** (domain \`${domainId}\`), which has passed Stage 1 blockout verification.`,
      '',
      '### Stage 0 Concept Card (`concept.json`):',
      '```json',
      JSON.stringify(s0State.concept, null, 2),
      '```',
      '',
      '### Stage 1 Diagnostics & Exported Anchors (`anchorsSummary`):',
      '```json',
      JSON.stringify({
        meshCount: s1State.lastDiagnostics?.meshCount,
        totalTriangles: s1State.lastDiagnostics?.totalTriangles,
        texturedMaterials: s1State.lastDiagnostics?.texturedMaterials,
        anchorsSummary: s1State.lastDiagnostics?.anchorsSummary,
      }, null, 2),
      '```',
      '',
      'The final Stage 1 renders (Hero close-up + detail grid) are attached above. Combine visual inspection with the Stage 3 domain craftsmanship criteria, call `save_detail_plan` to save your modular plan, and then call `advance_stage` to proceed to `DETAIL_BUILD`.',
    ].join('\n'),
  });

  const state = {
    runName,
    domainId,
    stage: 'DETAIL_PLAN',
    detailPlan: null,
    stage2SelfCheck: null,
    trace: [],
  };

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userParts },
  ];

  console.log(`\n=== [SUBAGENT3D STAGE 2: DETAIL_PLAN] run=${runName} domain=${domainId} ===`);
  let forceDirectNext = false;
  for (let turn = 1; turn <= 6; turn++) {
    const useEffort = forceDirectNext ? 'none' : 'high';
    const wasRecovered = forceDirectNext;
    forceDirectNext = false;
    const res = await callAgentTurn({
      messages: sanitizeMessages(messages),
      tools: STAGE2_TOOLS,
      toolChoice: 'required',
      reasoningEffort: useEffort,
      temperature: wasRecovered ? 0.2 : 0.25,
      maxTokens: 8192,
    });
    console.log(`[S2 Turn ${turn}] effort=${useEffort} elapsed=${res.elapsedSec}s finish=${res.finishReason} toolCalls=${res.toolCalls.length} rTok=${res.usage?.completion_tokens_details?.reasoning_tokens ?? 0} cache=${res.usage?.prompt_tokens_details?.cached_tokens ?? 0}/${res.usage?.prompt_tokens ?? 0}`);
    state.trace.push({
      turn,
      effort: useEffort,
      elapsedSec: res.elapsedSec,
      finishReason: res.finishReason,
      usage: res.usage,
      toolCalls: res.toolCalls.map((tc) => tc.function?.name),
    });

    if (res.toolCalls.length === 0 && res.finishReason === 'length') {
      console.log('  [AUTO-RECOVER] Stage 2 hit length limit -> retrying with effort=none');
      forceDirectNext = true;
      messages.push({ role: 'user', content: 'Do not write long prose. Directly call `save_detail_plan` (3–4 concise modules, 2–3 sentences per description) or `advance_stage`!' });
      continue;
    }

    const aMsg = { role: 'assistant', content: res.content || null };
    if (res.toolCalls.length > 0) aMsg.tool_calls = res.toolCalls;
    messages.push(aMsg);

    if (res.toolCalls.length === 0) {
      messages.push({ role: 'user', content: 'Please directly call `save_detail_plan` or `advance_stage`.' });
      continue;
    }

    let advanced = false;
    for (const tc of res.toolCalls) {
      const fnName = tc.function?.name;
      let fnArgs = {};
      try { fnArgs = JSON.parse(tc.function?.arguments || '{}'); } catch (e) {
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: `Invalid JSON: ${e.message}` }) });
        continue;
      }
      console.log(`  -> Tool: ${fnName}`);
      let toolResult;
      if (fnName === 'save_detail_plan') {
        const errs = validateDetailPlan(fnArgs);
        if (errs.length > 0) toolResult = { ok: false, validationErrors: errs };
        else {
          state.detailPlan = fnArgs;
          fs.writeFileSync(planPath, JSON.stringify(fnArgs, null, 2), 'utf8');
          toolResult = { ok: true, saved: 'detail_plan.json', moduleIds: fnArgs.modules.map((m) => m.id) };
        }
      } else if (fnName === 'advance_stage') {
        if (!state.detailPlan) toolResult = { ok: false, blockedBy: ['Must call save_detail_plan first'] };
        else if (!fnArgs.selfCheckPassed) toolResult = { ok: false, blockedBy: ['selfCheckPassed must be true'] };
        else {
          state.stage2SelfCheck = { passed: true, notes: fnArgs.selfCheckNotes };
          state.stage = 'DETAIL_BUILD';
          advanced = true;
          toolResult = { ok: true, newStage: 'DETAIL_BUILD' };
        }
      } else {
        toolResult = { ok: false, error: `Unknown tool: ${fnName}` };
      }
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(toolResult) });
    }
    if (advanced) break;
  }

  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
  console.log('\n=== [STAGE 2 COLLECTED ARTIFACT SUMMARY] ===');
  console.log(JSON.stringify({
    stageAfter: state.stage,
    modules: state.detailPlan?.modules?.map((m) => ({ id: m.id, title: m.title, targetAnchors: m.targetAnchors })) || [],
  }, null, 2));
  return state;
}

// =============================================================================
// STAGE 3: DETAIL_BUILD (Modular High-Craft Detailing + Visual Polish)
// =============================================================================

function makeStage3Tools(moduleIds) {
  return [
    {
      type: 'function',
      function: {
        name: 'write_detail_module',
        description: 'Generate (or full-rewrite) a Stage 3 detail module `detail_<moduleId>.js` exporting `export function buildDetail(THREE, kit, anchors, baseGroup) -> THREE.Group`. Delegates JS writing to the dedicated fast coding channel.',
        parameters: {
          type: 'object',
          properties: {
            moduleId: { type: 'string', enum: moduleIds },
            plan: { type: 'string', description: 'Concise (<250 words) engineering spec: exact anchor bindings, 3D micro-geometry, CanvasTexture artwork specs, and keepClear compliance.' },
          },
          required: ['moduleId', 'plan'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'read_detail_module',
        description: 'Read `blockout` (Stage 1 base, read-only) or any Stage 3 detail module with line numbers.',
        parameters: {
          type: 'object',
          properties: {
            moduleId: { type: 'string', enum: ['blockout', ...moduleIds] },
          },
          required: ['moduleId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'patch_detail_module',
        description: 'Apply 1+ exact find-and-replace surgical edits to `detail_<moduleId>.js` in 0.01s (MUCH faster than full rewrite!). Use for fixing runtime errors, floating meshes, Z-fighting offsets, scale legibility, or micro-alignment.',
        parameters: {
          type: 'object',
          properties: {
            moduleId: { type: 'string', enum: moduleIds },
            edits: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  target: { type: 'string', description: 'Exact existing substring (without line-number prefixes).' },
                  replacement: { type: 'string', description: 'Exact replacement substring.' },
                },
                required: ['target', 'replacement'],
              },
            },
          },
          required: ['moduleId', 'edits'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'render_views',
        description: 'Render the FULL assembled 3D asset (Stage 1 blockout + all built Stage 3 detail modules) in WebGL! Returns diagnostics.json AND feeds multi-angle shaded + close-up renders directly into your vision.',
        parameters: {
          type: 'object',
          properties: {
            preset: { type: 'string', enum: ['overview', 'custom'] },
            customCamera: {
              type: 'object',
              description: 'Required when preset="custom". Example rear close-up: { azimuth: 180, elevation: 15, distance: 1.5, mode: "shaded" }.',
              properties: {
                azimuth: { type: 'number' },
                elevation: { type: 'number' },
                distance: { type: 'number' },
                mode: { type: 'string', enum: ['shaded', 'clay', 'wire'] },
              },
            },
          },
          required: ['preset'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'advance_stage',
        description: 'Request final Stage 3 graduation (FINAL_PASS) after building ALL planned detail modules, visually verifying overview + close-up views, and confirming all Domain Stage 3 criteria >= 7.5.',
        parameters: {
          type: 'object',
          properties: {
            targetStage: { type: 'string', enum: ['FINAL_PASS'] },
            scores: {
              type: 'object',
              description: 'Scores (1-10) for each Domain Stage 3 criterion.',
              additionalProperties: { type: 'number' },
            },
            selfCheckPassed: { type: 'boolean' },
            selfCheckNotes: { type: 'string' },
          },
          required: ['targetStage', 'scores', 'selfCheckPassed', 'selfCheckNotes'],
        },
      },
    },
  ];
}

function writeStage3Wrapper(stageDir, objectLabel, builtModuleIds) {
  const imports = builtModuleIds.map((id) => `import { buildDetail as build_${id} } from './detail_${id}.js';`).join('\n');
  const calls = builtModuleIds.map((id) => `
  try {
    const dRes = build_${id}(THREE, kit, anchors, baseGroup);
    const dGrp = dRes?.group || dRes;
    if (dGrp && dGrp.isObject3D) {
      dGrp.name = dGrp.name || 'Detail_${id}';
      dGrp.userData.moduleId = ${JSON.stringify(id)};
      dGrp.traverse((ch) => { if (!ch.userData.moduleId) ch.userData.moduleId = ${JSON.stringify(id)}; });
      root.add(dGrp);
    }
  } catch (err) {
    const stackMatch = String(err?.stack || '').match(/detail_${id}\\.js:\\d+:\\d+/);
    const loc = stackMatch ? \` at \${stackMatch[0]}\` : '';
    const msg = \`${id}: \${err?.name || 'Error'}: \${err?.message || err}\${loc}\`;
    console.error('[DETAIL_BUILD_ERR]', msg);
    partErrors.push(msg);
  }`).join('\n');

  const code = `import { createGenericCadKit } from '../../../lib/generic_cad_kit.mjs';
import { buildBlockout } from '../stage1_blockout/blockout.js';
${imports}

export function createModel(THREE) {
  const kit = createGenericCadKit(THREE);
  const root = new THREE.Group();
  root.name = ${JSON.stringify(objectLabel)};
  const partErrors = [];
  let baseGroup = null;
  let anchors = {};
  try {
    const res = buildBlockout(THREE, kit);
    baseGroup = res?.group || res;
    if (baseGroup && baseGroup.isObject3D) {
      baseGroup.name = baseGroup.name || 'BlockoutCore';
      baseGroup.userData.moduleId = 'blockout';
      baseGroup.traverse((ch) => { if (!ch.userData.moduleId) ch.userData.moduleId = 'blockout'; });
      root.add(baseGroup);
    }
    if (res?.anchors && typeof res.anchors === 'object') {
      anchors = res.anchors;
      root.userData.anchors = anchors;
    }
    if (typeof baseGroup?.userData?.sampleHeight === 'function') {
      root.userData.sampleHeight = baseGroup.userData.sampleHeight;
    }
    if (baseGroup?.userData?.sceneEnv) {
      root.userData.sceneEnv = baseGroup.userData.sceneEnv;
    }
  } catch (err) {
    const stackMatch = String(err?.stack || '').match(/blockout\\.js:\\d+:\\d+/);
    const loc = stackMatch ? \` at \${stackMatch[0]}\` : '';
    const msg = \`blockout: \${err?.name || 'Error'}: \${err?.message || err}\${loc}\`;
    console.error('[PART_BUILD_ERR]', msg);
    partErrors.push(msg);
  }
${calls}
  root.userData.partErrors = partErrors;
  return root;
}
`;
  fs.writeFileSync(path.join(stageDir, 'model.js'), code, 'utf8');
}

async function runStage3(runName, s0State, s1State, s2State, force = false, refOpts = {}, useCritic = false) {
  const runDir = path.join(WORKSPACE_ROOT, 'runs', runName);
  const stageDir = path.join(runDir, 'stage3_detail');
  fs.mkdirSync(stageDir, { recursive: true });
  const relBaseDir = `runs/${runName}/stage3_detail`;
  const statePath = path.join(runDir, 'stage3_state.json');

  if (!force && fs.existsSync(statePath)) {
    const existing = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    if (existing.stage === 'FINAL_PASS' && fs.existsSync(path.join(stageDir, 'model.js'))) {
      console.log(`\n=== [STAGE 3] CACHED (FINAL_PASS, revisions=${existing.codeRevisions}) ===`);
      return existing;
    }
  }

  if (force) {
    for (const f of fs.readdirSync(stageDir)) {
      fs.rmSync(path.join(stageDir, f), { recursive: true, force: true });
    }
  }

  setTokenStage('STAGE_2');
  const domainId = s0State.domainSelection.primaryDomain;
  const moduleSpecs = s2State.detailPlan.modules;
  const moduleIds = moduleSpecs.map((m) => m.id);
  const blockoutPath = path.join(runDir, 'stage1_blockout', 'blockout.js');
  const blockoutCode = fs.readFileSync(blockoutPath, 'utf8');

  const stage3Skill = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'stage3_detail_build_skill.md'), 'utf8');
  const domainCriteria = loadDomainStage3Criteria(domainId);
  setTokenStage('FEEDBACK');
  const cadKitDoc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'cad_kit_api.md'), 'utf8');

  const systemPrompt = [stage3Skill, '', '---', '', domainCriteria, '', '---', '', cadKitDoc].join('\n');
  const tools = makeStage3Tools(moduleIds);

  setTokenStage('STAGE_3');
  const state = {
    runName,
    domainId,
    stage: 'DETAIL_BUILD',
    plannedModules: moduleIds,
    builtModules: {},
    codeRevisions: 0,
    rendersCount: 0,
    customRendersCount: 0,
    renderedSinceLastWrite: false,
    lastDiagnostics: null,
    lastRenderImages: null,
    stage3Eval: null,
    criticRejects: 0,
    criticReviews: [],
    trace: [],
  };

  const initParts = [...buildRefImageParts(refOpts.refImages, refOpts.refNote)];
  const s1RenderDir = path.join(runDir, 'stage1_blockout', 'renders');
  for (const imgName of ['hero_closeup.png', 'detail_grid.png']) {
    const p = path.join(s1RenderDir, imgName);
    if (fs.existsSync(p)) initParts.push(imageFileToPart(p));
  }
  initParts.push({
    type: 'text',
    text: [
      `Entering **Stage 3 (` + '`DETAIL_BUILD`' + `)**: build all planned high-detail modules for **${s0State.concept.objectName}** (domain \`${domainId}\`) and visually polish them to completion!`,
      '',
      '### Stage 2 Detail Plan (`detail_plan.json`):',
      '```json',
      JSON.stringify(s2State.detailPlan, null, 2),
      '```',
      '',
      '### Stage 1 Baseline Metrics & Anchors:',
      '```json',
      JSON.stringify({
        stage1MeshCount: s1State.lastDiagnostics?.meshCount,
        stage1Triangles: s1State.lastDiagnostics?.totalTriangles,
        stage1TexturedMaterials: s1State.lastDiagnostics?.texturedMaterials,
        anchorsSummary: s1State.lastDiagnostics?.anchorsSummary,
      }, null, 2),
      '```',
      '',
      `Planned detail modules to build (${moduleIds.length}): \`${moduleIds.join('`, `')}\` (no \`detail_*.js\` files exist yet).`,
      'Proceed efficiently in order:',
      '1. Call `write_detail_module` for each planned module (the coding channel automatically receives the full Stage 1 `blockout.js` source and anchors for 100% coordinate precision);',
      '2. After writing all modules, call `render_views({ preset: "overview" })` to inspect the 8-view assembly and close-ups, plus at least 1 `custom` rear/detail close-up;',
      '3. If you spot any runtime errors, floating meshes, Z-fighting, blurry dials, or missing craft details, use `read_detail_module` + `patch_detail_module` (0.01s surgical patching) and re-render to verify;',
      '4. Once every domain Stage 3 criterion passes, call `advance_stage({ targetStage: "FINAL_PASS", ... })`!',
    ].join('\n'),
  });

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: initParts },
  ];

  console.log(`\n=== [SUBAGENT3D STAGE 3: DETAIL_BUILD] run=${runName} domain=${domainId} modules=[${moduleIds.join(', ')}] ===`);

  const MAX_TURNS = 30;
  let forceDirectNextTurn = false;
  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    const useEffort = forceDirectNextTurn ? 'none' : 'high';
    forceDirectNextTurn = false;

    const res = await callAgentTurn({
      messages: sanitizeMessages(messages),
      tools,
      toolChoice: 'auto',
      reasoningEffort: useEffort,
      temperature: 0.25,
      maxTokens: 8192,
    });

    console.log(`[S3 Turn ${turn}] effort=${useEffort} elapsed=${res.elapsedSec}s finish=${res.finishReason} toolCalls=${res.toolCalls.length} rTok=${res.usage?.completion_tokens_details?.reasoning_tokens ?? 0} cache=${res.usage?.prompt_tokens_details?.cached_tokens ?? 0}/${res.usage?.prompt_tokens ?? 0}`);
    state.trace.push({
      turn,
      effort: useEffort,
      elapsedSec: res.elapsedSec,
      finishReason: res.finishReason,
      usage: res.usage,
      toolCalls: res.toolCalls.map((tc) => tc.function?.name),
    });

    if (res.toolCalls.length === 0 && res.finishReason === 'length') {
      console.log('  [AUTO-RECOVER] Stage 3 hit length limit -> retrying next turn with effort=none');
      forceDirectNextTurn = true;
      continue;
    }

    const aMsg = { role: 'assistant', content: res.content || null };
    if (res.toolCalls.length > 0) aMsg.tool_calls = res.toolCalls;
    messages.push(aMsg);

    if (res.toolCalls.length === 0) {
      messages.push({ role: 'user', content: 'Please directly call a Stage 3 tool (`write_detail_module` / `patch_detail_module` / `render_views` / `advance_stage`).' });
      continue;
    }

    let advanced = false;
    let pendingVisualMsg = null;

    for (const tc of res.toolCalls) {
      const fnName = tc.function?.name;
      let fnArgs = {};
      try { fnArgs = JSON.parse(tc.function?.arguments || '{}'); } catch (e) {
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: `Invalid JSON: ${e.message}` }) });
        continue;
      }
      console.log(`  -> Tool: ${fnName}${fnArgs.moduleId ? ` (${fnArgs.moduleId})` : ''}`);
      let toolResult;

      if (fnName === 'write_detail_module') {
        const mid = fnArgs.moduleId;
        if (!moduleIds.includes(mid)) {
          toolResult = { ok: false, error: `Unknown moduleId: ${mid}. Valid: ${moduleIds.join(', ')}` };
        } else if (state.builtModules[mid]?.ok && !state.renderedSinceLastWrite) {
          const remaining = moduleIds.filter((id) => !state.builtModules[id]?.ok);
          toolResult = {
            ok: false,
            error: `Module "${mid}" already compiled cleanly! ${remaining.length > 0 ? `Write remaining module(s): ${remaining.join(', ')}` : 'Call render_views first (or use patch_detail_module for surgical edits).'}`,
          };
        } else {
          state.codeRevisions++;
          const modPath = path.join(stageDir, `detail_${mid}.js`);
          const existingCode = fs.existsSync(modPath) ? fs.readFileSync(modPath, 'utf8') : null;
          const modSpec = moduleSpecs.find((m) => m.id === mid);

          const codeParts = [];
          if (state.lastRenderImages && existingCode) {
            for (const k of ['hero_closeup', 'shaded_grid', 'detail_grid']) {
              if (state.lastRenderImages[k] && fs.existsSync(state.lastRenderImages[k])) {
                codeParts.push(imageFileToPart(state.lastRenderImages[k]));
              }
            }
          }
          const codePrompt = [
            `Write Stage 3 detail module \`detail_${mid}.js\` (exporting \`export function buildDetail(THREE, kit, anchors, baseGroup)\` returning a \`THREE.Group\`).`,
            '',
            `### Module Specification (${modSpec.title}):`,
            '```json',
            JSON.stringify(modSpec, null, 2),
            '```',
            '',
            `### Your Detailed Implementation Plan:`,
            fnArgs.plan,
            '',
            '### Stage 1 Base Source (`blockout.js`, read-only reference — read exact `anchors` paths, coordinates, and mesh names; do NOT rebuild existing macro forms!):',
            '```javascript',
            blockoutCode,
            '```',
            ...(existingCode ? [
              '',
              `### Current Version of \`detail_${mid}.js\` (apply exact revisions and output the complete closed module):`,
              '```javascript',
              existingCode,
              '```',
            ] : []),
            '',
            'Requirements:',
            '1. Derive all coordinates strictly from `anchors`, seated flush or slightly embedded into Stage 1 surfaces (offset flat dials/plaques outward by `+0.002` to prevent Z-fighting);',
            '2. Every `kit.*` builder returns a `Mesh/Group` directly — NEVER wrap it in `new THREE.Mesh(...)`;',
            '3. Use high-contrast 512x512 `kit.makeCanvasTex` + `kit.dialFace` / `kit.polarRingFace` / `kit.cylindricalLabelBand` for crisp markings and engravings;',
            '4. Never obstruct any `keepClearZones`; output ONLY one complete, properly closed ```javascript ... ``` code block!',
          ].join('\n');
          codeParts.push({ type: 'text', text: codePrompt });

          const codeRes = await callCodeTurn({
            messages: [
              { role: 'system', content: `${cadKitDoc}\n\n---\n\n${domainCriteria}` },
              { role: 'user', content: codeParts.length > 1 ? codeParts : codePrompt },
            ],
            temperature: 0.25,
            maxTokens: 12288,
            reasoningEffort: 'none',
          });

          const extracted = extractJsCode(codeRes.content);
          if (!extracted) {
            toolResult = { ok: false, error: 'Code turn did not produce a complete ```javascript``` block.' };
          } else {
            fs.writeFileSync(modPath, extracted, 'utf8');
            const syn = checkJsSyntax(modPath);
            if (!syn.ok) {
              toolResult = { ok: false, moduleId: mid, lines: extracted.split('\n').length, syntaxOk: false, syntaxError: syn.error };
            } else {
              state.builtModules[mid] = { ok: true, lines: extracted.split('\n').length, revision: state.codeRevisions };
              const readyIds = moduleIds.filter((id) => state.builtModules[id]?.ok);
              writeStage3Wrapper(stageDir, `${s0State.concept.objectName || runName}_Detail`, readyIds);
              state.renderedSinceLastWrite = false;
              const remaining = moduleIds.filter((id) => !state.builtModules[id]?.ok);
              toolResult = {
                ok: true,
                moduleId: mid,
                lines: extracted.split('\n').length,
                elapsedSec: codeRes.elapsedSec,
                syntaxOk: true,
                remainingModules: remaining,
                nextHint: remaining.length > 0
                  ? `Next write remaining detail module(s): ${remaining.join(', ')}`
                  : 'All planned detail modules are built! Now call render_views({ preset: "overview" }) to visually inspect the full detailed asset!',
              };
            }
          }
          console.log(`     Detail[${mid}] ok=${toolResult.ok} lines=${toolResult.lines || 0} elapsed=${toolResult.elapsedSec || 0}s`);
        }
      } else if (fnName === 'read_detail_module') {
        const mid = fnArgs.moduleId;
        const p = mid === 'blockout' ? blockoutPath : path.join(stageDir, `detail_${mid}.js`);
        if (!fs.existsSync(p)) toolResult = { ok: false, error: `${mid} does not exist yet` };
        else {
          const raw = fs.readFileSync(p, 'utf8');
          const numbered = raw.split('\n').map((l, idx) => `${idx + 1}: ${l}`).join('\n');
          toolResult = { ok: true, moduleId: mid, lines: raw.split('\n').length, codeWithLineNumbers: numbered };
        }
      } else if (fnName === 'patch_detail_module') {
        const mid = fnArgs.moduleId;
        const modPath = path.join(stageDir, `detail_${mid}.js`);
        if (!moduleIds.includes(mid) || !fs.existsSync(modPath)) {
          toolResult = { ok: false, error: `detail_${mid}.js does not exist yet` };
        } else if (!Array.isArray(fnArgs.edits) || fnArgs.edits.length === 0) {
          toolResult = { ok: false, error: 'edits must be a non-empty array of { target, replacement }' };
        } else {
          const orig = fs.readFileSync(modPath, 'utf8');
          let updated = orig;
          const failed = [];
          for (let ei = 0; ei < fnArgs.edits.length; ei++) {
            const ed = fnArgs.edits[ei];
            if (!ed || typeof ed.target !== 'string' || typeof ed.replacement !== 'string' || !ed.target) {
              failed.push(`edit[${ei}]: missing target/replacement`);
            } else if (!updated.includes(ed.target)) {
              failed.push(`edit[${ei}]: target not found in detail_${mid}.js`);
            } else {
              updated = updated.replace(ed.target, ed.replacement);
            }
          }
          if (failed.length > 0) {
            toolResult = { ok: false, failedEdits: failed, hint: 'Call read_detail_module and copy exact target lines without line-number prefixes.' };
          } else {
            fs.writeFileSync(modPath, updated, 'utf8');
            const syn = checkJsSyntax(modPath);
            if (!syn.ok) {
              fs.writeFileSync(modPath, orig, 'utf8');
              toolResult = { ok: false, syntaxOk: false, syntaxError: syn.error, reverted: true };
            } else {
              state.codeRevisions++;
              state.builtModules[mid] = { ok: true, lines: updated.split('\n').length, revision: state.codeRevisions };
              const readyIds = moduleIds.filter((id) => state.builtModules[id]?.ok);
              writeStage3Wrapper(stageDir, `${s0State.concept.objectName || runName}_Detail`, readyIds);
              state.renderedSinceLastWrite = false;
              toolResult = { ok: true, moduleId: mid, editsApplied: fnArgs.edits.length, lines: updated.split('\n').length, syntaxOk: true };
            }
          }
        }
        console.log(`     Patch[${mid}] ok=${toolResult.ok} lines=${toolResult.lines || 0}`);
      } else if (fnName === 'render_views') {
        const readyIds = moduleIds.filter((id) => state.builtModules[id]?.ok);
        if (readyIds.length === 0) {
          toolResult = { ok: false, error: 'Write at least one detail module before calling render_views.' };
        } else {
          state.rendersCount++;
          const isCustom = fnArgs.preset === 'custom' && fnArgs.customCamera;
          if (isCustom) state.customRendersCount++;
          const customCam = isCustom ? { ...fnArgs.customCamera, name: `custom_${state.rendersCount}` } : null;
          try {
            const renderOut = await renderModelViews({ baseDir: relBaseDir, customCamera: customCam });
            state.renderedSinceLastWrite = true;
            state.lastDiagnostics = renderOut.diagnostics;
            state.lastRenderImages = renderOut.images;
            const d = renderOut.diagnostics || {};
            toolResult = {
              ok: renderOut.ok,
              renderElapsedSec: renderOut.elapsedSec,
              builtModules: readyIds,
              diagnostics: {
                meshCount: d.meshCount,
                totalTriangles: d.totalTriangles,
                primitiveRatio: d.primitiveRatio,
                texturedMaterials: d.texturedMaterials,
                boundingBox: d.boundingBox,
                groundOffsetY: d.groundOffsetY,
                nanMeshes: d.nanMeshes,
                invertedWindingCount: d.invertedWindingCount || 0,
                invertedWindingMeshes: (d.invertedWindingMeshes || []).slice(0, 8),
                floatingCount: d.floatingCount,
                floatingMeshes: (d.floatingMeshes || []).slice(0, 10),
                runtimeErrors: d.runtimeErrors,
              },
            };
            console.log(`     Render #${state.rendersCount} ok=${renderOut.ok} (${renderOut.elapsedSec}s) meshes=${d.meshCount} tris=${d.totalTriangles} tex=${d.texturedMaterials} floating=${d.floatingCount} errors=${(d.runtimeErrors || []).length}`);

            const vParts = [];
            if (isCustom && renderOut.images.custom && fs.existsSync(renderOut.images.custom)) {
              vParts.push(imageFileToPart(renderOut.images.custom));
              vParts.push({
                type: 'text',
                text: `Here is your requested Stage 3 custom close-up render #${state.rendersCount} (azimuth=${customCam.azimuth}, elev=${customCam.elevation}, dist=${customCam.distance}). Carefully inspect markings, labels, rear/side details, seams, and surface finishes!`,
              });
            } else {
              for (const key of ['hero_closeup', 'shaded_grid', 'detail_grid']) {
                if (renderOut.images[key] && fs.existsSync(renderOut.images[key])) {
                  vParts.push(imageFileToPart(renderOut.images[key]));
                }
              }
              vParts.push({
                type: 'text',
                text: `Here is Stage 3 full-assembly render #${state.rendersCount} (Image 1 = Hero close-up, Image 2 = 4-view shaded grid, Image 3 = side/front/top detail grid). Metrics: meshes=${d.meshCount} (Stage1=${s1State.lastDiagnostics?.meshCount}), tris=${d.totalTriangles}, texturedMaterials=${d.texturedMaterials}, floating=${d.floatingCount}, errors=${(d.runtimeErrors || []).length}. Inspect critically: if you notice blank/blurry dials, Z-fighting, floating parts, runtime errors, or an under-detailed rear side, use \`patch_detail_module\` for surgical fixes. Taking at least 1 rear \`custom\` close-up (azimuth=180) is recommended!`,
              });
            }
            pendingVisualMsg = { role: 'user', content: vParts, _isVisualObservation: true };
          } catch (err) {
            toolResult = { ok: false, error: `Render failed: ${err.message}` };
          }
        }
      } else if (fnName === 'advance_stage') {
        const blockedBy = [];
        const missingMods = moduleIds.filter((id) => !state.builtModules[id]?.ok);
        if (missingMods.length > 0) blockedBy.push(`Missing planned detail modules: ${missingMods.join(', ')}`);
        if (!state.renderedSinceLastWrite) blockedBy.push('Must call render_views AFTER your latest write/patch!');
        const d = state.lastDiagnostics;
        if (!d) blockedBy.push('Missing diagnostics from render_views');
        else {
          if ((d.runtimeErrors || []).length > 0) blockedBy.push(`Runtime errors: ${d.runtimeErrors.join('; ')}`);
          if ((d.nanMeshes || []).length > 0) blockedBy.push(`NaN meshes: ${d.nanMeshes.map((m) => m.name).join(', ')}`);
          if ((d.invertedWindingCount || 0) > 0) blockedBy.push(`Inside-out / inverted-winding solid meshes (${d.invertedWindingCount}) — call kit.ensureOutwardWinding(geo) or use kit.sweptProfile/loftMesh: ${JSON.stringify(d.invertedWindingMeshes?.slice(0, 6))}`);
          if ((d.floatingCount || 0) > 0) blockedBy.push(`Floating meshes (${d.floatingCount}): ${JSON.stringify(d.floatingMeshes?.slice(0, 5))}`);
          if (Math.abs(Number(d.groundOffsetY || 0)) > 0.02) blockedBy.push(`Ground offset too large (${d.groundOffsetY})`);
          if ((d.texturedMaterials || 0) < 2) blockedBy.push(`Too few procedural texturedMaterials (${d.texturedMaterials || 0} < 2); add crisp CanvasTexture dials/markings/surfaces!`);
          const s1Mesh = s1State.lastDiagnostics?.meshCount || 0;
          const s1Tris = s1State.lastDiagnostics?.totalTriangles || 0;
          if ((d.meshCount || 0) <= s1Mesh && (d.totalTriangles || 0) <= s1Tris * 1.05) {
            blockedBy.push(`No meaningful 3D geometry growth over Stage 1 (meshes ${d.meshCount} vs ${s1Mesh}, tris ${d.totalTriangles} vs ${s1Tris})`);
          }
        }
        const scoreVals = Object.values(fnArgs.scores || {}).filter((v) => typeof v === 'number');
        if (scoreVals.length < 3) blockedBy.push('Provide numeric scores for all Domain Stage 3 criteria');
        if (scoreVals.some((v) => v < 7.5)) blockedBy.push(`One or more Stage 3 scores < 7.5 (${JSON.stringify(fnArgs.scores)}); polish before graduating`);
        if (!fnArgs.selfCheckPassed) blockedBy.push('selfCheckPassed must be true');

        if (blockedBy.length > 0) {
          toolResult = { ok: false, blockedBy };
          console.log('     Advance BLOCKED:', blockedBy.join(' | '));
        } else {
          // Optional External Vision Critic Gate (only when --use-critic is enabled for this job)
          let criticBlocked = false;
          if (useCritic && state.criticRejects < 2) {
            try {
              const criticImgs = ['hero_closeup', 'shaded_grid', 'detail_grid']
                .map((k) => state.lastRenderImages?.[k])
                .filter((p) => p && fs.existsSync(p));
              const criticRes = await callCriticReview({
                stage: 'STAGE_3',
                domainId,
                objectName: s0State.concept.objectName,
                prompt: s0State.prompt,
                criteriaText: domainCriteria,
                diagnostics: state.lastDiagnostics,
                imagePaths: criticImgs,
              });
              if (criticRes.enabled) {
                state.criticReviews.push(criticRes);
                const cIn = criticRes.usage?.prompt_tokens ?? 0;
                const cOut = criticRes.usage?.completion_tokens ?? 0;
                console.log(`     [EXTERNAL CRITIC STAGE_3] model=${criticRes.model} pass=${criticRes.pass} score=${criticRes.score}/10 (${criticRes.elapsedSec}s) tokens=${cIn + cOut} (in=${cIn} out=${cOut})`);
                if (criticRes.notes) console.log(`       Notes: ${criticRes.notes}`);
                if (!criticRes.pass && criticRes.defects.length > 0) {
                  state.criticRejects++;
                  criticBlocked = true;
                  toolResult = {
                    ok: false,
                    blockedBy: [
                      `EXTERNAL VISION CRITIC (${criticRes.model}) REJECTED Stage 3 (score ${criticRes.score}/10). Patch the affected detail module(s), re-render, and advance again:`,
                      ...criticRes.defects,
                    ],
                  };
                  console.log('       Defects:', criticRes.defects.join(' | '));
                }
              }
            } catch (err) {
              console.log(`     [EXTERNAL CRITIC WARN] ${err.message} (proceeding with local audit)`);
            }
          }
          if (!criticBlocked) {
            state.stage3Eval = {
              scores: fnArgs.scores,
              passed: true,
              notes: fnArgs.selfCheckNotes,
              externalCritic: state.criticReviews[state.criticReviews.length - 1] || null,
            };
            state.stage = 'FINAL_PASS';
            advanced = true;
            toolResult = { ok: true, newStage: 'FINAL_PASS' };
            console.log('     Stage 3 FINAL_PASS! Scores:', JSON.stringify(fnArgs.scores));
          }
        }
      } else {
        toolResult = { ok: false, error: `Unknown tool: ${fnName}` };
      }

      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(toolResult) });
    }

    if (pendingVisualMsg) messages.push(pendingVisualMsg);
    if (advanced) break;
  }

  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
  fs.writeFileSync(path.join(runDir, 'stage3_transcript.json'), JSON.stringify(
    messages.map((m) => Array.isArray(m.content) ? { ...m, content: m.content.map((p) => p.type === 'image_url' ? { type: 'image_url', url: '[base64_omitted]' } : p) } : m),
    null,
    2
  ), 'utf8');

  console.log('\n=== [STAGE 3 COLLECTED ARTIFACT SUMMARY] ===');
  console.log(JSON.stringify({
    stageAfter: state.stage,
    codeRevisions: state.codeRevisions,
    rendersCount: state.rendersCount,
    builtModules: Object.keys(state.builtModules),
    diagnostics: state.lastDiagnostics ? {
      meshCount: state.lastDiagnostics.meshCount,
      totalTriangles: state.lastDiagnostics.totalTriangles,
      primitiveRatio: state.lastDiagnostics.primitiveRatio,
      texturedMaterials: state.lastDiagnostics.texturedMaterials,
      groundOffsetY: state.lastDiagnostics.groundOffsetY,
      floatingCount: state.lastDiagnostics.floatingCount,
      nanCount: (state.lastDiagnostics.nanMeshes || []).length,
      runtimeErrors: state.lastDiagnostics.runtimeErrors,
    } : null,
    stage3Eval: state.stage3Eval,
    previewUrl: `http://127.0.0.1:${loadConfig().port}/viewer.html?baseDir=${relBaseDir}`,
  }, null, 2));
  return state;
}

// =============================================================================
// STAGE 4 / INTERACTIVE VISUAL FEEDBACK REVISION (--feedback "...")
// =============================================================================

async function runFeedbackRevision(runName, feedbackText, annotatedImagePath = null, useCritic = false) {
  const runDir = path.join(WORKSPACE_ROOT, 'runs', runName);
  const stage3Dir = path.join(runDir, 'stage3_detail');
  const stage1Dir = path.join(runDir, 'stage1_blockout');
  const stage1Blockout = path.join(stage1Dir, 'blockout.js');

  if (!fs.existsSync(stage1Blockout)) {
    throw new Error(`Cannot run --feedback on "${runName}": missing stage1_blockout/blockout.js`);
  }

  const hasStage3 = fs.existsSync(path.join(stage3Dir, 'model.js'));
  const activeStageDir = hasStage3 ? stage3Dir : stage1Dir;
  const relBaseDir = hasStage3 ? `runs/${runName}/stage3_detail` : `runs/${runName}/stage1_blockout`;

  const detailFiles = hasStage3 && fs.existsSync(stage3Dir)
    ? fs.readdirSync(stage3Dir).filter((f) => /^detail_[a-z0-9_]+\.js$/.test(f)).sort()
    : [];
  const detailIds = detailFiles.map((f) => f.replace(/^detail_/, '').replace(/\.js$/, ''));
  const allModuleIds = ['blockout', ...detailIds];
  const resolveModPath = (mid) => (mid === 'blockout' ? stage1Blockout : path.join(stage3Dir, `detail_${mid}.js`));

  setTokenStage('FEEDBACK');
  const cadKitDoc = fs.readFileSync(path.join(WORKSPACE_ROOT, 'skills', 'cad_kit_api.md'), 'utf8');
  const systemPrompt = [
    '# Interactive Visual Revision Mode (Universal)',
    'You are revising an existing 3D asset based directly on the user\'s casual visual feedback.',
    '',
    '## Rules',
    '1. First inspect the attached current renders carefully against every single item in the user\'s request.',
    '2. Call `read_module` on the relevant module(s) (`blockout` or `detail_*`) to find the exact root cause of each issue. Never guess blindly!',
    '3. Use `patch_module` (0.01s exact find-and-replace) to fix ALL requested issues cleanly without breaking anything else.',
    '4. Call `render_views({ preset: "overview" })` (and optional `custom` close-up) AFTER your edits, visually confirm EVERY user item is truly resolved in the new screenshots with 0 runtime errors, 0 NaN, and 0 floating meshes, then call `finish_revision`.',
    '',
    '---',
    '',
    cadKitDoc,
  ].join('\n');

  const tools = [
    {
      type: 'function',
      function: {
        name: 'read_module',
        description: `Read any module source file with line numbers (${allModuleIds.join(', ')}).`,
        parameters: {
          type: 'object',
          properties: { moduleId: { type: 'string', enum: allModuleIds } },
          required: ['moduleId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'patch_module',
        description: `Apply 1+ exact find-and-replace edits to any module (${allModuleIds.join(', ')}) in 0.01s with syntax validation.`,
        parameters: {
          type: 'object',
          properties: {
            moduleId: { type: 'string', enum: allModuleIds },
            edits: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  target: { type: 'string', description: 'Exact existing substring (without line-number prefixes).' },
                  replacement: { type: 'string', description: 'Exact replacement text (use empty string "" to delete).' },
                },
                required: ['target', 'replacement'],
              },
            },
          },
          required: ['moduleId', 'edits'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'render_views',
        description: 'Re-render the full 3D model in WebGL to visually verify your fixes.',
        parameters: {
          type: 'object',
          properties: {
            preset: { type: 'string', enum: ['overview', 'custom'] },
            customCamera: {
              type: 'object',
              properties: {
                azimuth: { type: 'number' },
                elevation: { type: 'number' },
                distance: { type: 'number' },
                mode: { type: 'string', enum: ['shaded', 'clay', 'wire'] },
              },
            },
          },
          required: ['preset'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'finish_revision',
        description: 'Complete the revision ONLY after calling render_views post-edit and visually confirming every user issue is fixed.',
        parameters: {
          type: 'object',
          properties: {
            resolvedItems: { type: 'array', items: { type: 'string' } },
            verificationNotes: { type: 'string' },
          },
          required: ['resolvedItems', 'verificationNotes'],
        },
      },
    },
  ];

  const initParts = [];
  if (annotatedImagePath && fs.existsSync(annotatedImagePath)) {
    initParts.push(imageFileToPart(annotatedImagePath));
  }
  const rDir = path.join(activeStageDir, 'renders');
  for (const imgName of ['hero_closeup.png', 'shaded_grid.png', 'detail_grid.png']) {
    const p = path.join(rDir, imgName);
    if (fs.existsSync(p)) initParts.push(imageFileToPart(p));
  }
  initParts.push({
    type: 'text',
    text: [
      annotatedImagePath && fs.existsSync(annotatedImagePath)
        ? `**Image 1 is the user's hand-annotated redline/arrow/circle screenshot** (followed by the current standard multi-view renders). Prioritize studying the user's annotations carefully to pinpoint every issue!`
        : `The user provided the following revision feedback based on the current renders attached above:`,
      '',
      `> ${feedbackText}`,
      '',
      `Editable modules for this asset: \`${allModuleIds.join('`, `')}\` (\`blockout\` is the Stage 1 base; the rest are Stage 3 detail modules).`,
      'Locate each issue from the renders first, call `read_module` to inspect the exact source code, apply surgical fixes via `patch_module`, then call `render_views` to visually confirm EVERY item is resolved before calling `finish_revision`!',
    ].join('\n'),
  });

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: initParts },
  ];

  const state = {
    runName,
    feedbackText,
    editsApplied: 0,
    rendersCount: 0,
    renderedSinceLastEdit: false,
    lastDiagnostics: null,
    lastRenderImages: null,
    criticRejects: 0,
    criticReviews: [],
    finished: false,
    result: null,
    trace: [],
  };

  console.log(`\n=== [SUBAGENT3D INTERACTIVE FEEDBACK REVISION] run=${runName} ===`);
  console.log(`Feedback: ${feedbackText}`);

  let forceDirectNext = false;
  for (let turn = 1; turn <= 14; turn++) {
    const useEffort = forceDirectNext ? 'none' : 'high';
    forceDirectNext = false;
    const res = await callAgentTurn({
      messages: sanitizeMessages(messages),
      tools,
      toolChoice: 'auto',
      reasoningEffort: useEffort,
      temperature: 0.2,
      maxTokens: 8192,
    });
    console.log(`[FB Turn ${turn}] effort=${useEffort} elapsed=${res.elapsedSec}s finish=${res.finishReason} toolCalls=${res.toolCalls.length} rTok=${res.usage?.completion_tokens_details?.reasoning_tokens ?? 0} cache=${res.usage?.prompt_tokens_details?.cached_tokens ?? 0}/${res.usage?.prompt_tokens ?? 0}`);
    state.trace.push({
      turn,
      effort: useEffort,
      elapsedSec: res.elapsedSec,
      finishReason: res.finishReason,
      toolCalls: res.toolCalls.map((tc) => tc.function?.name),
    });

    if (res.toolCalls.length === 0 && res.finishReason === 'length') {
      console.log('  [AUTO-RECOVER] Feedback turn hit length limit -> retrying with effort=none');
      forceDirectNext = true;
      continue;
    }

    const aMsg = { role: 'assistant', content: res.content || null };
    if (res.toolCalls.length > 0) aMsg.tool_calls = res.toolCalls;
    messages.push(aMsg);

    if (res.toolCalls.length === 0) {
      messages.push({ role: 'user', content: 'Please directly call a tool (`read_module` / `patch_module` / `render_views` / `finish_revision`) to proceed.' });
      continue;
    }

    let done = false;
    let pendingVisualMsg = null;

    for (const tc of res.toolCalls) {
      const fnName = tc.function?.name;
      let fnArgs = {};
      try { fnArgs = JSON.parse(tc.function?.arguments || '{}'); } catch (e) {
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: false, error: `Invalid JSON: ${e.message}` }) });
        continue;
      }
      console.log(`  -> Tool: ${fnName}${fnArgs.moduleId ? ` (${fnArgs.moduleId})` : ''}`);
      let toolResult;

      if (fnName === 'read_module') {
        const p = resolveModPath(fnArgs.moduleId);
        if (!allModuleIds.includes(fnArgs.moduleId) || !fs.existsSync(p)) {
          toolResult = { ok: false, error: `Unknown module: ${fnArgs.moduleId}` };
        } else {
          const raw = fs.readFileSync(p, 'utf8');
          const numbered = raw.split('\n').map((l, idx) => `${idx + 1}: ${l}`).join('\n');
          toolResult = { ok: true, moduleId: fnArgs.moduleId, lines: raw.split('\n').length, codeWithLineNumbers: numbered };
        }
      } else if (fnName === 'patch_module') {
        const mid = fnArgs.moduleId;
        const p = resolveModPath(mid);
        if (!allModuleIds.includes(mid) || !fs.existsSync(p)) {
          toolResult = { ok: false, error: `Unknown module: ${mid}` };
        } else if (!Array.isArray(fnArgs.edits) || fnArgs.edits.length === 0) {
          toolResult = { ok: false, error: 'edits must be a non-empty array' };
        } else {
          const orig = fs.readFileSync(p, 'utf8');
          let updated = orig;
          const failed = [];
          for (let ei = 0; ei < fnArgs.edits.length; ei++) {
            const ed = fnArgs.edits[ei];
            if (!ed || typeof ed.target !== 'string' || typeof ed.replacement !== 'string' || !ed.target) {
              failed.push(`edit[${ei}]: missing target/replacement`);
            } else if (!updated.includes(ed.target)) {
              failed.push(`edit[${ei}]: target not found in ${mid}`);
            } else {
              updated = updated.replace(ed.target, ed.replacement);
            }
          }
          if (failed.length > 0) {
            toolResult = { ok: false, failedEdits: failed, hint: 'Copy exact target substring without line-number prefixes.' };
          } else {
            fs.writeFileSync(p, updated, 'utf8');
            const syn = checkJsSyntax(p);
            if (!syn.ok) {
              fs.writeFileSync(p, orig, 'utf8');
              toolResult = { ok: false, syntaxOk: false, syntaxError: syn.error, reverted: true };
            } else {
              state.editsApplied += fnArgs.edits.length;
              state.renderedSinceLastEdit = false;
              toolResult = { ok: true, moduleId: mid, editsApplied: fnArgs.edits.length, lines: updated.split('\n').length, syntaxOk: true };
            }
          }
        }
        console.log(`     Patch[${mid}] ok=${toolResult.ok} lines=${toolResult.lines || 0}`);
      } else if (fnName === 'render_views') {
        state.rendersCount++;
        const isCustom = fnArgs.preset === 'custom' && fnArgs.customCamera;
        const customCam = isCustom ? { ...fnArgs.customCamera, name: `fb_custom_${state.rendersCount}` } : null;
        try {
          const renderOut = await renderModelViews({ baseDir: relBaseDir, customCamera: customCam });
          state.renderedSinceLastEdit = true;
          state.lastDiagnostics = renderOut.diagnostics;
          state.lastRenderImages = { ...(state.lastRenderImages || {}), ...(renderOut.images || {}) };
          const d = renderOut.diagnostics || {};
          toolResult = {
            ok: renderOut.ok,
            renderElapsedSec: renderOut.elapsedSec,
            diagnostics: {
              meshCount: d.meshCount,
              totalTriangles: d.totalTriangles,
              texturedMaterials: d.texturedMaterials,
              groundOffsetY: d.groundOffsetY,
              nanCount: (d.nanMeshes || []).length,
              invertedWindingCount: d.invertedWindingCount || 0,
              invertedWindingMeshes: (d.invertedWindingMeshes || []).slice(0, 8),
              floatingCount: d.floatingCount,
              floatingMeshes: (d.floatingMeshes || []).slice(0, 8),
              runtimeErrors: d.runtimeErrors,
            },
          };
          console.log(`     Render #${state.rendersCount} ok=${renderOut.ok} (${renderOut.elapsedSec}s) meshes=${d.meshCount} tris=${d.totalTriangles} floating=${d.floatingCount} errors=${(d.runtimeErrors || []).length}`);

          const vParts = [];
          if (isCustom && renderOut.images.custom && fs.existsSync(renderOut.images.custom)) {
            vParts.push(imageFileToPart(renderOut.images.custom));
            vParts.push({ type: 'text', text: 'Here is the post-revision custom close-up render. Verify item-by-item against the user feedback to confirm every issue is completely resolved!' });
          } else {
            for (const key of ['hero_closeup', 'shaded_grid', 'detail_grid']) {
              if (renderOut.images[key] && fs.existsSync(renderOut.images[key])) {
                vParts.push(imageFileToPart(renderOut.images[key]));
              }
            }
            vParts.push({
              type: 'text',
              text: `Here is post-revision full-assembly render #${state.rendersCount} (floating=${d.floatingCount}, errors=${(d.runtimeErrors || []).length}). Verify every user-requested item visually: if anything remains unresolved, keep using \`patch_module\`; once every item is cleanly resolved, call \`finish_revision\`!`,
            });
          }
          pendingVisualMsg = { role: 'user', content: vParts, _isVisualObservation: true };
        } catch (err) {
          toolResult = { ok: false, error: `Render failed: ${err.message}` };
        }
      } else if (fnName === 'finish_revision') {
        const blockedBy = [];
        if (state.editsApplied === 0) blockedBy.push('No patches applied yet');
        if (!state.renderedSinceLastEdit) blockedBy.push('Must call render_views AFTER your latest patch!');
        const d = state.lastDiagnostics;
        if (!d) blockedBy.push('Missing diagnostics');
        else {
          if ((d.runtimeErrors || []).length > 0) blockedBy.push(`Runtime errors: ${d.runtimeErrors.join('; ')}`);
          if ((d.nanMeshes || []).length > 0) blockedBy.push('NaN meshes present');
          if ((d.invertedWindingCount || 0) > 0) blockedBy.push(`Inside-out / inverted-winding solid meshes (${d.invertedWindingCount}): ${JSON.stringify(d.invertedWindingMeshes?.slice(0, 5))}`);
          if ((d.floatingCount || 0) > 0) blockedBy.push(`Floating meshes (${d.floatingCount})`);
        }
        if (blockedBy.length > 0) {
          toolResult = { ok: false, blockedBy };
          console.log('     Finish BLOCKED:', blockedBy.join(' | '));
        } else {
          let criticBlocked = false;
          if (useCritic && state.criticRejects < 2) {
            try {
              const s0Path = path.join(runDir, 'stage0_state.json');
              const s0Meta = fs.existsSync(s0Path) ? JSON.parse(fs.readFileSync(s0Path, 'utf8')) : null;
              const origPrompt = s0Meta?.prompt || '';
              const domainId = s0Meta?.domainSelection?.primaryDomain || 'general';
              const objectName = s0Meta?.concept?.objectName || runName;
              const hasAnnot = Boolean(annotatedImagePath && fs.existsSync(annotatedImagePath));
              const postImgs = ['hero_closeup', 'shaded_grid', 'detail_grid']
                .map((k) => state.lastRenderImages?.[k] || path.join(activeStageDir, 'renders', `${k}.png`))
                .filter((p) => p && fs.existsSync(p));
              const criticImgs = hasAnnot ? [annotatedImagePath, ...postImgs] : postImgs;
              const criticRes = await callCriticReview({
                stage: 'FEEDBACK',
                domainId,
                objectName,
                prompt: origPrompt,
                revisionPrompt: feedbackText,
                hasAnnotatedRef: hasAnnot,
                criteriaText: 'Confirm every item in the User Revision Request is cleanly resolved in the AFTER renders with zero clipping, zero floating parts, and zero visual regressions.',
                diagnostics: state.lastDiagnostics,
                imagePaths: criticImgs,
              });
              if (criticRes.enabled) {
                state.criticReviews.push(criticRes);
                const cIn = criticRes.usage?.prompt_tokens ?? 0;
                const cOut = criticRes.usage?.completion_tokens ?? 0;
                console.log(`     [EXTERNAL CRITIC FEEDBACK] model=${criticRes.model} pass=${criticRes.pass} score=${criticRes.score}/10 (${criticRes.elapsedSec}s) tokens=${cIn + cOut} (in=${cIn} out=${cOut})`);
                if (criticRes.notes) console.log(`       Notes: ${criticRes.notes}`);
                if (!criticRes.pass && criticRes.defects.length > 0) {
                  state.criticRejects++;
                  criticBlocked = true;
                  toolResult = {
                    ok: false,
                    blockedBy: [
                      `EXTERNAL VISION CRITIC (${criticRes.model}) REJECTED revision (score ${criticRes.score}/10). Patch remaining issues, re-render, and call finish_revision again:`,
                      ...criticRes.defects,
                    ],
                  };
                  console.log('       Defects:', criticRes.defects.join(' | '));
                }
              }
            } catch (err) {
              console.log(`     [EXTERNAL CRITIC WARN] ${err.message} (proceeding with local finish)`);
            }
          }
          if (!criticBlocked) {
            state.finished = true;
            state.result = {
              resolvedItems: fnArgs.resolvedItems,
              verificationNotes: fnArgs.verificationNotes,
              externalCritic: state.criticReviews[state.criticReviews.length - 1] || null,
            };
            done = true;
            toolResult = { ok: true, finished: true };
            console.log('     Feedback Revision FINISHED!');
          }
        }
      } else {
        toolResult = { ok: false, error: `Unknown tool: ${fnName}` };
      }

      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(toolResult) });
    }

    if (pendingVisualMsg) messages.push(pendingVisualMsg);
    if (done) break;
  }

  fs.writeFileSync(path.join(runDir, 'feedback_revision_state.json'), JSON.stringify(state, null, 2), 'utf8');
  console.log('\n=== [FEEDBACK REVISION SUMMARY] ===');
  console.log(JSON.stringify({
    finished: state.finished,
    editsApplied: state.editsApplied,
    rendersCount: state.rendersCount,
    diagnostics: state.lastDiagnostics ? {
      meshCount: state.lastDiagnostics.meshCount,
      totalTriangles: state.lastDiagnostics.totalTriangles,
      floatingCount: state.lastDiagnostics.floatingCount,
      errors: state.lastDiagnostics.runtimeErrors,
    } : null,
    result: state.result,
    previewUrl: `http://127.0.0.1:${loadConfig().port}/viewer.html?baseDir=${relBaseDir}`,
  }, null, 2));
  return state;
}

// =============================================================================
// CLI ENTRY
// =============================================================================

const args = parseArgs(process.argv.slice(2));
const runName = args.name || 'cam_subagent';
const prompt = args.prompt || 'A vintage mechanical rangefinder film camera (classic Leica M3 style)';
const stopAfter = args['stop-after'] || 'stage1';
const force = Boolean(args.force);
const useCritic = Boolean(args['use-critic']);
const feedback = args.feedback || null;
const feedbackImage = args.image || null;
const refOpts = {
  refImages: Array.isArray(args['ref-image']) ? args['ref-image'] : [],
  refNote: typeof args['ref-note'] === 'string' ? args['ref-note'] : '',
};

initTokenLedger(path.join(WORKSPACE_ROOT, 'runs', runName));

function printTokenSummary() {
  const tu = getTokenLedger();
  if (!tu) return;
  const bTot = tu.builder?.totalTokens || 0;
  const cTot = tu.critic?.totalTokens || 0;
  const grand = bTot + cTot;
  const criticPct = grand > 0 ? ((cTot / grand) * 100).toFixed(2) : '0.00';
  console.log('\n=== [TOKEN USAGE SUMMARY] ===');
  console.log(JSON.stringify({
    builderModel: tu.builderModel,
    builder: tu.builder,
    criticModel: tu.criticModel,
    critic: tu.critic,
    criticShareOfTotalTokens: `${criticPct}%`,
    byStage: tu.byStage,
  }, null, 2));
}

if (feedback) {
  await runFeedbackRevision(runName, feedback, feedbackImage, useCritic);
  printTokenSummary();
  process.exit(0);
}

const s0 = await runStage0(runName, prompt, force && stopAfter === 'stage0', refOpts);
if (stopAfter === 'stage0') { printTokenSummary(); process.exit(0); }

const s1 = await runStage1(runName, s0, force && stopAfter === 'stage1', refOpts, useCritic);
if (stopAfter === 'stage1') { printTokenSummary(); process.exit(0); }

const s2 = await runStage2(runName, s0, s1, force && (stopAfter === 'stage2' || stopAfter === 'stage3'), refOpts);
if (stopAfter === 'stage2') { printTokenSummary(); process.exit(0); }
if (!s2?.detailPlan?.modules?.length) {
  console.error('[FATAL] Stage 2 did not produce a valid detail_plan.json; aborting Stage 3.');
  printTokenSummary();
  process.exit(1);
}

await runStage3(runName, s0, s1, s2, force, refOpts, useCritic);
printTokenSummary();
