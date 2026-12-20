import { formatDuration, formatKg } from '@/domain/format';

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
