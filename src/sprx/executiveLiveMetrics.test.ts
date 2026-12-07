import type { Client } from "@osdk/client";
import { describe, expect, it, vi } from "vitest";
import {
  type CaptureDepartment,
  type ExecutiveKpiSnapshot,
  type PerformanceDepartment,
  parseDepartmentMetrics,
  parseProgramTotals,
  resolveCaptureRows,
  resolvePerformanceRows,
  resolveProgramSummary,
  toExecutiveKpi,
} from "./executiveModel";
import { EXECUTIVE_KPI_QUERY_OPTIONS, fetchExecutiveKpi } from "./useExecutiveData";

const cardiology = {
  department: "Cardiology",
  open: 7,
  converted: 13,
  declined: 2,
  total: 22,
  notConverted: 9,
  conversionRate: 0.5909,
  conversionRatePct: 59.09,
  status: "ON-TRACK",
  convertedLabel: "13/22",
  estimatedPotentialRevenue: 95.92,
  revenueFromConverted: 71790.6,
  grossMargin: 18737.35,
  prescriptionsWritten: 776,
  prescriptionsFilledInternal: 342,
  prescriptionsFilledExternal: 434,
  captureGrossRevenue: 138313.86,
  captureGrossMargin: 35676.85,
  captureRatePct: 44.07,
  missedOpportunityRevenue: 149580.81,
};
const oncology = {
  ...cardiology,
  department: "Oncology",
  open: 22,
  converted: 17,
  total: 42,
  conversionRate: 0.4048,
  conversionRatePct: 40.48,
  convertedLabel: "17/42",
  captureRatePct: 12.87,
};
const programJson = JSON.stringify({
  opportunityDepartmentPerformance: {
    source: "opportunity-counseling-v1",
    schemaVersion: 1,
    rows: [cardiology, oncology],
  },
  totalOpen: 33,
  totalConverted: 45,
  totalNotConverted: 40,
  totalDeclined: 7,
  totalAppointments: 85,
  programConversionRate: 0.5294,
  programConversionRatePct: 52.94,
  programStatus: "ON-TRACK",
  totalEstimatedPotentialRevenue: 6163.45,
  totalRevenueFromConverted: 897035.6,
  totalGrossMarginFromConverted: 234126.29,
});

const pipelineCapture: CaptureDepartment = {
  department: "Cardiology",
  grossRevenue: 1,
  grossMargin: 2,
  captureRate: 0.3,
  missedRevenue: 4,
  written: 10,
  internal: 3,
  external: 7,
};
const pipelinePerformance: PerformanceDepartment = {
  department: "Cardiology",
  conversionRate: 0.1,
  open: 1,
  potentialRevenue: 2,
  converted: 1,
  total: 10,
  notConverted: 9,
  declined: 3,
  convertedRevenue: 5,
  grossMargin: 6,
  status: "NEED-ATTENTION",
};

function snapshotWith(row: Record<string, unknown>): ExecutiveKpiSnapshot {
  return toExecutiveKpi(row);
}

describe("parseDepartmentMetrics", () => {
  it("parses a valid JSON array and sorts by department", () => {
    const rows = parseDepartmentMetrics(JSON.stringify([oncology, cardiology]));
    expect(rows?.map((r) => r.department)).toEqual(["Cardiology", "Oncology"]);
    expect(rows?.[0]).toMatchObject({
      open: 7,
      conversionRate: 0.5909,
      convertedLabel: "13/22",
      captureGrossRevenue: 138313.86,
      captureRatePct: 44.07,
      status: "ON-TRACK",
    });
  });
  it("returns null for missing, empty, malformed or wrongly shaped values", () => {
    for (const raw of [
      undefined,
      null,
      "",
      "   ",
      "not json",
      "[{",
      "{}",
      '{"department":"Cardiology"}',
      "[]",
      "42",
      '"text"',
      '[1, null, "x"]',
      '[{"open": 3}]',
      '[{"department": "  "}]',
    ]) {
      expect(parseDepartmentMetrics(raw)).toBeNull();
    }
  });
  it("skips invalid and duplicate entries and nulls non-numeric fields", () => {
    const rows = parseDepartmentMetrics(
      JSON.stringify([
        { department: "Cardiology", open: "oops", convertedLabel: "" },
        { department: "Cardiology", open: 99 },
        { open: 1 },
        "junk",
      ]),
    );
    expect(rows).toHaveLength(1);
    expect(rows?.[0].open).toBeNull();
    expect(rows?.[0].convertedLabel).toBeNull();
  });
});

describe("parseProgramTotals", () => {
  it("parses a valid JSON object", () => {
    expect(parseProgramTotals(programJson)).toMatchObject({
      totalConverted: 45,
      totalAppointments: 85,
      programConversionRatePct: 52.94,
      programStatus: "ON-TRACK",
      totalGrossMarginFromConverted: 234126.29,
    });
  });
  it("returns null for missing, malformed, array or empty objects", () => {
    for (const raw of [undefined, null, "", "{", "[]", "[1]", "{}", '{"programStatus":"X"}', "7"]) {
      expect(parseProgramTotals(raw)).toBeNull();
    }
  });
});

describe("toExecutiveKpi with JSON properties", () => {
  it("never throws on invalid JSON and leaves the headline fields intact", () => {
    const kpi = snapshotWith({
      grossRevenueInternal: 10,
      departmentMetricsJson: "{broken",
      programTotalsJson: "nope",
    });
    expect(kpi.grossRevenueInternal).toBe(10);
    expect(kpi.departmentMetrics).toBeNull();
    expect(kpi.programTotals).toBeNull();
  });
});

