import { FY_MONTHS, financialYear, inFy, prorate, type FyMonth } from "./fy.js";
import { dollarsToCents, roundCents, type Cents } from "./money.js";
import type {
  ExpenseRow,
  InterestRow,
  Pack,
  PeriodRow,
  Settings,
} from "./types.js";

export function defaultInternet(perMonth: Cents = dollarsToCents(95)): Record<FyMonth, Cents> {
  const out = {} as Record<FyMonth, Cents>;
  for (const m of FY_MONTHS) out[m] = perMonth;
  return out;
}

export function defaultSettings(fyEndYear: number): Settings {
  return {
    fyEndYear,
    roomM2: 9.455,
    apartmentM2: 90,
    income: 0,
    internet: defaultInternet(),
  };
}

export function housePct(settings: Settings): number {
  if (!settings.apartmentM2) return 0;
  return settings.roomM2 / settings.apartmentM2;
}

function sumCat(rows: PeriodRow[], cat: PeriodRow["category"]): Cents {
  return rows.filter((r) => r.category === cat).reduce((s, r) => s + r.total, 0);
}

/** Collapse same category+from+to (e.g. OC levy + later adjustment). */
export function mergePeriodRows(rows: PeriodRow[]): PeriodRow[] {
  const map = new Map<string, PeriodRow>();
  for (const r of rows) {
    const key = `${r.category}|${r.from}|${r.to}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...r });
      continue;
    }
    const cost = prev.cost + r.cost;
    map.set(key, {
      ...prev,
      cost,
      perDay: prev.days ? cost / prev.days : 0,
      total: prev.total + r.total,
      sourceFile: prev.sourceFile === r.sourceFile
        ? prev.sourceFile
        : `${prev.sourceFile}; ${r.sourceFile}`,
    });
  }
  return [...map.values()];
}

/** Re-slice stored bill periods against the selected FY. */
export function applyFy(rows: PeriodRow[], fyEndYear: number): PeriodRow[] {
  const fy = financialYear(fyEndYear);
  return rows
    .map((r) => {
      const p = prorate(r.cost, r.from, r.to, fy);
      return {
        ...r,
        days: p.days,
        daysUsed: p.daysUsed,
        perDay: p.perDay,
        total: p.total,
      };
    })
    .filter((r) => r.daysUsed > 0);
}

export function buildPack(opts: {
  settings: Settings;
  periodRows: PeriodRow[];
  interestRows: InterestRow[];
  expenses: ExpenseRow[];
}): Pack {
  const { settings } = opts;
  const fy = financialYear(settings.fyEndYear);
  const periodRows = applyFy(mergePeriodRows(opts.periodRows), settings.fyEndYear);
  const interestRows = opts.interestRows.filter((r) => inFy(r.date, fy));
  const expenses = opts.expenses.filter((e) => inFy(e.date, fy));
  const internetTotal = FY_MONTHS.reduce((s, m) => s + (settings.internet[m] ?? 0), 0);
  const electricity = sumCat(periodRows, "electricity");
  const water = sumCat(periodRows, "water");
  const hotWater = sumCat(periodRows, "hot_water");
  const ownersCorp = sumCat(periodRows, "owners_corp");
  const councilRates = sumCat(periodRows, "council_rates");
  const interest = interestRows.reduce((s, r) => s + r.amount, 0);
  const runningTotal = electricity + water + hotWater + internetTotal;
  const holdingTotal = ownersCorp + interest + councilRates;
  const pct = housePct(settings);
  const propertyCost = roundCents((runningTotal + holdingTotal) * pct);
  const expenseTotal = expenses.reduce((s, e) => s + e.claimable, 0);

  return {
    settings,
    housePct: pct,
    periodRows,
    interestRows,
    expenses,
    running: {
      electricity,
      water,
      hotWater,
      internet: internetTotal,
      total: runningTotal,
    },
    holding: {
      ownersCorp,
      interest,
      councilRates,
      total: holdingTotal,
    },
    propertyCost,
    expenseTotal,
    income: settings.income,
  };
}
