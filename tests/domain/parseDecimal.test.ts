import { parseDecimal } from '@/domain/parseDecimal';

test.each([
  ['82,5', 82.5],
  ['82.5', 82.5],
  ['80', 80],
  ['0', 0],
  [' 60 ', 60],
  ['82,', 82],
  [',5', 0.5],
])('parseDecimal(%p) is %p', (input, value) => {
  expect(parseDecimal(input)).toBe(value);
});

test.each(['', '   ', 'abc', '-5', '1.2.3', '8 0', '1e3', ',', '82,5kg'])('parseDecimal(%p) is null', (input) => {
  expect(parseDecimal(input)).toBeNull();
});
