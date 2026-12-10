import { test, expect } from 'vitest';
import { clampToDisplays, nearestEdge, widenLeft } from '../src/main/geometry.js';

const d1 = { workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
const d2 = { workArea: { x: 1920, y: 0, width: 1280, height: 1000 } };

test('clampToDisplays off-screen', () => {
  expect(clampToDisplays({ x: 5000, y: 0 }, 340, [d1], 0)).toEqual({ x: 1920 - 340, y: 0 });
});
test('clampToDisplays null goes to primary right edge', () => {
  expect(clampToDisplays(null, 340, [d1, d2], 1)).toEqual({ x: 3200 - 340, y: 0 });
});
test('clampToDisplays keeps valid pos', () => {
  expect(clampToDisplays({ x: 100, y: 50 }, 340, [d1], 0)).toEqual({ x: 100, y: 50 });
});
test('clampToDisplays window sticking out right edge is off-screen', () => {
  expect(clampToDisplays({ x: 1700, y: 0 }, 340, [d1], 0)).toEqual({ x: 1580, y: 0 });
});
test('clampToDisplays valid on second display', () => {
  expect(clampToDisplays({ x: 2000, y: 10 }, 340, [d1, d2], 0)).toEqual({ x: 2000, y: 10 });
});
test('nearestEdge', () => {
  expect(nearestEdge({ x: 100, y: 0, width: 340, height: 500 }, d1.workArea)).toBe('left');
  expect(nearestEdge({ x: 1500, y: 0, width: 340, height: 500 }, d1.workArea)).toBe('right');
});
test('widenLeft: 往左加寬再還原, 右緣不動', () => {
  const b = { x: 1500, y: 40, width: 340, height: 900 };
  const wide = widenLeft(b, 340 + 290);
  expect(wide).toEqual({ x: 1210, y: 40, width: 630, height: 900 });
  expect(widenLeft(wide, 340)).toEqual(b);
});
