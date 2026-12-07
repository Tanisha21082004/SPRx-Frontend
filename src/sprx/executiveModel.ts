import { parsePatientCounselingYtd, type PatientCounselingYtd } from "./patientCounselingYtd";
export interface CaptureDepartment {
  department: string;
  grossRevenue: number | null;
  grossMargin: number | null;
  captureRate: number | null;
  missedRevenue: number | null;
  written: number | null;
  internal: number | null;
  external: number | null;
}

export interface PerformanceDepartment {
  department: string;
  conversionRate: number | null;
  open: number | null;
  potentialRevenue: number | null;
  converted: number | null;
  total: number | null;
  notConverted: number | null;
  declined: number | null;
  convertedRevenue: number | null;
  grossMargin: number | null;
  status: string | null;
  /** Live "converted/total" label from the Executive KPI record, when available. */
  convertedLabel?: string | null;
  metricSource?: string | null;
}

/** One entry of the Executive KPI `departmentMetricsJson` array. */
export interface DepartmentMetric {
  department: string;
  metricSource?: string | null;
  open: number | null;
  converted: number | null;
  declined: number | null;
  total: number | null;
  notConverted: number | null;
  /** Fraction (0–1). */
  conversionRate: number | null;
  /** Percent points (0–100). */
  conversionRatePct: number | null;
  status: string | null;
  convertedLabel: string | null;
  estimatedPotentialRevenue: number | null;
  revenueFromConverted: number | null;
  grossMargin: number | null;
  prescriptionsWritten: number | null;
  prescriptionsFilledInternal: number | null;
  prescriptionsFilledExternal: number | null;
  captureGrossRevenue: number | null;
  captureGrossMargin: number | null;
  /** Percent points (0–100). */
  captureRatePct: number | null;
  missedOpportunityRevenue: number | null;
}

/** The Executive KPI `programTotalsJson` object. */
export interface ProgramTotals {
  totalOpen: number | null;
  totalConverted: number | null;
  totalNotConverted: number | null;
  totalDeclined: number | null;
  totalAppointments: number | null;
  /** Fraction (0–1). */
  programConversionRate: number | null;
  /** Percent points (0–100). */
  programConversionRatePct: number | null;
  programStatus: string | null;
  totalEstimatedPotentialRevenue: number | null;
  totalRevenueFromConverted: number | null;
  totalGrossMarginFromConverted: number | null;
}

/** React Query key for the single server-calculated executive KPI record. */
export const EXECUTIVE_KPI_KEY = ["sprx", "executive-kpi", "CURRENT"] as const;
export const EXECUTIVE_KPI_ID = "CURRENT";

/** Server-calculated headline KPIs ([SPRx]Executive KPI, kpiId CURRENT). */
export interface ExecutiveKpiSnapshot {
  totalOpportunities: number | null;
  openOpportunities: number | null;
  convertedOpportunities: number | null;
  declinedOpportunities: number | null;
  /** Percent points (0–100). */
  conversionRatePct: number | null;
  conversionStatusLabel: string | null;
  highLikelihoodOpportunities: number | null;
  averageLikelihoodScore: number | null;
  totalEstimatedRevenue: number | null;
  convertedRevenue: number | null;
  grossMargin: number | null;
  /** Percent points (0–100). */
  marginPct: number | null;
  counselingSessionsCompleted: number | null;
  calculatedAt: string | null;
  calculationVersion?: number | null;
  refreshStatus?: string | null;
  /** Live top-row KPIs (Weekly KPI pipeline rules over Financial Transactions). */
  grossRevenueInternal?: number | null;
  grossMarginInternal?: number | null;
  /** Percent points (0–100). */
  captureRatePct?: number | null;
  missedOpportunityRevenue?: number | null;
  prescriptionsWritten?: number | null;
  prescriptionsFilledInternal?: number | null;
  prescriptionsFilledExternal?: number | null;
  /** Parsed `departmentMetricsJson`; null when missing or invalid. */
  departmentMetrics?: DepartmentMetric[] | null;
  /** Parsed `programTotalsJson`; null when missing or invalid. */
  programTotals?: ProgramTotals | null;
  patientCounselingYtd?: PatientCounselingYtd | null;
  /** Opportunity + linked Counseling Session table; never appointment/pipeline fallback. */
  opportunityDepartmentPerformance?: DepartmentMetric[] | null;
  /** YTD window of the 4 headline financial cards; null/absent means not YTD. */
  headlinePeriod?: HeadlinePeriod | null;
  /**
   * YTD window of the Patient Counseling program totals (by counseling session date);
   * null/absent means those totals are not YTD.
   */
  counselingPeriod?: CounselingPeriod | null;
}

