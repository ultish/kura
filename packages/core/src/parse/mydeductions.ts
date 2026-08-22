import { parse } from "csv-parse/sync";
import { parseMoney } from "../money.js";
import { financialYear, inFy, parseAuDate } from "../fy.js";
import type { ExpenseRow, FileParseResult, ParseWarning } from "../types.js";

function claimPct(raw: string): number {
  const n = Number(String(raw).replace(/%/g, "").trim());
  if (!Number.isFinite(n)) return 1;
  return n > 1 ? n / 100 : n;
}

export function scoreMydeductions(text: string, filename: string): number {
  let s = 0;
  if (/myDeduction/i.test(filename) || /ATO_myDeductions/i.test(filename)) s += 3;
  if (/ATO app - myDeductions/i.test(text)) s += 3;
  if (/% Claimable/i.test(text) && /Photo reference/i.test(text)) s += 2;
  return s;
}

function bodyFrom(csv: string): string {
  const lines = csv.split(/\r?\n/);
  const idx = lines.findIndex((l) => /Uploaded\s*,\s*Type\s*,\s*Status/i.test(l));
  if (idx < 0) return csv;
  return lines.slice(idx).join("\n");
}

export function parseMydeductions(
  csv: string,
  filename: string,
  fyEndYear: number,
): FileParseResult {
  const fy = financialYear(fyEndYear);
  const warnings: ParseWarning[] = [];
  const expenses: ExpenseRow[] = [];

  let records: Record<string, string>[] = [];
  try {
    records = parse(bodyFrom(csv), {
      columns: true,
      skip_empty_lines: true,
      relax_quotes: true,
      relax_column_count: true,
      bom: true,
    }) as Record<string, string>[];
  } catch (err) {
    warnings.push({
      level: "error",
      message: `myDeductions CSV: ${err instanceof Error ? err.message : "parse failed"}`,
    });
    return empty(filename, warnings);
  }

  for (const row of records) {
    const dateRaw = row.Date ?? row.date;
    const type = row.Type ?? "";
    if (!dateRaw) continue;
    if (type && !/business/i.test(type)) continue;
    const date = parseAuDate(String(dateRaw).split(" ")[0]);
    if (!date) continue;
    if (!inFy(date, fy)) continue;
    const amount = parseMoney(String(row.Amount ?? ""));
    if (amount == null) continue;
    const gst = parseMoney(String(row["GST included*"] ?? row["GST included"] ?? "")) ;
    const pct = claimPct(String(row["% Claimable"] ?? "100"));
    const desc = String(row.Description ?? "").replace(/\s+/g, " ").trim();
    expenses.push({
      date,
      amount,
      gst,
      description: desc,
      claimPct: pct,
      claimable: Math.round(amount * pct),
      expenseType: String(row["Expense type"] ?? "All other expenses"),
      photo: String(row["Photo reference*"] ?? row["Photo reference"] ?? ""),
    });
  }

  if (expenses.length === 0) {
    warnings.push({
      level: "warn",
      message: "myDeductions: no Business rows in this FY",
    });
  }

  return {
    layoutId: "ato.mydeductions",
    label: "ATO myDeductions",
    filename,
    periodRows: [],
    interestRows: [],
    expenses,
    warnings,
  };
}

function empty(filename: string, warnings: ParseWarning[]): FileParseResult {
  return {
    layoutId: "ato.mydeductions",
    label: "ATO myDeductions",
    filename,
    periodRows: [],
    interestRows: [],
    expenses: [],
    warnings,
  };
}
