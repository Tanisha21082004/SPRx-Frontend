import { describe, expect, it } from "vitest";
import { parsePendingRevenue, pendingRevenueDescription } from "./validationPendingRevenue";

function report(amount: unknown = 110, overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    schema_version: 1,
    metric: "REVENUE_AWAITING_VALIDATION",
    currency: "USD",
    scope: "CALLER_VISIBLE",
    as_of_utc: "2026-11-29T12:00:00Z",
    today: "2026-11-29",
    timezone: "UTC",
    coverage: "VERIFIED_ELIGIBLE_ITEMS",
    revenue_awaiting_validation: amount,
    quality: {
      awaiting_internal_work_items: 1,
      awaiting_external_work_items: 0,
      awaiting_needs_review_work_items: 0,
      awaiting_blocked_work_items: 0,
      awaiting_missing_amount_transactions: 0,
      awaiting_distinct_transactions: 1,
    },
    ...overrides,
  });
}
describe("verified pending-revenue JSON contract", () => {
  it("accepts actual zero, credits and valid money but never coerces strings/booleans to revenue", () => {
    expect(parsePendingRevenue(report()).amount).toBe(110);
    expect(parsePendingRevenue(report(0)).amount).toBe(0);
    expect(parsePendingRevenue(report(-10)).amount).toBe(-10);
    expect(() => parsePendingRevenue(report("110"))).toThrow();
    expect(() => parsePendingRevenue(report(true))).toThrow();
  });
  it("preserves unavailable money and exposes incomplete coverage instead of pretending it is zero", () => {
    const data = parsePendingRevenue(report(null, { coverage: "INCOMPLETE_REVIEW_REQUIRED" }));
    expect(data.amount).toBeNull();
    expect(data.incomplete).toBe(true);
    expect(pendingRevenueDescription(data)).toContain("missing revenue is not estimated");
    expect(pendingRevenueDescription(data)).toContain("do not add the two cards");
  });
  it("rejects other KPI/currency/scope schemas and missing quality fields", () => {
    for (const overrides of [
      { metric: "REVENUE_YTD" },
      { currency: "EUR" },
      { scope: "SYSTEM" },
      { quality: {} },
    ]) {
      expect(() => parsePendingRevenue(report(110, overrides))).toThrow();
    }
  });
});