export type TopKpiSource = "kpi" | "pipeline" | "mixed" | "none";

export interface TopKpis {
  revenue: number | null;
  margin: number | null;
  /** Fraction (0–1). */
  captureRate: number | null;
  missedRevenue: number | null;
  written: number | null;
  internal: number | null;
  /** Where the values came from: KPI record, Weekly KPI pipeline rows, or both. */
  source: TopKpiSource;
}

/** Sums the available values; null only when no value is available at all. */
export function availableSum(values: readonly (number | null)[]): number | null {
  const present = values.filter((v): v is number => v != null && Number.isFinite(v));
  return present.length ? present.reduce((sum, v) => sum + v, 0) : null;
}

/** Department totals from the already-loaded Weekly KPI rows (capture = Σ internal ÷ Σ written). */
export function pipelineTopKpis(rows: readonly CaptureDepartment[]): Omit<TopKpis, "source"> {
  const written = availableSum(rows.map((r) => r.written));
  const internal = availableSum(rows.map((r) => r.internal));
  return {
    revenue: availableSum(rows.map((r) => r.grossRevenue)),
    margin: availableSum(rows.map((r) => r.grossMargin)),
    captureRate: fraction(internal, written),
    missedRevenue: availableSum(rows.map((r) => r.missedRevenue)),
    written,
    internal,
  };
}

/**
 * Top-row KPIs: prefer the live Executive KPI record field by field; fall back to Weekly KPI
 * pipeline totals when the record is missing or a field is null, so values are never empty
 * while any data exists.
 */
export function resolveTopKpis(
  snapshot: ExecutiveKpiSnapshot | null,
  rows: readonly CaptureDepartment[],
): TopKpis {
  const pipeline = pipelineTopKpis(rows);
  let fromKpi = 0;
  let fromPipeline = 0;
  const pick = (live: number | null | undefined, fallback: number | null) => {
    if (live != null && Number.isFinite(live)) {
      fromKpi += 1;
      return live;
    }
    if (fallback != null) {
      fromPipeline += 1;
    }
    return fallback;
  };
  const revenue = pick(snapshot?.grossRevenueInternal, pipeline.revenue);
  const margin = pick(snapshot?.grossMarginInternal, pipeline.margin);
  const missedRevenue = pick(snapshot?.missedOpportunityRevenue, pipeline.missedRevenue);
  const liveCapture =
    snapshot?.captureRatePct != null &&
    snapshot.captureRatePct >= 0 &&
    snapshot.captureRatePct <= 100
      ? snapshot.captureRatePct / 100
      : null;
  const captureFromKpi = liveCapture != null;
  const captureRate = pick(liveCapture, pipeline.captureRate);
  const written = captureFromKpi ? (snapshot?.prescriptionsWritten ?? null) : pipeline.written;
  const internal = captureFromKpi
    ? (snapshot?.prescriptionsFilledInternal ?? null)
    : pipeline.internal;
  const source: TopKpiSource =
    fromKpi && fromPipeline ? "mixed" : fromKpi ? "kpi" : fromPipeline ? "pipeline" : "none";
  return { revenue, margin, captureRate, missedRevenue, written, internal, source };
}

