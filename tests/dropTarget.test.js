import { test, expect, describe } from 'vitest';
import { resolveDropTarget } from '../src/renderer/dragdrop.js';

// 每列高 40、間距 8: top = i * 48
function layout(spec) {
  return spec.map(([id, parentId], i) => ({
    id, parentId, depth: parentId == null ? 0 : 1, top: i * 48, height: 40,
  }));
}
// A(展開, a1 a2) / B / C(收合的主任務=普通列) / D(展開, d1)
const rows = layout([
  ['A', null], ['a1', 'A'], ['a2', 'A'], ['B', null], ['C', null], ['D', null], ['d1', 'D'],
]);
const at = (id, frac) => {
  const r = rows.find((x) => x.id === id);
  return r.top + r.height * frac;
};
const between = (parentId, beforeId) => ({ kind: 'between', parentId, beforeId });

describe('三個區段', () => {
  test('上 25% → 排到這列前面', () => {
    expect(resolveDropTarget(rows, at('B', 0.1), 'x')).toEqual(between(null, 'B'));
  });
  test('中間 50% → 疊上去', () => {
    expect(resolveDropTarget(rows, at('B', 0.5), 'x')).toEqual({ kind: 'onto', id: 'B' });
    expect(resolveDropTarget(rows, at('B', 0.3), 'x')).toEqual({ kind: 'onto', id: 'B' });
    expect(resolveDropTarget(rows, at('B', 0.7), 'x')).toEqual({ kind: 'onto', id: 'B' });
  });
  test('下 25% → 排到這列後面', () => {
    expect(resolveDropTarget(rows, at('B', 0.9), 'x')).toEqual(between(null, 'C'));
  });
  test('子任務列中段 → 疊到子任務上', () => {
    expect(resolveDropTarget(rows, at('a1', 0.5), 'x')).toEqual({ kind: 'onto', id: 'a1' });
  });
  test('兩列之間的空隙算上一列的後面', () => {
    expect(resolveDropTarget(rows, at('B', 1) + 4, 'x')).toEqual(between(null, 'C'));
  });
});

describe('前方 between', () => {
  test('最上層列前面', () => {
    expect(resolveDropTarget(rows, at('C', 0.05), 'x')).toEqual(between(null, 'C'));
  });
  test('子任務列前面 → 同一主任務內、排在它前面', () => {
    expect(resolveDropTarget(rows, at('a2', 0.1), 'x')).toEqual(between('A', 'a2'));
    expect(resolveDropTarget(rows, at('a1', 0.1), 'x')).toEqual(between('A', 'a1'));
  });
});

describe('後方 between', () => {
  test('子任務後面接著同主任務的子任務 → 排到那個子任務前面', () => {
    expect(resolveDropTarget(rows, at('a1', 0.9), 'x')).toEqual(between('A', 'a2'));
  });
  test('子任務後面接著最上層列 → 主任務區塊的最後', () => {
    expect(resolveDropTarget(rows, at('a2', 0.9), 'x')).toEqual(between('A', null));
  });
  test('最後一列是子任務 → 主任務區塊的最後', () => {
    expect(resolveDropTarget(rows, at('d1', 0.9), 'x')).toEqual(between('D', null));
  });
  test('展開中的主任務後面 → 排到第一個子任務前面', () => {
    expect(resolveDropTarget(rows, at('A', 0.9), 'x')).toEqual(between('A', 'a1'));
    expect(resolveDropTarget(rows, at('D', 0.9), 'x')).toEqual(between('D', 'd1'));
  });
  test('收合的主任務(看不到子任務)當一般列 → 排到下一個最上層列前面', () => {
    expect(resolveDropTarget(rows, at('C', 0.9), 'x')).toEqual(between(null, 'D'));
  });
  test('最後一列是最上層 → 排到最後', () => {
    const flat = layout([['A', null], ['B', null]]);
    expect(resolveDropTarget(flat, 48 + 38, 'x')).toEqual(between(null, null));
  });
});

describe('超出範圍', () => {
  test('第一列上方 → 第一列前面', () => {
    expect(resolveDropTarget(rows, -30, 'x')).toEqual(between(null, 'A'));
  });
  test('最後一列下方 → 最後一列後面', () => {
    expect(resolveDropTarget(rows, 1000, 'x')).toEqual(between('D', null));
    const flat = layout([['A', null], ['B', null]]);
    expect(resolveDropTarget(flat, 500, 'x')).toEqual(between(null, null));
  });
  test('沒有任何列 → null', () => {
    expect(resolveDropTarget([], 10, 'x')).toBe(null);
  });
});

describe('拖曳自己或自己的子任務 → null', () => {
  test('自己這列三個區段都是 null', () => {
    for (const f of [0.1, 0.5, 0.9]) expect(resolveDropTarget(rows, at('B', f), 'B')).toBe(null);
  });
  test('子任務拖到自己身上 → null', () => {
    expect(resolveDropTarget(rows, at('a1', 0.5), 'a1')).toBe(null);
  });
  test('拖主任務時, 它的子任務列都是 null', () => {
    for (const f of [0.1, 0.5, 0.9]) {
      expect(resolveDropTarget(rows, at('a1', f), 'A')).toBe(null);
      expect(resolveDropTarget(rows, at('a2', f), 'A')).toBe(null);
    }
  });
  test('拖第一列時游標在第一列上方 → null', () => {
    expect(resolveDropTarget(rows, -30, 'A')).toBe(null);
  });
  test('別人的列仍然正常', () => {
    expect(resolveDropTarget(rows, at('B', 0.5), 'A')).toEqual({ kind: 'onto', id: 'B' });
  });
});
