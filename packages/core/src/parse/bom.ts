import { parseMoney } from "../money.js";
import { financialYear, inFy, parseAuDate } from "../fy.js";
import type { FileParseResult, InterestRow, ParseWarning } from "../types.js";

/** `17 Jul2025  INTEREST1,297.34562,286.85` — year glued to month, amount glued to INTEREST. */
const INTEREST_RE =
  /(\d{1,2}\s+[A-Za-z]{3,9})\s*(\d{4})\s+INTEREST(?!\s+RATE)([0-9,]+\.\d{2})/g;

export function scoreBom(text: string): number {
  let s = 0;
  if (/bankofmelbourne\.com\.au/i.test(text)) s += 3;
  if (/Statement of Account/i.test(text) && /HOME LOAN/i.test(text)) s += 2;
  if (/Loan Acct Number/i.test(text)) s += 1;
  if (/\bINTEREST\b/.test(text) && /Interest Charge/i.test(text)) s += 1;
  return s;
}

export function parseBomLoan(
  text: string,
  filename: string,
  fyEndYear: number,
): FileParseResult {
  const fy = financialYear(fyEndYear);
  const warnings: ParseWarning[] = [];
  const interestRows: InterestRow[] = [];
  for (const m of text.matchAll(INTEREST_RE)) {
    const date = parseAuDate(`${m[1]} ${m[2]}`);
    const amount = parseMoney(m[3]);
    if (!date || amount == null) continue;
    if (!inFy(date, fy)) continue;
    interestRows.push({
      date,
      amount,
      sourceFile: filename,
      layoutId: "bom.home_loan",
    });
  }
  if (interestRows.length === 0) {
    warnings.push({
      level: "info",
      message: "Bank of Melbourne: no INTEREST lines in this FY (settlement statements are fine)",
    });
  }
  return {
    layoutId: "bom.home_loan",
    label: "Bank of Melbourne home loan",
    filename,
    periodRows: [],
    interestRows,
    expenses: [],
    warnings,
  };
}
