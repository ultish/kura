import { parseMoney, type Cents } from "../money.js";
import { financialYear, parseAuDate, prorate } from "../fy.js";
import type { FileParseResult, ParseWarning } from "../types.js";

export function scoreBoroondara(text: string): number {
  let s = 0;
  if (/boroondara\.vic\.gov\.au/i.test(text)) s += 3;
  if (/RATES AND CHARGES/i.test(text)) s += 2;
  if (/Annual valuation/i.test(text) || /rate notice/i.test(text)) s += 1;
  if (/Emergency Services Fund/i.test(text)) s += 1;
  return s;
}

function fyPeriodFromText(text: string, fyEndYear: number) {
  const m = text.match(
    /(\d{1,2}\s+July\s+\d{4})\s+to\s+(\d{1,2}\s+June\s+\d{4})/i,
  );
  if (m) {
    const from = parseAuDate(m[1]);
    const to = parseAuDate(m[2]);
    if (from && to) return { from, to };
  }
  const fy = financialYear(fyEndYear);
  return { from: fy.start, to: fy.end };
}

/**
 * Sum the four levy lines. Spatial layout on Boroondara notices scatters
 * "TOTAL RATES AND CHARGES" away from its amount; the component lines sit
 * next to their dollars.
 */
export function parseBoroondara(
  text: string,
  filename: string,
  fyEndYear: number,
): FileParseResult {
  const fy = financialYear(fyEndYear);
  const warnings: ParseWarning[] = [];
  const waste = text.match(/Waste Environment Levy[\s\S]*?\$([0-9,]+\.\d{2})/i);
  const general = text.match(/General Rate[\s\S]*?CIV\s*\$([0-9,]+\.\d{2})/i);
  const esFixed = text.match(
    /Emergency Services Fund Residential Fixed Charge\$\d+\$([0-9,]+\.\d{2})/i,
  );
  const esVar = text.match(
    /Emergency Services Fund Residential Variable[\s\S]*?\$([0-9,]+\.\d{2})/i,
  );

  const parts: Cents[] = [];
  for (const m of [waste, general, esFixed, esVar]) {
    if (!m) continue;
    const c = parseMoney(m[1]);
    if (c != null) parts.push(c);
  }
  const cost = parts.reduce((a, b) => a + b, 0);
  if (parts.length < 4) {
    warnings.push({
      level: "warn",
      message: `Boroondara: expected 4 levy lines, found ${parts.length}`,
    });
  }
  if (!cost) {
    warnings.push({ level: "error", message: "Boroondara: could not read rates total" });
  }

  const { from, to } = fyPeriodFromText(text, fyEndYear);
  const p = prorate(cost, from, to, fy);
  return {
    layoutId: "boroondara.rates",
    label: "City of Boroondara rates",
    filename,
    periodRows: cost
      ? [
          {
            category: "council_rates",
            label: "Council rates",
            from: p.from,
            to: p.to,
            days: p.days,
            daysUsed: p.daysUsed,
            cost: p.cost,
            perDay: p.perDay,
            total: p.total,
            sourceFile: filename,
            layoutId: "boroondara.rates",
          },
        ]
      : [],
    interestRows: [],
    expenses: [],
    warnings,
  };
}
