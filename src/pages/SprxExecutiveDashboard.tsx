import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button, Callout, Icon, Tag } from "@blueprintjs/core";
import type { IconName } from "@blueprintjs/icons";
import { DescribedKpi } from "@/components/DescribedKpi";
import { UHealthBrand } from "@/components/UHealthBrand";
import { CaptureRing, DepartmentBars, MarginBar } from "@/components/ExecutiveMetricVisuals";
import {
  type CaptureDepartment,
  type PerformanceDepartment,
  count,
  money,
  percent,
  resolveCaptureRows,
  resolveProgramSummary,
  selectableDepartmentRows,
  selectedDepartment,
  sortRows,
  timestamp,
} from "@/sprx/executiveModel";
import { refreshExecutiveDashboard } from "@/sprx/refreshExecutiveDashboard";
import { useExecutiveData } from "@/sprx/useExecutiveData";
import { DashboardIdentityText } from "@/components/DashboardIdentityText";
import { useFinancialYtd, useCounselingYtd, useDepartmentPerformanceYtd } from "@/sprx/useDirectYtdMetrics";
import { triggerOnce, useRefreshExecutiveKpis } from "@/sprx/useRefreshExecutiveKpis";
import "./SprxExecutiveDashboard.css";

function Panel({
  id,
  title,
  icon,
  note,
  extra,
  children,
}: {
  id: string;
  title: string;
  icon: IconName;
  /** How the figures are calculated; shown as a hover tooltip on the heading. */
  note?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="exec-panel" id={`${id}-panel`} aria-labelledby={id}>
      <div className="exec-panel-heading">
        <h2 id={id} title={note}>
          <span className="exec-panel-icon" aria-hidden="true">
            <Icon icon={icon} size={16} />
          </span>
          {title}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

function Metric({
  label,
  value,
  detail,
  icon,
  tone = "blue",
  visual,
  visualPlacement = "end",
}: {
  label: string;
  value: string;
  /** What the KPI means; shown in a tooltip when the card is hovered or focused. */
  detail: string;
  icon: IconName;
  tone?: "blue" | "teal" | "red" | "amber" | "green";
  visual?: ReactNode;
  visualPlacement?: "start" | "end" | "below";
}) {
  const tooltipId = useId();
  return (
    <article
      className={`exec-metric exec-metric--${tone}`}
      // Focusable so keyboard users can reveal the same description as mouse users.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      aria-describedby={tooltipId}
    >
      <header className="exec-metric-header">
        <span className="exec-metric-icon" aria-hidden="true">
          <Icon icon={icon} size={17} />
        </span>
        <h2>{label}</h2>
      </header>
      <div className="exec-metric-body">
        {visualPlacement === "start" && visual}
        <div className="exec-metric-figures">
          <strong>{value}</strong>
          {visualPlacement === "below" && visual}
        </div>
        {visualPlacement === "end" && visual}
      </div>
      <span className="exec-metric-tooltip" role="tooltip" id={tooltipId}>
        {detail}
      </span>
    </article>
  );
}

function SortHeading({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
    >
      <button type="button" onClick={onClick}>
        {label}
        <Icon icon={active ? (direction === "asc" ? "sort-asc" : "sort-desc") : "sort"} size={12} />
      </button>
    </th>
  );
}

function TableMessage({
  columns,
  loading,
  failed,
}: {
  columns: number;
  loading: boolean;
  failed: boolean;
}) {
  return (
    <tr>
      <td colSpan={columns} className="exec-table-message">
        {loading
          ? "Loading department data…"
          : failed
            ? "Data could not be loaded. Use Refresh data to retry."
            : "No department records are available for your account."}
      </td>
    </tr>
  );
}

function initialsOf(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "EX";
}

function DepartmentCell({ children }: { children: ReactNode }) {
  return (
    <div className="exec-dept-cell">
      <span className="exec-dept-icon" aria-hidden="true">
        <Icon icon="pulse" size={14} />
      </span>
      {children}
    </div>
  );
}

/** Narrowest width the dashboard is laid out at; smaller windows scale it down instead. */
const FIT_MIN_WIDTH = 1366;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Scales the whole dashboard so it always fits the browser window exactly: no page scrolling
 * and no scrolling inside any box. The dashboard is laid out at the window width (or at least
 * FIT_MIN_WIDTH) and, if its content is taller than the window, it is shrunk uniformly until it
 * fits. Re-fits on window resize, font load and every re-render (data loads, sorting, selection).
 */
function useFitToViewport() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  const fit = () => {
    const viewport = viewportRef.current;
    const shell = shellRef.current;
    if (!viewport || !shell) {
      return;
    }
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) {
      return;
    }
    const maxScale = Math.min(1, width / FIT_MIN_WIDTH);
    const naturalHeight = (scale: number) => {
      shell.style.width = `${width / scale}px`;
      shell.style.height = "auto";
      return shell.scrollHeight;
    };
    let scale = maxScale;
    for (let step = 0; step < 6; step += 1) {
      const next = Math.min(maxScale, height / naturalHeight(scale));
      const settled = Math.abs(next - scale) < 0.002;
      scale = next;
      if (settled) {
        break;
      }
    }
    // Guarantee the fit: a wider layout is never taller, so shrinking once more is always safe.
    const finalHeight = naturalHeight(scale);
    if (finalHeight * scale > height) {
      scale = Math.min(maxScale, height / finalHeight);
    }
    shell.style.width = `${width / scale}px`;
    shell.style.height = `${height / scale}px`;
    shell.style.transform = scale < 1 ? `scale(${scale})` : "";
  };

  useIsomorphicLayoutEffect(fit);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const observer = new ResizeObserver(() => fit());
    observer.observe(viewport);
    void document.fonts?.ready.then(() => fit());
    return () => observer.disconnect();
    // `fit` only reads refs, so it is safe to set this up once.
  }, []);

  return { viewportRef, shellRef };
}

