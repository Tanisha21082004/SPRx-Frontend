import { describe, expect, it } from "vitest";
import { parseHeadlinePeriod, toExecutiveKpi } from "./executiveModel";

const json = (headlinePeriod: unknown) => JSON.stringify({ headlinePeriod });

describe("headline YTD period", () => {
  it("parses the YTD window written by the KPI function", () => {
    expect(
      parseHeadlinePeriod(
        json({
          type: "YTD",
          start: "2026-01-01",
          end: "2026-11-17",
          latestTransactionDate: "2026-05-31",
        }),
      ),
    ).toEqual({ start: "2026-01-01", end: "2026-11-17", latestTransactionDate: "2026-05-31" });
  });
  it("keeps a YTD window with no transactions yet", () => {
    expect(
      parseHeadlinePeriod(
        json({ type: "YTD", start: "2026-01-01", end: "2026-01-02", latestTransactionDate: null }),
      ),
    ).toEqual({ start: "2026-01-01", end: "2026-01-02", latestTransactionDate: null });
  });
  it.each([
    undefined,
    "bad",
    "{}",
    json({ type: "ALL_TIME" }),
    json({ type: "YTD", start: "Jan 1", end: "2026-11-17" }),
  ])("never labels non-YTD or malformed snapshots as YTD: %s", (raw) => {
    expect(parseHeadlinePeriod(raw)).toBeNull();
  });
  it("is exposed on the KPI snapshot", () => {
    const snapshot = toExecutiveKpi({
      programTotalsJson: json({ type: "YTD", start: "2026-01-01", end: "2026-11-17" }),
    });
    expect(snapshot.headlinePeriod?.start).toBe("2026-01-01");
  });
});
