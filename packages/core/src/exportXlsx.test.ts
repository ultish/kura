import { describe, expect, it } from "vitest";
import { packToWorkbook } from "./exportXlsx.js";
import { defaultSettings } from "./pack.js";

const emptyPack = {
  settings: defaultSettings(2026),
  housePct: 0.1,
  periodRows: [],
  interestRows: [
    {
      date: "2025-07-17" as const,
      amount: 129734,
      sourceFile: "loan.pdf",
      layoutId: "bom.home_loan" as const,
    },
  ],
  expenses: [],
  running: { electricity: 0, water: 0, hotWater: 0, internet: 0, total: 0 },
  holding: { ownersCorp: 0, interest: 129734, councilRates: 0, total: 129734 },
  propertyCost: 257607,
  expenseTotal: 347481,
  income: 5469700,
};

describe("packToWorkbook", () => {
  it("formats home-loan interest as dd/mm/yyyy", () => {
    const wb = packToWorkbook(emptyPack);
    const ws = wb.getWorksheet("Holding Costs")!;
    const cell = ws.getCell("A4");
    expect(cell.numFmt).toBe("dd/mm/yyyy");
    expect((cell.value as Date).toISOString().slice(0, 10)).toBe("2025-07-17");
  });

  it("highlights accountant figures with $ format", () => {
    const wb = packToWorkbook(emptyPack);
    const ws = wb.getWorksheet("Business")!;
    const expenses = ws.getCell("B13");
    const income = ws.getCell("B14");
    const property = ws.getCell("B16");
    expect(expenses.value).toBe(3474.81);
    expect(income.value).toBe(54697);
    expect(property.value).toBe(2576.07);
    for (const cell of [expenses, income, property]) {
      expect(cell.numFmt).toBe('"$"#,##0.00');
      expect(cell.font?.bold).toBe(true);
      expect(cell.fill).toMatchObject({ fgColor: { argb: "FFFFEECC" } });
    }
  });
});
