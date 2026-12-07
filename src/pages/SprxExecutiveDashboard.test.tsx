import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolvePerformanceRows , toExecutiveKpi } from "@/sprx/executiveModel";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CaptureDepartment,
  ExecutiveKpiSnapshot,
  PerformanceDepartment,
} from "@/sprx/executiveModel";
import { useExecutiveData } from "@/sprx/useExecutiveData";
import { useFinancialYtd, useCounselingYtd, useDepartmentPerformanceYtd } from "@/sprx/useDirectYtdMetrics";
import { triggerOnce } from "@/sprx/useRefreshExecutiveKpis";
import SprxExecutiveDashboard from "./SprxExecutiveDashboard";

const mocks = vi.hoisted(() => ({ refreshKpis: vi.fn() }));

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ appUser: { displayName: "Test Executive" } }),
}));
vi.mock("@/sprx/useExecutiveData", () => ({ useExecutiveData: vi.fn() }));
vi.mock("@/sprx/useDirectYtdMetrics", () => ({ useFinancialYtd: vi.fn(), useCounselingYtd: vi.fn(), useDepartmentPerformanceYtd: vi.fn() }));
vi.mock("@/sprx/useRefreshExecutiveKpis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/sprx/useRefreshExecutiveKpis")>()),
  useRefreshExecutiveKpis: () => mocks.refreshKpis,
}));
vi.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const capture: CaptureDepartment = {
  department: "Test Department",
  grossRevenue: 2000,
  grossMargin: 400,
  captureRate: 0.25,
  missedRevenue: 6000,
  written: 100,
  internal: 25,
  external: 75,
};
const performance: PerformanceDepartment = {
  department: "Test Department",
  conversionRate: 0.5,
  open: 4,
  potentialRevenue: 500,
  converted: 5,
  total: 10,
  notConverted: 5,
  declined: 1,
  convertedRevenue: 1000,
  grossMargin: 200,
  status: "ON-TRACK",
};

const snapshot: ExecutiveKpiSnapshot = {
  totalOpportunities: 1234,
  openOpportunities: 321,
  convertedOpportunities: 456,
  declinedOpportunities: 78,
  conversionRatePct: 37,
  conversionStatusLabel: "Below target",
  highLikelihoodOpportunities: 97,
  averageLikelihoodScore: 61.25,
  totalEstimatedRevenue: 9_870_000,
  convertedRevenue: 777_000,
  grossMargin: 202_000,
  marginPct: 26.1,
  counselingSessionsCompleted: 642,
  calculatedAt: "2026-10-29T12:00:00Z",
  grossRevenueInternal: 4_560_000,
  grossMarginInternal: 1_230_000,
  captureRatePct: 32.5,
  missedOpportunityRevenue: 11_400_000,
  prescriptionsWritten: 3344,
  prescriptionsFilledInternal: 1088,
  prescriptionsFilledExternal: 2256,
  opportunityDepartmentPerformance: toExecutiveKpi({
    programTotalsJson: JSON.stringify({
      opportunityDepartmentPerformance: {
        source: "opportunity-counseling-v1",
        schemaVersion: 1,
        rows: [
          {
            department: performance.department,
            open: 4,
            converted: 5,
            declined: 1,
            total: 10,
            notConverted: 5,
            conversionRate: 0.5,
            estimatedPotentialRevenue: 500,
          },
        ],
      },
    }),
  }).opportunityDepartmentPerformance,
};

