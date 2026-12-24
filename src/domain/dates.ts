/**
 * Dates are stored in UTC (ISO 8601) and shown in Lisbon time, so a workout at 00:30 in summer
 * belongs to the day it felt like, not the UTC day before.
 */

const TIME_ZONE = 'Europe/Lisbon';
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const lisbonFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The calendar fields of an instant, as a clock in Lisbon shows them. */
function lisbonParts(iso: string) {
  const parts: Record<string, string> = {};
  for (const p of lisbonFormat.formatToParts(new Date(iso))) parts[p.type] = p.value;
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === '24' ? '00' : parts.hour, // some engines write midnight as "24" even with h23
    minute: parts.minute,
  };
}

/** The date in Lisbon, as YYYY-MM-DD. */
export function toLisbonDate(iso: string): string {
  const p = lisbonParts(iso);
  return `${p.year}-${p.month}-${p.day}`;
}

/** e.g. "16 jun 2026". */
export function formatLisbonDate(iso: string): string {
  const p = lisbonParts(iso);
  return `${Number(p.day)} ${MONTHS[Number(p.month) - 1]} ${p.year}`;
}

/** e.g. "16 jun 2026, 00:30". */
export function formatLisbonDateTime(iso: string): string {
  const p = lisbonParts(iso);
  return `${formatLisbonDate(iso)}, ${p.hour}:${p.minute}`;
}

/** A YYYY-MM-DD date (already in Lisbon), e.g. "16 jun". For chart labels. */
export function formatShortDay(date: string): string {
  const [, month, day] = date.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

/** The weekday of a YYYY-MM-DD date (already in Lisbon), e.g. "qua". */
export function formatWeekday(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** A YYYY-MM month: "Dezembro", or "Dezembro 2025" when it is not in `currentYear`. */
export function monthName(month: string, currentYear: string): string {
  const [year, number] = month.split('-');
  const name = MONTH_NAMES[Number(number) - 1];
  return year === currentYear ? name : `${name} ${year}`;
}
