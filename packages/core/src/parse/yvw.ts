import { parseMoney, type Cents } from "../money.js";
import { financialYear, parseAuDate, prorate } from "../fy.js";
import type { FileParseResult, ParseWarning, PeriodRow } from "../types.js";

const CHARGE_NAMES = [
  "WaterwaysandDrainageCharge",
  "Waterways and Drainage Charge",
  "ParksCharge",
  "Parks Charge",
  "SewerageSystemCharge",
  "Sewerage System Charge",
  "WaterSupplySystemCharge",
  "Water Supply System Charge",
  "WaterandSewerUsageCharge",
  "Water and Sewer Usage Charge",
];

const CHARGE_RE = new RegExp(
  `(${CHARGE_NAMES.map((n) => n.replace(/ /g, "\\s*")).join("|")})\\s*(\\d{2}/\\d{2}/\\d{2})\\s*-\\s*(\\d{2}/\\d{2}/\\d{2})(?:\\s*\\d+\\s*kL)?\\s*\\$([0-9,]+\\.\\d{2})`,
  "gi",
);

const USAGE_RE = /usage/i;

type ChargeLine = {
  name: string;
  from: string;
  to: string;
  amount: Cents;
  usage: boolean;
};

function parseCharges(text: string): ChargeLine[] {
  const out: ChargeLine[] = [];
  for (const m of text.matchAll(CHARGE_RE)) {
    const from = parseAuDate(m[2]);
    const to = parseAuDate(m[3]);
    const amount = parseMoney(m[4]);
    if (!from || !to || amount == null) continue;
    out.push({
      name: m[1].replace(/\s+/g, " "),
      from,
      to,
      amount,
      usage: USAGE_RE.test(m[1]),
    });
  }
  return out;
}

/**
 * Split the statement into quarterly clusters: service charges + the usage
 * charge that YVW issues with them. Period = usage dates (matches last year's
 * sheet). Payments and brought-forward are ignored because they never match
 * CHARGE_RE.
 */
export function parseYvwStatement(
  text: string,
  filename: string,
  fyEndYear: number,
): FileParseResult {
  const fy = financialYear(fyEndYear);
  const warnings: ParseWarning[] = [];
  const charges = parseCharges(text);
  if (charges.length === 0) {
    warnings.push({ level: "error", message: "YVW statement: no charge lines" });
  }

  const clusters: ChargeLine[][] = [];
  let cur: ChargeLine[] = [];
  for (const c of charges) {
    cur.push(c);
    if (c.usage) {
      clusters.push(cur);
      cur = [];
    }
  }
  if (cur.length) clusters.push(cur);

  const periodRows: PeriodRow[] = [];
  for (const cluster of clusters) {
    const usage = cluster.find((c) => c.usage);
    const from = usage?.from ?? cluster[0].from;
    const to = usage?.to ?? cluster[cluster.length - 1].to;
    const cost = cluster.reduce((s, c) => s + c.amount, 0);
    const p = prorate(cost, from, to, fy);
    periodRows.push({
      category: "water",
      label: "Yarra Valley Water",
      from: p.from,
      to: p.to,
      days: p.days,
      daysUsed: p.daysUsed,
      cost: p.cost,
      perDay: p.perDay,
      total: p.total,
      sourceFile: filename,
      layoutId: "yvw.statement",
    });
  }

  return {
    layoutId: "yvw.statement",
    label: "Yarra Valley Water statement",
    filename,
    periodRows,
    interestRows: [],
    expenses: [],
    warnings,
  };
}

export function scoreYvw(text: string): number {
  let s = 0;
  if (/Yarra\s*Valley\s*Water/i.test(text)) s += 3;
  if (/Statement\s*of\s*transactions/i.test(text) || /Yourstatement/i.test(text)) s += 2;
  if (/WaterwaysandDrainageCharge|Waterways and Drainage Charge/i.test(text)) s += 2;
  return s;
}
