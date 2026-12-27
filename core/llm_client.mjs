import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from './config_store.mjs';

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
  return { content, usage, finishReason, elapsedSec };
}