/** This is Sarah Chen's executive dashboard, so her name is shown in the header whoever opens it. */
const EXECUTIVE_NAME = "Sarah Chen";

export default function SprxExecutiveDashboard(): React.ReactElement {
  const {
    kpi,
    capture,
    performance,
    captureRows: pipelineCaptureRows,
    performanceRows: pipelinePerformanceRows,
  } = useExecutiveData();
  const financial = useFinancialYtd();
  const counselingSource = useCounselingYtd();
  const departmentSource = useDepartmentPerformanceYtd();
  const [selected, setSelected] = useState<string | null>(null);
  const [captureSort, setCaptureSort] = useState<{
    key: keyof CaptureDepartment;
    direction: "asc" | "desc";
  }>({ key: "captureRate", direction: "asc" });
  const [performanceSort, setPerformanceSort] = useState<{
    key: keyof PerformanceDepartment;
    direction: "asc" | "desc";
  }>({ key: "conversionRate", direction: "asc" });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const refreshKpis = useRefreshExecutiveKpis();
  const refreshedOnMount = useRef(false);
  useEffect(() => {
    triggerOnce(refreshedOnMount, () => {
      setRefreshing(true);
      void refreshKpis().then((result) => {
        setRefreshError(!result.ok);
        setRefreshing(false);
      });
    });
  }, [refreshKpis]);
  const performanceComplete = performance.data != null && !performance.hasMore;
  // These four cards never fall back to Executive KPI or Weekly KPI snapshots.
  const snapshot = kpi.data ?? null;
  const top = financial.data?.top ?? {
    revenue: null, margin: null, captureRate: null, missedRevenue: null,
    written: null, internal: null,
  };
  const financialRows = financial.data?.rows ?? [];
  const ytd = financial.period;
  const withPeriod = (label: string) => `${label} · YTD`;
  const isoDay = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  // Department sections: live Executive KPI JSON first, pipeline objects as per-section fallback.
  const captureResolved = resolveCaptureRows(snapshot, pipelineCaptureRows);
  const captureRows = captureResolved.rows;
  const performanceRows = departmentSource.data ?? [];
  const counseling = resolveProgramSummary(
    snapshot,
    performanceComplete ? pipelinePerformanceRows : [],
  );
  // Section headers stay plain; the YTD scope is only described in each section's hover note.
  const period = snapshot?.headlinePeriod ?? null;
  const captureYtd = !!period && captureResolved.source === "kpi";
  const performanceYtd = true;
  // Patient Counseling uses Counseling Session dates directly, never a KPI JSON marker.
  const patientCounseling = counselingSource.data ?? null;
  const counselingPeriod = counselingSource.period;
  const initialKpi = kpi.data === undefined && kpi.isLoading;
  const initialTop = financial.data === undefined && financial.isLoading;
  const topValue = (value: number | null, format: (v: number | null) => string) =>
    value == null && initialTop ? "Loading…" : format(value);
  const calculatedAt = timestamp(snapshot?.calculatedAt ?? null);
  const marginShare =
    top.margin != null && top.revenue != null && top.revenue > 0
      ? percent(top.margin / top.revenue)
      : "—";
  const updatedText = `Financial cards: Financial Transaction (YTD), refreshed every 15 seconds. Patient Counseling: Counseling Session (YTD).${calculatedAt ? ` Other department summaries last calculated ${calculatedAt}.` : ""}`;
  const counselingReporting =
    counseling.source === "kpi" || (performanceComplete && pipelinePerformanceRows.length > 0);
  const departmentChoices = selectableDepartmentRows(captureRows, performanceRows);
  const focus = selectedDepartment(departmentChoices, selected);
  const performanceFocus = performanceRows.find((row) => row.department === focus?.department);
  const counselingFallback = performanceFocus?.metricSource === "Latest Counseling Session per MRN";
  const captureTable = sortRows(captureRows, captureSort.key, captureSort.direction);
  const performanceTable = sortRows(
    performanceRows,
    performanceSort.key,
    performanceSort.direction,
  );
  const loading = kpi.isLoading || capture.isLoading || performance.isLoading || refreshing;
  const initialCapture = (capture.data == null && capture.isLoading) || initialKpi;
  const initialPerformance = departmentSource.data === undefined && departmentSource.isLoading;

  const sortCapture = (key: keyof CaptureDepartment) =>
    setCaptureSort((old) => ({
      key,
      direction: old.key === key && old.direction === "asc" ? "desc" : "asc",
    }));
  const sortPerformance = (key: keyof PerformanceDepartment) =>
    setPerformanceSort((old) => ({
      key,
      direction: old.key === key && old.direction === "asc" ? "desc" : "asc",
    }));
  const refresh = async () => {
    setRefreshing(true);
    setRefreshError(false);
    setLastRefreshed(null);
    const [succeeded, sourceResults] = await Promise.all([
      refreshExecutiveDashboard(refreshKpis, async () => {
        const results = await Promise.allSettled([
          kpi.refetch({ throwOnError: true }),
          capture.refetch(),
          performance.refetch(),
        ]);
        if (results.some((r) => r.status === "rejected")) {
          throw new Error("Some dashboard data could not be reloaded.");
        }
      }),
      // Direct source reads must still run if a legacy KPI calculation is denied or fails.
      Promise.allSettled([financial.refetch(), counselingSource.refetch(), departmentSource.refetch()]),
    ]);
    const allSucceeded = succeeded && sourceResults.every((result) => result.status === "fulfilled");
    setRefreshError(!allSucceeded);
    if (allSucceeded) {
      setLastRefreshed(
        new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      );
    }
    setRefreshing(false);
  };

  const fullMoney = (value: number | null) =>
    value == null
      ? undefined
      : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
  const pairedCounts = (converted: number | null, total: number | null) =>
    converted == null || total == null ? "—" : `${count(converted)}/${count(total)}`;

  const displayName = EXECUTIVE_NAME;
  const { viewportRef, shellRef } = useFitToViewport();
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const todayLabel = today.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const periodText = `Year to date: ${isoDay(ytd.start)} – ${isoDay(ytd.end)} (UTC)`;
  const statusText = loading
    ? "Loading the latest department metrics…"
    : lastRefreshed
      ? `Data refreshed at ${lastRefreshed}`
      : "Connected to Foundry department summaries";
  const refreshTitle = [updatedText, periodText].filter(Boolean).join("\n");
  const greeting = today.getHours() < 12 ? "Good Morning" : today.getHours() < 17 ? "Good Afternoon" : "Good Evening";

  return (
    <div className="exec-viewport" ref={viewportRef}>
      <div className="exec-shell exec-clinic" ref={shellRef}>
        <div className="exec-page">
          <header className="exec-topbar" id="exec-top">
            <div className="exec-brand">
              <UHealthBrand />
              <span className="exec-sr-only" data-testid="exec-kpi-updated">
                {updatedText}
                {periodText ? `. ${periodText}` : ""}
              </span>
              <span className="exec-sr-only" role="status" aria-live="polite">{statusText}</span>
            </div>
            <div className="exec-tools">
              <time className="exec-today" dateTime={todayIso}>
                <Icon icon="calendar" size={16} />
                {todayLabel}
              </time>
              <div className="exec-identity">
                <span className="exec-avatar" aria-hidden="true">{initialsOf(displayName)}</span>
                <DashboardIdentityText name={displayName} roleLabel="SPRx Executive" />
              </div>
            </div>
          </header>
          <main className="exec-main" aria-label="SPRx Executive Dashboard">
            <section className="exec-hero" aria-label="Executive dashboard overview">
              <div className="exec-hero-copy">
                <h1 title="Financial cards read Financial Transactions directly; Patient Counseling reads Counseling Sessions directly. Both use year-to-date date filters. Other department summaries use the Executive KPI record. Capture and conversion rates are separate measures; unavailable values are shown as —.">{greeting}, {displayName} <span aria-hidden="true">👋</span></h1>
                <p>Here’s what’s happening with your SPRx program today.</p>
              </div>
              <div className="exec-hero-actions">
                <Button
                  outlined
                  small
                  icon="refresh"
                  title={refreshTitle}
                  loading={refreshing}
                  disabled={loading}
                  onClick={() => void refresh()}
                >
                  Refresh data
                </Button>
              </div>
            </section>
            {(kpi.error || capture.error || performance.error || financial.error || counselingSource.error || departmentSource.error || refreshError) && (
              <Callout
                intent="danger"
                title="Some dashboard data is unavailable"
                className="exec-error"
              >
                {(kpi.error || refreshError) && <p>Executive department summaries could not be refreshed.</p>}
                {financial.error && <p>Financial Transaction YTD cards could not be refreshed.</p>}
                {counselingSource.error && <p>Counseling Session YTD totals could not be refreshed.</p>}
                {departmentSource.error && <p>Department Counseling Session outcomes could not be refreshed.</p>}
                {capture.error && <p>Financial and capture data could not be refreshed.</p>}
                {performance.error && <p>Counseling performance could not be refreshed.</p>}Check
                your Foundry data access and select Refresh data to retry. Previously loaded figures
                may still be shown.
              </Callout>
            )}
            <section
              className="exec-metrics"
              aria-label="Executive key performance indicators"
              aria-busy={initialTop}
            >
              <Metric
                label={withPeriod("Total revenue")}
                value={topValue(top.revenue, money)}
                detail={`Gross revenue (payer paid + copay) from prescriptions filled at internal pharmacies.${ytd ? " Year to date." : ""}`}
                icon="dollar"
                tone="teal"
                visual={<DepartmentBars rows={financialRows} measure="grossRevenue" />}
              />
              <Metric
                label={withPeriod("Operating margin")}
                value={topValue(top.margin, money)}
                detail={`Gross margin on prescriptions filled at internal pharmacies${marginShare !== "—" ? `: ${marginShare} of revenue.` : ", as a share of revenue."}${ytd ? " Year to date." : ""}`}
                icon="percentage"
                tone="blue"
                visual={
                  <MarginBar
                    ratio={
                      top.margin != null && top.revenue != null && top.revenue > 0
                        ? top.margin / top.revenue
                        : null
                    }
                  />
                }
                visualPlacement="below"
              />
              <Metric
                label={withPeriod("Overall capture rate")}
                value={topValue(top.captureRate, percent)}
                detail={`Share of written prescriptions filled at internal pharmacies${
                  top.internal != null && top.written != null
                    ? `: ${count(top.internal)} of ${count(top.written)} prescriptions filled internally.`
                    : "."
                }${ytd ? " Year to date." : ""}`}
                icon="locate"
                tone="green"
                visual={<CaptureRing ratio={top.captureRate} />}
                visualPlacement="start"
              />
              <Metric
                label={withPeriod("Estimated missed opportunity")}
                value={topValue(top.missedRevenue, money)}
                detail={`Prescriptions filling at external pharmacies: estimated revenue from EXTERNAL financial transactions that was not captured internally.${ytd ? " Year to date." : ""}`}
                icon="warning-sign"
                tone="amber"
                visual={<DepartmentBars rows={financialRows} measure="missedRevenue" />}
              />
            </section>

            <div className="exec-row-two">
              <section
                className="exec-focus"
                id="exec-focus"
                aria-labelledby="exec-focus-title"
                aria-live="polite"
              >
                <div className="exec-focus-top">
                  <span className="exec-focus-icon" aria-hidden="true">
                    <Icon icon="predictive-analysis" size={20} />
                  </span>
                  <div className="exec-focus-title">
                    <span className="exec-eyebrow">Department opportunity brief</span>
                    <h2 id="exec-focus-title">{focus?.department ?? "Department overview"}</h2>
                  </div>
                  <label>
                    <span className="exec-sr-only">Explore department</span>
                    <select
                      value={focus?.department ?? ""}
                      disabled={!departmentChoices.length}
                      onChange={(event) => setSelected(event.target.value)}
                    >
                      {!departmentChoices.length && <option value="">No data available</option>}
                      {departmentChoices.map((row) => (
                        <option key={row.department} value={row.department}>
                          {row.department}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="exec-focus-inner">
                  {focus && performanceFocus ? (
                    <div className="exec-focus-metrics">
                      <DescribedKpi
                        label="Conversion rate"
                        value={percent(focus.conversionRate)}
                        description="Converted sessions divided by all counseling sessions in this department, year to date."
                      />
                      <DescribedKpi
                        label="Program average"
                        value={percent(counseling.conversionRate)}
                        description="Overall conversion rate across all departments."
                      />
                      <DescribedKpi
                        label="Eligible opportunities"
                        value={count(focus.open)}
                        valueTitle={counselingFallback ? "Not available from counseling records" : "OPEN opportunities awaiting conversion"}
                        description={counselingFallback
                          ? "Requires open opportunity records."
                          : "Open opportunities waiting for conversion in this department."}
                      />
                      <DescribedKpi
                        label="Potential revenue"
                        value={money(focus.potentialRevenue)}
                        description={counselingFallback
                          ? "Requires open opportunity records."
                          : "Estimated revenue from open opportunities in this department."}
                      />
                    </div>
                  ) : (
                    <p>
                      {initialPerformance
                        ? "Loading department performance…"
                        : focus
                          ? `No Opportunity or Counseling Session performance data is available for ${focus.department}.`
                          : "Select a department once performance data is available."}
                    </p>
                  )}
                </div>
              </section>

              <Panel
                id="exec-capture"
                title="Capture Rate by Department"
                icon="pulse"
                note={`Source: Financial Transaction. Capture rate = INTERNAL prescriptions / total prescriptions. Gross revenue (payer paid + copay) and gross margin use INTERNAL transactions; missed opportunity revenue uses EXTERNAL transactions.${captureYtd ? " Year to date by transaction date." : ""}`}
              >
                <div className="exec-table-scroll">
                  <table
                    className="exec-table"
                    aria-label="Department capture rates"
                    aria-busy={capture.isLoading}
                  >
                    <thead>
                      <tr>
                        <SortHeading
                          label="Department"
                          active={captureSort.key === "department"}
                          direction={captureSort.direction}
                          onClick={() => sortCapture("department")}
                        />
                        <SortHeading
                          label="Gross Revenue"
                          active={captureSort.key === "grossRevenue"}
                          direction={captureSort.direction}
                          onClick={() => sortCapture("grossRevenue")}
                        />
                        <SortHeading
                          label="Gross Margin"
                          active={captureSort.key === "grossMargin"}
                          direction={captureSort.direction}
                          onClick={() => sortCapture("grossMargin")}
                        />
                        <SortHeading
                          label="Capture Rate"
                          active={captureSort.key === "captureRate"}
                          direction={captureSort.direction}
                          onClick={() => sortCapture("captureRate")}
                        />
                        <SortHeading
                          label="Missed Opportunity Revenue"
                          active={captureSort.key === "missedRevenue"}
                          direction={captureSort.direction}
                          onClick={() => sortCapture("missedRevenue")}
                        />
                      </tr>
                    </thead>
                    <tbody>
                      {captureTable.length === 0 && (
                        <TableMessage
                          columns={5}
                          loading={initialCapture}
                          failed={!!capture.error}
                        />
                      )}
                      {captureTable.map((row) => (
                        <tr
                          key={row.department}
                          className={focus?.department === row.department ? "exec-selected" : ""}
                        >
                          <td>
                            <DepartmentCell>
                              <button
                                type="button"
                                className="exec-department"
                                aria-pressed={focus?.department === row.department}
                                onClick={() => setSelected(row.department)}
                              >
                                {row.department}
                              </button>
                            </DepartmentCell>
                          </td>
                          <td title={fullMoney(row.grossRevenue)}>{money(row.grossRevenue)}</td>
                          <td title={fullMoney(row.grossMargin)}>{money(row.grossMargin)}</td>
                          <td>
                            <div className="exec-rate">
                              <span>{percent(row.captureRate)}</span>
                              {row.captureRate != null &&
                                row.captureRate >= 0 &&
                                row.captureRate <= 1 && (
                                  <span className="exec-rate-track" aria-hidden="true">
                                    <span style={{ width: `${row.captureRate * 100}%` }} />
                                  </span>
                                )}
                            </div>
                          </td>
                          <td title={fullMoney(row.missedRevenue)}>{money(row.missedRevenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>

            <div className="exec-bottom-grid">
              <Panel id="exec-programs" title="Active Programs" icon="projects">
                <div className="exec-table-scroll">
                  <table className="exec-table exec-programs-table">
                    <thead>
                      <tr>
                        <th scope="col">Program</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <div className="exec-program">
                            <span className="exec-dept-icon" aria-hidden="true">
                              <Icon icon="people" size={14} />
                            </span>
                            <div>
                              <strong>Patient Counseling</strong>
                              <small>Department conversion performance</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Tag minimal intent={counselingReporting ? "success" : "none"}>
                            {counselingReporting ? "Reporting" : "Unavailable"}
                          </Tag>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <div className="exec-program">
                            <span className="exec-dept-icon" aria-hidden="true">
                              <Icon icon="document" size={14} />
                            </span>
                            <div>
                              <strong>Pharmacy Contracts</strong>
                              <small>No contract source connected</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Tag minimal>Not connected</Tag>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <div className="exec-program">
                            <span className="exec-dept-icon" aria-hidden="true">
                              <Icon icon="shield" size={14} />
                            </span>
                            <div>
                              <strong>PBM Contracts</strong>
                              <small>No payer-contract source connected</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Tag minimal>Not connected</Tag>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </Panel>
              <Panel
                id="exec-performance"
                title="Department Performance"
                icon="chart"
                note={`Open opportunities and potential revenue: SPRx Opportunity (OPEN opportunities and their 30-day estimates). Converted, declined and conversion rate: Counseling Session, grouped by department; conversion rate = converted sessions / all counseling sessions in that department. All outcomes, including LIKELY CONVERTED, DECLINED, other outcomes and sessions without an outcome, are included in the denominator.${performanceYtd ? " Converted, declined and conversion rate are year to date by counseling date; open opportunities and potential revenue are the current snapshot." : ""}`}
              >
                <div className="exec-table-scroll">
                  <table
                    className="exec-table"
                    aria-label="Counseling performance by department"
                    aria-busy={departmentSource.isLoading}
                  >
                    <thead>
                      <tr>
                        <SortHeading
                          label="Department"
                          active={performanceSort.key === "department"}
                          direction={performanceSort.direction}
                          onClick={() => sortPerformance("department")}
                        />
                        <SortHeading
                          label="Conversion Rate"
                          active={performanceSort.key === "conversionRate"}
                          direction={performanceSort.direction}
                          onClick={() => sortPerformance("conversionRate")}
                        />
                        <SortHeading
                          label="Open Opportunities"
                          active={performanceSort.key === "open"}
                          direction={performanceSort.direction}
                          onClick={() => sortPerformance("open")}
                        />
                        <SortHeading
                          label="Potential Revenue"
                          active={performanceSort.key === "potentialRevenue"}
                          direction={performanceSort.direction}
                          onClick={() => sortPerformance("potentialRevenue")}
                        />
                        <SortHeading
                          label="Converted"
                          active={performanceSort.key === "converted"}
                          direction={performanceSort.direction}
                          onClick={() => sortPerformance("converted")}
                        />
                        <SortHeading
                          label="Declined"
                          active={performanceSort.key === "declined"}
                          direction={performanceSort.direction}
                          onClick={() => sortPerformance("declined")}
                        />
                      </tr>
                    </thead>
                    <tbody>
                      {performanceTable.length === 0 && <TableMessage
                        columns={6} loading={initialPerformance} failed={!!departmentSource.error}
                      />}
                      {performanceTable.map((row) => (
                        <tr
                          key={row.department}
                          className={focus?.department === row.department ? "exec-selected" : ""}
                        >
                          <td>
                            <DepartmentCell>
                              <button
                                type="button"
                                className="exec-department"
                                aria-pressed={focus?.department === row.department}
                                onClick={() => setSelected(row.department)}
                              >
                                {row.department}
                              </button>
                            </DepartmentCell>
                          </td>
                          <td>{percent(row.conversionRate)}</td>
                          <td>{count(row.open)}</td>
                          <td title={fullMoney(row.potentialRevenue)}>
                            {money(row.potentialRevenue)}
                          </td>
                          <td>{row.convertedLabel ?? pairedCounts(row.converted, row.total)}</td>
                          <td>{count(row.declined)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
              <Panel
                id="exec-counseling"
                title="Patient Counseling"
                icon="tick-circle"
                note={`Year to date (${isoDay(counselingPeriod.start)} – ${isoDay(counselingPeriod.end)}) by counseling session date: converted, not converted and declined count this year's counseling sessions; revenue and gross margin use only this year's transactions for patients converted this year.`}
              >
                {!patientCounseling && <p className="exec-counseling-empty" role="status">{counselingSource.isLoading ? "Loading YTD counseling sessions…" : "YTD counseling data is unavailable. Check source access and use Refresh data."}</p>}
                <dl className="exec-counseling">
                  <div className="exec-tile--blue">
                    <dd>{count((patientCounseling?.converted ?? null))}</dd>
                    <dt>Total converted</dt>
                  </div>
                  <div className="exec-tile--sand">
                    <dd>{count((patientCounseling?.notConverted ?? null))}</dd>
                    <dt>Not converted</dt>
                  </div>
                  <div className="exec-tile--rose">
                    <dd>{count((patientCounseling?.declined ?? null))}</dd>
                    <dt>
                      Declined <small>Included in not converted</small>
                    </dt>
                  </div>
                  <DescribedKpi
                    definition
                    className="exec-tile--sage exec-detail-kpi--end"
                    label="Revenue from converted"
                    value={money(patientCounseling?.convertedRevenue ?? null)}
                    description={patientCounseling
                      ? "Revenue this year from patients converted through counseling."
                      : "Revenue is unavailable; select Refresh data."}
                  />
                  <DescribedKpi
                    definition
                    className="exec-counseling-margin exec-detail-kpi--end"
                    label="Gross margin"
                    value={money(patientCounseling?.margin ?? null)}
                    description={patientCounseling
                      ? "Estimated profit: 26.1% of converted revenue this year."
                      : "Profit estimate is unavailable; select Refresh data."}
                  />
                </dl>
              </Panel>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
