import { newId } from '@/db/ids';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('newId returns a version 4 UUID in text', () => {
  expect(newId()).toMatch(UUID_V4);
});

test('newId does not repeat', () => {
  const ids = new Set(Array.from({ length: 2000 }, newId));
  expect(ids.size).toBe(2000);
});
