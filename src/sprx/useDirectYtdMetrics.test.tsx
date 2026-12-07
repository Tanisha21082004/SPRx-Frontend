import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCounselingYtd, useFinancialYtd, useDepartmentPerformanceYtd } from "./useDirectYtdMetrics";

const mocks = vi.hoisted(() => ({ aggregation: vi.fn(), objects: vi.fn(), refetch: vi.fn() }));
vi.mock("@osdk/react", () => ({
  useOsdkAggregation: mocks.aggregation,
  useOsdkObjects: mocks.objects,
}));
const period = { start: "2026-01-01", end: "2026-11-30" };
function renderHook<T>(hook: () => T): T {
  let result!: T;
  function Probe() {
    result = hook();
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return result;
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T18:00:00Z"));
  vi.clearAllMocks();
  mocks.refetch.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());
const response = (data: unknown) => ({
  data,
  isLoading: false,
  error: undefined,
  refetch: mocks.refetch,
});
function financialData(revenue = 100) {
  mocks.aggregation
    .mockReturnValueOnce(
      response([
        {
          $group: { department: "Oncology", pharmacyType: "INTERNAL" },
          $count: 1,
          payerPaidAmount: { sum: revenue },
          patientCopayCollected: { sum: 5 },
          grossMargin: { sum: 20 },
        },
      ]),
    )
    .mockReturnValueOnce(response({ $count: 1 }));
}
describe("direct financial source hook", () => {
  it("queries only Financial Transaction, pushes YTD filters and sum/count calculations to the server", () => {
    financialData();
    const result = renderHook(useFinancialYtd);
    expect(result.data?.top.revenue).toBe(105);
    expect(result.period).toEqual(period);
    expect(mocks.aggregation.mock.calls.map(([type]) => type.apiName)).toEqual([
      "SprxFinancialTransaction",
      "SprxFinancialTransaction",
    ]);
    for (const [, options] of mocks.aggregation.mock.calls) {
      expect(options.where).toEqual({
        $and: [
          { transactionDate: { $gte: period.start } },
          { transactionDate: { $lte: period.end } },
        ],
      });
    }
    expect(mocks.aggregation.mock.calls[0][1].aggregate.$select["payerPaidAmount:sum"]).toBe(
      "unordered",
    );
    expect(mocks.objects).not.toHaveBeenCalled();
  });
  it("shows changed incremental sums without any snapshot calculation", () => {
    financialData(100);
    expect(renderHook(useFinancialYtd).data?.top.revenue).toBe(105);
    financialData(400);
    expect(renderHook(useFinancialYtd).data?.top.revenue).toBe(405);
  });
  it("does not substitute Executive KPI figures while loading or after an access error", () => {
    mocks.aggregation.mockReturnValue({ ...response(undefined), isLoading: true });
    expect(renderHook(useFinancialYtd).data).toBeUndefined();
    const error = new Error("Denied");
    mocks.aggregation.mockReturnValue({ ...response(undefined), error });
    expect(renderHook(useFinancialYtd).error).toBe(error);
    expect(renderHook(useFinancialYtd).data).toBeUndefined();
  });
  it("detects partial aggregate coverage rather than displaying incomplete amounts", () => {
    mocks.aggregation
      .mockReturnValueOnce(response([]))
      .mockReturnValueOnce(response({ $count: 2 }));
    const result = renderHook(useFinancialYtd);
    expect(result.data).toBeUndefined();
    expect(result.error).toBeDefined();
  });
});

describe("direct counseling source hook", () => {
  function sessions(extra = {}) {
    mocks.objects.mockReturnValue({
      ...response([
        { counselingId: "1", counselingDate: "2026-11-30", outcome: "CONVERTED", mrn: 22 },
        { counselingId: "2", counselingDate: "2026-11-30", outcome: "DECLINED", mrn: 33 },
      ]),
      hasMore: false,
      ...extra,
    });
    mocks.aggregation.mockReturnValue(
      response({ payerPaidAmount: { sum: 100 }, patientCopayCollected: { sum: 5 } }),
    );
  }
  it("reads session outcomes directly and joins converted MRNs to YTD financial sums without counting revenue twice", () => {
    sessions();
    const result = renderHook(useCounselingYtd);
    expect(result.data).toEqual({
      period,
      converted: 1,
      notConverted: 1,
      declined: 1,
      totalSessions: 2,
      convertedRevenue: 105,
      margin: 27.41,
    });
    const [type, options] = mocks.objects.mock.calls[0];
    expect(type.apiName).toBe("SprxCounselingSession");
    expect(options).toMatchObject({
      autoFetchMore: true,
      streamUpdates: true,
      $select: ["counselingId", "counselingDate", "outcome", "mrn"],
    });
    expect(options.where).toEqual({
      $and: [{ counselingDate: { $gte: period.start } }, { counselingDate: { $lte: period.end } }],
    });
    expect(mocks.aggregation.mock.calls[0][1].where).toEqual({
      $and: [
        { transactionDate: { $gte: period.start } },
        { transactionDate: { $lte: period.end } },
        { mrn: { $in: [22] } },
      ],
    });
  });
  it("never renders partial session-page totals or runs revenue queries before all pages finish", () => {
    sessions({ hasMore: true });
    const result = renderHook(useCounselingYtd);
    expect(result.data).toBeUndefined();
    expect(result.isLoading).toBe(true);
    expect(mocks.aggregation.mock.calls[0][1].enabled).toBe(false);
  });
  it("shows zero revenue for an empty set of converted patients without querying all transactions", () => {
    sessions({ data: [] });
    const result = renderHook(useCounselingYtd);
    expect(result.data?.convertedRevenue).toBe(0);
    expect(result.data?.converted).toBe(0);
    expect(mocks.aggregation.mock.calls[0][1].enabled).toBe(false);
  });
  it("surfaces source access failures instead of using cached executive counts", () => {
    sessions({ error: new Error("Denied") });
    const result = renderHook(useCounselingYtd);
    expect(result.data).toBeUndefined();
    expect(result.error).toBeDefined();
  });
  it("manual refresh re-reads the two sources without applying actions", async () => {
    sessions();
    const result = renderHook(useCounselingYtd);
    await result.refetch();
    expect(mocks.refetch).toHaveBeenCalledTimes(2);
  });
});

describe("direct department performance source hook", () => {
  function data(extra = {}) {
    mocks.aggregation.mockReturnValueOnce(response([
      { $group: { department: "Neurology", outcome: "CONVERTED" }, $count: 1 },
      { $group: { department: "Neurology", outcome: "DECLINED" }, $count: 2 },
    ])).mockReturnValueOnce(response({ $count: 3 }));
    mocks.objects.mockReturnValue({ ...response([]), hasMore: false, ...extra });
  }
  it("groups YTD Counseling Session outcomes and reads OPEN Opportunity estimates separately", () => {
    data(); const result = renderHook(useDepartmentPerformanceYtd);
    expect(result.data?.[0]).toMatchObject({ department: "Neurology", converted: 1, declined: 2, conversionRate: 1 / 3 });
    expect(mocks.aggregation.mock.calls.map(([type]) => type.apiName)).toEqual(["SprxCounselingSession", "SprxCounselingSession"]);
    expect(mocks.aggregation.mock.calls[0][1].where).toEqual({ $and: [
      { counselingDate: { $gte: period.start } }, { counselingDate: { $lte: period.end } },
    ] });
    expect(mocks.objects.mock.calls[0][0].apiName).toBe("SprxOpportunity");
    expect(mocks.objects.mock.calls[0][1]).toMatchObject({ where: { conversionStatus: { $eq: "OPEN" } }, autoFetchMore: true });
  });
  it("does not publish partial OPEN opportunity counts while pages are still loading", () => {
    data({ hasMore: true });
    const result = renderHook(useDepartmentPerformanceYtd);
    expect(result.data?.[0]).toMatchObject({ converted: 1, declined: 2, open: null, potentialRevenue: null });
  });
  it("detects truncated outcome aggregates instead of showing understated conversion counts", () => {
    mocks.aggregation.mockReturnValueOnce(response([])).mockReturnValueOnce(response({ $count: 3 }));
    mocks.objects.mockReturnValue({ ...response([]), hasMore: false });
    const result = renderHook(useDepartmentPerformanceYtd);
    expect(result.data).toBeUndefined(); expect(result.error).toBeDefined();
  });
});
