import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OpportunityRow } from "@/sprx/clinicianModel";
import ClinicianDashboard from "./ClinicianDashboard";

const data = vi.hoisted(() => ({ opportunities: [] as unknown[] }));

const query = (value: unknown) => ({
  data: value,
  isPending: false,
  isError: false,
  isSuccess: true,
  error: null,
  refetch: () => undefined,
});

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ appUser: { displayName: "Test Clinician", role: "SPRx_Clinician" } }),
}));
vi.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/sprx/useClinicianData", () => ({
  useOpportunities: () => query(data.opportunities),
  useSessions: () => query([]),
  useWorkItems: () => query([]),
  useAppointmentDrug: () => query(null),
  usePatientPrescriptions: () => query([]),
  usePatientSessions: () => query([]),
}));
vi.mock("@/components/WorkItemsTable", () => ({ default: () => null }));
vi.mock("@/components/CounselingWorkspace", () => ({ default: () => null }));
vi.mock("@/components/ProgramRecommendations", () => ({ default: () => null }));
vi.mock("@/sprx/useCounselingSubmit", () => ({ useCounselingSubmit: () => ({}) }));
vi.mock("@/sprx/useLikelihoodScore", () => ({ useLikelihoodScore: () => ({}) }));
vi.mock("@/sprx/useProfileSummary", () => ({ useProfileSummary: () => ({}) }));
vi.mock("@/sprx/useStartCounseling", () => ({ useStartCounseling: () => ({}) }));

const opp = (
  opportunityId: string,
  conversionStatus: string,
  appointmentDate: string | null,
  lastName: string,
): Partial<OpportunityRow> => ({
  opportunityId,
  conversionStatus,
  appointmentDate,
  appointmentTime: null,
  firstName: "Pat",
  lastName,
  mrn: null,
});

// Late evening local time on 2026-11-05.
const clock = () => new Date(2026, 10, 5, 23, 30);

describe("ClinicianDashboard appointments window", () => {
  beforeEach(() => {
    data.opportunities = [];
  });

  it("lists only OPEN appointments within today..today+14 with the header count", () => {
    data.opportunities = [
      opp("o1", "OPEN", "2026-11-05", "Today"),
      opp("o2", "OPEN", "2026-11-19", "Edge"),
      opp("o3", "OPEN", "2026-11-04", "Yesterday"),
      opp("o4", "OPEN", "2026-11-20", "Beyond"),
      opp("o5", "CONVERTED", "2026-11-10", "Converted"),
      opp("o6", "OPEN", null, "Missing"),
    ];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html).toContain("2 open in the next 14 days");
    expect(html).toContain("Pat Today");
    expect(html).toContain("Pat Edge");
    expect(html).not.toContain("Pat Yesterday");
    expect(html).not.toContain("Pat Beyond");
    expect(html).not.toContain("Pat Converted");
    expect(html).not.toContain("Pat Missing");
    expect(html).not.toContain("No open appointments in the next 14 days.");
  });

  it("adds a decorative calendar icon before the Appointments heading", () => {
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    const heading = html.match(
      /<h2>\s*<span class="cd-card__heading-icon" aria-hidden="true">([\s\S]*?)<\/h2>/,
    );
    expect(heading).not.toBeNull();
    expect(heading![1]).toMatch(/data-icon="calendar"|bp6-icon-calendar/);
    expect(heading![1]).toContain("Appointments");
  });

  it("renders the opportunity value header on two lines with a full accessible label", () => {
    data.opportunities = [opp("o1", "OPEN", "2026-11-05", "Today")];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    const th = html.match(/<th class="cd-th--value"[^>]*>([\s\S]*?)<\/th>/);
    expect(th).not.toBeNull();
    expect(th![0]).toContain('aria-label="Opportunity Value for 30 Days Supply"');
    const lines = Array.from(
      th![1].matchAll(/<span class="cd-th__line">([^<]*)<\/span>/g),
      (m) => m[1],
    );
    expect(lines).toEqual(["Opportunity Value", "for 30 Days Supply"]);
    expect(html).not.toContain("for 30 days Supply");
    expect(html).toContain('class="cd-table-wrap cd-table-wrap--fit"');
    expect(html).toContain('class="cd-table cd-table--appointments"');
    expect(html).toContain('data-label="Opportunity Value for 30 Days Supply"');
  });

  it("renders every appointments header on controlled span lines", () => {
    data.opportunities = [opp("o1", "OPEN", "2026-11-05", "Today")];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    const thead = html.match(/<thead>([\s\S]*?)<\/thead>/);
    expect(thead).not.toBeNull();
    const headers = Array.from(thead![1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g), (m) =>
      Array.from(m[1].matchAll(/<span class="cd-th__line">([^<]*)<\/span>/g), (s) => s[1]),
    );
    expect(headers).toEqual([
      ["Appointment"],
      ["Patient"],
      ["Department"],
      ["Provider"],
      ["Appointment", "Type"],
      ["Opportunity Value", "for 30 Days Supply"],
      ["Status"],
    ]);
    expect(thead![1]).toContain('aria-label="Appointment Type"');
  });

  it("shows a clipboard icon in a soft teal circle when no appointment is selected", () => {
    data.opportunities = [opp("o1", "OPEN", "2026-11-05", "Today")];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    const panel = html.match(/<aside class="cd-panel cd-panel--empty">([\s\S]*?)<\/aside>/);
    expect(panel).not.toBeNull();
    expect(panel![1]).toMatch(/<span class="cd-empty-icon"/);
    expect(panel![1]).not.toContain("bp6-icon-muted");
    expect(panel![1]).toMatch(/data-icon="clipboard"|bp6-icon-clipboard/);
    expect(panel![1]).not.toMatch(/hand-up/);
    expect(panel![1]).toContain("Select an appointment");
    expect(panel![1]).toContain(
      "Choose a row to see that patient&#x27;s opportunity details, profile summary and likelihood score.",
    );
  });

  it("shows the empty state when nothing is open in the window", () => {
    data.opportunities = [
      opp("o3", "OPEN", "2026-11-04", "Yesterday"),
      opp("o5", "CONVERTED", "2026-11-10", "Converted"),
    ];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html).toContain("0 open in the next 14 days");
    expect(html).toContain("No open appointments in the next 14 days.");
    expect(html).not.toContain("<table");
  });
});

