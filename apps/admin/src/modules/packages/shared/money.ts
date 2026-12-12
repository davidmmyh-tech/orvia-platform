/**
 * Prices as staff type them, in the currency's main unit with up to 2 decimals ("1,500" or
 * "49.90"), and as the API stores them: integers in the smallest unit. Pure.
 */

const PATTERN = /^\d{1,7}(\.\d{1,2})?$/;

/** The typed text in the smallest unit; null when it is not an amount. Commas are allowed. */
export function parseAmount(text: string): number | null {
  const clean = text.trim().replaceAll(",", "");
  if (!PATTERN.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** An amount in the smallest unit as text to edit ("1500", "49.9"). */
export function amountText(amount: number): string {
  const whole = Math.floor(amount / 100);
  const cents = amount % 100;
  return cents === 0 ? String(whole) : `${String(whole)}.${String(cents).padStart(2, "0").replace(/0$/, "")}`;
}
