import { describe, expect, it } from "vitest";
import { parseCounselingPeriod, toExecutiveKpi } from "./executiveModel";

const json = (counselingPeriod: unknown) => JSON.stringify({ counselingPeriod });

describe("Patient Counseling YTD period", () => {
  it("parses the counseling-date YTD window written by the KPI function", () => {
    expect(
      parseCounselingPeriod(
        json({ type: "YTD", basis: "COUNSELING_DATE", start: "2026-01-01", end: "2026-11-19" }),
      ),
    ).toEqual({ start: "2026-01-01", end: "2026-11-19" });
  });
  it.each([
    undefined,
    "bad",
    "{}",
    json({ type: "ALL_TIME", basis: "COUNSELING_DATE", start: "2026-01-01", end: "2026-11-19" }),
    json({ type: "YTD", basis: "APPOINTMENT_DATE", start: "2026-01-01", end: "2026-11-19" }),
    json({ type: "YTD", basis: "COUNSELING_DATE", start: "Jan 1", end: "2026-11-19" }),
  ])("never treats other or malformed totals as counseling-date YTD: %s", (raw) => {
    expect(parseCounselingPeriod(raw)).toBeNull();
  });
  it("is independent of the headline period", () => {
    const snapshot = toExecutiveKpi({
      programTotalsJson: JSON.stringify({
        headlinePeriod: { type: "YTD", start: "2026-01-01", end: "2026-11-19" },
      }),
    });
    expect(snapshot.headlinePeriod).not.toBeNull();
    expect(snapshot.counselingPeriod).toBeNull();
  });
});
