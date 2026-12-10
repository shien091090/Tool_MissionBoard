import { test, expect } from 'vitest';
import { STAGE_MS } from '../src/core/growth.js';
test('stage thresholds', () => {
  const m = 60_000, h = 60 * m;
  expect(STAGE_MS).toEqual([0, 30 * m, h, 3 * h, 5 * h, 24 * h, 36 * h]);
});