describe("live section resolution", () => {
  const live = snapshotWith({
    departmentMetricsJson: JSON.stringify([cardiology, oncology]),
    programTotalsJson: programJson,
  });

  it("capture rows read captureGrossRevenue / captureGrossMargin / captureRatePct / missed revenue", () => {
    const { rows, source } = resolveCaptureRows(live, [pipelineCapture]);
    expect(source).toBe("kpi");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      department: "Cardiology",
      grossRevenue: 138313.86,
      grossMargin: 35676.85,
      captureRate: 0.4407,
      missedRevenue: 149580.81,
      written: 776,
      internal: 342,
      external: 434,
    });
  });
  it("performance rows read conversionRate / open / potential revenue / convertedLabel / declined", () => {
    const { rows, source } = resolvePerformanceRows(live, [pipelinePerformance]);
    expect(source).toBe("kpi");
    expect(rows[0]).toMatchObject({
      department: "Cardiology",
      conversionRate: 0.5909,
      open: 7,
      potentialRevenue: 95.92,
      convertedLabel: "13/22",
      converted: 13,
      total: 22,
      declined: 2,
    });
  });
  it("program summary reads programTotalsJson", () => {
    const summary = resolveProgramSummary(live, [pipelinePerformance]);
    expect(summary).toEqual({
      converted: 45,
      total: 85,
      notConverted: 40,
      declined: 7,
      convertedRevenue: 897035.6,
      margin: 234126.29,
      conversionRate: 0.5294,
      source: "kpi",
    });
  });
  it("fills null live fields from the matching pipeline row", () => {
    const partial = snapshotWith({
      departmentMetricsJson: JSON.stringify([
        { department: "Cardiology", captureRatePct: 140, open: null, conversionRate: 2 },
      ]),
      programTotalsJson: JSON.stringify({ totalConverted: 45 }),
    });
    const capture = resolveCaptureRows(partial, [pipelineCapture]).rows[0];
    expect(capture.captureRate).toBe(0.3);
    expect(capture.grossRevenue).toBe(1);
    // The new table never fills missing Opportunity metrics with appointment-based figures.
    expect(resolvePerformanceRows(partial, [pipelinePerformance])).toEqual({
      rows: [],
      source: "none",
    });
    const program = resolveProgramSummary(partial, [pipelinePerformance]);
    expect(program.converted).toBe(45);
    expect(program.total).toBe(10);
    expect(program.conversionRate).toBe(0.1);
  });
  it("uses conversionRatePct when the fraction is missing", () => {
    const pctOnly = snapshotWith({
      programTotalsJson: JSON.stringify({
        opportunityDepartmentPerformance: {
          source: "opportunity-counseling-v1",
          schemaVersion: 1,
          rows: [{ department: "Cardiology", conversionRatePct: 25 }],
        },
      }),
    });
    expect(resolvePerformanceRows(pctOnly, []).rows[0].conversionRate).toBe(0.25);
  });
  it("falls back to pipeline rows when the record or JSON is absent/invalid", () => {
    for (const snapshot of [
      null,
      snapshotWith({}),
      snapshotWith({ departmentMetricsJson: "bad", programTotalsJson: "[]" }),
    ]) {
      const capture = resolveCaptureRows(snapshot, [pipelineCapture]);
      expect(capture.source).toBe("pipeline");
      expect(capture.rows).toEqual([pipelineCapture]);
      const perf = resolvePerformanceRows(snapshot, [pipelinePerformance]);
      expect(perf.source).toBe("none");
      expect(perf.rows).toEqual([]);
      const program = resolveProgramSummary(snapshot, [pipelinePerformance]);
      expect(program).toMatchObject({
        source: "pipeline",
        converted: 1,
        total: 10,
        conversionRate: 0.1,
        declined: 3,
        convertedRevenue: 5,
        margin: 6,
      });
    }
  });
});

describe("live KPI query", () => {
  it("refetches on mount and on window focus", () => {
    expect(EXECUTIVE_KPI_QUERY_OPTIONS).toEqual({
      refetchOnWindowFocus: "always",
      refetchOnMount: "always",
      refetchInterval: 5000,
      refetchIntervalInBackground: false,
    });
  });
  it("selects the JSON properties and parses them", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      data: [
        {
          kpiId: "CURRENT",
          departmentMetricsJson: JSON.stringify([cardiology]),
          programTotalsJson: programJson,
        },
      ],
    });
    const where = vi.fn(() => ({ fetchPage }));
    const client = vi.fn(() => ({ where })) as unknown as Client;
    const kpi = await fetchExecutiveKpi(client);
    const args = fetchPage.mock.calls[0][0] as { $select: string[] };
    expect(args.$select).toEqual(
      expect.arrayContaining(["departmentMetricsJson", "programTotalsJson"]),
    );
    expect(kpi?.departmentMetrics?.[0].department).toBe("Cardiology");
    expect(kpi?.programTotals?.totalConverted).toBe(45);
  });
  it("resolves null when the KPI record does not exist", async () => {
    const fetchPage = vi.fn().mockResolvedValue({ data: [] });
    const client = vi.fn(() => ({ where: () => ({ fetchPage }) })) as unknown as Client;
    await expect(fetchExecutiveKpi(client)).resolves.toBeNull();
  });
});
