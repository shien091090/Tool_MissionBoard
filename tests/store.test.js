import { test, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { load, save } from '../src/main/store.js';
import { emptyState } from '../src/core/model.js';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-')), 'data.json');

test('load returns empty state when missing', () => {
  expect(load(tmp())).toEqual(emptyState());
});

test('load recovers from corrupt file', () => {
  const f = tmp();
  fs.writeFileSync(f, '{oops');
  expect(load(f)).toEqual(emptyState());
  expect(fs.readFileSync(f + '.bak', 'utf8')).toBe('{oops');
});

test('save then load round-trips', () => {
  const f = tmp();
  const s = { ...emptyState(), completed: [{ id: 'a', title: 'x', completedAt: 1, elapsedMs: 2 }], ui: { collapsed: true, pos: { x: 1, y: 2 } } };
  save(f, s);
  expect(fs.existsSync(f + '.tmp')).toBe(false);
  expect(load(f)).toEqual(s);
});

test('load fills missing fields with defaults', () => {
  const f = tmp();
  fs.writeFileSync(f, JSON.stringify({ tasks: 'bad', settings: { scale: 80 } }));
  const s = load(f);
  expect(s.tasks).toEqual([]);
  expect(s.completed).toEqual([]);
  expect(s.settings).toEqual({ ...emptyState().settings, scale: 80 });
  expect(s.ui).toEqual({ collapsed: false, pos: null });
});

test('normalize repairs malformed input', async () => {
  const { normalize } = await import('../src/main/store.js');
  expect(normalize(null)).toEqual(emptyState());
  expect(normalize({ completed: 5, ui: 'x' })).toEqual(emptyState());
});
