const DECIMAL = /^(\d+([.,]\d*)?|[.,]\d+)$/;

/**
 * Parses a weight or rep count typed by the user. Accepts a comma or a dot as the decimal
 * separator ("82,5" and "82.5"). Returns null for empty, negative or malformed input.
 */
export function parseDecimal(input: string): number | null {
  const text = input.trim();
  if (!DECIMAL.test(text)) return null;
  return Number(text.replace(',', '.'));
}
