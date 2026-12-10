import fs from 'node:fs';
import { emptyState } from '../core/model.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function normalize(raw) {
  const d = emptyState();
  if (!isObj(raw)) return d;
  return {
    ...d,
    ...raw,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    completed: Array.isArray(raw.completed) ? raw.completed : [],
    settings: { ...d.settings, ...(isObj(raw.settings) ? raw.settings : {}) },
    ui: { ...d.ui, ...(isObj(raw.ui) ? raw.ui : {}) },
  };
}

export function load(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return emptyState();
  }
  try {
    return normalize(JSON.parse(text));
  } catch {
    try { fs.renameSync(file, file + '.bak'); } catch { /* ignore */ }
    return emptyState();
  }
}

export function save(file, state) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, file);
}
