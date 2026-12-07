import { describe, expect, it } from "vitest";
import {
  type CaptureDepartment,
  type PerformanceDepartment,
  resolvePerformanceRows,
  selectableDepartmentRows,
  selectedDepartment,
  toExecutiveKpi,
} from "./executiveModel";

const capture = (department: string): CaptureDepartment => ({
  department,
  grossRevenue: 100,
  grossMargin: 20,
  captureRate: 0.5,
  missedRevenue: 200,
  written: 2,
  internal: 1,
  external: 1,
});
const performance = (department: string): PerformanceDepartment => ({
  department,
  open: 1,
  converted: 1,
  declined: 0,
  total: 2,
  notConverted: 1,
  potentialRevenue: 100,
  conversionRate: 0.5,
  convertedRevenue: null,
  grossMargin: null,
  status: null,
});

describe("department selection independent of performance availability", () => {
  it("includes capture-only Rheumatology and preserves its selection", () => {
    const rows = selectableDepartmentRows([capture("Rheumatology")], [performance("Oncology")]);
    expect(rows.map((row) => row.department)).toEqual(["Oncology", "Rheumatology"]);
    const focus = selectedDepartment(rows, "Rheumatology");
    expect(focus?.department).toBe("Rheumatology");
    expect(focus?.conversionRate).toBeNull();
    expect(focus?.open).toBeNull();
    expect(focus?.potentialRevenue).toBeNull();
  });
  it("deduplicates shared names and retains authoritative performance", () => {
    const real = performance("Oncology");
    const rows = selectableDepartmentRows([capture("Oncology")], [real]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toBe(real);
  });
  it("still allows selection with no performance records at all", () => {
    const rows = selectableDepartmentRows([capture("Rheumatology")], []);
    expect(selectedDepartment(rows, "Rheumatology")?.department).toBe("Rheumatology");
  });
  it("keeps empty data empty without inventing departments", () => {
    expect(selectedDepartment(selectableDepartmentRows([], []), null)).toBeNull();
  });
  it("preserves Counseling Session source labels and null opportunity estimates", () => {
    const snapshot = toExecutiveKpi({
      programTotalsJson: JSON.stringify({
        opportunityDepartmentPerformance: {
          source: "opportunity-counseling-v1",
          schemaVersion: 1,
          rows: [
            {
              department: "Rheumatology",
              converted: 4,
              declined: 0,
              total: 4,
              conversionRate: 1,
              open: null,
              estimatedPotentialRevenue: null,
              metricSource: "Latest Counseling Session per MRN",
            },
          ],
        },
      }),
    });
    const row = resolvePerformanceRows(snapshot, []).rows[0];
    expect(row.metricSource).toBe("Latest Counseling Session per MRN");
    expect(row.conversionRate).toBe(1);
    expect(row.open).toBeNull();
    expect(row.potentialRevenue).toBeNull();
  });
});
