import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');

const DEFAULT_PATH = path.join(PROJECT_ROOT, 'config.default.json');
const USER_PATH = path.join(PROJECT_ROOT, 'config.json');

export function loadConfig() {
  let cfg = {
    baseUrl: 'http://127.0.0.1:8080/v1',
    apiKey: 'sk-local',
    model: 'default',
    reasoningEffort: 'high',
    port: 3460,
    browserPath: '',
  };
  if (fs.existsSync(DEFAULT_PATH)) {
    try {
      cfg = { ...cfg, ...JSON.parse(fs.readFileSync(DEFAULT_PATH, 'utf8')) };
    } catch {}
  }
  if (fs.existsSync(USER_PATH)) {
    try {
      cfg = { ...cfg, ...JSON.parse(fs.readFileSync(USER_PATH, 'utf8')) };
    } catch {}
  }
  if (process.env.VIDE3D_BASE_URL) cfg.baseUrl = process.env.VIDE3D_BASE_URL;
  if (process.env.VIDE3D_API_KEY) cfg.apiKey = process.env.VIDE3D_API_KEY;
  if (process.env.VIDE3D_MODEL) cfg.model = process.env.VIDE3D_MODEL;
  if (process.env.VIDE3D_REASONING_EFFORT !== undefined) cfg.reasoningEffort = process.env.VIDE3D_REASONING_EFFORT;
  if (process.env.PORT) cfg.port = Number(process.env.PORT) || cfg.port;
  if (process.env.VIDE3D_BROWSER_PATH) cfg.browserPath = process.env.VIDE3D_BROWSER_PATH;

  cfg.baseUrl = String(cfg.baseUrl || '').replace(/\/+$/, '');
  cfg.port = Number(cfg.port) || 3460;
  return cfg;
}

export function saveConfig(partial = {}) {
  const cur = loadConfig();
  const next = {
    baseUrl: String(partial.baseUrl ?? cur.baseUrl).trim().replace(/\/+$/, ''),
    apiKey: String(partial.apiKey ?? cur.apiKey).trim(),
    model: String(partial.model ?? cur.model).trim(),
    reasoningEffort: String(partial.reasoningEffort ?? cur.reasoningEffort).trim(),
    port: Number(partial.port ?? cur.port) || 3460,
    browserPath: String(partial.browserPath ?? cur.browserPath).trim(),
  };
  fs.writeFileSync(USER_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}
