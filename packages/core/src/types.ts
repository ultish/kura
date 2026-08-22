import type { Cents } from "./money.js";
import type { FyMonth, IsoDate } from "./fy.js";

export type LayoutId =
  | "origin.electricity"
  | "origin.hot_water"
  | "yvw.statement"
  | "bom.home_loan"
  | "boroondara.rates"
  | "jason.owners_corp"
  | "ato.mydeductions"
  | "unknown";

export type Category =
  | "electricity"
  | "hot_water"
  | "water"
  | "internet"
  | "loan_interest"
  | "council_rates"
  | "owners_corp";

export type PeriodRow = {
  category: Category;
  label: string;
  from: IsoDate;
  to: IsoDate;
  days: number;
  daysUsed: number;
  cost: Cents;
  perDay: number;
  total: Cents;
  sourceFile: string;
  layoutId: LayoutId;
  notes?: string;
};

export type InterestRow = {
  date: IsoDate;
  amount: Cents;
  sourceFile: string;
  layoutId: LayoutId;
};

export type ExpenseRow = {
  date: IsoDate;
  amount: Cents;
  gst: Cents | null;
  description: string;
  claimPct: number;
  claimable: Cents;
  expenseType: string;
  photo: string;
};

export type ParseWarning = { level: "info" | "warn" | "error"; message: string };

export type DetectResult = {
  layoutId: LayoutId;
  label: string;
  score: number;
};

export type FileParseResult = {
  layoutId: LayoutId;
  label: string;
  filename: string;
  periodRows: PeriodRow[];
  interestRows: InterestRow[];
  expenses: ExpenseRow[];
  warnings: ParseWarning[];
};

export type Settings = {
  fyEndYear: number;
  roomM2: number;
  apartmentM2: number;
  income: Cents;
  internet: Record<FyMonth, Cents>;
};

export type Pack = {
  settings: Settings;
  housePct: number;
  periodRows: PeriodRow[];
  interestRows: InterestRow[];
  expenses: ExpenseRow[];
  running: {
    electricity: Cents;
    water: Cents;
    hotWater: Cents;
    internet: Cents;
    total: Cents;
  };
  holding: {
    ownersCorp: Cents;
    interest: Cents;
    councilRates: Cents;
    total: Cents;
  };
  propertyCost: Cents;
  expenseTotal: Cents;
  income: Cents;
};
