import { describe, expect, it } from "vitest";
import {
  type OpportunityRow,
  type WorkItemRow,
  formatCurrency,
  isOpenStatus,
  linkedOpportunityLabel,
  openAppointments,
  parseOpportunityValue30Day,
  resolveSelectedRow,
  sortWorkItems,
  workItemPatient,
} from "./clinicianModel";

const opp = (
  opportunityId: string,
  conversionStatus: string | null,
  extra: Partial<OpportunityRow> = {},
) =>
  ({
    opportunityId,
    conversionStatus,
    firstName: null,
    lastName: null,
    mrn: null,
    ...extra,
  }) as OpportunityRow;

describe("open-only appointments", () => {
  it("matches OPEN case-insensitively and trimmed", () => {
    expect(isOpenStatus("OPEN")).toBe(true);
    expect(isOpenStatus(" open ")).toBe(true);
    expect(isOpenStatus("Open\n")).toBe(true);
    expect(isOpenStatus("CONVERTED")).toBe(false);
    expect(isOpenStatus("DECLINED")).toBe(false);
    expect(isOpenStatus("OPENED")).toBe(false);
    expect(isOpenStatus("")).toBe(false);
    expect(isOpenStatus(null)).toBe(false);
    expect(isOpenStatus(undefined)).toBe(false);
  });
  it("keeps only OPEN rows in order", () => {
    const rows = [
      opp("a", "OPEN"),
      opp("b", "CONVERTED"),
      opp("c", " open"),
      opp("d", null),
      opp("e", "DECLINED"),
    ];
    expect(openAppointments(rows).map((r) => r.opportunityId)).toEqual(["a", "c"]);
  });
});

describe("resolveSelectedRow", () => {
  const rows = [opp("a", "CONVERTED"), opp("b", "OPEN"), opp("c", "OPEN")];
  it("returns null when nothing is selected", () => {
    expect(resolveSelectedRow(rows, null, null)).toBeNull();
  });
  it("returns the selected OPEN row", () => {
    expect(resolveSelectedRow(rows, "c", null)?.opportunityId).toBe("c");
  });
  it("keeps a non-OPEN selected row while its popup is open", () => {
    expect(resolveSelectedRow(rows, "a", "a")?.opportunityId).toBe("a");
  });
  it("falls back to the first OPEN row once the popup is closed", () => {
    expect(resolveSelectedRow(rows, "a", null)?.opportunityId).toBe("b");
    expect(resolveSelectedRow(rows, "a", "b")?.opportunityId).toBe("b");
  });
  it("falls back when the selected row disappeared", () => {
    expect(resolveSelectedRow(rows, "missing", null)?.opportunityId).toBe("b");
  });
  it("returns null when no OPEN row remains", () => {
    expect(resolveSelectedRow([opp("a", "CONVERTED"), opp("b", "DECLINED")], "a", null)).toBeNull();
    expect(resolveSelectedRow([], "a", null)).toBeNull();
  });
});

