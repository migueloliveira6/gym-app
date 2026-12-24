import { daysAgoLabel, daysBetween, gridStart, weekGrid } from '@/domain/trainingDays';

describe('weekGrid', () => {
  test('12 weeks from Monday to Sunday, the last one is the current', () => {
    const grid = weekGrid('2026-12-24', ['2026-12-21', '2026-12-23']); // a Thursday
    expect(grid).toHaveLength(12);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[0][0].date).toBe('2026-10-05');
    expect(grid[11].map((d) => d.state)).toEqual(['done', 'rest', 'done', 'rest', 'future', 'future', 'future']);
    expect(grid[11].map((d) => d.today)).toEqual([false, false, false, true, false, false, false]);
  });

  test('a workout today counts as done, and today is still marked', () => {
    expect(weekGrid('2026-12-24', ['2026-12-24'])[11][3]).toEqual({ date: '2026-12-24', state: 'done', today: true });
  });

  test('on a Sunday the week is complete, on a Monday it has just begun', () => {
    expect(weekGrid('2026-12-27', [])[11].map((d) => d.date).at(-1)).toBe('2026-12-27');
    expect(weekGrid('2026-12-28', [])[11][0]).toMatchObject({ date: '2026-12-28', today: true });
  });

  test.each(['2026-04-20', '2026-11-20', '2027-01-15'])(
    'no day is repeated or skipped across the clock changes and the new year (%s)',
    (today) => {
      const dates = weekGrid(today, []).flat().map((d) => d.date);
      expect(new Set(dates).size).toBe(84);
      expect(dates.every((d, i) => i === 0 || daysBetween(dates[i - 1], d) === 1)).toBe(true);
      expect(dates[0]).toBe(gridStart(today));
    },
  );
});

test('daysAgoLabel', () => {
  expect([0, 1, 2, 6, 30].map(daysAgoLabel)).toEqual(['Hoje', 'Ontem', 'Há 2 dias', 'Há 6 dias', 'Há 30 dias']);
  expect(daysAgoLabel(-1)).toBe('Hoje'); // a clock set back must not show "Há -1 dias"
});
