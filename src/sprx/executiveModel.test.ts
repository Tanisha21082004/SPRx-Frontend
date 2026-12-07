import { describe, expect, it } from "vitest";
import {
  type CaptureDepartment,
  type PerformanceDepartment,
  captureTotals,
  completeSum,
  count,
  fraction,
  money,
  numeric,
  percent,
  performanceTotals,
  pipelineTopKpis,
  resolveTopKpis,
  selectedDepartment,
  sortRows,
  toExecutiveKpi,
} from "./executiveModel";

describe("top KPI resolution", () => {
  const rowA: CaptureDepartment = {
    department: "A",
    grossRevenue: 100,
    grossMargin: 20,
    captureRate: 0.1,
    missedRevenue: 80,
    written: 100,
    internal: 10,
    external: 90,
  };
  const rowB: CaptureDepartment = {
    department: "B",
    grossRevenue: null,
    grossMargin: 30,
    captureRate: null,
    missedRevenue: 20,
    written: 100,
    internal: 40,
    external: 60,
  };
  it("sums pipeline totals across departments, skipping missing values", () => {
    expect(pipelineTopKpis([rowA, rowB])).toEqual({
      revenue: 100,
      margin: 50,
      captureRate: 0.25,
      missedRevenue: 100,
      written: 200,
      internal: 50,
    });
    expect(pipelineTopKpis([]).revenue).toBeNull();
  });
  it("prefers live KPI fields and reports the source", () => {
    const live = toExecutiveKpi({
      grossRevenueInternal: 1000,
      grossMarginInternal: 250,
      captureRatePct: 40,
      missedOpportunityRevenue: 500,
      prescriptionsWritten: 10,
      prescriptionsFilledInternal: 4,
    });
    expect(resolveTopKpis(live, [rowA])).toEqual({
      revenue: 1000,
      margin: 250,
      captureRate: 0.4,
      missedRevenue: 500,
      written: 10,
      internal: 4,
      source: "kpi",
    });
  });
  it("falls back per field and marks mixed sources", () => {
    const partial = toExecutiveKpi({ grossRevenueInternal: 1000, captureRatePct: null });
    const top = resolveTopKpis(partial, [rowA, rowB]);
    expect(top.revenue).toBe(1000);
    expect(top.margin).toBe(50);
    expect(top.captureRate).toBe(0.25);
    expect(top.written).toBe(200);
    expect(top.source).toBe("mixed");
  });
  it("uses pipeline totals when the KPI record is missing, and none when nothing exists", () => {
    expect(resolveTopKpis(null, [rowA]).source).toBe("pipeline");
    expect(resolveTopKpis(null, [])).toMatchObject({ revenue: null, source: "none" });
  });
  it("rejects out-of-range live capture rates in favour of the pipeline value", () => {
    const bad = toExecutiveKpi({ captureRatePct: 140 });
    expect(resolveTopKpis(bad, [rowA]).captureRate).toBe(0.1);
  });
});

const captureA: CaptureDepartment = {
  department: "A",
  grossRevenue: 100,
  grossMargin: 20,
  captureRate: 0.1,
  missedRevenue: 80,
  written: 100,
  internal: 10,
  external: 90,
};
const performanceA: PerformanceDepartment = {
  department: "A",
  conversionRate: 0.1,
  open: 5,
  potentialRevenue: 80,
  converted: 1,
  total: 10,
  notConverted: 9,
  declined: 2,
  convertedRevenue: 30,
  grossMargin: 6,
  status: "ON-TRACK",
};

describe("executive snapshot metrics", () => {
  it("weights capture by prescriptions written rather than averaging department percentages", () => {
    const result = captureTotals([
      captureA,
      { ...captureA, department: "B", written: 10, internal: 9, captureRate: 0.9 },
    ]);
    expect(result.captureRate).toBeCloseTo(19 / 110);
    expect(result.captureRate).not.toBe(0.5);
    expect(result.revenue).toBe(200);
    expect(result.margin).toBe(40);
    expect(result.missedRevenue).toBe(160);
  });
  it("weights program conversions by opportunity counts", () => {
    const totals = performanceTotals([
      performanceA,
      { ...performanceA, department: "B", total: 90, converted: 81, conversionRate: 0.9 },
    ]);
    expect(totals.conversionRate).toBe(0.82);
    expect(totals.converted).toBe(82);
    expect(totals.open).toBe(10);
    expect(totals.declined).toBe(4);
    expect(totals.notConverted).toBe(18);
  });
  it("keeps not converted and declined separate without adding declined twice", () => {
    const totals = performanceTotals([performanceA]);
    expect(totals.notConverted).toBe(9);
    expect(totals.declined).toBe(2);
  });
  it("does not turn missing/empty source data into zero-valued KPIs", () => {
    expect(captureTotals([]).revenue).toBeNull();
    expect(performanceTotals([]).converted).toBeNull();
    expect(completeSum([100, null])).toBeNull();
    expect(completeSum([100, NaN])).toBeNull();
    expect(completeSum([0, 0])).toBe(0);
    expect(captureTotals([{ ...captureA, grossRevenue: null }]).revenue).toBeNull();
  });
  it("handles decimal strings and invalid optional source values", () => {
    expect(numeric("0.12500000")).toBe(0.125);
    expect(numeric("0")).toBe(0);
    for (const value of [undefined, null, "", " ", "bad", Infinity, true]) {
      expect(numeric(value)).toBeNull();
    }
  });
  it("handles zero denominators and invalid counts without NaN or Infinity", () => {
    expect(fraction(0, 0)).toBeNull();
    expect(fraction(null, 10)).toBeNull();
    expect(fraction(11, 10)).toBeNull();
    expect(fraction(-1, 10)).toBeNull();
    expect(fraction(0, 10)).toBe(0);
    expect(fraction(10, 10)).toBe(1);
  });
  it("renders rates using their explicit fractional source units", () => {
    expect(percent(1)).toBe("100%");
    expect(percent(0)).toBe("0%");
    expect(percent(0.125)).toBe("12.5%");
    expect(percent(null)).toBe("—");
    expect(percent(50)).toBe("—");
    expect(money(null)).toBe("—");
    expect(count(0)).toBe("0");
    expect(money(1000)).toBe("$1K");
  });
  it("selects the lowest conversion department initially and honors a valid user selection", () => {
    const rows = [{ ...performanceA, department: "B", conversionRate: 0.8 }, performanceA];
    expect(selectedDepartment(rows, null)?.department).toBe("A");
    expect(selectedDepartment(rows, "B")?.department).toBe("B");
    expect(selectedDepartment(rows, "removed")?.department).toBe("A");
    expect(selectedDepartment([], null)).toBeNull();
  });
  it("sorts numeric columns with nulls last in either direction without mutating data", () => {
    const rows = [
      { ...captureA, department: "missing", grossRevenue: null },
      { ...captureA, department: "higher", grossRevenue: 200 },
      captureA,
    ];
    expect(sortRows(rows, "grossRevenue", "asc").map((r) => r.department)).toEqual([
      "A",
      "higher",
      "missing",
    ]);
    expect(sortRows(rows, "grossRevenue", "desc").map((r) => r.department)).toEqual([
      "higher",
      "A",
      "missing",
    ]);
    expect(rows[0].department).toBe("missing");
  });
});