describe("parseOpportunityValue30Day", () => {
  it("reads the value from an object", () => {
    expect(parseOpportunityValue30Day('{"estimated_opportunity_value_for_30day": 505}')).toBe(505);
    expect(
      parseOpportunityValue30Day('{"estimated_opportunity_value_for_30day": "1,200.50"}'),
    ).toBe(1200.5);
    expect(parseOpportunityValue30Day('{"estimated_opportunity_value_for_30day": 0}')).toBe(0);
  });
  it("sums values from an array and skips malformed entries", () => {
    const json = JSON.stringify([
      { estimated_opportunity_value_for_30day: 300 },
      { estimated_opportunity_value_for_30day: "205" },
      { estimated_opportunity_value_for_30day: "n/a" },
      { other_key: 99 },
      null,
      42,
      [1, 2],
      { estimated_opportunity_value_for_30day: null },
    ]);
    expect(parseOpportunityValue30Day(json)).toBe(505);
  });
  it("returns null for malformed JSON", () => {
    expect(parseOpportunityValue30Day("{not json")).toBeNull();
    expect(parseOpportunityValue30Day('"just a string"')).toBeNull();
    expect(parseOpportunityValue30Day("123")).toBeNull();
    expect(
      parseOpportunityValue30Day('{"estimated_opportunity_value_for_30day": "abc"}'),
    ).toBeNull();
    expect(
      parseOpportunityValue30Day('{"estimated_opportunity_value_for_30day": true}'),
    ).toBeNull();
  });
  it("returns null when the value is missing", () => {
    expect(parseOpportunityValue30Day(null)).toBeNull();
    expect(parseOpportunityValue30Day(undefined)).toBeNull();
    expect(parseOpportunityValue30Day("   ")).toBeNull();
    expect(parseOpportunityValue30Day("{}")).toBeNull();
    expect(parseOpportunityValue30Day("[]")).toBeNull();
    expect(parseOpportunityValue30Day('[{"other": 1}]')).toBeNull();
  });
});

describe("formatCurrency", () => {
  it("formats whole dollars without cents", () => {
    expect(formatCurrency(505)).toBe("$505");
    expect(formatCurrency(12000)).toBe("$12,000");
    expect(formatCurrency(0)).toBe("$0");
  });
  it("keeps cents when present", () => {
    expect(formatCurrency(1200.5)).toBe("$1,200.50");
  });
  it("shows a dash when missing", () => {
    expect(formatCurrency(null)).toBe("—");
    expect(formatCurrency(undefined)).toBe("—");
    expect(formatCurrency(Number.NaN)).toBe("—");
  });
});

const item = (
  uniqueId: string,
  dateCreated: string | null,
  opportunityId: string | null = null,
): WorkItemRow => ({
  uniqueId,
  dateCreated,
  opportunityId,
  action1: null,
  action2: null,
  status: null,
});

describe("sortWorkItems", () => {
  it("sorts by dateCreated desc, then uniqueId, with missing dates last", () => {
    const sorted = sortWorkItems([
      item("b", "2026-10-01"),
      item("z", null),
      item("c", "2026-10-30T10:00:00Z"),
      item("a", "2026-10-01"),
      item("y", null),
      item("d", "2026-10-15"),
    ]);
    expect(sorted.map((i) => i.uniqueId)).toEqual(["c", "d", "a", "b", "y", "z"]);
  });
});

describe("work item lookups", () => {
  const byId = new Map([
    [
      "opp-1",
      opp("opp-1", "CONVERTED", { firstName: "Synthetic", lastName: "Patient", mrn: 1001 }),
    ],
    ["opp-2", opp("opp-2", "OPEN", { firstName: "Test", lastName: "Person", mrn: 1002 })],
  ]);
  it("looks up the patient name and MRN by opportunityId", () => {
    expect(workItemPatient(item("w1", null, "opp-1"), byId)).toEqual({
      name: "Synthetic Patient",
      mrn: 1001,
      found: true,
    });
  });
  it("falls back to the opportunityId when the opportunity is not loaded", () => {
    expect(workItemPatient(item("w1", null, "opp-x"), byId)).toEqual({
      name: "opp-x",
      mrn: null,
      found: false,
    });
    expect(workItemPatient(item("w1", null, null), byId)).toEqual({
      name: "—",
      mrn: null,
      found: false,
    });
  });
  it("labels converted opportunities", () => {
    expect(linkedOpportunityLabel(item("w1", null, "opp-1"), byId)).toBe("opp-1 — Converted");
    expect(linkedOpportunityLabel(item("w1", null, "opp-2"), byId)).toBe("opp-2");
    expect(linkedOpportunityLabel(item("w1", null, "opp-x"), byId)).toBe("opp-x");
    expect(linkedOpportunityLabel(item("w1", null, null), byId)).toBe("—");
  });
});
