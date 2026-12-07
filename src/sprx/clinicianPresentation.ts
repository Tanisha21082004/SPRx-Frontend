/** Presentation-only helpers for the light Clinician Dashboard (no data or action logic). */

/** Pastel avatar palettes, rotated by patient name so the same patient keeps the same colour. */
export const AVATAR_TONES = ["teal", "indigo", "amber", "rose", "sky"] as const;
export type AvatarTone = (typeof AVATAR_TONES)[number];

export function avatarTone(row: {
  firstName?: string | null;
  lastName?: string | null;
}): AvatarTone {
  const key = `${row.firstName ?? ""} ${row.lastName ?? ""}`;
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

/** "Good Morning|Afternoon|Evening" by local time of day (no user name). */
export function greetingText(date: Date): string {
  const hour = date.getHours();
  const period = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  return `Good ${period}`;
}

/** Human-readable role for the sidebar user card. */
export function roleLabel(role: string | null | undefined): string {
  if (role == null || role.trim() === "") {
    return "Signed in";
  }
  return role === "SPRx_Clinician" ? "Clinician" : role.replace(/_/g, " ");
}

/** "<N> open appointment(s) in the next <days> days" for the greeting subline. */
export function openAppointmentsSubline(count: number, days: number): string {
  return `${count} open appointment${count === 1 ? "" : "s"} in the next ${days} days`;
}

export type StatusTone = "open" | "converted" | "declined" | "neutral";

/** Visual tone of a conversion / work-item status pill (styling only; the label is unchanged). */
export function statusTone(status: string | null | undefined): StatusTone {
  const value = status?.trim().toUpperCase() ?? "";
  if (value === "OPEN") {
    return "open";
  }
  if (value === "CONVERTED") {
    return "converted";
  }
  if (value === "DECLINED") {
    return "declined";
  }
  return "neutral";
}

/** Long local date, e.g. "Thursday, November 5, 2026". */
export function longDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
