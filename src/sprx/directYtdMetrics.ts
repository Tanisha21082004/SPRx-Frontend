import type { CaptureDepartment } from "./executiveModel";

export interface YtdPeriod {
  start: string;
  end: string;
}

/** Same UTC calendar-year window as CalculateExecutiveKPIs, including today. */
export function ytdPeriod(now = new Date()): YtdPeriod {
  const end = now.toISOString().slice(0, 10);
  return { start: `${end.slice(0, 4)}-01-01`, end };
}

export function withinYtd(value: string | null | undefined, period: YtdPeriod): boolean {
  return (
    !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= period.start && value <= period.end
  );
}

export interface FinancialGroup {
  readonly $group: { readonly department?: string | null; readonly pharmacyType?: string | null };
  readonly $count: number;
  readonly payerPaidAmount?: { readonly sum?: number | null };
  readonly patientCopayCollected?: { readonly sum?: number | null };
  readonly grossMargin?: { readonly sum?: number | null };
  readonly wacMissedOpportunity?: { readonly sum?: number | null };
}
const normalized = (value: string | null | undefined) => value?.trim().toUpperCase() ?? "";
const sumValue = (value: number | null | undefined) => (value == null ? 0 : value);

/** Financial Transaction rules only; Opportunity status never reclassifies a pharmacy fill. */
export function summarizeFinancialYtd(groups: readonly FinancialGroup[], expectedCount: number) {
  if (groups.reduce((n, row) => n + row.$count, 0) !== expectedCount) {
    throw new Error("Financial aggregation is incomplete; totals are unavailable.");
  }
  const departments = new Map<string, CaptureDepartment>();
  for (const group of groups) {
    const department = group.$group.department?.trim() || "Unknown";
    const row = departments.get(department) ?? {
      department,
      grossRevenue: 0,
      grossMargin: 0,
      missedRevenue: 0,
      captureRate: null,
      written: 0,
      internal: 0,
      external: 0,
    };
    row.written = (row.written ?? 0) + group.$count;
    const pharmacy = normalized(group.$group.pharmacyType);
    if (pharmacy === "INTERNAL") {
      row.internal = (row.internal ?? 0) + group.$count;
      row.grossRevenue =
        (row.grossRevenue ?? 0) +
        sumValue(group.payerPaidAmount?.sum) +
        sumValue(group.patientCopayCollected?.sum);
      row.grossMargin = (row.grossMargin ?? 0) + sumValue(group.grossMargin?.sum);
    } else if (pharmacy === "EXTERNAL") {
      row.external = (row.external ?? 0) + group.$count;
      row.missedRevenue = (row.missedRevenue ?? 0) + sumValue(group.wacMissedOpportunity?.sum);
    }
    row.captureRate = row.written ? (row.internal ?? 0) / row.written : null;
    departments.set(department, row);
  }
  const rows = [...departments.values()].sort((a, b) => a.department.localeCompare(b.department));
  const total = (key: "grossRevenue" | "grossMargin" | "missedRevenue" | "internal") =>
    rows.reduce((n, row) => n + (row[key] ?? 0), 0);
  const internal = total("internal");
  return {
    rows,
    top: {
      revenue: total("grossRevenue"),
      margin: total("grossMargin"),
      missedRevenue: total("missedRevenue"),
      written: expectedCount,
      internal,
      captureRate: expectedCount ? internal / expectedCount : null,
    },
  };
}

export interface CounselingMetricSession {
  readonly counselingId: string;
  readonly counselingDate?: string | null;
  readonly outcome?: string | null;
  readonly mrn?: number | null;
}

/** Counts distinct dated sessions, not opportunities, appointments, or completion flags. */
export function summarizeCounselingYtd(
  sessions: readonly CounselingMetricSession[],
  period: YtdPeriod,
) {
  const distinct = new Map<string, CounselingMetricSession>();
  for (const session of sessions) {
    if (session.counselingId && withinYtd(session.counselingDate, period)) {
      distinct.set(session.counselingId, session);
    }
  }
  let converted = 0;
  let declined = 0;
  const mrns = new Set<number>();
  for (const session of distinct.values()) {
    const status = normalized(session.outcome);
    if (status === "CONVERTED") {
      converted += 1;
      if (session.mrn != null) {
        mrns.add(session.mrn);
      }
    }
    if (status === "DECLINED") {
      declined += 1;
    }
  }
  return {
    converted,
    declined,
    notConverted: distinct.size - converted,
    totalSessions: distinct.size,
    convertedMrns: [...mrns].sort((a, b) => a - b),
  };
}
