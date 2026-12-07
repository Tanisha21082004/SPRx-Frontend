import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import ProtectedRoute from "@/auth/ProtectedRoute";
import { ROLES, getAuthorizedUser } from "@/auth/roleMapping";
import { SPRX_VALIDATION_ROLES } from "@/config/dashboardAccess";
import ValidationDashboard from "./ValidationDashboard";

vi.mock("@/sprx/useValidationAgent", async () => {
  const { testAgentController } = await import("@/sprx/validationAgentTestFixtures");
  return { useValidationAgent: () => testAgentController() };
});
vi.mock("@/sprx/usePendingValidationRevenue", () => ({
  usePendingValidationRevenue: () => ({
    data: {
      amount: 110,
      asOf: "2026-11-29T12:00:00Z",
      today: "2026-11-29",
      timezone: "UTC",
      incomplete: false,
      internal: 1,
      external: 0,
      review: 0,
      blocked: 0,
      missingAmounts: 0,
      distinctTransactions: 1,
    },
    isLoading: false,
    error: undefined,
    refetch: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock("@/sprx/useValidationMetrics", () => ({
  useValidatedToday: () => ({ count: 2, isLoading: false, error: undefined, refetch: vi.fn() }),
}));
vi.mock("@/sprx/useValidationRevenue", () => ({
  useValidationRevenue: () => ({
    revenue: 1200,
    period: { start: "2026-01-01", end: "2026-11-27" },
    source: "kpi",
    departments: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/sprx/useValidationWorkQueue", () => ({
  useValidationWorkQueue: () => ({
    rows: [],
    departments: ["Test Department"],
    department: "",
    departmentsError: false,
    workload: {
      departments: [
        { department: "Test Department", label: "Test Department", open: 3, inProgress: 1 },
      ],
      filterDepartments: ["Test Department"],
      departmentCounts: new Map([["Test Department", 4]]),
      openCount: 3,
      inProgressCount: 1,
      totalCount: 4,
    },
    summaryLoading: false,
    summaryError: undefined,
    totalPages: 1,
    isLoading: false,
    isFetching: false,
    isError: false,
    pageNumber: 1,
    hasPrevious: false,
    hasNext: false,
    setDepartment: vi.fn(),
    previous: vi.fn(),
    next: vi.fn(),
    refresh: vi.fn(),
  }),
}));
function renderPage(email = "tanisha.prajapati21@outlook.com"): string {
  const auth: AuthContextValue = {
    appUser: getAuthorizedUser(email),
    foundryUser: { id: "test-user", email, username: email },
    isLoading: false,
    error: null,
    retry: () => undefined,
  };
  return renderToStaticMarkup(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <ProtectedRoute allowedRoles={SPRX_VALIDATION_ROLES}>
          <ValidationDashboard />
        </ProtectedRoute>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}
describe("Validation Dashboard UI", () => {
  it("shows the bold role-specific assistant title and a simple AIP greeting", () => {
    const html = renderPage();
    expect(html).toContain('class="vd-bot__assistant-title"');
    expect(html).toContain('SPRx Validation Assistant</strong>');
    expect(html).toContain('<h3>Hi, I’m AIP</h3>');
    expect(html).not.toContain('<strong>Validation AIP</strong>');
    expect(html).not.toContain('Hi, I’m Validation AIP');
    const source = readFileSync(new URL("../components/ValidationAssistant.tsx", import.meta.url), "utf8");
    expect(source).not.toContain('chat.agent?.version');
    const css = readFileSync(new URL("../components/ValidationAssistant.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.vd-bot__assistant-title\s*\{[^}]*font-weight: 700;/);
  });
  it("makes every KPI a focusable description target without native title-only tooltips", () => {
    const html = renderPage();
    const tiles = html.match(/<article[^>]*class="vd-kpi [^"]*"[^>]*>/g) ?? [];
    expect(tiles).toHaveLength(4);
    for (const tile of tiles) {
      expect(tile).toContain('tabindex="0"');
      expect(tile).toContain('aria-describedby=');
      expect(tile).not.toContain('title=');
    }
    expect(html).toContain("Work items currently open across all departments.");
    expect(html).toContain("Read-only checks are excluded.");
    const source = readFileSync(new URL("../components/ValidationKpi.tsx", import.meta.url), "utf8");
    expect(source).toContain("usePortal");
    expect(source).toContain("openOnTargetFocus");
    expect(source).toContain('interactionKind="hover"');
  });
  it("keeps KPI descriptions brief with a compact dark-green tooltip", () => {
    const html = renderPage();
    const metrics = html.split('<section class="vd-kpis"')[1].split('</section>')[0];
    const descriptions = [...metrics.matchAll(/<span id="[^"]+" class="vd-sr-only">([^<]+)<\/span>/g)];
    expect(descriptions).toHaveLength(4);
    for (const [, description] of descriptions) {
      expect(description.length).toBeLessThan(140);
    }
    expect(html).not.toContain("All scanned queue contexts");
    expect(html).not.toContain("transactions are counted once");
    const css = readFileSync(new URL("./ValidationDashboard.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.vd-kpi-tooltip\.bp6-tooltip\s*\{[^}]*background: #0b4d3b;/);
    expect(css).toMatch(/\.vd-kpi-tooltip \.bp6-popover-content\s*\{[^}]*font-size: 12px;[^}]*font-weight: 400;/);
  });
  it("does not show separate native graph hover descriptions", () => {
    const html = renderPage();
    const charts = [...html.matchAll(/<svg[^>]*class="vd-chart[^>]*>[\s\S]*?<\/svg>/g)];
    expect(charts).toHaveLength(4);
    for (const [chart] of charts) {
      expect(chart).not.toContain('<title>');
      expect(chart).toContain('aria-label=');
      expect(chart).toContain('<desc>');
    }
    const chartSource = readFileSync(new URL("../components/ValidationWorkloadChart.tsx", import.meta.url), "utf8");
    expect(chartSource).not.toContain('title={row.label}');
  });
  it("fits all department rows to the panel without an inner scrolling region", () => {
    const css = readFileSync(new URL("./ValidationDashboard.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.vd-workload-body\s*\{[^}]*display: flex;[^}]*flex: 1 1 0;[^}]*overflow: hidden;/);
    expect(css).toMatch(/\.vd-workload-figure\s*\{[^}]*flex: 1 1 0;/);
    expect(css).toMatch(/\.vd-workload-bars\s*\{[^}]*display: grid;[^}]*grid-auto-rows: minmax\(0, 1fr\);/);
    expect(css).toMatch(/\.vd-workload-caption\s*\{[^}]*flex: none;/);
  });
  it("has dashboard refresh and a top Audit Log button, without a Back action", () => {
    const html = renderPage();
    expect(html).toContain("Refresh data");
    expect(html).toContain("Refresh validation dashboard data");
    expect(html).toContain("View Audit Trail");
    expect(html.indexOf("View Audit Trail")).toBeLessThan(html.indexOf('class="vd-kpis"'));
    expect(html).not.toContain("Back to applications");
    const source = readFileSync(new URL("./ValidationDashboard.tsx", import.meta.url), "utf8");
    expect(source).toContain("setToday(new Date())");
    expect(source).toContain("workQueue.refresh()");
    expect(source).not.toContain("location.reload");
  });
  it("shows the same header/persona and replaces the lower audit placeholder with an active-only graph", () => {
    const html = renderPage();
    for (const text of [
      "UHealth",
      "Specialty Pharmacy",
      "Olivia Brown",
      "Compliance Reviewer",
      "Validation work queue",
      "Validation assistant",
      "Open Work Items by department",
      "OPEN Work Items only",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("Recent audit activity");
    expect(html).not.toContain("Your validation audit trail, in one place");
    expect(html).not.toContain("Lisa Park");
    expect(html).not.toContain('href="/launcher"');
  });
  it.each([
    [8, "Good Morning"],
    [14, "Good Afternoon"],
    [20, "Good Evening"],
  ] as const)("uses the correct greeting at hour %s", (hour, greeting) => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 10, 26, hour));
      expect(renderPage()).toContain(`<h1 id="vd-page-title">${greeting}, Olivia Brown`);
    } finally {
      vi.useRealTimers();
    }
  });
  it("connects pending revenue while retaining OPEN-only, completed-today and Executive revenue values", () => {
    const html = renderPage();
    expect(html).toContain('aria-label="Open work items: 3"');
    expect(html).toContain('aria-label="Records validated today: 2"');
    expect(html).toContain('aria-label="Internal revenue (YTD): $1.2K"');
    expect(html).toContain('aria-label="Revenue awaiting validation: $110"');
    expect(html).toContain("Internal fills only");
    expect(html.match(/class="vd-kpi__value"/g)).toHaveLength(4);
    expect(html).toContain("OPEN status only");
    expect(html).toContain("Completed Work Items");
    expect(html).toContain("Payer payments plus copays from internal pharmacies");
    expect(html).not.toContain("671,722");
  });
  it("keeps accessible tables, a connected composer and no always-on approval tools or chat refresh icon", () => {
    const html = renderPage();
    expect(html).toContain('aria-label="Validation work queue"');
    expect(html).toContain(
      'aria-label="Open Work Items by department, including zero-count departments"',
    );
    expect(html.match(/<select[^>]*>/)?.[0]).not.toContain("disabled");
    expect(html.match(/<textarea[^>]*>/)?.[0]).not.toContain("disabled");
    expect(html).toMatch(/aria-label="Send message"[^>]*disabled/);
    expect(html).toContain("SPRx Validation Assistant");
    expect(html).not.toContain("Human approval tools — select and confirm separately");
    expect(html).not.toContain('aria-label="Reload conversation"');
  });
  it("uses the persona only for this page and leaves only unconnected financial graphics illustrative", () => {
    const html = renderPage();
    expect(html).toContain('class="vd-avatar" aria-hidden="true">OB</span>');
    expect(getAuthorizedUser("tanisha.prajapati21@outlook.com")?.displayName).toBe(
      "Command Center Owner",
    );
    expect(html).toContain("Decorative illustration only");
    expect(html).toContain("vd-chart--bars");
    expect(html).toContain("vd-chart--gauge");
    expect(html).toContain("no financial target percentage");
    expect(html).toContain("not a time trend");
    expect(html).not.toContain("No audit events loaded");
  });
  it("matches the Clinician audit button and drawer mode but keeps Validation-only data", () => {
    const source = readFileSync(new URL("./ValidationDashboard.tsx", import.meta.url), "utf8");
    expect(source).toMatch(/SprxAuditTrailButton[^>]*validationOnly[^>]*hideContext/);
    const css = readFileSync(new URL("./ValidationDashboard.css", import.meta.url), "utf8");
    expect(css).toMatch(/vd-audit-trigger\.bp6-button\.bp6-outlined\s*\{[^}]*background: #fff/);
    expect(css).toContain("border: 1px solid #008765");
  });
  it("removes outer scrolling only for Validation without changing the existing card/grid sizes", () => {
    const css = readFileSync(new URL("./ValidationDashboard.css", import.meta.url), "utf8");
    expect(css).toContain("html:has(.vd-page)");
    expect(css).toContain("body:has(.vd-page)");
    expect(css).toContain("#root:has(.vd-page)");
    expect(css).toContain("--vd-kpi-height: clamp(112px, 15vh, 154px)");
    expect(css).toContain("grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr)");
    expect(css).toMatch(/body:has\(\.vd-page\)\s*\{[^}]*overflow: hidden/);
  });
  it("retains viewport fitting and narrow-screen panel switching", () => {
    const css = readFileSync(new URL("./ValidationDashboard.css", import.meta.url), "utf8");
    expect(css).toContain("height: 100dvh");
    expect(css).toContain("min-height: 0");
    expect(css).toContain("height: var(--vd-kpi-height)");
    expect(css).toContain(".vd-board--queues > .vd-assistant");
    expect(css).toContain(".vd-board--assistant > .vd-board__left");
  });
  it("uses Mike-style new/close history buttons rather than a persistent chat refresh", () => {
    const html = renderPage();
    expect(html).toContain('aria-label="New conversation"');
    expect(html).toContain('aria-label="Close conversation history"');
    expect(html).toContain('class="vd-bot__avatar"');
    expect(html).not.toContain('class="vd-reload-chat"');
  });
  it("retains Owner-only direct-route access", () => {
    expect(SPRX_VALIDATION_ROLES).toEqual([ROLES.OWNER]);
    for (const email of [
      "sandhyatandel25@outlook.com",
      "dhavalrathod523@outlook.com",
      "nilaypatel0944@outlook.com",
      "dcpatel3007@outlook.com",
      "unknown@example.com",
    ]) {
      expect(renderPage(email)).not.toContain("Olivia Brown");
    }
    const router = readFileSync(new URL("../router.tsx", import.meta.url), "utf8");
    expect(router).toContain('path: "sprx/validation"');
    expect(router).toContain("allowedRoles={SPRX_VALIDATION_ROLES}");
  });
  it("keeps styles scoped and does not import Mike/Lisa's backend SDK or page", () => {
    const css = readFileSync(new URL("./ValidationDashboard.css", import.meta.url), "utf8");
    const source = readFileSync(new URL("./ValidationDashboard.tsx", import.meta.url), "utf8");
    expect(css).toContain("--vd-green-900: #0b4d3b");
    expect(css).toContain(".vd-page .vd-workload");
    expect(css).not.toContain(".sc-page");
    expect(source).not.toMatch(/import.*(?:LisaPark|MikeTorres|@b-program-dashboards)/);
  });
});
