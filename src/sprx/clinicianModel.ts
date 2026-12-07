/**
 * Pure view-model logic for the SPRx Clinician application. No Foundry calls happen here so it can be
 * unit tested. Every field maps 1:1 to an existing ontology property; nothing is synthesised.
 */

export type LikelihoodCategory = "High" | "Medium" | "Low" | "Not scored";

/**
 * ASSUMPTION: the ontology stores no likelihood category, so High/Medium/Low is derived from the saved
 * score. Cut-offs are on a 0-100 scale and must be confirmed with the SPRx business owner.
 */
export const LIKELIHOOD_THRESHOLDS = { high: 70, medium: 40 } as const;

export interface OpportunityRow {
  opportunityId: string;
  appointmentId: string | null;
  firstName: string | null;
  lastName: string | null;
  mrn: number | null;
  age: number | null;
  sex: string | null;
  dateOfBirth: string | null;
  appointmentDate: string | null; // YYYY-MM-DD
  appointmentTime: string | null;
  department: string | null;
  providerName: string | null;
  appointmentType: string | null;
  conversionStatus: string | null;
  likelihoodScore: number | null;
  primaryBarrier: string | null;
  scoreRationale: string | null;
  barrierRationale: string | null;
  patientProfileSummary: string | null;
  primaryPayerName: string | null;
  insuranceType: string | null;
  incomeBracket: string | null;
  medianHouseholdIncome: number | null;
  city: string | null;
  state: string | null;
  zipCode: number | null;
  fillGapsLast90Days: string | null;
  /** Parsed from prescriptionJson `estimated_opportunity_value_for_30day`; null when missing. */
  opportunityValue30Day: number | null;
  programs: string[];
}

export interface ConversationTurn {
  question: string | null;
  response: string | null;
}

export interface SessionRow {
  counselingId: string;
  opportunityId: string | null;
  mrn: number | null;
  outcome: string | null;
  counselingDate: string | null;
  startedAt: string | null;
  clinicianName: string | null;
  department: string | null;
  drugCounseled: string | null;
  declineReason: string | null;
  lapseReason: string | null;
  durationMinutes: number | null;
  turns: ConversationTurn[];
  /** Saved program recommendations (JSON list) shown in the Program Recommendations pop-up. */
  programRecommendationsJson?: string | null;
}

export interface PrescriptionRow {
  prescriptionId: string;
  drugName: string | null;
  drugBrand: string | null;
  dosage: string | null;
  daysSupply: number | null;
  refillsRemaining: number | null;
  lastFillDate: string | null;
  nextFillDue: string | null;
  status: string | null;
  prescriberName: string | null;
  pharmacyName: string | null;
  pharmacyType: string | null;
  isMailOrder: boolean | null;
  ndcCode: string | null;
  copayAmount: number | null;
  monthlyWac: number | null;
}

export interface FillEventRow {
  fillId: string;
  prescriptionId: string | null;
  fillDate: string | null;
  drugName: string | null;
  daysSupply: number | null;
  gapDays: number | null;
  copayPaid: number | null;
  pharmacyName: string | null;
  pharmacyType: string | null;
}

export interface Kpis {
  openOpportunities: number;
  upcomingAppointments: number;
  conversions: number;
  declines: number;
  /** CONVERTED / (CONVERTED + DECLINED); null when no session has reached a final outcome. */
  conversionRate: number | null;
}

/* ------------------------------ scores ------------------------------ */

/** The scoring action writes 0–100 values. Preserve them, including 0 and 1; never rescale a saved score. */
export function normalizeScore(score: number | null | undefined): number | null {
  if (score == null || !Number.isFinite(score) || score < 0 || score > 100) {
    return null;
  }
  return score;
}

export function likelihoodCategory(score: number | null | undefined): LikelihoodCategory {
  const normalized = normalizeScore(score);
  if (normalized == null) {
    return "Not scored";
  }
  if (normalized >= LIKELIHOOD_THRESHOLDS.high) {
    return "High";
  }
  if (normalized >= LIKELIHOOD_THRESHOLDS.medium) {
    return "Medium";
  }
  return "Low";
}