function setup(
  options: {
    empty?: boolean;
    loading?: boolean;
    kpiLoading?: boolean;
    error?: boolean;
    more?: boolean;
    kpi?: ExecutiveKpiSnapshot | null;
  } = {},
) {
  vi.mocked(useFinancialYtd).mockReturnValue({
    data: options.empty || options.loading ? undefined : {
      top: { revenue: 4_560_000, margin: 1_230_000, captureRate: 0.325, missedRevenue: 11_400_000, written: 3344, internal: 1088 },
      rows: [capture],
    },
    period: { start: "2026-01-01", end: "2026-11-30" },
    isLoading: !!options.loading,
    error: options.error ? new Error("Denied") : undefined,
    refetch: vi.fn().mockResolvedValue(undefined),
  });
  vi.mocked(useCounselingYtd).mockReturnValue({
    data: options.empty || options.loading ? undefined : {
      period: { start: "2026-01-01", end: "2026-11-30" },
      converted: 17, notConverted: 8, declined: 3, totalSessions: 25, convertedRevenue: 9000, margin: 2349,
    },
    period: { start: "2026-01-01", end: "2026-11-30" }, isLoading: !!options.loading,
    error: options.error ? new Error("Denied") : undefined, refetch: vi.fn().mockResolvedValue(undefined),
  });
  vi.mocked(useDepartmentPerformanceYtd).mockReturnValue({
    data: options.empty || options.loading ? undefined : (options.kpi?.opportunityDepartmentPerformance ? resolvePerformanceRows(options.kpi, []).rows : [performance]),
    period: { start: "2026-01-01", end: "2026-11-30" }, isLoading: !!options.loading,
    error: options.error ? new Error("Denied") : undefined, refetch: vi.fn().mockResolvedValue(undefined),
  });
  const query = {
    data: options.loading ? undefined : [],
    isLoading: !!options.loading,
    error: options.error ? new Error("Access denied") : undefined,
    hasMore: !!options.more,
    refetch: vi.fn().mockResolvedValue(undefined),
  };
  const kpiLoading = !!options.loading || !!options.kpiLoading;
  vi.mocked(useExecutiveData).mockReturnValue({
    kpi: {
      data: kpiLoading ? undefined : options.kpi === undefined ? snapshot : options.kpi,
      isLoading: kpiLoading,
      error: options.error ? new Error("Access denied") : null,
      refetch: vi.fn().mockResolvedValue(undefined),
    },
    capture: query,
    performance: query,
    captureRows: options.empty || options.loading ? [] : [capture],
    performanceRows: options.empty || options.loading ? [] : [performance],
  } as unknown as ReturnType<typeof useExecutiveData>);
}

beforeEach(() => {
  vi.clearAllMocks();
  setup();
});

function kpiSection(html: string): string {
  const kpis = html.match(
    /aria-label="Executive key performance indicators"[\s\S]*?<\/section>/,
  )?.[0];
  expect(kpis).toBeDefined();
  return kpis ?? "";
}

function expectCard(kpis: string, label: string, value: string) {
  expect(kpis).toMatch(
    new RegExp(`<h2>${label} · YTD</h2>[\\s\\S]*?<strong>${value.replace(/\$/g, "\\$")}</strong>`),
  );
}

describe("SPRx executive dashboard presentation", () => {
  it("renders the screenshot's key sections with live-model metrics and a back path", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    for (const section of [
      "Capture Rate by Department",
      "Department Performance",
      "Active Programs",
      "Patient Counseling",
      "Test Department",
      "Sarah Chen",
    ]) {
      expect(html).toContain(section);
    }
    expect(html).not.toContain('href="/launcher"');
    expect(html).toContain("$2K");
    expect(html).toContain("25%");
    expect(html).toContain("50%");
    expect(html).not.toContain("Key Metrics");
  });
  it("marks missing contract sources as not connected instead of invented active counts", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html.match(/Not connected/g)).toHaveLength(2);
    expect(html).toContain("No contract source connected");
    expect(html).not.toContain("negotiations active");
  });
  it("renders an empty state rather than fake zero metrics when no data exists", () => {
    setup({ empty: true, kpi: null });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toContain("No department records are available");
    expect(html).toContain("No data available");
    expect(html).not.toContain("$0");
    expect(html).not.toContain("NaN");
    expect(kpiSection(html).match(/<strong>—<\/strong>/g)).toHaveLength(4);
  });
  it("keeps the full dashboard structure during initial loading", () => {
    setup({ loading: true });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toContain("Loading department data");
    expect(html).toContain("Capture Rate by Department");
    expect(html).toContain("Department Performance");
    expect(html).toContain('aria-busy="true"');
  });
  it("shows a retry instruction on access/query failures", () => {
    setup({ empty: true, error: true });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toContain("Some dashboard data is unavailable");
    expect(html).toContain("Refresh data");
    expect(html).not.toContain("Access denied");
  });
});

