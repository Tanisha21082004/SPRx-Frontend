import { describe, expect, it } from "vitest";
import { summarizeValidationWorkload, validationDayBounds } from "./validationWorkload";

describe("active Work Item workload and KPI counts", () => {
  it("seeds real catalogue departments at zero without changing OPEN or active counts", () => {
    const result = summarizeValidationWorkload(
      [{ $group: { department: "Test A", status: "OPEN" }, $count: 1 }],
      ["Test A", "Test B", "Test C"],
    );
    expect(result.departments.map((row) => row.label)).toEqual(["Test A", "Test B", "Test C"]);
    expect(result.departmentCounts.get("Test B")).toBe(0);
    expect(result.openCount).toBe(1);
    expect(result.totalCount).toBe(1);
  });
  it("counts OPEN separately from In Progress and excludes Closed/unknown statuses entirely", () => {
    const data = summarizeValidationWorkload([
      { $group: { department: "Test Department", status: "OPEN" }, $count: 3 },
      { $group: { department: "Test Department", status: "IN_PROGRESS" }, $count: 2 },
      { $group: { status: "Open" }, $count: 1 },
      { $group: { department: "Other", status: "CLOSED" }, $count: 99 },
      { $group: { department: "Other", status: "UNKNOWN" }, $count: 50 },
    ]);
    expect(data.openCount).toBe(4);
    expect(data.inProgressCount).toBe(2);
    expect(data.totalCount).toBe(6);
    expect(data.departmentCounts.get("Test Department")).toBe(5);
    expect(data.filterDepartments).toEqual(["Test Department"]);
    expect(data.departments.find((row) => row.label === "Unassigned")?.open).toBe(1);
    expect(data.departments.some((row) => row.label === "Other")).toBe(false);
  });
  it("uses zero only for a successful empty result, not malformed counts", () => {
    expect(summarizeValidationWorkload([]).totalCount).toBe(0);
    for (const $count of [-1, NaN, undefined]) {
      expect(() => summarizeValidationWorkload([{ $group: { status: "OPEN" }, $count }])).toThrow();
    }
  });
  it("uses safe Map keys for department values", () => {
    expect(
      summarizeValidationWorkload([
        { $group: { department: "__proto__", status: "OPEN" }, $count: 1 },
      ]).departmentCounts.get("__proto__"),
    ).toBe(1);
  });
  it("uses local midnight and next-day midnight including year rollover, rather than hardcoded UTC or fixed 24 hours", () => {
    const bounds = validationDayBounds(new Date(2026, 11, 31, 18));
    const start = new Date(bounds.start);
    const end = new Date(bounds.end);
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(31);
    expect(start.getHours()).toBe(0);
    expect(end.getFullYear()).toBe(2027);
    expect(end.getMonth()).toBe(0);
    expect(end.getDate()).toBe(1);
    expect(end.getHours()).toBe(0);
  });
});
