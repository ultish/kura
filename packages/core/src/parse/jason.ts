import { parseMoney } from "../money.js";
import { financialYear, parseAuDate, prorate } from "../fy.js";
import type { FileParseResult, ParseWarning, PeriodRow } from "../types.js";

const LINE_RE =
  /(Adjustment - )?(Maintenance Fund|Owner Corporation Fee)\s*(\d{2}\/\d{2}\/\d{4})\s*(\d{2}\/\d{2}\/\d{4})\s*\$([0-9,]+\.\d{2})/g;

export function scoreJason(text: string): number {
  let s = 0;
  if (/Owners Corporation Fee Notice/i.test(text)) s += 3;
  if (/jasonoc\.com\.au|jasonrealestate\.com\.au/i.test(text)) s += 2;
  if (/Jason Commercial/i.test(text)) s += 2;
  if (/OCPS:/i.test(text)) s += 1;
  return s;
}

export function parseJasonOc(
  text: string,
  filename: string,
  fyEndYear: number,
): FileParseResult {
  const fy = financialYear(fyEndYear);
  const warnings: ParseWarning[] = [];
  const grouped = new Map<string, { from: string; to: string; cost: number }>();

  for (const m of text.matchAll(LINE_RE)) {
    const from = parseAuDate(m[3]);
    const to = parseAuDate(m[4]);
    const amount = parseMoney(m[5]);
    if (!from || !to || amount == null) continue;
    const key = `${from}..${to}`;
    const g = grouped.get(key) ?? { from, to, cost: 0 };
    g.cost += amount;
    grouped.set(key, g);
  }

  if (grouped.size === 0) {
    warnings.push({ level: "error", message: "Jason OC: no fee lines" });
  }

  const periodRows: PeriodRow[] = [];
  for (const g of grouped.values()) {
    const p = prorate(g.cost, g.from, g.to, fy);
    if (p.daysUsed === 0) continue;
    periodRows.push({
      category: "owners_corp",
      label: "Owners corporation",
      from: p.from,
      to: p.to,
      days: p.days,
      daysUsed: p.daysUsed,
      cost: p.cost,
      perDay: p.perDay,
      total: p.total,
      sourceFile: filename,
      layoutId: "jason.owners_corp",
    });
  }

  return {
    layoutId: "jason.owners_corp",
    label: "Jason Commercial owners corporation",
    filename,
    periodRows,
    interestRows: [],
    expenses: [],
    warnings,
  };
}
