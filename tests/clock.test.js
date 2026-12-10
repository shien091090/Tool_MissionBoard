import { test, expect } from 'vitest';
import { handAngles, angleToMinute, angleToHour, pointToAngle, resolveClockTime, nowToClock } from '../src/core/clock.js';

test('handAngles', () => {
  expect(handAngles(3, 0)).toEqual({ hour: 90, minute: 0 });
  expect(handAngles(12, 30)).toEqual({ hour: 15, minute: 180 });
});
test('angle snapping', () => {
  expect(angleToMinute(359)).toBe(0); expect(angleToMinute(93)).toBe(16);
  expect(angleToHour(0)).toBe(12); expect(angleToHour(100)).toBe(3);
});
test('pointToAngle', () => {
  expect(pointToAngle(0, -1)).toBe(0);
  expect(pointToAngle(1, 0)).toBe(90);
  expect(pointToAngle(0, 1)).toBe(180);
  expect(pointToAngle(-1, 0)).toBe(270);
});
test('nowToClock', () => {
  expect(nowToClock(new Date(2026, 11, 10, 0, 5).getTime())).toEqual({ h12: 12, m: 5, pm: false });
  expect(nowToClock(new Date(2026, 11, 10, 15, 0).getTime())).toEqual({ h12: 3, m: 0, pm: true });
  expect(nowToClock(new Date(2026, 11, 10, 12, 0).getTime())).toEqual({ h12: 12, m: 0, pm: true });
});
test('resolveClockTime edge hours', () => {
  const now = new Date(2026, 11, 10, 15, 0).getTime();
  expect(new Date(resolveClockTime({ h12: 12, m: 0, pm: false }, now)).getHours()).toBe(0); // 明天 0 點
  expect(resolveClockTime({ h12: 12, m: 0, pm: true }, now)).toBe(new Date(2026, 11, 11, 12, 0).getTime());
  expect(resolveClockTime({ h12: 3, m: 0, pm: true }, now)).toBe(new Date(2026, 11, 11, 15, 0).getTime()); // 等於現在 → 明天
  expect(resolveClockTime({ h12: 4, m: 5, pm: true }, now)).toBe(new Date(2026, 11, 10, 16, 5).getTime());
});
