import { describe, expect, it } from "vitest";
import {
  type FinancialGroup,
  summarizeCounselingYtd,
  summarizeFinancialYtd,
  ytdPeriod,
} from "./directYtdMetrics";

const period = { start: "2026-01-01", end: "2026-11-30" };
const internal: FinancialGroup = {
  $group: { department: "Oncology", pharmacyType: "INTERNAL" },
  $count: 2,
  payerPaidAmount: { sum: 1000 },
  patientCopayCollected: { sum: 50 },
  grossMargin: { sum: 200 },
};
const external: FinancialGroup = {
  $group: { department: "Oncology", pharmacyType: "EXTERNAL" },
  $count: 3,
  payerPaidAmount: { sum: 9999 },
  grossMargin: { sum: 999 },
  wacMissedOpportunity: { sum: 5000 },
};
describe("direct Financial Transaction YTD metrics", () => {
  it("uses internal payer + copay, internal margin, internal/all capture and external missed revenue", () => {
    expect(summarizeFinancialYtd([internal, external], 5).top).toEqual({
      revenue: 1050,
      margin: 200,
      captureRate: 0.4,
      missedRevenue: 5000,
      written: 5,
      internal: 2,
    });
  });
  it("reflects incremental data on the next source response with no executive snapshot", () => {
    const before = summarizeFinancialYtd([internal, external], 5);
    const after = summarizeFinancialYtd(
      [
        internal,
        external,
        {
          ...internal,
          $group: { department: "Cardiology", pharmacyType: " internal " },
          $count: 1,
        },
      ],
      6,
    );
    expect(after.top.revenue).toBe(before.top.revenue + 1050);
    expect(after.top.margin).toBe(before.top.margin + 200);
    expect(after.top.captureRate).toBe(0.5);
    expect(after.rows.map((r) => r.department)).toEqual(["Cardiology", "Oncology"]);
  });
  it("includes unknown/null pharmacy types in the denominator without inventing internal revenue", () => {
    const result = summarizeFinancialYtd([internal, { $group: {}, $count: 2 }], 4);
    expect(result.top.captureRate).toBe(0.5);
    expect(result.rows.find((r) => r.department === "Unknown")?.written).toBe(2);
  });
  it("fails closed on missing groups or truncated aggregations", () => {
    expect(() => summarizeFinancialYtd([internal], 3)).toThrow("incomplete");
  });
  it("shows true zeros on an empty source, but an undefined rate for zero prescriptions", () => {
    expect(summarizeFinancialYtd([], 0).top).toEqual({
      revenue: 0,
      margin: 0,
      missedRevenue: 0,
      written: 0,
      internal: 0,
      captureRate: null,
    });
  });
});

describe("Counseling Session YTD metrics", () => {
  it("preserves the UTC year boundaries and rolls over at New Year", () => {
    expect(ytdPeriod(new Date("2027-01-01T00:00:00Z"))).toEqual({
      start: "2027-01-01",
      end: "2027-01-01",
    });
    expect(ytdPeriod(new Date("2026-12-31T23:59:59Z"))).toEqual({
      start: "2026-01-01",
      end: "2026-12-31",
    });
  });
  it("counts distinct YTD sessions, including pending in not converted, excluding invalid/prior/future dates", () => {
    const rows = [
      { counselingId: "1", counselingDate: "2026-01-01", outcome: " converted ", mrn: 1 },
      { counselingId: "2", counselingDate: "2026-11-30", outcome: "DECLINED", mrn: 2 },
      { counselingId: "3", counselingDate: "2026-02-03", outcome: "LIKELY CONVERTED", mrn: 3 },
      { counselingId: "4", counselingDate: "2026-02-03", outcome: null },
      { counselingId: "5", counselingDate: "2025-12-31", outcome: "CONVERTED" },
      { counselingId: "6", counselingDate: "2026-12-01", outcome: "CONVERTED" },
      { counselingId: "7", counselingDate: null, outcome: "CONVERTED" },
    ];
    expect(summarizeCounselingYtd([...rows, rows[0]], period)).toEqual({
      converted: 1,
      declined: 1,
      notConverted: 3,
      totalSessions: 4,
      convertedMrns: [1],
    });
  });
  it("updates counts when the actual session outcome changes and deduplicates converted MRNs for revenue", () => {
    const first = {
      counselingId: "1",
      counselingDate: "2026-11-30",
      outcome: "LIKELY CONVERTED",
      mrn: 1,
    };
    expect(summarizeCounselingYtd([first], period).converted).toBe(0);
    expect(
      summarizeCounselingYtd(
        [
          { ...first, outcome: "CONVERTED" },
          {
            ...first,
            counselingId: "2",
            outcome: "CONVERTED",
          },
        ],
        period,
      ),
    ).toEqual({ converted: 2, declined: 0, notConverted: 0, totalSessions: 2, convertedMrns: [1] });
  });
});
