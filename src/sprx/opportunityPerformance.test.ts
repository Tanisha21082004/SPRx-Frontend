import { describe, expect, it } from "vitest";
import {
  parseOpportunityPerformance,
  resolveCaptureRows,
  resolvePerformanceRows,
  toExecutiveKpi,
} from "./executiveModel";

const row = {
  department: "Oncology",
  open: 2,
  converted: 1,
  declined: 1,
  total: 4,
  notConverted: 3,
  conversionRate: 0.25,
  convertedLabel: "1/4",
  estimatedPotentialRevenue: 150,
};
const section = (rows: unknown[] = [row]) =>
  JSON.stringify({
    opportunityDepartmentPerformance: {
      source: "opportunity-counseling-v1",
      schemaVersion: 1,
      rows,
    },
  });

describe("Opportunity + Counseling Session performance source", () => {
  it("uses only the new versioned result, even if old appointment totals disagree", () => {
    const snapshot = toExecutiveKpi({
      departmentMetricsJson: JSON.stringify([
        { ...row, converted: 999, open: 999, captureGrossRevenue: 123 },
      ]),
      programTotalsJson: section(),
    });
    const result = resolvePerformanceRows(snapshot, []);
    expect(result.source).toBe("kpi");
    expect(result.rows[0]).toMatchObject({
      open: 2,
      converted: 1,
      declined: 1,
      potentialRevenue: 150,
      conversionRate: 0.25,
    });
    expect(resolveCaptureRows(snapshot, []).rows[0].grossRevenue).toBe(123);
  });
  it.each([
    undefined,
    "bad",
    "[]",
    "{}",
    JSON.stringify({
      opportunityDepartmentPerformance: { source: "appointment", schemaVersion: 1, rows: [row] },
    }),
  ])("does not treat legacy/malformed results as the requested source: %s", (raw) => {
    expect(parseOpportunityPerformance(raw)).toBeNull();
    expect(resolvePerformanceRows(toExecutiveKpi({ programTotalsJson: raw }), [])).toEqual({
      rows: [],
      source: "none",
    });
  });
  it("an authoritative empty result stays empty", () => {
    const snapshot = toExecutiveKpi({
      programTotalsJson: section([]),
      departmentMetricsJson: JSON.stringify([row]),
    });
    expect(resolvePerformanceRows(snapshot, [])).toEqual({ rows: [], source: "kpi" });
  });
  it("never fills unavailable money or counts with legacy pipeline values", () => {
    const snapshot = toExecutiveKpi({
      programTotalsJson: section([{ ...row, estimatedPotentialRevenue: null }]),
    });
    const fallback = { department: "Oncology", potentialRevenue: 999 } as Parameters<
      typeof resolvePerformanceRows
    >[1][number];
    expect(resolvePerformanceRows(snapshot, [fallback]).rows[0].potentialRevenue).toBeNull();
  });
});
