import { formatLisbonDate, formatLisbonDateTime, toLisbonDate } from '@/domain/dates';

describe('toLisbonDate', () => {
  test('a workout late on a summer night already belongs to the next day in Lisbon', () => {
    expect(toLisbonDate('2026-06-15T23:30:00Z')).toBe('2026-06-16');
  });

  test('in winter Lisbon is on UTC', () => {
    expect(toLisbonDate('2026-01-15T23:30:00Z')).toBe('2026-01-15');
    expect(toLisbonDate('2026-01-16T00:30:00Z')).toBe('2026-01-16');
  });

  test('around the change to summer time (29 March 2026, 01:00 UTC)', () => {
    expect(toLisbonDate('2026-03-28T23:59:00Z')).toBe('2026-03-28');
    expect(toLisbonDate('2026-03-29T23:30:00Z')).toBe('2026-03-30');
  });
});

describe('display', () => {
  test('dates are shown in Portuguese, in Lisbon time', () => {
    expect(formatLisbonDate('2026-06-15T23:30:00Z')).toBe('16 jun 2026');
    expect(formatLisbonDate('2026-12-01T10:00:00Z')).toBe('1 dez 2026');
  });

  test('date and time, 24-hour clock', () => {
    expect(formatLisbonDateTime('2026-06-15T23:30:00Z')).toBe('16 jun 2026, 00:30');
    expect(formatLisbonDateTime('2026-01-15T18:05:00Z')).toBe('15 jan 2026, 18:05');
  });
});
