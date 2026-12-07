import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type ExecutiveKpiSnapshot, toExecutiveKpi } from "./executiveModel";
import { useValidationRevenue } from "./useValidationRevenue";

const state = vi.hoisted(() => ({
  snapshot: null as ExecutiveKpiSnapshot | null,
  rows: [] as {
    department: string;
    grossRevenueInternal: number;
    grossMarginInternal: number;
    captureRatePct: number;
    missedOpportunityRevenue: number;
    prescriptionsWritten: number;
    prescriptionFilledInternal: number;
    prescriptionFilledExternal: number;
  }[],
  kpiRefresh: vi.fn(),
  captureRefresh: vi.fn(),
}));
vi.mock("./useExecutiveData", () => ({
  useExecutiveKpi: () => ({
    data: state.snapshot,
    isPending: false,
    error: null,
    refetch: state.kpiRefresh,
  }),
}));
vi.mock("@osdk/react", () => ({
  useOsdkObjects: () => ({
    data: state.rows,
    isLoading: false,
    error: undefined,
    refetch: state.captureRefresh,
  }),
}));
function run() {
  let value: ReturnType<typeof useValidationRevenue> | undefined;
  function Probe() {
    value = useValidationRevenue();
    return null;
  }
  renderToStaticMarkup(<Probe />);
  if (!value) {
    throw new Error("Hook not rendered");
  }
  return value;
}
beforeEach(() => {
  vi.clearAllMocks();
  state.snapshot = null;
  state.rows = [
    {
      department: "Test",
      grossRevenueInternal: 500,
      grossMarginInternal: 100,
      captureRatePct: 50,
      missedOpportunityRevenue: 200,
      prescriptionsWritten: 2,
      prescriptionFilledInternal: 1,
      prescriptionFilledExternal: 1,
    },
  ];
});
describe("Validation Internal Revenue uses the Executive Total Revenue definition", () => {
  it("prefers CURRENT grossRevenueInternal and uses its genuine YTD marker", () => {
    state.snapshot = toExecutiveKpi({
      grossRevenueInternal: 1200,
      grossMarginInternal: 200,
      captureRatePct: 50,
      missedOpportunityRevenue: 100,
      prescriptionsWritten: 10,
      prescriptionsFilledInternal: 5,
      programTotalsJson: JSON.stringify({
        headlinePeriod: { type: "YTD", start: "2026-01-01", end: "2026-11-27" },
      }),
    });
    const result = run();
    expect(result.revenue).toBe(1200);
    expect(result.source).toBe("kpi");
    expect(result.period?.start).toBe("2026-01-01");
  });
  it("uses the same Weekly KPI fallback and never labels an unmarked/all-time fallback YTD", () => {
    const result = run();
    expect(result.revenue).toBe(500);
    expect(result.source).toBe("pipeline");
    expect(result.period).toBeNull();
  });
  it("shows unavailable rather than inventing a value, and refreshes read sources only", () => {
    state.rows = [];
    const result = run();
    expect(result.revenue).toBeNull();
    result.refetch();
    expect(state.kpiRefresh).toHaveBeenCalledOnce();
    expect(state.captureRefresh).toHaveBeenCalledOnce();
  });
});
