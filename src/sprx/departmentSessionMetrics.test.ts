import { describe, expect, it } from "vitest";
import { type SessionOutcomeGroup, departmentSessionMetrics } from "./departmentSessionMetrics";

const group = (department: string, outcome: string, count = 1): SessionOutcomeGroup => ({
  $group: { department, outcome },
  $count: count,
});
describe("direct department counseling outcome metrics", () => {
  it("reflects validation moving LIKELY CONVERTED to CONVERTED only in its department", () => {
    const before = departmentSessionMetrics(
      [group("Neurology", "LIKELY CONVERTED"), group("Oncology", "CONVERTED")],
      2,
      [],
    );
    const after = departmentSessionMetrics(
      [group("Neurology", "CONVERTED"), group("Oncology", "CONVERTED")],
      2,
      [],
    );
    expect(before.find((r) => r.department === "Neurology")?.converted).toBe(0);
    expect(after.find((r) => r.department === "Neurology")).toMatchObject({
      converted: 1,
      declined: 0,
      conversionRate: 1,
      convertedLabel: "1/1",
    });
    expect(after.find((r) => r.department === "Oncology")).toEqual(
      before.find((r) => r.department === "Oncology"),
    );
  });
  it("reflects Opt-out DECLINED in its department and includes provisional sessions in the denominator", () => {
    const [row] = departmentSessionMetrics(
      [
        group("Neurology", "CONVERTED", 2),
        group("Neurology", "DECLINED"),
        group("Neurology", "LIKELY CONVERTED", 20),
      ],
      23,
      [],
    );
    expect(row).toMatchObject({
      converted: 2,
      declined: 1,
      total: 23,
      notConverted: 21,
      conversionRate: 2 / 23,
      convertedLabel: "2/23",
    });
  });
  it("gets open count and 30-day potential from distinct OPEN Opportunities, not session counts", () => {
    const opp = {
      opportunityId: "opp-1",
      department: "Neurology",
      conversionStatus: "OPEN",
      prescriptionJson: '{"estimated_opportunity_value_for_30day":"$1,000"}',
    };
    const [row] = departmentSessionMetrics([group("Neurology", "DECLINED")], 1, [
      opp,
      opp,
      { ...opp, opportunityId: "opp-2", conversionStatus: "CONVERTED" },
    ]);
    expect(row).toMatchObject({ open: 1, potentialRevenue: 1000, declined: 1, converted: 0 });
  });
  it("keeps session outcomes readable without inventing open counts when Opportunity reads fail", () => {
    expect(
      departmentSessionMetrics([group("Oncology", "CONVERTED")], 1, undefined)[0],
    ).toMatchObject({ converted: 1, open: null, potentialRevenue: null });
  });
  it("fails closed on incomplete grouped coverage and shows true zeros for an empty source", () => {
    expect(() => departmentSessionMetrics([], 1, [])).toThrow("incomplete");
    expect(departmentSessionMetrics([], 0, [])).toEqual([]);
  });
  it("shows a zero conversion rate for sessions without a final outcome", () => {
    expect(departmentSessionMetrics([{ $group: {}, $count: 1 }], 1, [])[0]).toMatchObject({
      department: "Unknown",
      converted: 0,
      declined: 0,
      conversionRate: 0,
      total: 1,
      notConverted: 1,
      convertedLabel: "0/1",
    });
  });
});

it("includes every stored outcome group, including blank/null, but does not borrow another department's sessions", () => {
  const rows = departmentSessionMetrics(
    [
      group("Neurology", "CONVERTED", 2),
      group("Neurology", "DECLINED"),
      group("Neurology", "LIKELY CONVERTED", 3),
      group("Neurology", "OTHER"),
      group("Neurology", ""),
      { $group: { department: "Neurology", outcome: null }, $count: 2 },
      group("Oncology", "CONVERTED", 20),
    ],
    30,
    [],
  );
  expect(rows.find((r) => r.department === "Neurology")).toMatchObject({
    converted: 2,
    declined: 1,
    total: 10,
    notConverted: 8,
    conversionRate: 0.2,
    convertedLabel: "2/10",
  });
});
it("does not use OPEN Opportunity count as a counseling denominator when no sessions exist", () => {
  const [row] = departmentSessionMetrics([], 0, [
    { opportunityId: "op-1", department: "Neurology", conversionStatus: "OPEN" },
  ]);
  expect(row).toMatchObject({
    open: 1,
    total: 0,
    converted: 0,
    conversionRate: null,
    convertedLabel: "0/0",
  });
});
