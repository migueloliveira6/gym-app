/** Days for the home screen. Dates are YYYY-MM-DD, already in Lisbon; the sums are done in UTC, which has no clock changes. */

const DAY_MS = 86_400_000;
const WEEKS = 12;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date: string, days: number) => new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);

/** Whole days from one date to the other. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** "Hoje", "Ontem", "Há 6 dias". */
export function daysAgoLabel(days: number): string {
  if (days <= 0) return 'Hoje';
  return days === 1 ? 'Ontem' : `Há ${days} dias`;
}

export type GridDay = { date: string; state: 'done' | 'rest' | 'future'; today: boolean };

/** The Monday where the grid of the last `weeks` weeks starts. */
export function gridStart(today: string, weeks = WEEKS): string {
  const weekday = (new Date(toUtc(today)).getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(today, -weekday - (weeks - 1) * 7);
}

/** The last `weeks` weeks, Monday to Sunday, ending with the current one. */
export function weekGrid(today: string, days: string[], weeks = WEEKS): GridDay[][] {
  const trained = new Set(days);
  const start = gridStart(today, weeks);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d): GridDay => {
      const date = addDays(start, w * 7 + d);
      const state = trained.has(date) ? 'done' : date > today ? 'future' : 'rest';
      return { date, state, today: date === today };
    }),
  );
}
