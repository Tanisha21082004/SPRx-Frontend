import { describe, expect, it } from "vitest";
import {
  APPOINTMENT_WINDOW_DAYS,
  type OpportunityRow,
  appointmentsEmptyText,
  appointmentsHeaderText,
  isUpcomingOpenAppointment,
  isWithinNextDays,
  localIsoDate,
  localToday,
  resolveSelectedRow,
  upcomingOpenAppointments,
} from "./clinicianModel";

const opp = (
  opportunityId: string,
  conversionStatus: string | null,
  appointmentDate: string | null,
) =>
  ({
    opportunityId,
    conversionStatus,
    appointmentDate,
    firstName: null,
    lastName: null,
    mrn: null,
  }) as OpportunityRow;

const TODAY = "2026-11-05";

describe("isWithinNextDays", () => {
  it("includes today and today+14", () => {
    expect(isWithinNextDays("2026-11-05", TODAY, 14)).toBe(true);
    expect(isWithinNextDays("2026-11-12", TODAY, 14)).toBe(true);
    expect(isWithinNextDays("2026-11-19", TODAY, 14)).toBe(true);
  });
  it("excludes yesterday and today+15", () => {
    expect(isWithinNextDays("2026-11-04", TODAY, 14)).toBe(false);
    expect(isWithinNextDays("2026-11-20", TODAY, 14)).toBe(false);
  });
  it("crosses month and year boundaries", () => {
    expect(isWithinNextDays("2027-01-08", "2026-12-25", 14)).toBe(true);
    expect(isWithinNextDays("2027-01-09", "2026-12-25", 14)).toBe(false);
    expect(isWithinNextDays("2028-03-01", "2028-02-16", 14)).toBe(true); // leap year
    expect(isWithinNextDays("2028-03-02", "2028-02-16", 14)).toBe(false);
  });
  it("is unaffected by DST transitions", () => {
    expect(isWithinNextDays("2026-11-15", "2026-11-01", 14)).toBe(true);
    expect(isWithinNextDays("2026-11-16", "2026-11-01", 14)).toBe(false);
    expect(isWithinNextDays("2026-03-22", "2026-03-08", 14)).toBe(true);
    expect(isWithinNextDays("2026-03-23", "2026-03-08", 14)).toBe(false);
  });
  it("excludes missing and invalid dates", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "   ",
      "not a date",
      "2026-11-5",
      "11/06/2026",
      "2026-02-30",
      "2026-13-01",
      "2026-11-06T10:00:00Z",
    ]) {
      expect(isWithinNextDays(bad, TODAY, 14)).toBe(false);
    }
  });
  it("is false for an invalid today or window", () => {
    expect(isWithinNextDays("2026-11-05", "garbage", 14)).toBe(false);
    expect(isWithinNextDays("2026-11-05", TODAY, -1)).toBe(false);
    expect(isWithinNextDays("2026-11-05", TODAY, Number.NaN)).toBe(false);
    expect(isWithinNextDays("2026-11-05", TODAY, 0)).toBe(true);
    expect(isWithinNextDays("2026-11-06", TODAY, 0)).toBe(false);
  });
});

describe("local-date handling", () => {
  it("uses the LOCAL calendar date of a Date, not UTC", () => {
    // Late evening local time: in timezones west of UTC this is already the next day in UTC.
    const lateEvening = new Date(2026, 10, 5, 23, 59, 30);
    expect(localIsoDate(lateEvening)).toBe("2026-11-05");
    expect(isWithinNextDays("2026-11-05", lateEvening, 14)).toBe(true);
    expect(isWithinNextDays("2026-11-19", lateEvening, 14)).toBe(true);
    expect(isWithinNextDays("2026-11-20", lateEvening, 14)).toBe(false);
  });
  it("uses the LOCAL calendar date just after midnight", () => {
    const earlyMorning = new Date(2026, 10, 6, 0, 0, 1);
    expect(localIsoDate(earlyMorning)).toBe("2026-11-06");
    expect(isWithinNextDays("2026-11-05", earlyMorning, 14)).toBe(false);
    expect(isWithinNextDays("2026-11-20", earlyMorning, 14)).toBe(true);
  });
  it("computes today from an injectable clock", () => {
    expect(localToday(() => new Date(2026, 0, 31, 22, 15))).toBe("2026-01-31");
    expect(localToday(() => new Date(2026, 11, 31, 23, 59, 59))).toBe("2026-12-31");
  });
});