/** A saved score is reused as-is; scoring is only requested again when the clinician asks for it. */
export function hasSavedScore(row: Pick<OpportunityRow, "likelihoodScore">): boolean {
  return row.likelihoodScore != null;
}

/** Parses a typed score; returns null when it is empty, not a number, or outside 0-100. */
export function parseScoreInput(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

/* ------------------------------ text ------------------------------ */

export function patientName(row: Pick<OpportunityRow, "firstName" | "lastName">): string {
  const name = [row.firstName, row.lastName]
    .filter((part) => part != null && part !== "")
    .join(" ");
  return name === "" ? "Unknown patient" : name;
}

export function initials(row: Pick<OpportunityRow, "firstName" | "lastName">): string {
  const letters = [row.firstName, row.lastName]
    .map((part) => part?.trim().charAt(0).toLocaleUpperCase("en-US") ?? "")
    .join("");
  return letters === "" ? "?" : letters;
}

export function toDateOnly(value: unknown): string | null {
  if (value == null) {
    return null;
  }
  const text = value instanceof Date ? value.toISOString() : String(value);
  const match = /^\d{4}-\d{2}-\d{2}/.exec(text);
  return match ? match[0] : null;
}

/** Splits saved text into display lines, dropping blank lines and leading bullet markers. */
export function splitBullets(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[•\-*·]\s*)+/, "").trim())
    .filter((line) => line !== "");
}

/** "gap_count_90d" -> "Gap count 90d". Used only to label keys that arrive inside stored JSON. */
export function humanizeKey(key: string): string {
  const spaced = key.replace(/[_-]+/g, " ").trim();
  return spaced === "" ? key : spaced.charAt(0).toLocaleUpperCase("en-US") + spaced.slice(1);
}

export interface Metric {
  label: string;
  value: string;
}

/** Reads a stored JSON object of scalar values (e.g. fill gaps in the last 90 days) as label/value pairs. */
export function parseMetrics(json: string | null): Metric[] {
  if (json == null || json.trim() === "") {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== "object" || parsed == null || Array.isArray(parsed)) {
      return [{ label: "Details", value: json }];
    }
    return Object.entries(parsed as Record<string, unknown>)
      .filter(([, value]) => ["string", "number", "boolean"].includes(typeof value))
      .map(([key, value]) => ({ label: humanizeKey(key), value: String(value) }));
  } catch {
    return [{ label: "Details", value: json }];
  }
}

export interface ProgramInfo {
  title: string;
  active: boolean | null;
  details: string[];
}

/** Programs are stored as one JSON string each. Show the name and other text fields, never raw JSON. */
export function parseProgram(summary: string): ProgramInfo {
  try {
    const parsed: unknown = JSON.parse(summary);
    if (typeof parsed !== "object" || parsed == null || Array.isArray(parsed)) {
      return { title: summary, active: null, details: [] };
    }
    const record = parsed as Record<string, unknown>;
    const name = typeof record.program_name === "string" ? record.program_name : null;
    const id = typeof record.program_id === "string" ? record.program_id : null;
    const details = Object.entries(record)
      .filter(
        ([key, value]) =>
          key !== "program_name" &&
          key !== "program_id" &&
          typeof value === "string" &&
          value.trim() !== "",
      )
      .map(([, value]) => value as string);
    return {
      title: name ?? id ?? summary,
      active: typeof record.active === "boolean" ? record.active : null,
      details,
    };
  } catch {
    return { title: summary, active: null, details: [] };
  }
}

/* ------------------------------ prescriptions ------------------------------ */

function sameText(a: string | null | undefined, b: string): boolean {
  return a != null && a.trim().toLocaleLowerCase("en-US") === b;
}