describe("ClinicianDashboard light layout", () => {
  beforeEach(() => {
    data.opportunities = [];
  });

  it("renders the outermost wrapper with the light root class (no aurora / bp6-dark)", () => {
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html.startsWith('<div class="cd-shell cd-light">')).toBe(true);
    expect(html).not.toContain("cd-aurora");
    expect(html).not.toContain("bp6-dark");
  });

  it("no longer renders the KPI cards row", () => {
    data.opportunities = [opp("o1", "OPEN", "2026-11-05", "Today")];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html).not.toContain("cd-kpi");
    expect(html).not.toContain("Key performance indicators");
    for (const label of [
      "Open opportunities",
      "Upcoming appointments",
      "Conversions",
      "Declines",
      "Conversion rate",
    ]) {
      expect(html).not.toContain(label);
    }
  });

  it("has no sidebar and groups Executive-style actions below the top bar", () => {
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html).not.toContain("cd-sidebar");
    expect(html).not.toContain("cd-nav");
    expect(html).not.toContain("Clinician navigation");
    const topbar = html.slice(html.indexOf('class="cd-topbar"'), html.indexOf("</header>"));
    expect(topbar).toContain('class="uhealth-brand"');
    expect(topbar).toContain('class="cd-topbar__date"');
    expect(topbar).toContain("James Wright");
    expect(topbar).not.toContain("Back to applications");
    const actions = html.slice(
      html.indexOf('class="cd-greeting__actions"'),
      html.indexOf("</section>"),
    );
    for (const label of ["Refresh data", "View Audit Trail"])
      {expect(actions).toContain(label);}
    expect(html.match(/href="\/launcher"/g) ?? []).toHaveLength(0);
  });

  it("renders the clinician greeting and subtitle below the top bar", () => {
    data.opportunities = [
      opp("o1", "OPEN", "2026-11-05", "Today"),
      opp("o2", "OPEN", "2026-11-19", "Edge"),
    ];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html).toContain('<h1 id="cd-greeting-title">Good Evening, James Wright');
    expect(html).toContain("Here’s what’s happening with your SPRx clinical workflow today.");
    expect(html).not.toContain('class="cd-breadcrumb"');
    expect(html).not.toContain("open appointments in the next 14 days");
    expect(html).toContain('<strong class="dashboard-identity-text__name">James Wright</strong>');
    expect(html).toContain('<small class="dashboard-identity-text__role">SPRx Clinician</small>');
    expect(html.indexOf('class="cd-topbar"')).toBeLessThan(html.indexOf('class="cd-greeting"'));
    expect(html.indexOf('class="cd-greeting"')).toBeLessThan(html.indexOf('class="cd-main"'));
  });

  it("uses soft status pills and rotating avatar tones in the appointments table", () => {
    data.opportunities = [opp("o1", "OPEN", "2026-11-05", "Today")];
    const html = renderToStaticMarkup(<ClinicianDashboard clock={clock} />);
    expect(html).toContain('<span class="cd-status cd-status--open">OPEN</span>');
    expect(html).toMatch(/class="cd-avatar cd-avatar--md cd-avatar--(teal|indigo|amber|rose|sky)"/);
  });
});