describe("upcoming OPEN appointments", () => {
  const rows = [
    opp("past-open", "OPEN", "2026-11-04"),
    opp("today-open", "OPEN", "2026-11-05"),
    opp("mid-converted", "CONVERTED", "2026-11-10"),
    opp("mid-open", " open ", "2026-11-10"),
    opp("edge-open", "OPEN", "2026-11-19"),
    opp("beyond-open", "OPEN", "2026-11-20"),
    opp("missing-open", "OPEN", null),
    opp("invalid-open", "OPEN", "2026-02-30"),
    opp("mid-declined", "DECLINED", "2026-11-12"),
  ];
  it("keeps only OPEN rows within today..today+14 in order", () => {
    expect(upcomingOpenAppointments(rows, TODAY).map((r) => r.opportunityId)).toEqual([
      "today-open",
      "mid-open",
      "edge-open",
    ]);
    expect(APPOINTMENT_WINDOW_DAYS).toBe(14);
  });
  it("accepts a Date as today", () => {
    expect(
      upcomingOpenAppointments(rows, new Date(2026, 10, 5, 21, 30)).map((r) => r.opportunityId),
    ).toEqual(["today-open", "mid-open", "edge-open"]);
  });
  it("requires both OPEN and in-window", () => {
    expect(isUpcomingOpenAppointment(opp("x", "OPEN", "2026-11-06"), TODAY)).toBe(true);
    expect(isUpcomingOpenAppointment(opp("x", "CONVERTED", "2026-11-06"), TODAY)).toBe(false);
    expect(isUpcomingOpenAppointment(opp("x", "OPEN", "2026-12-06"), TODAY)).toBe(false);
    expect(isUpcomingOpenAppointment(opp("x", null, null), TODAY)).toBe(false);
  });
});

describe("selection fallback with the 14-day window", () => {
  const rows = [
    opp("far", "OPEN", "2026-12-25"),
    opp("a", "OPEN", "2026-11-06"),
    opp("b", "OPEN", "2026-11-07"),
  ];
  const visible = (row: OpportunityRow) => isUpcomingOpenAppointment(row, TODAY);

  it("keeps a visible selection", () => {
    expect(resolveSelectedRow(rows, "b", null, visible)?.opportunityId).toBe("b");
  });
  it("keeps a selection that dropped out while its popup is open", () => {
    const decided = [
      opp("far", "OPEN", "2026-12-25"),
      opp("a", "CONVERTED", "2026-11-06"),
      rows[2],
    ];
    expect(resolveSelectedRow(decided, "a", "a", visible)?.opportunityId).toBe("a");
  });
  it("falls back to the first visible row (not an out-of-window OPEN row) once closed", () => {
    const decided = [
      opp("far", "OPEN", "2026-12-25"),
      opp("a", "CONVERTED", "2026-11-06"),
      rows[2],
    ];
    expect(resolveSelectedRow(decided, "a", null, visible)?.opportunityId).toBe("b");
    expect(resolveSelectedRow(rows, "far", null, visible)?.opportunityId).toBe("a");
  });
  it("returns null when nothing is visible", () => {
    expect(resolveSelectedRow([opp("far", "OPEN", "2026-12-25")], "far", null, visible)).toBeNull();
    expect(resolveSelectedRow(rows, null, null, visible)).toBeNull();
  });
});

describe("header and empty state text", () => {
  it("formats the header", () => {
    expect(appointmentsHeaderText(3)).toBe("3 open in the next 14 days");
    expect(appointmentsHeaderText(0)).toBe("0 open in the next 14 days");
    expect(appointmentsHeaderText(1)).toBe("1 open in the next 14 days");
  });
  it("formats the empty state", () => {
    expect(appointmentsEmptyText()).toBe("No open appointments in the next 14 days.");
  });
});