describe("top KPI row reads Financial Transaction directly", () => {
  it("shows four YTD cards from the financial source, not executive snapshot values", () => {
    setup({ kpi: { ...snapshot, grossRevenueInternal: 1, captureRatePct: 99 } });
    const kpis = kpiSection(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(kpis.match(/class="exec-metric /g)).toHaveLength(4);
    expectCard(kpis, "Total revenue", "$4.6M");
    expectCard(kpis, "Operating margin", "$1.2M");
    expectCard(kpis, "Overall capture rate", "32.5%");
    expectCard(kpis, "Estimated missed opportunity", "$11.4M");
    expect(kpis).toContain("27% of revenue");
    expect(kpis).toContain("1,088 of 3,344 prescriptions filled internally");
  });
  it("works without an Executive KPI record and while that record is still loading", () => {
    for (const options of [{ kpi: null }, { kpiLoading: true }]) {
      setup(options);
      const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
      expectCard(kpiSection(html), "Total revenue", "$4.6M");
      expect(html).toContain("Financial cards: Financial Transaction (YTD)");
    }
  });
  it("never substitutes Weekly KPI totals when the direct financial source is unavailable", () => {
    vi.mocked(useFinancialYtd).mockReturnValue({
      data: undefined, period: { start: "2026-01-01", end: "2026-11-30" },
      isLoading: false, error: new Error("Denied"), refetch: vi.fn(),
    });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(kpiSection(html).match(/<strong>—<\/strong>/g)).toHaveLength(4);
    expect(html).toContain("Financial Transaction YTD cards could not be refreshed.");
    expect(kpiSection(html)).not.toContain("$2K");
  });
  it("keeps loading placeholders and all four YTD labels on initial load", () => {
    setup({ loading: true });
    const kpis = kpiSection(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(kpis.match(/<strong>Loading…<\/strong>/g)).toHaveLength(4);
    expect(kpis.match(/ · YTD<\/h2>/g)).toHaveLength(4);
  });
  it("surfaces source errors without exposing raw error details", () => {
    setup({ error: true });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toContain("Financial Transaction YTD cards could not be refreshed.");
    expect(html).toContain("Counseling Session YTD totals could not be refreshed.");
    expect(html).not.toContain("Access denied");
  });
});

const liveSnapshot: ExecutiveKpiSnapshot = toExecutiveKpi({
  ...snapshot,
  departmentMetricsJson: JSON.stringify([
    {
      department: "Test Department",
      open: 37,
      converted: 13,
      declined: 9,
      total: 16,
      notConverted: 3,
      conversionRate: 0.8125,
      conversionRatePct: 81.25,
      status: "ON-TRACK",
      convertedLabel: "13/16",
      estimatedPotentialRevenue: 45_000,
      revenueFromConverted: 10,
      grossMargin: 5,
      prescriptionsWritten: 100,
      prescriptionsFilledInternal: 61,
      prescriptionsFilledExternal: 39,
      captureGrossRevenue: 7_700_000,
      captureGrossMargin: 3_300_000,
      captureRatePct: 61,
      missedOpportunityRevenue: 8_800_000,
    },
  ]),
  programTotalsJson: JSON.stringify({
    totalOpen: 37,
    totalConverted: 123,
    totalNotConverted: 333,
    totalDeclined: 44,
    totalAppointments: 456,
    programConversionRate: 0.2697,
    programConversionRatePct: 26.97,
    programStatus: "NEED-ATTENTION",
    totalEstimatedPotentialRevenue: 45_000,
    totalRevenueFromConverted: 5_500_000,
    totalGrossMarginFromConverted: 1_100_000,
  }),
});

// Explicit new-source fixture; production must never derive this property from legacy rows.
liveSnapshot.opportunityDepartmentPerformance = liveSnapshot.departmentMetrics;
liveSnapshot.patientCounselingYtd = {
  period: { start: "2026-01-01", end: "2026-11-19" },
  converted: 17, notConverted: 8, declined: 3, totalSessions: 25,
  convertedRevenue: 9000, margin: 2349,
};

function section(html: string, start: string, end: string): string {
  const index = html.indexOf(start);
  expect(index).toBeGreaterThanOrEqual(0);
  const rest = html.slice(index);
  return rest.slice(0, rest.indexOf(end) + end.length);
}
const captureTableHtml = (html: string) =>
  section(html, 'aria-label="Department capture rates"', "</table>");
const performanceTableHtml = (html: string) =>
  section(html, 'aria-label="Counseling performance by department"', "</table>");
const briefHtml = (html: string) => section(html, 'class="exec-focus"', "</section>");
const programsHtml = (html: string) => section(html, "exec-programs-table", "</table>");
const counselingHtml = (html: string) => section(html, 'class="exec-counseling"', "</dl>");

describe("capture snapshot and direct counseling department sections", () => {
  beforeEach(() => setup({ kpi: liveSnapshot }));

  it("Capture Rate by Department uses capture revenue, margin, rate and missed revenue", () => {
    const table = captureTableHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    for (const value of ["$7.7M", "$3.3M", "61%", "$8.8M"]) {
      expect(table).toContain(value);
    }
    expect(table).not.toContain("$2K");
    expect(table).not.toContain("25%");
  });
  it("Department Performance renders the direct counseling department model", () => {
    const table = performanceTableHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    for (const value of ["81.3%", "<td>37</td>", "$45K", "<td>13/16</td>", "<td>9</td>"]) {
      expect(table).toContain(value);
    }
    expect(table).not.toContain("5/10");
  });
  it("Department Opportunity Brief uses the department metrics and programConversionRatePct", () => {
    const brief = briefHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(brief).toContain("<strong>81.3%</strong>");
    expect(brief).toMatch(/Eligible opportunities<\/span><strong[^>]*>37<\/strong>/);
    expect(brief).toContain("Potential revenue</span><strong>$45K</strong>");
    expect(brief).toContain("Program average</span><strong>27%</strong>");
  });
  it("Patient Counseling panel uses isolated session-date YTD totals, not legacy program totals", () => {
    const panel = counselingHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    for (const value of ["<dd>17</dd>", "<dd>8</dd>", "<dd>3</dd>", "$9K", "$2.3K"]) {
      expect(panel).toContain(value);
    }
  });
  it("Active Programs has only Program and Status columns and keeps reporting state", () => {
    const programs = programsHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(programs).not.toContain("123/456");
    expect(programs).not.toContain("Key Metrics");
    expect(programs).not.toContain("27% converted");
    expect(programs).toContain("Reporting");
  });
  it("keeps the top four cards independent of department KPI fields", () => {
    const kpis = kpiSection(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expectCard(kpis, "Total revenue", "$4.6M");
    expectCard(kpis, "Overall capture rate", "32.5%");
  });
  it("states which sections read directly from the source objects", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toContain("Financial cards read Financial Transactions directly");
  });
  it("describes all four brief KPIs and both counseling financial KPIs without changing values", () => {
    setup({ kpi: liveSnapshot });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    const brief = briefHtml(html);
    const patient = counselingHtml(html);
    expect(brief.match(/role="tooltip"/g)).toHaveLength(4);
    expect(patient.match(/role="tooltip"/g)).toHaveLength(2);
    expect(brief).toContain("all counseling sessions in this department");
    expect(brief).toContain("Overall conversion rate across all departments.");
    expect(brief).toContain("Open opportunities waiting for conversion");
    expect(brief).toContain("Estimated revenue from open opportunities");
    expect(patient).toContain("Revenue this year from patients converted through counseling.");
    expect(patient).toContain("Estimated profit: 26.1%");
    const tips = [...(brief + patient).matchAll(/role="tooltip"[^>]*>([^<]*)<\/span>/g)];
    expect(tips).toHaveLength(6);
    tips.forEach(([, text]) => expect(text.trim().split(/\s+/).length).toBeLessThanOrEqual(16));
    expect(patient).toContain("<dd>17</dd>");
  });

  it("shows live department data even when the pipeline objects are empty", () => {
    setup({ kpi: liveSnapshot, empty: true });
    // Weekly rows are empty, but the independent direct department read succeeded.
    vi.mocked(useDepartmentPerformanceYtd).mockReturnValue({
      ...vi.mocked(useDepartmentPerformanceYtd)(), data: resolvePerformanceRows(liveSnapshot, []).rows,
    });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).not.toContain("No department records are available");
    expect(html).not.toContain("No data available");
    expect(captureTableHtml(html)).toContain("$7.7M");
    expect(performanceTableHtml(html)).toContain("13/16");
    // Empty direct sources must not pick up counseling counts from the legacy KPI.
    expect(counselingHtml(html)).toContain("<dd>—</dd>");
    expect(programsHtml(html)).toContain("Reporting");
  });
});

describe("department sections fall back to pipeline objects", () => {
  const expectPipelineValues = (html: string) => {
    expect(captureTableHtml(html)).toContain("$2K");
    expect(captureTableHtml(html)).toContain("25%");
    expect(performanceTableHtml(html)).toContain("<td>5/10</td>");
    expect(briefHtml(html)).toContain("<strong>50%</strong>");
    expect(programsHtml(html)).not.toContain("Key Metrics");
    expect(counselingHtml(html)).toContain("<dd>17</dd>");
    expect(counselingHtml(html)).not.toContain("$1K");
    expect(html).not.toContain("YTD counseling data is unavailable");
    expect(html).not.toContain("No department records are available");
  };
  it("when the JSON properties are invalid", () => {
    setup({
      kpi: toExecutiveKpi({
        ...snapshot,
        departmentMetricsJson: "{not json",
        programTotalsJson: "[1,2]",
      }),
    });
    expectPipelineValues(renderToStaticMarkup(<SprxExecutiveDashboard />));
  });
  it("when the JSON properties are missing", () => {
    setup({ kpi: { ...snapshot, opportunityDepartmentPerformance: null } });
    expectPipelineValues(renderToStaticMarkup(<SprxExecutiveDashboard />));
  });
  it("when the KPI record is absent", () => {
    setup({ kpi: null });
    expectPipelineValues(renderToStaticMarkup(<SprxExecutiveDashboard />));
  });
  it("while the KPI record is still loading", () => {
    setup({ kpiLoading: true });
    expectPipelineValues(renderToStaticMarkup(<SprxExecutiveDashboard />));
  });
});

describe("KPI refresh on dashboard mount", () => {
  it("does not refresh during render (only from the mount effect)", () => {
    renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(mocks.refreshKpis).not.toHaveBeenCalled();
  });
  it("triggers the coalesced refresh exactly once per mount guard", () => {
    const guard = { current: false };
    expect(triggerOnce(guard, mocks.refreshKpis)).toBe(true);
    expect(triggerOnce(guard, mocks.refreshKpis)).toBe(false);
    expect(mocks.refreshKpis).toHaveBeenCalledTimes(1);
  });
  it("never crashes when the refresh trigger fails", () => {
    const guard = { current: false };
    const failing = vi.fn(() => {
      throw new Error("Refresh denied");
    });
    expect(() => triggerOnce(guard, failing)).not.toThrow();
    expect(failing).toHaveBeenCalledTimes(1);
  });
});

describe("direct-source YTD labels and counseling values", () => {
  it("retains all four YTD labels even when Executive KPI has no YTD marker", () => {
    setup({ kpi: { ...snapshot, headlinePeriod: null } });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(kpiSection(html).match(/ · YTD<\/h2>/g)).toHaveLength(4);
    expect(html).toContain("Year to date: Jan 1, 2026 – Nov 30, 2026 (UTC)");
  });
  it("uses the counseling source instead of stale or absent Executive KPI session totals", () => {
    setup({ kpi: { ...snapshot, patientCounselingYtd: null } });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(counselingHtml(html)).toContain("<dd>17</dd>");
    expect(html).toContain("Year to date (Jan 1, 2026 – Nov 30, 2026) by counseling session date");
  });
  it("reflects changed counseling outcomes from the direct source", () => {
    const source = vi.mocked(useCounselingYtd)();
    vi.mocked(useCounselingYtd).mockReturnValue({ ...source, data: {
      ...source.data!, converted: 18, notConverted: 7,
    } });
    const panel = counselingHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(panel).toContain("<dd>18</dd>"); expect(panel).toContain("<dd>7</dd>");
  });
  it("does not fall back to the Executive KPI on a counseling source read failure", () => {
    setup({ kpi: liveSnapshot });
    const source = vi.mocked(useCounselingYtd)();
    vi.mocked(useCounselingYtd).mockReturnValue({ ...source, data: undefined, error: new Error("Denied") });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(counselingHtml(html)).toContain("<dd>—</dd>");
    expect(html).toContain("YTD counseling data is unavailable");
  });
});

describe("all capture departments remain selectable", () => {
  it("renders Rheumatology as a button and dropdown option even with no performance row", () => {
    setup({ kpi: null });
    const data = vi.mocked(useExecutiveData)();
    data.captureRows = [capture, { ...capture, department: "Rheumatology" }];
    data.performanceRows = [];
    vi.mocked(useDepartmentPerformanceYtd).mockReturnValue({ ...vi.mocked(useDepartmentPerformanceYtd)(), data: [] });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(captureTableHtml(html)).toMatch(/<button[^>]*>Rheumatology<\/button>/);
    expect(html).toContain('value="Rheumatology"');
    expect(html.match(/<select[^>]*>/)?.[0]).not.toContain("disabled");
  });
  it("shows a clear message for capture-only departments without inventing metrics", () => {
    setup({ kpi: null });
    const data = vi.mocked(useExecutiveData)();
    data.captureRows = [{ ...capture, department: "Rheumatology" }];
    data.performanceRows = [];
    vi.mocked(useDepartmentPerformanceYtd).mockReturnValue({ ...vi.mocked(useDepartmentPerformanceYtd)(), data: [] });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    const brief = briefHtml(html);
    expect(brief).toContain("Rheumatology");
    expect(brief).toContain("No Opportunity or Counseling Session performance data is available");
    expect(brief).not.toContain("Captured gross revenue");
    expect(brief).not.toContain("<strong>0</strong>");
  });
  it("displays counseling-based conversion with unavailable open/revenue values separately", () => {
    setup({
      kpi: toExecutiveKpi({
        programTotalsJson: JSON.stringify({
          opportunityDepartmentPerformance: {
            source: "opportunity-counseling-v1",
            schemaVersion: 1,
            rows: [
              {
                department: "Rheumatology",
                converted: 4,
                declined: 0,
                total: 4,
                conversionRate: 1,
                convertedLabel: "4/4",
                open: null,
                estimatedPotentialRevenue: null,
                metricSource: "Latest Counseling Session per MRN",
              },
            ],
          },
        }),
      }),
    });
    const data = vi.mocked(useExecutiveData)();
    data.captureRows = [{ ...capture, department: "Rheumatology" }];
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(briefHtml(html)).toContain("100%");
    expect(briefHtml(html)).toContain("Not available from counseling records");
    expect(briefHtml(html)).toContain(
      'Eligible opportunities</span><strong title="Not available from counseling records">—</strong>',
    );
    // The shared source is explained once in the caption, not repeated under each department.
    expect(performanceTableHtml(html)).not.toContain("Latest Counseling Session per MRN");
    expect(performanceTableHtml(html)).toContain("4/4");
  });
});

describe("clinic theme, header navigation and no-scroll layout", () => {
  // Vitest stubs CSS imports, so read the stylesheet source from disk.
  const css = readFileSync(new URL("./SprxExecutiveDashboard.css", import.meta.url), "utf8");
  function ruleBody(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = css.matchAll(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g"));
    return Array.from(matches, (match) => match[1]).join("\n");
  }

  it("renders the outermost wrapper with the clinic root class", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html.startsWith('<div class="exec-viewport"><div class="exec-shell exec-clinic">')).toBe(
      true,
    );
    expect(html).not.toContain("exec-aurora");
    expect(html).not.toContain("exec-lilac");
  });

  it("has no sidebar or Back to applications button in the greeting toolbar", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).not.toContain("<aside");
    expect(html).not.toContain("exec-sidebar");
    const header = section(html, '<header class="exec-topbar"', "</header>");
    expect(header).not.toContain("Back to applications");
    const hero = section(html, '<section class="exec-hero"', "</section>");
    expect(hero).not.toContain("Back to applications");
    expect(hero).not.toContain("View Audit Trail");
    expect(html).toContain('<span class="exec-sr-only">Explore department</span>');
    expect(html).toContain("SC");
  });

  it("describes each KPI in a hover/focus tooltip linked to its card", () => {
    const kpis = kpiSection(renderToStaticMarkup(<SprxExecutiveDashboard />));
    const cards = kpis.match(/<article[^>]*>/g) ?? [];
    expect(cards).toHaveLength(4);
    const tooltips = [
      ...kpis.matchAll(
        /<span class="exec-metric-tooltip" role="tooltip" id="([^"]+)">([^<]+)<\/span>/g,
      ),
    ];
    expect(tooltips).toHaveLength(4);
    tooltips.forEach(([, id], index) => {
      expect(cards[index]).toContain('tabindex="0"');
      expect(cards[index]).toContain(`aria-describedby="${id}"`);
    });
    expect(tooltips[0][2]).toContain("Gross revenue (payer paid + copay)");
    expect(tooltips[1][2]).toContain("27% of revenue");
    expect(tooltips[2][2]).toContain("1,088 of 3,344 prescriptions filled internally");
    expect(tooltips[3][2]).toContain("Prescriptions filling at external pharmacies");
    expect(ruleBody(".exec-metric-tooltip")).toContain("visibility: hidden");
    expect(css).toMatch(
      /\.exec-metric:hover \.exec-metric-tooltip,\n\.exec-metric:focus-visible \.exec-metric-tooltip \{/,
    );
  });

  it("gives the capture table more room than the brief, with reference-sized text", () => {
    expect(ruleBody(".exec-row-two")).toContain(
      "grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr)",
    );
    expect(ruleBody("#exec-capture-panel .exec-table td")).toContain("font-size: 13px");
    expect(ruleBody("#exec-capture-panel .exec-table td")).toContain("padding: 8px 10px");
    // Values are regular weight, not bold.
    expect(ruleBody("#exec-capture-panel .exec-table td")).toContain("font-weight: 400");
  });

  it("makes the bottom cards fill their space with reference-sized values and a wide Department Performance", () => {
    expect(ruleBody(".exec-clinic .exec-bottom-grid .exec-table td")).toContain(
      "font-size: 13px",
    );
    // Same type as the Capture Rate table: regular-weight values.
    expect(ruleBody("#exec-performance-panel .exec-table td")).toContain("font-weight: 400");
    expect(ruleBody(".exec-clinic .exec-bottom-grid .exec-table")).toContain("height: auto");
    // Department Performance (the middle card) is the widest.
    expect(ruleBody(".exec-clinic .exec-bottom-grid")).toContain(
      "grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.5fr) minmax(0, 0.9fr)",
    );
  });

  it("shows only the four brief metrics and today's date in the header", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    const brief = section(html, 'class="exec-focus"', "</section>");
    expect(
      brief.match(/<span>[^<]+<\/span><strong/g)?.map((m) => m.slice(6, m.indexOf("<", 6))),
    ).toEqual([
      "Conversion rate",
      "Program average",
      "Eligible opportunities",
      "Potential revenue",
    ]);
    expect(brief).not.toContain("<small>");
    const header = section(html, '<header class="exec-topbar"', "</header>");
    expect(header).toMatch(/<time class="exec-today" dateTime="\d{4}-\d{2}-\d{2}">/);
    expect(header).toMatch(/exec-today[^]*20\d\d<\/time>/);
  });

  it("drops KPI descriptions from the cards and the capture-table hint", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(kpiSection(html)).not.toContain("<p>");
    expect(html).not.toContain("Select a department to explore");
  });

  it("places the opportunity brief next to the capture table and keeps the bottom row order", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    const row = html.indexOf('class="exec-row-two"');
    expect(row).toBeGreaterThan(html.indexOf("Executive key performance indicators"));
    expect(html.indexOf('class="exec-focus"')).toBeGreaterThan(row);
    expect(html.indexOf('class="exec-focus"')).toBeLessThan(
      html.indexOf('aria-label="Department capture rates"'),
    );
    const programs = html.indexOf('id="exec-programs-panel"');
    const performance = html.indexOf('id="exec-performance-panel"');
    const counseling = html.indexOf('id="exec-counseling-panel"');
    expect(programs).toBeLessThan(performance);
    expect(performance).toBeLessThan(counseling);
    expect(html).toMatch(/class="[^"]*\bexec-counseling-margin\b[^"]*"/);
  });

  it("does not invent period-over-period change badges", () => {
    const kpis = kpiSection(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(kpis).not.toMatch(/[+▲]\s?\d/);
  });

  it("uses Sarah Chen’s mint canvas and green accents", () => {
    const root = ruleBody(".exec-shell.exec-clinic");
    expect(root).toContain("--ex-canvas: #eef8f3");
    expect(root).toContain("--ex-accent: #0f7b5f");
    expect(root).toContain("background-color: var(--ex-canvas)");
    expect(root).toContain("grid-template-columns: minmax(0, 1fr)");
    // White feature card with mint detail tiles.
    expect(ruleBody(".exec-focus")).toContain("background: #ffffff");
    expect(ruleBody(".exec-panel-heading h2")).toContain("color: var(--ex-ink)");
    for (const tile of [
      ".exec-tile--blue",
      ".exec-tile--sand",
      ".exec-tile--rose",
      ".exec-tile--sage",
    ]) {
      expect(ruleBody(tile)).toContain("background:");
    }
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });

  it("matches the UHealth header and keeps only refresh in the greeting toolbar", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    const header = section(html, '<header class="exec-topbar"', "</header>");
    expect(header).not.toContain("Current snapshot");
    expect(header).not.toContain("exec-about");
    expect(header).not.toContain("<details");
    expect(header).not.toContain("Program performance, conversion, and revenue");
    expect(header).toContain("UHealth");
    expect(header).toContain("Specialty Pharmacy");
    expect(header).not.toContain("Refresh data");
    expect(header.indexOf("exec-today")).toBeLessThan(header.indexOf("exec-identity"));
    const hero = section(html, '<section class="exec-hero"', "</section>");
    expect(hero).toContain("Refresh data");
    expect(hero).not.toContain("View Audit Trail");
    expect(hero).toMatch(/Good (Morning|Afternoon|Evening), Sarah Chen/);
    expect(hero).toContain("SPRx program today");
    expect(header).toContain("Sarah Chen");
    expect(header).toContain("SPRx Executive");
    // Last-updated details move to the Refresh button tooltip and a screen-reader-only line.
    expect(hero).toMatch(/<button[^>]*title="Financial cards: Financial Transaction/);
    expect(header).toContain('class="exec-sr-only" data-testid="exec-kpi-updated"');
    expect(header).toContain('class="exec-sr-only" role="status"');
  });

  it("explains each section's source in a heading tooltip instead of on-screen text", () => {
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toMatch(/<h2 id="exec-capture" title="Source: Financial Transaction/);
    expect(html).toMatch(
      /<h2 id="exec-performance" title="Open opportunities and potential revenue/,
    );
    expect(html).toMatch(/<h2 id="exec-counseling" title="Year to date/);
  });

  it("fits the window at every size: fixed viewport, scaled layout, container queries", () => {
    expect(ruleBody(".exec-viewport")).toContain("overflow: hidden");
    expect(ruleBody(".exec-viewport")).toContain("height: 100dvh");
    expect(ruleBody(".exec-shell.exec-clinic")).toContain("container: exec / inline-size");
    expect(ruleBody(".exec-shell.exec-clinic")).toContain("transform-origin: 0 0");
    expect(css).toContain("@container exec (max-width: 1799px)");
    expect(css).not.toMatch(/@media \((min|max)-width/);
  });

  it("never gives a box its own scrollbar", () => {
    expect(css).not.toMatch(/overflow(-x|-y)?:\s*(auto|scroll)/);
    expect(ruleBody(".exec-table-scroll")).toContain("overflow: visible");
    expect(ruleBody(".exec-panel")).not.toContain("overflow");
    // The bottom row fills leftover height but can never shrink below its content.
    expect(css).toContain("grid-template-rows: auto auto auto minmax(auto, 1fr)");
    expect(css).not.toMatch(/(?:^|\n)\.exec-shell\.exec-clinic\s*\{[^}]*overflow/);
  });
});

describe("department outcomes are independent of Executive KPI snapshots", () => {
  it("uses direct Counseling Session department results even if the old KPI says otherwise", () => {
    setup({ kpi: liveSnapshot });
    vi.mocked(useDepartmentPerformanceYtd).mockReturnValue({
      data: [{ ...performance, department: "Neurology", converted: 8, declined: 2, total: 10, notConverted: 2, conversionRate: 0.8, convertedLabel: "8/10" }],
      period: { start: "2026-01-01", end: "2026-11-30" }, isLoading: false, error: undefined, refetch: vi.fn(),
    });
    const table = performanceTableHtml(renderToStaticMarkup(<SprxExecutiveDashboard />));
    expect(table).toContain("80%"); expect(table).toContain("8/10");
    expect(table).not.toContain("13/16");
  });
  it("does not fall back to snapshot conversion counts when direct session reads are unavailable", () => {
    setup({ kpi: liveSnapshot });
    vi.mocked(useDepartmentPerformanceYtd).mockReturnValue({ data: undefined,
      period: { start: "2026-01-01", end: "2026-11-30" }, isLoading: false, error: new Error("Denied"), refetch: vi.fn() });
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(performanceTableHtml(html)).not.toContain("13/16");
    expect(html).toContain("Department Counseling Session outcomes could not be refreshed.");
  });
});

  it("describes all outcomes as the direct department conversion denominator", () => {
    setup();
    const html = renderToStaticMarkup(<SprxExecutiveDashboard />);
    expect(html).toContain("converted sessions / all counseling sessions in that department");
    expect(html).toContain("sessions without an outcome, are included in the denominator");
    expect(html).not.toContain("decided sessions (converted + declined)");
  });