export function toExecutiveKpi(row: { readonly [key: string]: unknown }): ExecutiveKpiSnapshot {
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() !== "" ? value : null;
  return {
    totalOpportunities: numeric(row.totalOpportunities),
    openOpportunities: numeric(row.openOpportunities),
    convertedOpportunities: numeric(row.convertedOpportunities),
    declinedOpportunities: numeric(row.declinedOpportunities),
    conversionRatePct: numeric(row.conversionRatePct),
    conversionStatusLabel: text(row.conversionStatusLabel),
    highLikelihoodOpportunities: numeric(row.highLikelihoodOpportunities),
    averageLikelihoodScore: numeric(row.averageLikelihoodScore),
    totalEstimatedRevenue: numeric(row.totalEstimatedRevenue),
    convertedRevenue: numeric(row.convertedRevenue),
    grossMargin: numeric(row.grossMargin),
    marginPct: numeric(row.marginPct),
    counselingSessionsCompleted: numeric(row.counselingSessionsCompleted),
    calculatedAt: text(row.calculatedAt),
    calculationVersion: numeric(row.calculationVersion),
    refreshStatus: text(row.refreshStatus),
    grossRevenueInternal: numeric(row.grossRevenueInternal),
    grossMarginInternal: numeric(row.grossMarginInternal),
    captureRatePct: numeric(row.captureRatePct),
    missedOpportunityRevenue: numeric(row.missedOpportunityRevenue),
    prescriptionsWritten: numeric(row.prescriptionsWritten),
    prescriptionsFilledInternal: numeric(row.prescriptionsFilledInternal),
    prescriptionsFilledExternal: numeric(row.prescriptionsFilledExternal),
    departmentMetrics: parseDepartmentMetrics(row.departmentMetricsJson),
    programTotals: parseProgramTotals(row.programTotalsJson),
    patientCounselingYtd: parsePatientCounselingYtd(row.programTotalsJson),
    opportunityDepartmentPerformance: parseOpportunityPerformance(row.programTotalsJson),
    headlinePeriod: parseHeadlinePeriod(row.programTotalsJson),
    counselingPeriod: parseCounselingPeriod(row.programTotalsJson),
  };
}

