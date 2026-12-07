import { describe, expect, it } from "vitest";
import { toExecutiveKpi } from "./executiveModel";
import { parsePatientCounselingYtd } from "./patientCounselingYtd";

const payload = {
  totalConverted: 999,
  totalNotConverted: 888,
  counselingPeriod: {
    type: "YTD",
    basis: "COUNSELING_DATE",
    start: "2026-01-01",
    end: "2026-11-26",
  },
  counselingYtdTotals: {
    countUnit: "DISTINCT_COUNSELING_ID",
    totalSessions: 25,
    totalConverted: 17,
    totalNotConverted: 8,
    totalDeclined: 3,
    totalRevenueFromConverted: 9000,
    totalGrossMarginFromConverted: 2349,
  },
};

describe("dedicated Patient Counseling YTD payload", () => {
  it("uses the separate session totals, never legacy appointment counts", () => {
    expect(parsePatientCounselingYtd(JSON.stringify(payload))).toEqual({
      period: { start: "2026-01-01", end: "2026-11-26" },
      converted: 17,
      notConverted: 8,
      declined: 3,
      totalSessions: 25,
      convertedRevenue: 9000,
      margin: 2349,
    });
  });
  it("is wired into the existing Executive KPI JSON reader", () => {
    expect(
      toExecutiveKpi({ programTotalsJson: JSON.stringify(payload) }).patientCounselingYtd
        ?.converted,
    ).toBe(17);
  });
  it.each([
    null,
    undefined,
    "bad JSON",
    [],
    { ...payload, counselingYtdTotals: undefined },
    { ...payload, counselingPeriod: undefined },
    { ...payload, counselingPeriod: { ...payload.counselingPeriod, basis: "APPOINTMENT_DATE" } },
  ])("does not substitute all-time or malformed payloads: %s", (value) => {
    expect(parsePatientCounselingYtd(value)).toBeNull();
  });
  it.each(["2026-02-30", "2026-13-01", "2025-12-31", "not a date"])(
    "rejects invalid/different-year end date %s",
    (end) => {
      expect(
        parsePatientCounselingYtd({
          ...payload,
          counselingPeriod: { ...payload.counselingPeriod, end },
        }),
      ).toBeNull();
    },
  );
  it("requires January 1, not a partial-year window", () => {
    expect(
      parsePatientCounselingYtd({
        ...payload,
        counselingPeriod: { ...payload.counselingPeriod, start: "2026-02-01" },
      }),
    ).toBeNull();
  });
  it.each([
    { totalConverted: -1 },
    { totalDeclined: 9 },
    { totalSessions: 24 },
    { totalConverted: 17.5 },
    { totalGrossMarginFromConverted: undefined },
    { totalRevenueFromConverted: Infinity },
    { countUnit: "APPOINTMENT_ID" },
  ])("rejects incomplete or inconsistent totals: %s", (patch) => {
    expect(
      parsePatientCounselingYtd({
        ...payload,
        counselingYtdTotals: { ...payload.counselingYtdTotals, ...patch },
      }),
    ).toBeNull();
  });
  it("preserves valid zero YTD totals as zero rather than missing", () => {
    const value = {
      ...payload,
      counselingYtdTotals: {
        ...payload.counselingYtdTotals,
        totalConverted: 0,
        totalNotConverted: 0,
        totalDeclined: 0,
        totalSessions: 0,
        totalRevenueFromConverted: 0,
        totalGrossMarginFromConverted: 0,
      },
    };
    expect(parsePatientCounselingYtd(value)?.converted).toBe(0);
  });
  it("preserves financial reversals instead of clamping real amounts to zero", () => {
    const value = {
      ...payload,
      counselingYtdTotals: {
        ...payload.counselingYtdTotals,
        totalRevenueFromConverted: -100,
        totalGrossMarginFromConverted: -26.1,
      },
    };
    expect(parsePatientCounselingYtd(value)?.convertedRevenue).toBe(-100);
  });
});
