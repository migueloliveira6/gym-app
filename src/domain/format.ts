/** Kilograms with a decimal comma and no trailing zeros: 82.5 -> "82,5", 80 -> "80". */
export function formatKg(kg: number): string {
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

/** A volume in kg, with the thousands apart: 6820 -> "6 820" (non-breaking spaces). */
export function formatVolume(kg: number): string {
  const [whole, decimals] = formatKg(kg).split(',');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  return decimals ? `${grouped},${decimals}` : grouped;
}

/** Seconds as m:ss, or h:mm:ss from one hour up. Partial seconds round down; negatives show 0:00. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** A workout's length for lists: "45 min", "1 h", "1 h 05 min". */
export function formatDurationShort(totalSeconds: number): string {
  const minutes = Math.round(Math.max(0, totalSeconds) / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${minutes} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')} min`;
}
