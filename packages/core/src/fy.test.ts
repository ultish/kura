import { describe, expect, it } from "vitest";
import { daysInclusive, financialYear, overlapDays, parseAuDate, prorate } from "./fy.js";
import { dollarsToCents } from "./money.js";

describe("fy", () => {
  it("AU FY 2025–26", () => {
    const fy = financialYear(2026);
    expect(fy.start).toBe("2025-07-01");
    expect(fy.end).toBe("2026-06-30");
    expect(fy.label).toBe("25/26");
  });

  it("parses bill dates", () => {
    expect(parseAuDate("05 Jun 2024")).toBe("2024-06-05");
    expect(parseAuDate("24/04/25")).toBe("2025-04-24");
    expect(parseAuDate("01/10/2025")).toBe("2025-10-01");
    expect(parseAuDate("1 July 2025")).toBe("2025-07-01");
  });

  it("prorates the first electricity bill the way last year's sheet did", () => {
    const fy = financialYear(2025);
    const p = prorate(dollarsToCents(225.57), "2024-06-05", "2024-09-04", fy);
    expect(p.days).toBe(92);
    expect(p.daysUsed).toBe(66);
    expect(p.total).toBe(dollarsToCents(161.82));
  });

  it("inclusive overlap", () => {
    expect(daysInclusive("2024-06-05", "2024-09-04")).toBe(92);
    expect(overlapDays("2025-04-01", "2025-09-30", "2025-07-01", "2026-06-30")).toBe(92);
  });
});
