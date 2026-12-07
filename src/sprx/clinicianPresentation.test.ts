import { describe, expect, it } from "vitest";
import {
  AVATAR_TONES,
  avatarTone,
  greetingText,
  longDate,
  openAppointmentsSubline,
  roleLabel,
  statusTone,
} from "./clinicianPresentation";

describe("clinician presentation helpers", () => {
  it("greets by local time of day only, without the user's name", () => {
    expect(greetingText(new Date(2026, 10, 5, 0, 0))).toBe("Good Morning");
    expect(greetingText(new Date(2026, 10, 5, 8, 0))).toBe("Good Morning");
    expect(greetingText(new Date(2026, 10, 5, 11, 59))).toBe("Good Morning");
    expect(greetingText(new Date(2026, 10, 5, 12, 0))).toBe("Good Afternoon");
    expect(greetingText(new Date(2026, 10, 5, 16, 59))).toBe("Good Afternoon");
    expect(greetingText(new Date(2026, 10, 5, 17, 0))).toBe("Good Evening");
    expect(greetingText(new Date(2026, 10, 5, 23, 30))).toBe("Good Evening");
    expect(greetingText(new Date(2026, 10, 5, 8, 0))).not.toContain(",");
  });

  it("formats the subline, long date and role label", () => {
    expect(openAppointmentsSubline(3, 14)).toBe("3 open appointments in the next 14 days");
    expect(openAppointmentsSubline(1, 14)).toBe("1 open appointment in the next 14 days");
    expect(longDate(new Date(2026, 10, 5))).toBe("Thursday, November 5, 2026");
    expect(roleLabel("SPRx_Clinician")).toBe("Clinician");
    expect(roleLabel("340B_CommandCenter_Owner")).toBe("340B CommandCenter Owner");
    expect(roleLabel(undefined)).toBe("Signed in");
  });

  it("picks a stable avatar tone from the palette", () => {
    const tone = avatarTone({ firstName: "Pat", lastName: "Example" });
    expect(AVATAR_TONES).toContain(tone);
    expect(avatarTone({ firstName: "Pat", lastName: "Example" })).toBe(tone);
  });

  it("maps statuses to pill tones", () => {
    expect(statusTone("OPEN")).toBe("open");
    expect(statusTone("CONVERTED")).toBe("converted");
    expect(statusTone("declined")).toBe("declined");
    expect(statusTone(null)).toBe("neutral");
  });
});