describe("ClinicianDashboard light theme CSS", () => {
  const css = readFileSync(new URL("./ClinicianDashboard.css", import.meta.url), "utf8");
  function ruleBody(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Join every top-level rule for the selector.
    const matches = css.matchAll(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g"));
    return Array.from(matches, (match) => match[1]).join("\n");
  }
  function fontSizeRem(selector: string): number {
    const sizes = Array.from(ruleBody(selector).matchAll(/font-size:\s*([\d.]+)rem/g), (m) =>
      Number(m[1]),
    );
    expect(sizes.length, `${selector} sets a rem font-size`).toBeGreaterThan(0);
    return sizes[sizes.length - 1];
  }

  it("drops the dark aurora theme and page-level dark backgrounds", () => {
    expect(css).not.toContain("cd-aurora");
    expect(css).not.toContain("bp6-dark");
    expect(css).not.toMatch(/(?:html|body):has\(/);
    expect(css).not.toContain("cd-kpi");
  });

  it("puts the light canvas and dark ink on the high-specificity root rule", () => {
    const root = ruleBody(".cd-shell.cd-light");
    expect(root).toMatch(/--cd-canvas:\s*#eef8f3/);
    expect(root).toMatch(/background-color:\s*var\(--cd-canvas\)/);
    expect(root).toMatch(/--cd-ink:\s*#1c2b26/);
    expect(root).toMatch(/(?:^|\n)\s*color:\s*var\(--cd-ink\)/);
    expect(root).toContain("display: block");
    expect(root).not.toContain("--cd-sidebar");
    expect(css).not.toContain("cd-sidebar");
  });


  it("uses white 14px cards with the soft border and shadow", () => {
    const card = ruleBody(".cd-light .cd-card,\n.cd-light .cd-panel");
    expect(card).toContain("background: var(--cd-surface)");
    expect(card).toContain("border-radius: 14px");
    expect(card).toContain("border: 1px solid var(--cd-line)");
    expect(ruleBody(".cd-shell.cd-light")).toMatch(/--cd-line:\s*#e3ece8/);
    expect(ruleBody(".cd-shell.cd-light")).toContain(
      "--cd-shadow: 0 6px 24px rgba(15, 123, 95, 0.08)",
    );
  });

  it("uses a teal primary for Start Counseling and a teal outline for secondary actions", () => {
    const primary = ruleBody(".cd-shell.cd-light .cd-panel__footer .bp6-button.bp6-intent-primary");
    expect(primary).toContain("background: #0f7b5f");
    expect(primary).toContain("border: 1px solid #0f7b5f");
    expect(primary).toContain("color: #ffffff");
    expect(primary).toContain("border-radius: 8px");
    expect(primary).toContain("width: 100%");
    expect(css).toMatch(
      /bp6-intent-primary:hover:not\(:disabled\):not\(\.bp6-disabled\) \{\s*background: #0b4d3b;/,
    );
    const secondary = ruleBody(".cd-shell.cd-light .cd-btnrow .bp6-button.bp6-outlined");
    expect(secondary).toContain("border: 1px solid #b9dccd");
    expect(secondary).toContain("color: #0b4d3b");
  });

  it("styles tables, selected row and status pills in the light palette", () => {
    const th = ruleBody(".cd-light .cd-table th");
    expect(th).toContain("background: var(--cd-head)");
    expect(th).toContain("text-transform: none");
    expect(fontSizeRem(".cd-light .cd-table th")).toBe(0.8125);
    expect(fontSizeRem(".cd-light .cd-table td")).toBe(0.9375);
    expect(ruleBody(".cd-light .cd-table tbody tr:hover")).toContain("background: #f0faf5");
    expect(ruleBody(".cd-light .cd-table tbody tr.is-selected")).toContain("background: #dcf3e9");
    expect(ruleBody(".cd-light .cd-table tbody tr.is-selected td:first-child")).toContain(
      "inset 3px 0 0 #0f7b5f",
    );
    expect(ruleBody(".cd-light .cd-status--open")).toContain("background: #d9f3e7");
    expect(ruleBody(".cd-light .cd-status--open")).toContain("color: #0b6e4f");
    expect(ruleBody(".cd-light .cd-chip")).toContain("background: #eceff0");
    expect(ruleBody(".cd-light .cd-table td.cd-value")).toContain("font-weight: 700");
  });

  it("fits the appointments table without a desktop scrollbar and lets headers wrap", () => {
    const wrap = ruleBody(".cd-table-wrap.cd-table-wrap--fit");
    expect(wrap).toMatch(/overflow-x:\s*visible/);
    expect(ruleBody(".cd-table.cd-table--appointments")).toContain("table-layout: fixed");
    const th = ruleBody(".cd-light .cd-table.cd-table--appointments th");
    expect(th).toContain("white-space: normal");
    expect(th).toContain("overflow: hidden");
    // Never break header labels mid-word.
    expect(th).not.toMatch(/hyphens/);
    expect(th).not.toMatch(/overflow-wrap:\s*(anywhere|break-word)/);
    expect(th).toContain("overflow-wrap: normal");
    expect(th).toContain("word-break: normal");
    expect(th).toContain("font-size: 13px");
    expect(th).toContain("letter-spacing: 0");
    expect(th).toContain("text-transform: none");
    expect(th).toContain("vertical-align: bottom");
    expect(th).toContain("padding: 12px 12px");
    const line = ruleBody(".cd-table--appointments .cd-th__line");
    expect(line).toContain("display: block");
    expect(line).not.toMatch(/hyphens|overflow-wrap:\s*(anywhere|break-word)/);
    expect(css).not.toMatch(/hyphens:\s*auto/);
    const widths = Object.fromEntries(
      Array.from(
        css.matchAll(/\.cd-table--appointments \.cd-col--([a-z]+) \{\s*width: (\d+)%;/g),
        (m) => [m[1], Number(m[2])],
      ),
    );
    expect(widths).toEqual({
      date: 14,
      patient: 19,
      department: 12,
      provider: 12,
      type: 15,
      value: 15,
      status: 13,
    });
    expect(Object.values(widths).reduce((a, b) => a + b, 0)).toBe(100);
    // Appointment type chips wrap to show the full text, centred, without an ellipsis.
    const chip = ruleBody(".cd-light .cd-table--appointments .cd-chip");
    expect(chip).toContain("white-space: normal");
    expect(chip).toContain("text-align: center");
    expect(chip).not.toContain("text-overflow: ellipsis");
    expect(chip).not.toContain("nowrap");
    // Empty-state icon circle.
    const emptyIcon = ruleBody(".cd-light .cd-empty-icon");
    expect(emptyIcon).toContain("width: 64px");
    expect(emptyIcon).toContain("height: 64px");
    expect(emptyIcon).toContain("background: #dcf3e9");
    expect(emptyIcon).toContain("color: #0b4d3b");
    expect(emptyIcon).toContain("border-radius: 50%");
    // Work Items keeps its own scroll wrapper.
    expect(ruleBody(".cd-table-wrap")).toMatch(/overflow-x:\s*auto/);
  });

  it("widens the patient panel and wraps its contents without a nested scroll area", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr) minmax(480px, 560px)");
    const panel = ruleBody(".cd-light .cd-panel");
    expect(panel).not.toMatch(/overflow(?:-[xy])?:\s*(auto|scroll|hidden)/);
    expect(panel).not.toContain("max-height");
    expect(panel).not.toContain("position: sticky");
    expect(panel).toContain("overflow-wrap: anywhere");
    expect(ruleBody(".cd-light .cd-pcard__action")).toContain("flex: 0 0 100%");
    expect(ruleBody(".cd-light .cd-panel .bp6-button-text")).toContain("white-space: normal");
    expect(ruleBody(".cd-light .cd-donut")).toContain("width: 132px");
  });

  it("lays the desktop page out in one screen with only the patient panel scrolling", () => {
    const desktop = css.slice(
      css.indexOf("@media (min-width: 1200px) {\n  .cd-shell.cd-light {\n    height: 100vh"),
    );
    expect(desktop).toContain("overflow: hidden");
    expect(desktop).toMatch(/\.cd-light \.cd-stack-fit \{[^}]*overflow: hidden/);
    expect(desktop).toMatch(/\.cd-light \.cd-stack \.cd-table-wrap \{\s*overflow: visible/);
    expect(desktop).toMatch(/\.cd-light \.cd-content > \.cd-panel \{[^}]*overflow-y: auto/);
  });

  it("stretches Appointments and Work Items to fill the column, leaving no blank space below", () => {
    const desktop = css.slice(
      css.indexOf("@media (min-width: 1200px) {\n  .cd-shell.cd-light {\n    height: 100vh"),
    );
    expect(desktop).toMatch(/\.cd-light \.cd-stack > \.cd-card \{[^}]*flex: 1 1 auto/);
    expect(desktop).toMatch(/\.cd-light \.cd-stack \.cd-table \{[^}]*height: 100%/);
    expect(desktop).toMatch(/\.cd-light \.cd-stack \.cd-table thead tr \{\s*height: 1px/);
    const source = readFileSync(new URL("./ClinicianDashboard.tsx", import.meta.url), "utf8");
    expect(source).toContain("inner.style.height = `${height / scale}px`;");
  });

  it("keeps visible teal focus rings and honours reduced motion", () => {
    expect(ruleBody(".cd-shell.cd-light")).toMatch(/--cd-focus:\s*#0f7b5f/);
    expect(css).toMatch(
      /\.cd-shell\.cd-light \.cd-table tbody tr:focus-visible\s*\{\s*outline: 2px solid var\(--cd-focus\)/,
    );
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{/);
  });
});