/**
 * An opportunity has no direct prescription link, so use the patient's prescriptions (matched by MRN).
 * Prefer the one whose drug name or brand matches the appointment's drug for conversion; with no match,
 * only use a prescription when the patient has exactly one. Never guess between several.
 */
export function pickPrescription<T extends Pick<PrescriptionRow, "drugName" | "drugBrand">>(
  prescriptions: readonly T[],
  drugForConversion: string | null,
): T | null {
  const needle = drugForConversion?.trim().toLocaleLowerCase("en-US");
  if (needle != null && needle !== "") {
    const exact = prescriptions.find(
      (p) => sameText(p.drugName, needle) || sameText(p.drugBrand, needle),
    );
    if (exact != null) {
      return exact;
    }
    const partial = prescriptions.filter((p) =>
      [p.drugName, p.drugBrand].some((value) => value?.toLocaleLowerCase("en-US").includes(needle)),
    );
    if (partial.length === 1) {
      return partial[0];
    }
  }
  return prescriptions.length === 1 ? prescriptions[0] : null;
}

/* ------------------------------ counseling ------------------------------ */

export const FINAL_OUTCOMES = ["CONVERTED", "DECLINED"] as const;

/** Counseling is complete once a session for the opportunity reached a final outcome. */
export function isCounselingComplete(sessions: readonly Pick<SessionRow, "outcome">[]): boolean {
  return sessions.some((s) => s.outcome === "CONVERTED" || s.outcome === "DECLINED");
}

export function outcomeLabel(outcome: string | null): string {
  return outcome == null ? "—" : humanizeKey(outcome.toLocaleLowerCase("en-US"));
}

/* ------------------------------ appointments table ------------------------------ */

export type SortKey = "date" | "patient" | "department" | "provider" | "type" | "status" | "score";
export type SortDirection = "asc" | "desc";

export interface AppointmentFilters {
  q: string;
  department: string;
  status: string;
  from: string;
  to: string;
}

export const EMPTY_FILTERS: AppointmentFilters = {
  q: "",
  department: "",
  status: "",
  from: "",
  to: "",
};

export function matchesQuery(row: OpportunityRow, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("en-US");
  if (needle === "") {
    return true;
  }
  return [
    patientName(row),
    row.mrn,
    row.opportunityId,
    row.providerName,
    row.department,
    row.appointmentType,
  ]
    .filter((part) => part != null)
    .join(" ")
    .toLocaleLowerCase("en-US")
    .includes(needle);
}

export function filterAppointments(
  rows: readonly OpportunityRow[],
  filters: AppointmentFilters,
): OpportunityRow[] {
  return rows.filter((row) => {
    if (!matchesQuery(row, filters.q)) {
      return false;
    }
    if (filters.department !== "" && row.department !== filters.department) {
      return false;
    }
    if (filters.status !== "" && row.conversionStatus !== filters.status) {
      return false;
    }
    if (
      filters.from !== "" &&
      (row.appointmentDate == null || row.appointmentDate < filters.from)
    ) {
      return false;
    }
    if (filters.to !== "" && (row.appointmentDate == null || row.appointmentDate > filters.to)) {
      return false;
    }
    return true;
  });
}

function sortValue(row: OpportunityRow, key: SortKey): string | number {
  switch (key) {
    case "date":
      return `${row.appointmentDate ?? "9999-12-31"} ${row.appointmentTime ?? ""}`;
    case "patient":
      return patientName(row).toLocaleLowerCase("en-US");
    case "department":
      return (row.department ?? "").toLocaleLowerCase("en-US");
    case "provider":
      return (row.providerName ?? "").toLocaleLowerCase("en-US");
    case "type":
      return (row.appointmentType ?? "").toLocaleLowerCase("en-US");
    case "status":
      return (row.conversionStatus ?? "").toLocaleLowerCase("en-US");
    case "score":
      return normalizeScore(row.likelihoodScore) ?? -1;
  }
}

