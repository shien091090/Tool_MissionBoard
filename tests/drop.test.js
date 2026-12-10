import { test, expect } from 'vitest';
import { emptyState } from '../src/core/model.js';
import { applyDrop } from '../src/core/drop.js';

function mk(id, parentId = null, extra = {}) {
  return {
    id, title: id, parentId, growthStart: 0, frozenMs: 0,
    hiddenAt: null, hiddenUntil: null, hiddenBy: null, isNew: false, ...extra,
  };
}
function st(...tasks) { return { ...emptyState(), tasks }; }
const ids = s => s.tasks.map(t => t.id);
const par = (s, id) => s.tasks.find(t => t.id === id).parentId;

test('drop onto standalone makes child', () => {
  const s = st(mk('a'), mk('b'));
  const r = applyDrop(s, 'a', { kind: 'onto', id: 'b' });
  expect(ids(r)).toEqual(['b', 'a']);
  expect(par(r, 'a')).toBe('b');
  expect(par(r, 'b')).toBe(null);
});

test('drop onto child joins its parent, never depth 3', () => {
  const s = st(mk('a'), mk('b'), mk('c', 'b'));
  const r = applyDrop(s, 'a', { kind: 'onto', id: 'c' });
  expect(ids(r)).toEqual(['b', 'c', 'a']);
  expect(par(r, 'a')).toBe('b');
});

test('drop main with children onto other flattens all into target', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('a2', 'a'), mk('b'), mk('b1', 'b'));
  const r = applyDrop(s, 'a', { kind: 'onto', id: 'b' });
  expect(ids(r)).toEqual(['b', 'b1', 'a', 'a1', 'a2']);
  for (const id of ['b1', 'a', 'a1', 'a2']) expect(par(r, id)).toBe('b');
});

test('between at top level detaches child to standalone', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('b'));
  const r = applyDrop(s, 'a1', { kind: 'between', parentId: null, beforeId: 'b' });
  expect(ids(r)).toEqual(['a', 'a1', 'b']);
  expect(par(r, 'a1')).toBe(null);
  const r2 = applyDrop(s, 'a1', { kind: 'between', parentId: null, beforeId: null });
  expect(ids(r2)).toEqual(['a', 'b', 'a1']);
  expect(par(r2, 'a1')).toBe(null);
});

test('between inside parent reorders siblings', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('a2', 'a'), mk('a3', 'a'), mk('b'));
  const r = applyDrop(s, 'a3', { kind: 'between', parentId: 'a', beforeId: 'a1' });
  expect(ids(r)).toEqual(['a', 'a3', 'a1', 'a2', 'b']);
  const r2 = applyDrop(s, 'a1', { kind: 'between', parentId: 'a', beforeId: null });
  expect(ids(r2)).toEqual(['a', 'a2', 'a3', 'a1', 'b']);
});

test('between inside parent flattens dragged main and its children', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('b'), mk('b1', 'b'));
  const r = applyDrop(s, 'a', { kind: 'between', parentId: 'b', beforeId: 'b1' });
  expect(ids(r)).toEqual(['b', 'a', 'a1', 'b1']);
  expect(par(r, 'a')).toBe('b');
  expect(par(r, 'a1')).toBe('b');
});

test('drop onto self or own child is no-op', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('b'));
  expect(applyDrop(s, 'a', { kind: 'onto', id: 'a' })).toBe(s);
  expect(applyDrop(s, 'a', { kind: 'onto', id: 'a1' })).toBe(s);
  expect(applyDrop(s, 'zz', { kind: 'onto', id: 'b' })).toBe(s);
  expect(applyDrop(s, 'a', { kind: 'between', parentId: 'a', beforeId: null })).toBe(s);
  expect(applyDrop(s, 'a', { kind: 'between', parentId: null, beforeId: 'a' })).toBe(s);
});

test('top-level move of a main keeps every block contiguous', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('a2', 'a'), mk('b'), mk('b1', 'b'), mk('c'));
  const r = applyDrop(s, 'a', { kind: 'between', parentId: null, beforeId: 'c' });
  expect(ids(r)).toEqual(['b', 'b1', 'a', 'a1', 'a2', 'c']);
  expect(par(r, 'a1')).toBe('a');
  const r2 = applyDrop(s, 'c', { kind: 'between', parentId: null, beforeId: 'b' });
  expect(ids(r2)).toEqual(['a', 'a1', 'a2', 'c', 'b', 'b1']);
});

test('hidden tasks move with block, keep fields, input not mutated', () => {
  const h = { hiddenAt: 5, hiddenUntil: 99, hiddenBy: 'a' };
  const s = st(mk('a'), mk('a1', 'a', h), mk('b'));
  const copy = JSON.parse(JSON.stringify(s));
  const r = applyDrop(s, 'a', { kind: 'onto', id: 'b' });
  expect(ids(r)).toEqual(['b', 'a', 'a1']);
  expect(r.tasks[2]).toMatchObject({ parentId: 'b', ...h });
  expect(s).toEqual(copy);
});

test('between into a child as parent is no-op (never depth 3)', () => {
  const s = st(mk('a'), mk('a1', 'a'), mk('b'));
  expect(applyDrop(s, 'b', { kind: 'between', parentId: 'a1', beforeId: null })).toBe(s);
});

test('between top level before an orphan child is no-op', () => {
  const s = st(mk('x', 'gone'), mk('b'));
  expect(applyDrop(s, 'b', { kind: 'between', parentId: null, beforeId: 'x' })).toBe(s);
});
