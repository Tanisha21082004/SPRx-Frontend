import { useState } from "react";
import { Button, Icon } from "@blueprintjs/core";
import { SprxAuditTrailButton } from "@/components/SprxAuditTrail";
import { UHealthBrand } from "@/components/UHealthBrand";
import { DashboardIdentityText } from "@/components/DashboardIdentityText";
import { ValidationKpi } from "@/components/ValidationKpi";
import { ValidationAssistant } from "@/components/ValidationAssistant";
import { InternalRevenueGauge, ValidatedTodayGraphic } from "@/components/ValidationMiniGraphs";
import { ValidationWorkQueue } from "@/components/ValidationWorkQueue";
import { OpenWorkloadGraphic, ValidationWorkloadChart } from "@/components/ValidationWorkloadChart";
import { money } from "@/sprx/executiveModel";
import { usePendingValidationRevenue } from "@/sprx/usePendingValidationRevenue";
import { useValidatedToday } from "@/sprx/useValidationMetrics";
import { useValidationRevenue } from "@/sprx/useValidationRevenue";
import { useValidationWorkQueue } from "@/sprx/useValidationWorkQueue";
import "./ValidationDashboard.css";

/** Decorative line design only: the verified scalar below does not supply a historical series. */
function AwaitingRevenueGraphic(): React.ReactElement {
  return (
    <svg
      className="vd-chart vd-chart--line"
      viewBox="0 0 150 84"
      role="img"
      aria-label="Decorative pending revenue illustration — no historical trend is available"
    >
      <desc>
        Decorative illustration only. The verified scalar is not a historical revenue series.
      </desc>
      <path
        d="M2 72 C14 72 14 63 25 63 S42 64 51 59 S60 45 72 48 S90 58 101 43 S114 36 124 25 S137 23 147 12 L147 84 L2 84 Z"
        fill="currentColor"
        opacity="0.08"
      />
      <path
        d="M2 72 C14 72 14 63 25 63 S42 64 51 59 S60 45 72 48 S90 58 101 43 S114 36 124 25 S137 23 147 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  );
}

export default function ValidationDashboard(): React.ReactElement {
  const workQueue = useValidationWorkQueue();
  const [today, setToday] = useState(() => new Date());
  const validated = useValidatedToday(today);
  const revenue = useValidationRevenue();
  const pendingRevenue = usePendingValidationRevenue();
  const pendingData = pendingRevenue.error ? undefined : pendingRevenue.data;
  const [viewRefreshed, setViewRefreshed] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"queues" | "assistant">("queues");
  const name = "Olivia Brown";
  const initials = name
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("");
  const greeting =
    today.getHours() < 12
      ? "Good Morning"
      : today.getHours() < 17
        ? "Good Afternoon"
        : "Good Evening";
  const openCount = workQueue.summaryError ? undefined : workQueue.workload?.openCount;
  const validatedCount = validated.error ? undefined : validated.count;
  const revenueTitle = revenue.period ? "Internal revenue (YTD)" : "Internal revenue";
  const countText = (value: number | undefined) =>
    value === undefined ? "—" : value.toLocaleString("en-US");
  const revenueDetail = `Payer payments plus copays from internal pharmacies${revenue.period ? " for the year to date" : " for the current reporting period"}.`;
  const refresh = () => {
    setToday(new Date());
    workQueue.refresh();
    void validated.refetch();
    revenue.refetch();
    void pendingRevenue.refetch();
    setViewRefreshed(true);
  };
  return (
    <div className="vd-page">
      <header className="vd-topbar">
        <UHealthBrand />
        <div className="vd-topbar__end">
          <span className="vd-date">
            <Icon icon="calendar" size={16} />
            {today.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </span>
          <span className="vd-user">
            <span className="vd-avatar" aria-hidden="true">
              {initials}
            </span>
            <DashboardIdentityText name={name} roleLabel="Compliance Reviewer" />
          </span>
        </div>
      </header>
      <main className="vd-shell">
        <section className="vd-hero" aria-labelledby="vd-page-title">
          <div>
            <h1 id="vd-page-title">
              {greeting}, {name} <span aria-hidden="true">👋</span>
            </h1>
            <p>Review work items and validate conversion outcomes.</p>
          </div>
          <div className="vd-refresh-actions">
            <Button
              outlined
              icon="refresh"
              className="vd-refresh"
              title="Refresh validation dashboard data"
              onClick={refresh}
            >
              Refresh data
            </Button>
            <SprxAuditTrailButton className="vd-audit-trigger" validationOnly hideContext />
            <span className="vd-sr-only" role="status" aria-live="polite">
              {viewRefreshed
                ? workQueue.isFetching
                  ? "Refreshing validation data…"
                  : workQueue.isError
                    ? "Validation work items could not be refreshed."
                    : "Validation dashboard refresh requested."
                : ""}
            </span>
          </div>
        </section>
        <section className="vd-kpis" aria-label="Validation metrics">
          <ValidationKpi className="vd-kpi vd-kpi--violet" label="Open work items" description="Work items currently open across all departments.">
            <div className="vd-kpi__heading">
              <span aria-hidden="true">
                <Icon icon="folder-open" size={19} />
              </span>
              <h2>Open work items</h2>
            </div>
            <div className="vd-kpi__body">
              <div className="vd-kpi__figures">
                <strong
                  className="vd-kpi__value"
                  aria-label={`Open work items: ${countText(openCount)}`}
                >
                  {countText(openCount)}
                </strong>
                <span className="vd-kpi__delta vd-kpi__delta--label">
                  {workQueue.summaryLoading
                    ? "Loading…"
                    : workQueue.summaryError
                      ? "Unavailable"
                      : "Live"}
                </span>
                <small>OPEN status only</small>
              </div>
              <OpenWorkloadGraphic data={workQueue.summaryError ? undefined : workQueue.workload} />
            </div>
          </ValidationKpi>
          <ValidationKpi
            className="vd-kpi vd-kpi--green"
            label="Revenue awaiting validation"
            description={
              pendingRevenue.error
                ? "Revenue is unavailable. Refresh data to retry."
                : "Verified payer payments plus collected copays awaiting validation. Internal fills only; may overlap internal revenue."
            }
          >
            <div className="vd-kpi__heading">
              <span aria-hidden="true">
                <Icon icon="dollar" size={19} />
              </span>
              <h2>Revenue awaiting validation</h2>
            </div>
            <div className="vd-kpi__body">
              <div className="vd-kpi__figures">
                <strong
                  className="vd-kpi__value"
                  aria-label={`Revenue awaiting validation: ${money(pendingData?.amount ?? null)}`}
                >
                  {money(pendingData?.amount ?? null)}
                </strong>
                <span className="vd-kpi__delta vd-kpi__delta--label">
                  {pendingRevenue.isLoading
                    ? "Loading…"
                    : !pendingData
                      ? "Unavailable"
                      : pendingData.amount === null
                        ? "Review amounts"
                        : pendingData.incomplete
                          ? "Verified portion"
                          : "Verified"}
                </span>
                <small>
                  {pendingData?.incomplete ? "Review excluded items" : "Current amount · no trend"}
                </small>
              </div>
              <AwaitingRevenueGraphic />
            </div>
          </ValidationKpi>
          <ValidationKpi
            className="vd-kpi vd-kpi--orange"
            label="Records validated today"
            description="Work items with validation completed today. Read-only checks are excluded."
          >
            <div className="vd-kpi__heading">
              <span aria-hidden="true">
                <Icon icon="swap-vertical" size={19} />
              </span>
              <h2>Records validated today</h2>
            </div>
            <div className="vd-kpi__body">
              <div className="vd-kpi__figures">
                <strong
                  className="vd-kpi__value"
                  aria-label={`Records validated today: ${countText(validatedCount)}`}
                >
                  {countText(validatedCount)}
                </strong>
                <span className="vd-kpi__delta vd-kpi__delta--label">
                  {validated.isLoading ? "Loading…" : validated.error ? "Unavailable" : "Today"}
                </span>
                <small>Completed Work Items</small>
              </div>
              <ValidatedTodayGraphic points={validated.daily} />
            </div>
          </ValidationKpi>
          <ValidationKpi className="vd-kpi vd-kpi--teal" label={revenueTitle} description={revenueDetail}>
            <div className="vd-kpi__heading">
              <span aria-hidden="true">
                <Icon icon="bank-account" size={19} />
              </span>
              <h2>{revenueTitle}</h2>
            </div>
            <div className="vd-kpi__body">
              <div className="vd-kpi__figures">
                <strong
                  className="vd-kpi__value"
                  aria-label={`${revenueTitle}: ${money(revenue.revenue)}`}
                >
                  {money(revenue.revenue)}
                </strong>
                <span className="vd-kpi__delta vd-kpi__delta--label">
                  {revenue.isLoading
                    ? "Loading…"
                    : revenue.revenue == null
                      ? "Unavailable"
                      : revenue.source === "pipeline"
                        ? "Weekly KPI"
                        : revenue.source === "kpi"
                          ? "Executive KPI"
                          : "Executive logic"}
                </span>
                <small>{revenue.period ? "Year to date" : "Executive period"}</small>
              </div>
              <InternalRevenueGauge
                available={revenue.revenue !== null}
                ytd={Boolean(revenue.period)}
              />
            </div>
          </ValidationKpi>
        </section>
        <div className="vd-mobile-switch" aria-label="Dashboard panels">
          <button
            type="button"
            aria-pressed={mobilePanel === "queues"}
            onClick={() => setMobilePanel("queues")}
          >
            Work queue & chart
          </button>
          <button
            type="button"
            aria-pressed={mobilePanel === "assistant"}
            onClick={() => setMobilePanel("assistant")}
          >
            Validation assistant
          </button>
        </div>
        <div className={`vd-board vd-board--${mobilePanel}`}>
          <div className="vd-board__left">
            <ValidationWorkQueue queue={workQueue} />
            <ValidationWorkloadChart
              data={workQueue.workload}
              isLoading={workQueue.summaryLoading || workQueue.catalogueLoading}
              error={workQueue.summaryError || workQueue.catalogueError}
              onRefresh={refresh}
            />
          </div>
          <ValidationAssistant onApproved={refresh} />
        </div>
      </main>
    </div>
  );
}
