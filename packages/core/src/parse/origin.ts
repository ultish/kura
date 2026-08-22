import { parseMoney, type Cents } from "../money.js";
import { financialYear, parseAuDate, prorate, type IsoDate } from "../fy.js";
import type {
  FileParseResult,
  LayoutId,
  PeriodRow,
  ParseWarning,
} from "../types.js";

const BILLING_PERIOD =
  /Billing period:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s+to\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s*\((\d+)\s*days\)/i;

const TOTAL = /Your total for this bill\s*\$([0-9,]+\.\d{2})/i;

export function scoreOrigin(text: string): { electricity: number; hotWater: number } {
  let elec = 0;
  let hw = 0;
  if (/originenergy\.com\.au/i.test(text)) {
    elec += 2;
    hw += 2;
  }
  if (/Origin Energy Electricity Ltd/i.test(text)) elec += 2;
  if (/\bElectricity\b/.test(text) && /National Metering Identifier/i.test(text)) elec += 2;
  if (/\bHot water\b/i.test(text) && /Supply Point ID/i.test(text)) hw += 3;
  if (/Hot Water Usage/i.test(text)) hw += 2;
  return { electricity: elec, hotWater: hw };
}

function firstPeriod(text: string): { from: IsoDate; to: IsoDate; days: number } | null {
  const m = text.match(BILLING_PERIOD);
  if (!m) return null;
  const from = parseAuDate(m[1]);
  const to = parseAuDate(m[2]);
  if (!from || !to) return null;
  return { from, to, days: Number(m[3]) };
}

function billTotal(text: string): Cents | null {
  const m = text.match(TOTAL);
  if (!m) return null;
  return parseMoney(m[1]);
}

export function parseOrigin(
  text: string,
  filename: string,
  fyEndYear: number,
  kind: "electricity" | "hot_water",
): FileParseResult {
  const fy = financialYear(fyEndYear);
  const warnings: ParseWarning[] = [];
  const layoutId: LayoutId = kind === "electricity" ? "origin.electricity" : "origin.hot_water";
  const label = kind === "electricity" ? "Origin electricity" : "Origin hot water";
  const period = firstPeriod(text);
  const cost = billTotal(text);
  const periodRows: PeriodRow[] = [];

  if (!period) warnings.push({ level: "error", message: `${label}: no billing period` });
  if (cost == null) warnings.push({ level: "error", message: `${label}: no "Your total for this bill"` });

  if (period && cost != null) {
    const p = prorate(cost, period.from, period.to, fy);
    periodRows.push({
      category: kind,
      label,
      from: p.from,
      to: p.to,
      days: p.days,
      daysUsed: p.daysUsed,
      cost: p.cost,
      perDay: p.perDay,
      total: p.total,
      sourceFile: filename,
      layoutId,
    });
  }

  return {
    layoutId,
    label,
    filename,
    periodRows,
    interestRows: [],
    expenses: [],
    warnings,
  };
}