export function sortAppointments(
  rows: readonly OpportunityRow[],
  key: SortKey,
  direction: SortDirection,
): OpportunityRow[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = sortValue(a, key);
    const right = sortValue(b, key);
    const result =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right));
    return result * sign;
  });
}

export function distinctValues(values: readonly (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => v != null && v !== ""))].sort((a, b) =>
    a.localeCompare(b),
  );
}

/** Global search: best matches first (names that start with the query), capped. */
export function searchOpportunities(
  rows: readonly OpportunityRow[],
  query: string,
  limit = 6,
): OpportunityRow[] {
  const needle = query.trim().toLocaleLowerCase("en-US");
  if (needle === "") {
    return [];
  }
  const matches = rows.filter((row) => matchesQuery(row, needle));
  const startsWith = (row: OpportunityRow): number =>
    patientName(row).toLocaleLowerCase("en-US").startsWith(needle) ||
    String(row.mrn ?? "").startsWith(needle)
      ? 0
      : 1;
  return matches.sort((a, b) => startsWith(a) - startsWith(b)).slice(0, limit);
}

/* ------------------------------ open appointments ------------------------------ */

/** Conversion status OPEN, ignoring case and surrounding whitespace. */
export function isOpenStatus(status: string | null | undefined): boolean {
  return status != null && status.trim().toUpperCase() === "OPEN";
}

export function openAppointments<T extends Pick<OpportunityRow, "conversionStatus">>(
  rows: readonly T[],
): T[] {
  return rows.filter((row) => isOpenStatus(row.conversionStatus));
}

/* ------------------------------ next-N-days window ------------------------------ */

/** The Appointments table lists OPEN opportunities from today through today + this many days. */
export const APPOINTMENT_WINDOW_DAYS = 14;

/** Injectable clock so "today" is testable. */
export type Clock = () => Date;
export const systemClock: Clock = () => new Date();

