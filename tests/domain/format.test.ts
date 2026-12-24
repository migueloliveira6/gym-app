import { formatDuration, formatVolume, formatDurationShort, formatKg } from '@/domain/format';

test.each([
  [80, '80'],
  [82.5, '82,5'],
  [101.3, '101,3'],
  [0, '0'],
  [1250.25, '1250,25'],
])('formatKg(%p) is %p', (kg, text) => {
  expect(formatKg(kg)).toBe(text);
});

test.each([
  [0, '0:00'],
  [5, '0:05'],
  [90, '1:30'],
  [600, '10:00'],
  [3725, '1:02:05'],
])('formatDuration(%p) is %p', (seconds, text) => {
  expect(formatDuration(seconds)).toBe(text);
});

test('rounds down partial seconds and never goes negative', () => {
  expect(formatDuration(59.9)).toBe('0:59');
  expect(formatDuration(-3)).toBe('0:00');
});

describe('formatDurationShort', () => {
  test('minutes, rounded, with hours from 60 minutes up', () => {
    expect(formatDurationShort(45 * 60 + 20)).toBe('45 min');
    expect(formatDurationShort(29)).toBe('0 min');
    expect(formatDurationShort(3600)).toBe('1 h');
    expect(formatDurationShort(3600 + 5 * 60)).toBe('1 h 05 min');
  });
});

test('formatVolume groups the thousands', () => {
  expect(formatVolume(550)).toBe('550');
  expect(formatVolume(412.5)).toBe('412,5');
  expect(formatVolume(6820)).toBe('6\u00a0820');
  expect(formatVolume(1072960.5)).toBe('1\u00a0072\u00a0960,5');
});
