/** Integer cents. All money in the pack is AUD cents. */

export type Cents = number;

export function roundCents(n: number): Cents {
  return Math.round(n);
}

export function dollarsToCents(n: number): Cents {
  return roundCents(n * 100);
}

export function centsToDollars(c: Cents): number {
  return c / 100;
}

/** "$1,383.35" / "1383.35" / "1,383.35" → cents */
export function parseMoney(raw: string): Cents | null {
  const s = raw.replace(/[$,\s]/g, "").replace(/[()]/g, "");
  if (!s || s === "-") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return dollarsToCents(n);
}

export function formatAud(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const d = Math.floor(abs / 100);
  const c = abs % 100;
  return `${sign}$${d.toLocaleString("en-AU")}.${String(c).padStart(2, "0")}`;
}