/** The user's LOCAL calendar date (not UTC) as 'YYYY-MM-DD'. */
export function localIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${month}-${day}`;
}

/** Today's local calendar date from the given clock. */
export function localToday(clock: Clock = systemClock): string {
  return localIsoDate(clock());
}

/** Day number (days since 1970-01-01) of a strict, real calendar 'YYYY-MM-DD' date; else null. */
function isoDayNumber(value: string | null | undefined): number | null {
  if (typeof value !== "string") {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (match == null) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null; // e.g. 2026-02-30
  }
  return Math.round(ms / 86_400_000);
}

/**
 * True when dateStr is a valid 'YYYY-MM-DD' date within today..today+days (both inclusive).
 * `today` is a local 'YYYY-MM-DD' string or a Date (converted with its LOCAL calendar date).
 * Missing / invalid dates (or an invalid today) are never within the window.
 */
export function isWithinNextDays(
  dateStr: string | null | undefined,
  today: string | Date,
  days: number,
): boolean {
  const target = isoDayNumber(dateStr);
  const start = isoDayNumber(typeof today === "string" ? today : localIsoDate(today));
  if (target == null || start == null || !Number.isFinite(days) || days < 0) {
    return false;
  }
  return target >= start && target <= start + Math.floor(days);
}

/** A row shown in the Appointments table: OPEN and its appointment is within the window. */
export function isUpcomingOpenAppointment(
  row: Pick<OpportunityRow, "conversionStatus" | "appointmentDate">,
  today: string | Date,
  days: number = APPOINTMENT_WINDOW_DAYS,
): boolean {
  return isOpenStatus(row.conversionStatus) && isWithinNextDays(row.appointmentDate, today, days);
}

/** OPEN rows whose appointment is within today..today+days, in their original order. */
export function upcomingOpenAppointments<
  T extends Pick<OpportunityRow, "conversionStatus" | "appointmentDate">,
>(rows: readonly T[], today: string | Date, days: number = APPOINTMENT_WINDOW_DAYS): T[] {
  return rows.filter((row) => isUpcomingOpenAppointment(row, today, days));
}

/** Appointments card header, e.g. '3 open in the next 14 days'. */
export function appointmentsHeaderText(
  count: number,
  days: number = APPOINTMENT_WINDOW_DAYS,
): string {
  return `${count} open in the next ${days} days`;
}

/** Appointments card empty state. */
export function appointmentsEmptyText(days: number = APPOINTMENT_WINDOW_DAYS): string {
  return `No open appointments in the next ${days} days.`;
}

/**
 * Which opportunity the detail panel shows.
 * - The selected row while it is visible in the table (by default: OPEN).
 * - The selected row while its counseling / program popup is still open (pinnedId), even if an
 *   Opt-in / Opt-out just made it non-visible, so the popup keeps working until it is closed.
 * - Otherwise, once a selected row stops being visible, the first visible row (or null → empty
 *   state).
 */
export function resolveSelectedRow<
  T extends Pick<OpportunityRow, "opportunityId" | "conversionStatus">,
>(
  allRows: readonly T[],
  selectedId: string | null,
  pinnedId: string | null,
  isVisible: (row: T) => boolean = (row) => isOpenStatus(row.conversionStatus),
): T | null {
  if (selectedId == null) {
    return null;
  }
  const selected = allRows.find((row) => row.opportunityId === selectedId) ?? null;
  if (selected != null && (isVisible(selected) || pinnedId === selectedId)) {
    return selected;
  }
  return allRows.find(isVisible) ?? null;
}

/* ------------------------------ 30-day opportunity value ------------------------------ */

export const OPPORTUNITY_VALUE_30DAY_KEY = "estimated_opportunity_value_for_30day";

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[$,\s]/g, "");
    if (cleaned === "") {
      return null;
    }
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function valueFromEntry(entry: unknown): number | null {
  if (typeof entry !== "object" || entry == null || Array.isArray(entry)) {
    return null;
  }
  return toFiniteNumber((entry as Record<string, unknown>)[OPPORTUNITY_VALUE_30DAY_KEY]);
}

/**
 * Reads `estimated_opportunity_value_for_30day` from an opportunity's prescriptionJson.
 * The JSON may be one object or an array of objects (values are summed). Malformed JSON or entries
 * without a numeric value are skipped; returns null when no value is found. Never logs the input.
 */
export function parseOpportunityValue30Day(json: string | null | undefined): number | null {
  if (json == null || json.trim() === "") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (Array.isArray(parsed)) {
    const values = parsed.map(valueFromEntry).filter((v): v is number => v != null);
    return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0);
  }
  return valueFromEntry(parsed);
}

/** "$505" for whole dollars, "$505.50" otherwise, "—" when missing. */
export function formatCurrency(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }
  const whole = Number.isInteger(value);
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

/* ------------------------------ work items ------------------------------ */

export interface WorkItemRow {
  uniqueId: string;
  opportunityId: string | null;
  dateCreated: string | null;
  action1: string | null;
  action2: string | null;
  status: string | null;
}

/** Newest first by dateCreated (missing dates last), then uniqueId ascending. */
export function sortWorkItems(items: readonly WorkItemRow[]): WorkItemRow[] {
  return [...items].sort((a, b) => {
    if (a.dateCreated !== b.dateCreated) {
      if (a.dateCreated == null) {
        return 1;
      }
      if (b.dateCreated == null) {
        return -1;
      }
      const left = Date.parse(a.dateCreated);
      const right = Date.parse(b.dateCreated);
      const byDate =
        Number.isFinite(left) && Number.isFinite(right)
          ? right - left
          : b.dateCreated.localeCompare(a.dateCreated);
      if (byDate !== 0) {
        return byDate;
      }
    }
    return a.uniqueId.localeCompare(b.uniqueId);
  });
}

export interface WorkItemPatient {
  name: string;
  mrn: number | null;
  /** True when the opportunity was found among the loaded opportunities. */
  found: boolean;
}

export function workItemPatient(
  item: Pick<WorkItemRow, "opportunityId">,
  opportunities: ReadonlyMap<string, OpportunityRow>,
): WorkItemPatient {
  const opportunity =
    item.opportunityId != null ? opportunities.get(item.opportunityId) : undefined;
  if (opportunity == null) {
    return { name: item.opportunityId ?? "—", mrn: null, found: false };
  }
  return { name: patientName(opportunity), mrn: opportunity.mrn, found: true };
}

export function linkedOpportunityLabel(
  item: Pick<WorkItemRow, "opportunityId">,
  opportunities: ReadonlyMap<string, Pick<OpportunityRow, "conversionStatus">>,
): string {
  if (item.opportunityId == null) {
    return "—";
  }
  const status = opportunities.get(item.opportunityId)?.conversionStatus;
  const converted = status != null && status.trim().toUpperCase() === "CONVERTED";
  return converted ? `${item.opportunityId} — Converted` : item.opportunityId;
}

/* ------------------------------ KPIs & notifications ------------------------------ */

export function computeKpis(
  rows: readonly OpportunityRow[],
  sessions: readonly Pick<SessionRow, "outcome">[],
  today: string,
): Kpis {
  const conversions = sessions.filter((s) => s.outcome === "CONVERTED").length;
  const declines = sessions.filter((s) => s.outcome === "DECLINED").length;
  const resolved = conversions + declines;

  return {
    openOpportunities: rows.filter((r) => r.conversionStatus === "OPEN").length,
    upcomingAppointments: rows.filter(
      (r) => r.appointmentDate != null && r.appointmentDate >= today,
    ).length,
    conversions,
    declines,
    conversionRate: resolved === 0 ? null : conversions / resolved,
  };
}

export function outcomeBreakdown(
  sessions: readonly Pick<SessionRow, "outcome">[],
): { outcome: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const session of sessions) {
    const key = session.outcome ?? "UNKNOWN";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([outcome, count]) => ({ outcome, count }))
    .sort((a, b) => b.count - a.count);
}

export function departmentBreakdown(
  rows: readonly OpportunityRow[],
): { department: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = row.department ?? "Unassigned";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count || a.department.localeCompare(b.department));
}

export interface AppNotification {
  id: string;
  tone: "info" | "warning";
  title: string;
  detail: string;
  /** Appointment filters that reproduce this notification on the Appointments page. */
  filters: Partial<AppointmentFilters>;
}

/** Notifications are derived from live data; there are none when nothing needs attention. */
export function buildNotifications(
  rows: readonly OpportunityRow[],
  sessions: readonly Pick<SessionRow, "outcome">[],
  today: string,
): AppNotification[] {
  const items: AppNotification[] = [];

  const todays = rows.filter((r) => r.appointmentDate === today).length;
  if (todays > 0) {
    items.push({
      id: "today",
      tone: "info",
      title: `${todays} appointment${todays === 1 ? "" : "s"} today`,
      detail: "Review these patients before they arrive.",
      filters: { from: today, to: today },
    });
  }

  const unscored = rows.filter(
    (r) => r.appointmentDate != null && r.appointmentDate >= today && r.likelihoodScore == null,
  ).length;
  if (unscored > 0) {
    items.push({
      id: "unscored",
      tone: "warning",
      title: `${unscored} upcoming appointment${unscored === 1 ? " has" : "s have"} no likelihood score`,
      detail: "Open the patient workspace to review the conversion assessment.",
      filters: { from: today },
    });
  }

  const inProgress = sessions.filter((s) => s.outcome === "IN_PROGRESS").length;
  if (inProgress > 0) {
    items.push({
      id: "in-progress",
      tone: "info",
      title: `${inProgress} counseling session${inProgress === 1 ? " is" : "s are"} in progress`,
      detail: "Resume them from the patient's Counseling History.",
      filters: {},
    });
  }

  return items;
}
