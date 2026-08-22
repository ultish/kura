import { roundCents, type Cents } from "./money.js";

/** Calendar day YYYY-MM-DD, no timezone. */
export type IsoDate = string;

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export type FinancialYear = {
  /** Calendar year the FY ends (2026 → FY 2025–26, 1 Jul 2025–30 Jun 2026). */
  endYear: number;
  start: IsoDate;
  end: IsoDate;
  label: string;
};

export function financialYear(endYear: number): FinancialYear {
  const startYear = endYear - 1;
  return {
    endYear,
    start: `${startYear}-07-01`,
    end: `${endYear}-06-30`,
    label: `${String(startYear).slice(2)}/${String(endYear).slice(2)}`,
  };
}

export function iso(y: number, m: number, d: number): IsoDate {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function ymd(s: IsoDate): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}

function toOrdinal(s: IsoDate): number {
  const { y, m, d } = ymd(s);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

export function daysInclusive(from: IsoDate, to: IsoDate): number {
  return toOrdinal(to) - toOrdinal(from) + 1;
}

export function minDate(a: IsoDate, b: IsoDate): IsoDate {
  return a <= b ? a : b;
}
export function maxDate(a: IsoDate, b: IsoDate): IsoDate {
  return a >= b ? a : b;
}

export function overlapDays(
  from: IsoDate,
  to: IsoDate,
  winFrom: IsoDate,
  winTo: IsoDate,
): number {
  const a = maxDate(from, winFrom);
  const b = minDate(to, winTo);
  if (a > b) return 0;
  return daysInclusive(a, b);
}

export type Proration = {
  from: IsoDate;
  to: IsoDate;
  days: number;
  daysUsed: number;
  cost: Cents;
  perDay: number;
  total: Cents;
};

export function prorate(
  cost: Cents,
  from: IsoDate,
  to: IsoDate,
  fy: FinancialYear,
): Proration {
  const days = Math.max(1, daysInclusive(from, to));
  const daysUsed = overlapDays(from, to, fy.start, fy.end);
  const total = roundCents((cost * daysUsed) / days);
  return {
    from,
    to,
    days,
    daysUsed,
    cost,
    perDay: cost / days,
    total,
  };
}

export function inFy(date: IsoDate, fy: FinancialYear): boolean {
  return date >= fy.start && date <= fy.end;
}

/** Expand 2-digit year: 24→2024, 26→2026. Pivot 50 → 1950–2049. */
function century(yy: number): number {
  return yy >= 100 ? yy : yy >= 50 ? 1900 + yy : 2000 + yy;
}

/**
 * Parse AU dates seen on bills:
 * `05 Jun 2024`, `5 June 2025`, `01/10/2025`, `24/04/25`, `1 July 2025`.
 */
export function parseAuDate(raw: string): IsoDate | null {
  const s = raw.trim().replace(/\s+/g, " ");
  const dmy = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = century(Number(dmy[3]));
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    return iso(y, m, d);
  }
  const named = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{2}|\d{4})$/);
  if (named) {
    const d = Number(named[1]);
    const m = MONTHS[named[2].toLowerCase()];
    const y = century(Number(named[3]));
    if (!m || d < 1 || d > 31) return null;
    return iso(y, m, d);
  }
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return s as IsoDate;
  return null;
}

export const FY_MONTHS = [
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
] as const;
export type FyMonth = (typeof FY_MONTHS)[number];
