import ExcelJS from "exceljs";
import { FY_MONTHS, financialYear } from "./fy.js";
import { centsToDollars } from "./money.js";
import type { Pack } from "./types.js";

function d(n: number): number {
  return Math.round(centsToDollars(n) * 100) / 100;
}

function isoDate(iso: string): Date {
  const [y, m, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

const MONEY = '"$"#,##0.00';
const DATE = "dd/mm/yyyy";
const HIGHLIGHT = "FFFFEECC";
const HIGHLIGHT_INK = "FF1B2420";

function money(cell: ExcelJS.Cell, n: number) {
  cell.value = n;
  cell.numFmt = MONEY;
}

function dateCell(cell: ExcelJS.Cell, iso: string) {
  cell.value = isoDate(iso);
  cell.numFmt = DATE;
}

function markHeadline(row: ExcelJS.Row) {
  for (const col of ["A", "B"]) {
    const cell = row.getCell(col);
    cell.font = { bold: true, color: { argb: HIGHLIGHT_INK }, size: 12 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HIGHLIGHT },
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FFC45C6A" } },
      bottom: { style: "thin", color: { argb: "FFC45C6A" } },
    };
  }
}

/** Four-tab workbook matching last year's Tax pack, with accountant figures highlighted. */
export function packToWorkbook(pack: Pack): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Kura";
  const fy = financialYear(pack.settings.fyEndYear);
  const pct = pack.housePct;

  const biz = wb.addWorksheet("Business", {
    views: [{ showGridLines: true }],
  });
  biz.getColumn(1).width = 28;
  biz.getColumn(2).width = 16;
  biz.getColumn(3).width = 8;
  biz.getColumn(4).width = 28;
  biz.getColumn(5).width = 16;

  biz.addRow(["Business Room Size", pack.settings.roomM2, "m2"]);
  biz.addRow(["Apartment Size", pack.settings.apartmentM2, "m2"]);
  const pctRow = biz.addRow(["Percentage of apartment", pct]);
  pctRow.getCell(2).numFmt = "0.00%";
  biz.addRow([]);
  biz.addRow([]);
  biz.addRow(["Running Costs (whole house)", , , "Holding Costs (whole house)"]);
  const r7 = biz.addRow([
    "Electricity",
    d(pack.running.electricity),
    ,
    "Body Corporate",
    d(pack.holding.ownersCorp),
  ]);
  money(r7.getCell(2), d(pack.running.electricity));
  money(r7.getCell(5), d(pack.holding.ownersCorp));
  const r8 = biz.addRow([
    "Water",
    d(pack.running.water),
    ,
    "Interest on loan",
    d(pack.holding.interest),
  ]);
  money(r8.getCell(2), d(pack.running.water));
  money(r8.getCell(5), d(pack.holding.interest));
  const r9 = biz.addRow([
    "Gas",
    d(pack.running.hotWater),
    ,
    "Council Rates",
    d(pack.holding.councilRates),
  ]);
  money(r9.getCell(2), d(pack.running.hotWater));
  money(r9.getCell(5), d(pack.holding.councilRates));
  const r10 = biz.addRow(["Internet", d(pack.running.internet)]);
  money(r10.getCell(2), d(pack.running.internet));
  biz.addRow([]);
  biz.addRow([]);
  const exp = biz.addRow(["Business Expenses", d(pack.expenseTotal)]);
  money(exp.getCell(2), d(pack.expenseTotal));
  markHeadline(exp);
  const inc = biz.addRow(["Business Income", d(pack.income)]);
  money(inc.getCell(2), d(pack.income));
  markHeadline(inc);
  biz.addRow([]);
  const prop = biz.addRow(["Business Property Cost", d(pack.propertyCost)]);
  money(prop.getCell(2), d(pack.propertyCost));
  markHeadline(prop);
  biz.addRow([]);
  biz.addRow([`FY ${fy.start} to ${fy.end}`]);

  const expenses = wb.addWorksheet("Expenses");
  expenses.columns = [
    { header: "Date", width: 14 },
    { header: "Amount", width: 12 },
    { header: "GST included*", width: 14 },
    { header: "Description", width: 48 },
    { header: "% Claimable", width: 14 },
    { header: "$ Claimable", width: 14 },
    { header: "Expense type", width: 22 },
    { header: "Photo reference*", width: 28 },
  ];
  for (const e of pack.expenses) {
    const row = expenses.addRow([
      isoDate(e.date),
      d(e.amount),
      e.gst == null ? "" : d(e.gst),
      e.description,
      e.claimPct,
      d(e.claimable),
      e.expenseType,
      e.photo,
    ]);
    dateCell(row.getCell(1), e.date);
    money(row.getCell(2), d(e.amount));
    if (e.gst != null) money(row.getCell(3), d(e.gst));
    row.getCell(5).numFmt = "0%";
    money(row.getCell(6), d(e.claimable));
  }

  const holding = wb.addWorksheet("Holding Costs");
  holding.getColumn(1).width = 36;
  holding.getColumn(2).width = 12;
  holding.getColumn(3).width = 14;
  holding.getColumn(4).width = 14;
  holding.getColumn(5).width = 12;
  holding.getColumn(6).width = 14;
  holding.addRow(["Owners Corp", "Days", "Cost", "Cost Per Day", "Days used", "Total Cost"]);
  for (const r of pack.periodRows.filter((r) => r.category === "owners_corp")) {
    const row = holding.addRow([
      `${r.from} to ${r.to}`,
      r.days,
      d(r.cost),
      centsToDollars(r.perDay),
      r.daysUsed,
      d(r.total),
    ]);
    money(row.getCell(3), d(r.cost));
    money(row.getCell(4), centsToDollars(r.perDay));
    money(row.getCell(6), d(r.total));
  }
  holding.addRow([]);
  holding.addRow(["Home Loan Interest", "Interest"]);
  for (const r of pack.interestRows) {
    const row = holding.addRow([isoDate(r.date), d(r.amount)]);
    dateCell(row.getCell(1), r.date);
    money(row.getCell(2), d(r.amount));
  }

  const running = wb.addWorksheet("Running Costs");
  running.getColumn(1).width = 28;
  running.getColumn(2).width = 10;
  running.getColumn(3).width = 12;
  running.getColumn(4).width = 12;
  running.getColumn(5).width = 12;
  running.getColumn(6).width = 14;

  const pushSection = (title: string, cat: "electricity" | "water" | "hot_water") => {
    running.addRow([title, "Days", "Cost", "Per Day", "Days used", "Total Cost"]);
    const rows = pack.periodRows.filter((r) => r.category === cat);
    for (const r of rows) {
      const row = running.addRow([
        `${r.from.slice(8)}/${r.from.slice(5, 7)} to ${r.to.slice(8)}/${r.to.slice(5, 7)}`,
        r.days,
        d(r.cost),
        centsToDollars(r.perDay),
        r.daysUsed,
        d(r.total),
      ]);
      money(row.getCell(3), d(r.cost));
      money(row.getCell(4), centsToDollars(r.perDay));
      money(row.getCell(6), d(r.total));
    }
    const tot = rows.reduce((s, r) => s + r.total, 0);
    const sum = running.addRow(["", "", "", "", "", d(tot)]);
    money(sum.getCell(6), d(tot));
    running.addRow([]);
  };
  pushSection("Electricity", "electricity");
  pushSection("Water", "water");
  pushSection("Gas", "hot_water");
  running.addRow(["Internet"]);
  for (const m of FY_MONTHS) {
    const row = running.addRow([m, d(pack.settings.internet[m] ?? 0)]);
    money(row.getCell(2), d(pack.settings.internet[m] ?? 0));
  }
  const inet = running.addRow(["", d(pack.running.internet)]);
  money(inet.getCell(2), d(pack.running.internet));

  return wb;
}

export async function packToXlsxBuf(pack: Pack): Promise<Buffer> {
  const wb = packToWorkbook(pack);
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
