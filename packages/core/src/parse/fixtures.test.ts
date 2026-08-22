import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dollarsToCents } from "../money.js";
import { parseUpload } from "./index.js";

const TAX = "/Users/jxhui/Documents/tax";
const have = existsSync(TAX);

describe.skipIf(!have)("real bill fixtures", () => {
  it("Origin electricity FY24/25 totals match last year's sheet costs", async () => {
    const dir = `${TAX}/2025/business/household`;
    const files = [
      "electricity-24sept.pdf",
      "electricity-24dec.pdf",
      "electricity-25mar.pdf",
      "electricity-25jun.pdf",
    ];
    const costs: number[] = [];
    for (const f of files) {
      const r = await parseUpload({
        buf: readFileSync(`${dir}/${f}`),
        filename: f,
        fyEndYear: 2025,
      });
      expect(r.layoutId).toBe("origin.electricity");
      expect(r.periodRows).toHaveLength(1);
      costs.push(r.periodRows[0].cost);
    }
    expect(costs).toEqual([
      dollarsToCents(225.57),
      dollarsToCents(196.97),
      dollarsToCents(299.24),
      dollarsToCents(234.88),
    ]);
    expect(
      (await parseUpload({
        buf: readFileSync(`${dir}/electricity-24sept.pdf`),
        filename: "electricity-24sept.pdf",
        fyEndYear: 2025,
      })).periodRows[0].daysUsed,
    ).toBe(66);
  });

  it("Origin hot water labelled gas", async () => {
    const r = await parseUpload({
      buf: readFileSync(`${TAX}/2025/business/household/gas-24jul.pdf`),
      filename: "gas-24jul.pdf",
      fyEndYear: 2025,
    });
    expect(r.layoutId).toBe("origin.hot_water");
    expect(r.periodRows[0].cost).toBe(dollarsToCents(159.64));
    expect(r.periodRows[0].from).toBe("2024-05-27");
    expect(r.periodRows[0].to).toBe("2024-07-22");
  });

  it.skipIf(!existsSync(`${TAX}/2026/homeloan`))("BOM INTEREST lines for FY25/26", async () => {
    const files = readdirSync(`${TAX}/2026/homeloan`).filter((f) =>
      f.toLowerCase().endsWith(".pdf"),
    );
    let total = 0;
    for (const f of files) {
      const r = await parseUpload({
        buf: readFileSync(`${TAX}/2026/homeloan/${f}`),
        filename: f,
        fyEndYear: 2026,
      });
      expect(r.layoutId).toBe("bom.home_loan");
      total += r.interestRows.reduce((s, x) => s + x.amount, 0);
    }
    expect(total).toBe(dollarsToCents(14262.39));
  });

  it.skipIf(
    !existsSync(`${TAX}/2026/council-rates/JimmyHui_notice_516043125_export.pdf`),
  )("Boroondara rates 2025-26", async () => {
    const r = await parseUpload({
      buf: readFileSync(
        `${TAX}/2026/council-rates/JimmyHui_notice_516043125_export.pdf`,
      ),
      filename: "rates.pdf",
      fyEndYear: 2026,
    });
    expect(r.layoutId).toBe("boroondara.rates");
    expect(r.periodRows[0].cost).toBe(dollarsToCents(1383.35));
    expect(r.periodRows[0].daysUsed).toBe(r.periodRows[0].days);
  });

  it.skipIf(!existsSync(`${TAX}/2026/owners-corporation`))(
    "Jason OC three notices cover FY25/26 halves",
    async () => {
    const dir = `${TAX}/2026/owners-corporation`;
    const files = readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".pdf"));
    const rows = [];
    for (const f of files) {
      const r = await parseUpload({
        buf: readFileSync(`${dir}/${f}`),
        filename: f,
        fyEndYear: 2026,
      });
      expect(r.layoutId).toBe("jason.owners_corp");
      rows.push(...r.periodRows);
    }
    const { mergePeriodRows } = await import("../pack.js");
    const merged = mergePeriodRows(rows);
    const byPeriod = Object.fromEntries(merged.map((r) => [`${r.from}:${r.to}`, r]));
    expect(byPeriod["2025-04-01:2025-09-30"]?.cost).toBe(dollarsToCents(2010.4));
    expect(byPeriod["2025-04-01:2025-09-30"]?.daysUsed).toBe(92);
    expect(byPeriod["2025-10-01:2026-03-31"]?.cost).toBe(dollarsToCents(2121.23));
    expect(byPeriod["2026-04-01:2026-09-30"]?.daysUsed).toBe(91);
  });

  it.skipIf(
    !existsSync(`${TAX}/2026/water/statemt_5042631074_010725-300626.pdf`),
  )("YVW annual statement clusters and prorates", async () => {
    const r = await parseUpload({
      buf: readFileSync(
        `${TAX}/2026/water/statemt_5042631074_010725-300626.pdf`,
      ),
      filename: "statemt.pdf",
      fyEndYear: 2026,
    });
    expect(r.layoutId).toBe("yvw.statement");
    expect(r.periodRows.length).toBeGreaterThanOrEqual(4);
    const first = r.periodRows[0];
    expect(first.from).toBe("2025-04-24");
    expect(first.to).toBe("2025-07-22");
    expect(first.cost).toBe(dollarsToCents(256.94));
  });

  it("myDeductions FY24/25", async () => {
    const r = await parseUpload({
      buf: readFileSync(
        `${TAX}/2025/business/expenses/ATO_myDeductions_(2025-08-02_20-35)/myDeductionExpenses.csv`,
      ),
      filename: "myDeductionExpenses.csv",
      fyEndYear: 2025,
    });
    expect(r.layoutId).toBe("ato.mydeductions");
    const iphone = r.expenses.find((e) => /^iPhone\s*$/i.test(e.description));
    expect(iphone?.claimPct).toBe(0.6);
    expect(iphone?.claimable).toBe(dollarsToCents(838.2));
    expect(r.expenses.length).toBeGreaterThan(40);
  });
});
