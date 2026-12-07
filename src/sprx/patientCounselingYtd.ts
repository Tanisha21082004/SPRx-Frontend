export interface PatientCounselingYtd {
  period: { start: string; end: string };
  converted: number;
  notConverted: number;
  declined: number;
  totalSessions: number;
  convertedRevenue: number;
  margin: number;
}

function record(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function calendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function amount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Dedicated session-date YTD payload only; never substitute appointment/all-time totals. */
export function parsePatientCounselingYtd(raw: unknown): PatientCounselingYtd | null {
  let root: unknown;
  try {
    root = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  if (!record(root) || !record(root.counselingPeriod) || !record(root.counselingYtdTotals)) {
    return null;
  }
  const p = root.counselingPeriod;
  const t = root.counselingYtdTotals;
  if (
    p.type !== "YTD" ||
    p.basis !== "COUNSELING_DATE" ||
    !calendarDate(p.start) ||
    !calendarDate(p.end) ||
    p.start !== `${p.end.slice(0, 4)}-01-01` ||
    p.end < p.start ||
    t.countUnit !== "DISTINCT_COUNSELING_ID"
  ) {
    return null;
  }
  const converted = count(t.totalConverted);
  const notConverted = count(t.totalNotConverted);
  const declined = count(t.totalDeclined);
  const totalSessions = count(t.totalSessions);
  const convertedRevenue = amount(t.totalRevenueFromConverted);
  const margin = amount(t.totalGrossMarginFromConverted);
  if (
    converted == null ||
    notConverted == null ||
    declined == null ||
    totalSessions == null ||
    convertedRevenue == null ||
    margin == null ||
    converted + notConverted !== totalSessions ||
    declined > notConverted
  ) {
    return null;
  }
  return {
    period: { start: p.start, end: p.end },
    converted,
    notConverted,
    declined,
    totalSessions,
    convertedRevenue,
    margin,
  };
}
