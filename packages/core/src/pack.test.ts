import { describe, expect, it } from "vitest";
import { dollarsToCents } from "./money.js";
import { applyFy, buildPack, defaultSettings } from "./pack.js";
import type { PeriodRow } from "./types.js";

const bill = (over: Partial<PeriodRow>): PeriodRow => ({
  category: "electricity",
  label: "Origin electricity",
  from: "2024-06-05",
  to: "2024-09-04",
  days: 92,
  daysUsed: 92,
  cost: dollarsToCents(225.57),
  perDay: 0,
  total: dollarsToCents(225.57),
  sourceFile: "e.pdf",
  layoutId: "origin.electricity",
  ...over,
});

describe("applyFy", () => {
  it("re-prorates the same bill when the FY changes", () => {
    const fy25 = applyFy([bill({ daysUsed: 999, total: 1 })], 2025);
    expect(fy25[0]?.daysUsed).toBe(66);
    expect(fy25[0]?.total).toBe(dollarsToCents(161.82));

    const fy26 = applyFy([bill({ daysUsed: 999, total: 1 })], 2026);
    expect(fy26).toHaveLength(0);
  });
});

describe("buildPack FY switch", () => {
  it("drops interest and expenses outside the selected FY", () => {
    const raw = {
      periodRows: [] as PeriodRow[],
      interestRows: [
        { date: "2025-07-17" as const, amount: 10000, sourceFile: "a", layoutId: "bom.home_loan" as const },
        { date: "2024-07-17" as const, amount: 20000, sourceFile: "a", layoutId: "bom.home_loan" as const },
      ],
      expenses: [
        {
          date: "2025-08-05",
          amount: 1000,
          gst: null,
          description: "in",
          claimPct: 1,
          claimable: 1000,
          expenseType: "All other expenses",
          photo: "",
        },
        {
          date: "2024-08-05",
          amount: 2000,
          gst: null,
          description: "out",
          claimPct: 1,
          claimable: 2000,
          expenseType: "All other expenses",
          photo: "",
        },
      ],
    };
    const pack26 = buildPack({ settings: defaultSettings(2026), ...raw });
    expect(pack26.holding.interest).toBe(10000);
    expect(pack26.expenseTotal).toBe(1000);

    const pack25 = buildPack({
      settings: { ...defaultSettings(2025), fyEndYear: 2025 },
      ...raw,
    });
    expect(pack25.holding.interest).toBe(20000);
    expect(pack25.expenseTotal).toBe(2000);
  });
});