export interface HeadlinePeriod {
  start: string;
  end: string;
  latestTransactionDate: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Year-to-date window of the 4 headline cards; null when the snapshot is not YTD. */
export function parseHeadlinePeriod(raw: unknown): HeadlinePeriod | null {
  const root = safeJson(raw);
  if (!isRecord(root) || !isRecord(root.headlinePeriod)) {
    return null;
  }
  const p = root.headlinePeriod;
  if (p.type !== "YTD" || typeof p.start !== "string" || typeof p.end !== "string") {
    return null;
  }
  if (!ISO_DATE.test(p.start) || !ISO_DATE.test(p.end)) {
    return null;
  }
  const latest =
    typeof p.latestTransactionDate === "string" && ISO_DATE.test(p.latestTransactionDate)
      ? p.latestTransactionDate
      : null;
  return { start: p.start, end: p.end, latestTransactionDate: latest };
}

export interface CounselingPeriod {
  start: string;
  end: string;
}

/**
 * Year-to-date window of the Patient Counseling totals, written by CalculateExecutiveKPIs as
 * `counselingPeriod: { type: "YTD", basis: "COUNSELING_DATE", start, end }`. Totals are only
 * labelled YTD when this marker is present, so older all-time snapshots are never mislabelled.
 */
export function parseCounselingPeriod(raw: unknown): CounselingPeriod | null {
  const root = safeJson(raw);
  if (!isRecord(root) || !isRecord(root.counselingPeriod)) {
    return null;
  }
  const p = root.counselingPeriod;
  if (
    p.type !== "YTD" ||
    p.basis !== "COUNSELING_DATE" ||
    typeof p.start !== "string" ||
    typeof p.end !== "string" ||
    !ISO_DATE.test(p.start) ||
    !ISO_DATE.test(p.end)
  ) {
    return null;
  }
  return { start: p.start, end: p.end };
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

/** Parses a JSON string (or already-parsed value) without ever throwing. */
function safeJson(raw: unknown): unknown {
  if (typeof raw !== "string") {
    return raw ?? undefined;
  }
  if (raw.trim() === "") {
    return undefined;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** A 0–1 fraction or null. */
function validFraction(value: number | null): number | null {
  return value != null && value >= 0 && value <= 1 ? value : null;
}

/** Converts a 0–100 percent-point value to a fraction; out-of-range values become null. */
function pctToFraction(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) && value >= 0 && value <= 100 ? value / 100 : null;
}

/**
 * Parses `departmentMetricsJson`. Entries without a department name (or duplicates) are skipped;
 * returns null when the value is missing, not valid JSON, not an array, or has no valid entries.
 * Result is sorted by department.
 */
export function parseDepartmentMetrics(raw: unknown): DepartmentMetric[] | null {
  const parsed = safeJson(raw);
  if (!Array.isArray(parsed)) {
    return null;
  }
  const seen = new Set<string>();
  const rows: DepartmentMetric[] = [];
  for (const entry of parsed) {
    if (!isRecord(entry)) {
      continue;
    }
    const department = nonEmptyText(entry.department);
    if (department == null || seen.has(department)) {
      continue;
    }
    seen.add(department);
    rows.push({
      department,
      open: numeric(entry.open),
      converted: numeric(entry.converted),
      declined: numeric(entry.declined),
      total: numeric(entry.total),
      notConverted: numeric(entry.notConverted),
      conversionRate: numeric(entry.conversionRate),
      conversionRatePct: numeric(entry.conversionRatePct),
      status: nonEmptyText(entry.status),
      convertedLabel: nonEmptyText(entry.convertedLabel),
      ...(nonEmptyText(entry.metricSource)
        ? { metricSource: nonEmptyText(entry.metricSource) }
        : {}),
      estimatedPotentialRevenue: numeric(entry.estimatedPotentialRevenue),
      revenueFromConverted: numeric(entry.revenueFromConverted),
      grossMargin: numeric(entry.grossMargin),
      prescriptionsWritten: numeric(entry.prescriptionsWritten),
      prescriptionsFilledInternal: numeric(entry.prescriptionsFilledInternal),
      prescriptionsFilledExternal: numeric(entry.prescriptionsFilledExternal),
      captureGrossRevenue: numeric(entry.captureGrossRevenue),
      captureGrossMargin: numeric(entry.captureGrossMargin),
      captureRatePct: numeric(entry.captureRatePct),
      missedOpportunityRevenue: numeric(entry.missedOpportunityRevenue),
    });
  }
  rows.sort((a, b) => a.department.localeCompare(b.department));
  return rows.length ? rows : null;
}

const PROGRAM_NUMBER_KEYS = [
  "totalOpen",
  "totalConverted",
  "totalNotConverted",
  "totalDeclined",
  "totalAppointments",
  "programConversionRate",
  "programConversionRatePct",
  "totalEstimatedPotentialRevenue",
  "totalRevenueFromConverted",
  "totalGrossMarginFromConverted",
] as const;

/**
 * Parses `programTotalsJson`; returns null when missing, not valid JSON, not an object,
 * or when it contains no numeric program total at all.
 */
export function parseProgramTotals(raw: unknown): ProgramTotals | null {
  const parsed = safeJson(raw);
  if (!isRecord(parsed)) {
    return null;
  }
  const totals = {
    programStatus: nonEmptyText(parsed.programStatus),
  } as ProgramTotals;
  let present = 0;
  for (const key of PROGRAM_NUMBER_KEYS) {
    const value = numeric(parsed[key]);
    totals[key] = value;
    if (value != null) {
      present += 1;
    }
  }
  return present ? totals : null;
}

/** A source marker prevents silently displaying older appointment-based department figures. */
export function parseOpportunityPerformance(raw: unknown): DepartmentMetric[] | null {
  const root = safeJson(raw);
  if (!isRecord(root)) {
    return null;
  }
  const value = root.opportunityDepartmentPerformance;
  if (
    !isRecord(value) ||
    value.source !== "opportunity-counseling-v1" ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.rows)
  ) {
    return null;
  }
  return value.rows.length === 0 ? [] : parseDepartmentMetrics(value.rows);
}

export type SectionSource = "kpi" | "pipeline";

/** Prefers the live value; uses the fallback only when the live value is missing. */
function prefer<T>(live: T | null | undefined, fallback: T | null | undefined): T | null {
  return live ?? fallback ?? null;
}

/**
 * Capture Rate by Department rows: live `departmentMetricsJson` (captureGrossRevenue,
 * captureGrossMargin, captureRatePct, missedOpportunityRevenue) when present, with missing
 * fields filled from the matching Weekly KPI row; otherwise the Weekly KPI rows.
 */
export function resolveCaptureRows(
  snapshot: ExecutiveKpiSnapshot | null,
  pipelineRows: readonly CaptureDepartment[],
): { rows: CaptureDepartment[]; source: SectionSource } {
  const live = snapshot?.departmentMetrics;
  if (!live?.length) {
    return { rows: [...pipelineRows], source: "pipeline" };
  }
  const byDepartment = new Map(pipelineRows.map((row) => [row.department, row]));
  return {
    source: "kpi",
    rows: live.map((m) => {
      const fallback = byDepartment.get(m.department);
      return {
        department: m.department,
        grossRevenue: prefer(m.captureGrossRevenue, fallback?.grossRevenue),
        grossMargin: prefer(m.captureGrossMargin, fallback?.grossMargin),
        captureRate: prefer(pctToFraction(m.captureRatePct), fallback?.captureRate),
        missedRevenue: prefer(m.missedOpportunityRevenue, fallback?.missedRevenue),
        written: prefer(m.prescriptionsWritten, fallback?.written),
        internal: prefer(m.prescriptionsFilledInternal, fallback?.internal),
        external: prefer(m.prescriptionsFilledExternal, fallback?.external),
      };
    }),
  };
}

/**
 * Department Performance uses the versioned Opportunity + Counseling Session result only.
 * Missing/older snapshots show no rows until recalculation, never legacy appointment metrics.
 */
export function resolvePerformanceRows(
  snapshot: ExecutiveKpiSnapshot | null,
  pipelineRows: readonly PerformanceDepartment[],
): { rows: PerformanceDepartment[]; source: "kpi" | "none" } {
  // Retain the caller signature, but never mix appointment-based pipeline values into this table.
  void pipelineRows;
  const live = snapshot?.opportunityDepartmentPerformance;
  if (live == null) {
    return { rows: [], source: "none" };
  }
  return {
    source: "kpi",
    rows: live.map((m) => ({
      department: m.department,
      conversionRate: validFraction(m.conversionRate) ?? pctToFraction(m.conversionRatePct),
      open: m.open,
      potentialRevenue: m.estimatedPotentialRevenue,
      converted: m.converted,
      total: m.total,
      notConverted: m.notConverted,
      declined: m.declined,
      convertedRevenue: null,
      grossMargin: null,
      status: m.status,
      convertedLabel: m.convertedLabel,
      ...(m.metricSource ? { metricSource: m.metricSource } : {}),
    })),
  };
}

export interface ProgramSummary {
  converted: number | null;
  total: number | null;
  notConverted: number | null;
  declined: number | null;
  convertedRevenue: number | null;
  margin: number | null;
  /** Fraction (0–1). */
  conversionRate: number | null;
  source: SectionSource;
}

/**
 * Program-level counseling totals (Patient Counseling panel, Active Programs row, brief's
 * "Program overall"): live `programTotalsJson` when present, field by field, falling back to
 * totals over the complete Department Performance pipeline rows.
 */
export function resolveProgramSummary(
  snapshot: ExecutiveKpiSnapshot | null,
  completePipelineRows: readonly PerformanceDepartment[],
): ProgramSummary {
  const fallback = performanceTotals(completePipelineRows);
  const live = snapshot?.programTotals;
  if (live == null) {
    return {
      converted: fallback.converted,
      total: fallback.total,
      notConverted: fallback.notConverted,
      declined: fallback.declined,
      convertedRevenue: fallback.convertedRevenue,
      margin: fallback.margin,
      conversionRate: fallback.conversionRate,
      source: "pipeline",
    };
  }
  return {
    converted: prefer(live.totalConverted, fallback.converted),
    total: prefer(live.totalAppointments, fallback.total),
    notConverted: prefer(live.totalNotConverted, fallback.notConverted),
    declined: prefer(live.totalDeclined, fallback.declined),
    convertedRevenue: prefer(live.totalRevenueFromConverted, fallback.convertedRevenue),
    margin: prefer(live.totalGrossMarginFromConverted, fallback.margin),
    conversionRate: prefer(
      pctToFraction(live.programConversionRatePct) ?? validFraction(live.programConversionRate),
      fallback.conversionRate,
    ),
    source: "kpi",
  };
}

/** Formats a 0–100 percent-point value; out-of-range or missing values render as —. */
export function percentPoints(value: number | null): string {
  return percent(value == null ? null : value / 100);
}

export function score(value: number | null): string {
  return value == null
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

export function timestamp(value: string | null): string | null {
  if (value == null) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export function numeric(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

/** Missing values must not masquerade as zero or produce understated financial totals. */
export function completeSum(values: readonly (number | null)[]): number | null {
  if (!values.length || values.some((v) => v == null || !Number.isFinite(v))) {
    return null;
  }
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

export function fraction(numerator: number | null, denominator: number | null): number | null {
  if (
    numerator == null ||
    denominator == null ||
    denominator <= 0 ||
    numerator < 0 ||
    numerator > denominator
  ) {
    return null;
  }
  return numerator / denominator;
}

export function captureTotals(rows: readonly CaptureDepartment[]) {
  const written = completeSum(rows.map((r) => r.written));
  const internal = completeSum(rows.map((r) => r.internal));
  return {
    revenue: completeSum(rows.map((r) => r.grossRevenue)),
    margin: completeSum(rows.map((r) => r.grossMargin)),
    missedRevenue: completeSum(rows.map((r) => r.missedRevenue)),
    captureRate: fraction(internal, written),
    written,
    internal,
  };
}

export function performanceTotals(rows: readonly PerformanceDepartment[]) {
  const converted = completeSum(rows.map((r) => r.converted));
  const total = completeSum(rows.map((r) => r.total));
  return {
    converted,
    total,
    conversionRate: fraction(converted, total),
    open: completeSum(rows.map((r) => r.open)),
    notConverted: completeSum(rows.map((r) => r.notConverted)),
    declined: completeSum(rows.map((r) => r.declined)),
    potentialRevenue: completeSum(rows.map((r) => r.potentialRevenue)),
    convertedRevenue: completeSum(rows.map((r) => r.convertedRevenue)),
    margin: completeSum(rows.map((r) => r.grossMargin)),
  };
}

export function money(value: number | null): string {
  return value == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value);
}

export function count(value: number | null): string {
  return value == null ? "—" : new Intl.NumberFormat("en-US").format(value);
}

/** Both source rate fields are fractions (0–1), not percent-point values. */
export function percent(value: number | null): string {
  return value == null || !Number.isFinite(value) || value < 0 || value > 1
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value);
}

export function sortRows<T extends { department: string }>(
  rows: readonly T[],
  key: keyof T,
  direction: "asc" | "desc",
): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (left == null && right == null) {
      return a.department.localeCompare(b.department);
    }
    if (left == null) {
      return 1;
    }
    if (right == null) {
      return -1;
    }
    const delta =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right));
    return delta * sign || a.department.localeCompare(b.department);
  });
}

/** Selection-only union. Missing performance is null, never synthetic zero-valued KPI data. */
export function selectableDepartmentRows(
  capture: readonly CaptureDepartment[],
  performance: readonly PerformanceDepartment[],
): PerformanceDepartment[] {
  const byDepartment = new Map(performance.map((row) => [row.department, row]));
  for (const row of capture) {
    if (!byDepartment.has(row.department)) {
      byDepartment.set(row.department, {
        department: row.department,
        conversionRate: null,
        open: null,
        potentialRevenue: null,
        converted: null,
        total: null,
        notConverted: null,
        declined: null,
        convertedRevenue: null,
        grossMargin: null,
        status: null,
      });
    }
  }
  return [...byDepartment.values()].sort((a, b) => a.department.localeCompare(b.department));
}

export function selectedDepartment(
  rows: readonly PerformanceDepartment[],
  selected: string | null,
): PerformanceDepartment | null {
  return (
    rows.find((r) => r.department === selected) ??
    sortRows(rows, "conversionRate", "asc")[0] ??
    null
  );
}
