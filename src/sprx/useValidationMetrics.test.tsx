import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useValidatedToday, useValidationStatusSummary } from "./useValidationMetrics";
import type { WorkloadGroup } from "./validationWorkload";

const state = vi.hoisted(() => ({
  groups: [] as WorkloadGroup[],
  catalogue: [] as string[],
  history: [] as { workItemId: string; eventTimestamp: string }[],
  today: { workItemId: { exactDistinct: 2 } } as unknown,
  error: undefined as Error | undefined,
  calls: [] as { type: string; options: Record<string, unknown> }[],
}));
vi.mock("@osdk/react", () => ({
  useOsdkObjects: (type: { apiName: string }) => ({
    data:
      type.apiName === "SprxDepartmentPerformance"
        ? state.catalogue.map((department) => ({ department }))
        : state.history,
    isLoading: false,
    hasMore: false,
    error: undefined,
    refetch: vi.fn().mockResolvedValue(undefined),
  }),
  useOsdkAggregation: (type: { apiName: string }, options: Record<string, unknown>) => {
    state.calls.push({ type: type.apiName, options });
    return {
      data: type.apiName === "SprxWorkItem" ? state.groups : state.today,
      isLoading: false,
      error: state.error,
      refetch: vi.fn().mockResolvedValue(undefined),
    };
  },
}));
function run<T>(callback: () => T): T {
  let result: T | undefined;
  function Probe() {
    result = callback();
    return null;
  }
  renderToStaticMarkup(<Probe />);
  if (result === undefined) {
    throw new Error("Hook not rendered");
  }
  return result;
}
beforeEach(() => {
  state.calls.length = 0;
  state.groups = [];
  state.catalogue = [];
  state.history = [];
  state.today = { workItemId: { exactDistinct: 2 } };
  state.error = undefined;
});
describe("read-only validation aggregation hooks", () => {
  it("includes catalogue departments with zero while leaving the OPEN count unchanged", () => {
    state.groups = [{ $group: { department: "Test A", status: "OPEN" }, $count: 1 }];
    state.catalogue = ["Test A", "Test B", "Test C"];
    const result = run(useValidationStatusSummary);
    expect(result.summary?.departments.map((row) => row.label)).toEqual([
      "Test A",
      "Test B",
      "Test C",
    ]);
    expect(result.summary?.departmentCounts.get("Test B")).toBe(0);
    expect(result.summary?.openCount).toBe(1);
  });
  it("filters active statuses before grouping and supplies OPEN-only count plus active totals", () => {
    state.groups = [
      { $group: { department: "Test", status: "OPEN" }, $count: 3 },
      { $group: { department: "Test", status: "IN_PROGRESS" }, $count: 1 },
    ];
    const result = run(useValidationStatusSummary);
    expect(result.summary?.openCount).toBe(3);
    expect(result.summary?.totalCount).toBe(4);
    expect(state.calls[0].type).toBe("SprxWorkItem");
    expect(JSON.stringify(state.calls[0].options.where)).not.toContain("CLOSED");
    expect(state.calls[0].options.aggregate).toEqual({
      $select: { $count: "unordered" },
      $groupBy: { department: "exact", status: "exact" },
    });
  });
  it("counts distinct completed Work Items today, not both audit rows or read-only validation requests", () => {
    const now = new Date(2026, 10, 27, 12);
    const result = run(() => useValidatedToday(now));
    expect(result.count).toBe(2);
    const options = state.calls[0].options;
    const clauses = (options.where as { $and: unknown[] }).$and;
    expect(clauses).toContainEqual({ auditAction: "VALIDATION_COMPLETED" });
    expect(clauses).toContainEqual({ entityType: "SprxWorkItem" });
    expect(clauses).toContainEqual({ newStatus: "CLOSED" });
    expect(clauses).toContainEqual({ eventTimestamp: { $gte: result.bounds.start } });
    expect(clauses).toContainEqual({ eventTimestamp: { $lt: result.bounds.end } });
    expect(options.aggregate).toEqual({ $select: { "workItemId:exactDistinct": "unordered" } });
  });
  it("does not silently replace an invalid count or access failure with a fabricated zero", () => {
    state.today = { workItemId: { exactDistinct: NaN } };
    const invalid = run(() => useValidatedToday(new Date()));
    expect(invalid.count).toBeUndefined();
    expect(invalid.error).toBeDefined();
    state.error = new Error("Access denied");
    expect(run(useValidationStatusSummary).error).toBe(state.error);
  });
});
