/** Kilograms with a decimal comma and no trailing zeros: 82.5 -> "82,5", 80 -> "80". */
export function formatKg(kg: number): string {
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

/** Seconds as m:ss, or h:mm:ss from one hour up. Partial seconds round down; negatives show 0:00. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}
