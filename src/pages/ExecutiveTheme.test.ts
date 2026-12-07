import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const executive = readFileSync(new URL("./SprxExecutiveDashboard.css", import.meta.url), "utf8");
const clinician = readFileSync(new URL("./ClinicianDashboard.css", import.meta.url), "utf8");

function rules(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Array.from(
    css.matchAll(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g")),
    (match) => match[1],
  ).join("\n");
}

describe("SPRx executive dashboard uses the Sarah Chen / UHealth theme", () => {
  it("matches the Clinician dashboard's green palette, mint gradient and font", () => {
    const root = rules(executive, ".exec-shell.exec-clinic");
    const reference = rules(clinician, ".cd-shell.cd-light");
    for (const value of [
      "#1c2b26",
      "#5f7068",
      "#0f7b5f",
      "#0b4d3b",
      "#dcf3e9",
      "linear-gradient(160deg, #eef8f3 0%, #f7fbf9 45%, #e8f5ef 100%)",
      '"Source Sans Pro", system-ui, Avenir, Helvetica, Arial, sans-serif',
      "0 6px 24px rgba(15, 123, 95, 0.08)",
    ]) {
      expect(root).toContain(value);
      expect(reference).toContain(value);
    }
    expect(root).toContain("--ex-radius: 14px");
  });

  it("matches the green gradient header with glass chips and decorative circles", () => {
    const gradient = "linear-gradient(120deg, #0e6a50 0%, #17a07a 100%)";
    expect(rules(executive, ".exec-topbar")).toContain(gradient);
    expect(rules(clinician, ".cd-light .cd-hero")).toContain(gradient);
    expect(rules(executive, ".exec-brand-copy strong")).toContain("color: #ffffff");
    expect(rules(executive, ".exec-identity strong")).toContain("color: #ffffff");
    for (const selector of [
      ".exec-today",
      ".exec-identity",
    ]) {
      expect(rules(executive, selector)).toContain("background: rgba(255, 255, 255, 0.16)");
    }
    expect(executive).toContain(".exec-topbar::before");
    expect(executive).toContain(".exec-topbar::after");
    expect(executive).toContain("pointer-events: none");
  });

  it("uses Sarah's white KPI cards with soft tone washes and circular icons", () => {
    const card = rules(executive, ".exec-metric");
    expect(card).toContain("linear-gradient(135deg, #ffffff 40%, var(--tint) 100%)");
    expect(card).toContain("border-radius: 16px");
    expect(card).toContain("box-shadow: var(--ex-card-shadow)");
    const icon = rules(executive, ".exec-metric-icon");
    expect(icon).toContain("border-radius: 50%");
    expect(icon).toContain("color-mix(in srgb, var(--tone) 16%, #ffffff)");
    expect(rules(executive, ".exec-metric--teal")).toContain("--tone: #15936f");
    expect(rules(executive, ".exec-metric--red")).toContain("--tone: #d6455b");
    expect(rules(executive, ".exec-metric--amber")).toContain("--tone: #e2721b");
  });

  it("themes feature cards, table states, KPI tooltips and errors", () => {
    expect(rules(executive, ".exec-focus")).toContain("background: #ffffff");
    expect(rules(executive, ".exec-counseling > .exec-counseling-margin")).toContain(
      "linear-gradient(135deg, #ffffff, #e4f6ec)",
    );
    expect(rules(executive, ".exec-table tbody tr:hover")).toContain("background: #f0faf5");
    expect(rules(executive, ".exec-table tbody tr.exec-selected")).toContain(
      "background: #dcf3e9",
    );
    expect(rules(executive, ".exec-metric-tooltip")).toContain("background: #0b4d3b");
    expect(rules(executive, ".exec-clinic .exec-error.bp6-callout.bp6-intent-danger")).toContain(
      "background: #fbe2e6",
    );
  });

  it("keeps keyboard focus, reduced motion and the existing fit-to-window layout", () => {
    expect(executive).toContain("outline-color: #ffffff");
    expect(executive).toContain("@media (prefers-reduced-motion: reduce)");
    expect(executive).toContain("container: exec / inline-size");
    expect(executive).toContain("@container exec (max-width: 1799px)");
    expect(rules(executive, ".exec-viewport")).toContain("height: 100dvh");
    expect(rules(executive, ".exec-table-scroll")).toContain("overflow: visible");
    expect(executive).not.toMatch(/overflow(-x|-y)?:\s*(auto|scroll)/);
  });

  it("matches the reference's compact table text, charcoal titles and inset rounded frames", () => {
    expect(rules(executive, ".exec-table")).toContain("font-size: 13px");
    expect(rules(executive, ".exec-table")).toContain("height: auto");
    expect(rules(executive, ".exec-panel-heading h2")).toContain("color: var(--ex-ink)");
    expect(rules(executive, ".exec-table-scroll")).toContain("border: 1px solid #dcebe4");
    expect(rules(executive, ".exec-table-scroll")).toContain("border-radius: 12px");
    expect(rules(executive, "#exec-capture-panel .exec-table td")).toContain("font-size: 13px");
    expect(rules(executive, ".exec-clinic .exec-bottom-grid .exec-table td")).toContain(
      "font-size: 13px",
    );
  });

  it("uses small KPI title icons, centered figures and a green capture donut", () => {
    expect(rules(executive, ".exec-metric-icon")).toContain("width: 32px");
    expect(rules(executive, ".exec-metric-header h2")).toContain("font-size: 13px");
    expect(rules(executive, ".exec-metric-body strong")).toContain("font-size: 26px");
    expect(rules(executive, ".exec-metric-figures")).toContain("text-align: center");
    expect(rules(executive, ".exec-kpi-ring")).toContain("width: 68px");
    expect(rules(executive, ".exec-metric--green")).toContain("--tone: #00a86b");
    expect(rules(executive, ".exec-kpi-progress > span")).toContain("background: #4f73d9");
  });

  it("replaces the saturated brief and margin box with soft white/mint tiles", () => {
    expect(rules(executive, ".exec-focus")).toContain("background: #ffffff");
    expect(rules(executive, ".exec-clinic .exec-focus-metrics > div")).toContain(
      "linear-gradient(135deg, #ffffff, #e4f6ec)",
    );
    expect(rules(executive, ".exec-focus-metrics strong")).toContain("font-size: 24px");
    expect(rules(executive, ".exec-counseling-margin dd")).toContain("color: #0b4d3b");
  });

  it("uses Lisa-style compact KPI density and equal card sizes without clipping content", () => {
    const grid = rules(executive, ".exec-metrics");
    expect(grid).toContain("grid-template-columns: repeat(4, minmax(0, 1fr))");
    expect(grid).toContain("align-items: stretch");
    expect(grid).toContain("gap: 12px");
    const card = rules(executive, ".exec-metric");
    expect(card).toContain("padding: 8px 10px");
    expect(card).toContain("gap: 4px");
    expect(rules(executive, ".exec-metric-body")).toContain("min-height: 68px");
    expect(rules(executive, ".exec-metric-body strong")).toContain("font-size: 26px");
    expect(card).not.toMatch(/(?:^|\n)\s*height:\s*\d+px/);
    expect(card).not.toContain("overflow: hidden");
  });

  it("pins both department mini-graphs to the lower-right without overlapping their values", () => {
    const graph = rules(executive, ".exec-kpi-breakdown");
    expect(graph).toContain("position: absolute");
    expect(graph).toContain("bottom: 6px");
    expect(graph).toContain("right: 12px");
    expect(graph).toContain("width: 120px");
    expect(rules(executive, ".exec-kpi-bars")).toContain("height: 52px");
    expect(graph).not.toContain("left:");
    expect(rules(executive, ".exec-metric:has(.exec-kpi-breakdown) .exec-metric-body")).toContain(
      "padding-right: 138px",
    );
  });

  it("fills the two requested table bodies to their responsive panel height without fixed pixel heights", () => {
    expect(executive).toMatch(/#exec-programs-panel \.exec-table,\s*\.exec-clinic #exec-performance-panel \.exec-table\s*\{\s*height: 100%;\s*\}/);
    expect(executive).toMatch(/#exec-programs-panel \.exec-table thead,\s*\.exec-clinic #exec-performance-panel \.exec-table thead\s*\{\s*height: 1px;\s*\}/);
    expect(executive).toContain("grid-template-rows: auto auto auto minmax(auto, 1fr)");
  });

  it("gives the greeting toolbar visible focus and green outlined controls", () => {
    expect(executive).toContain(".exec-hero h1");
    expect(executive).toContain(".exec-clinic .exec-hero-actions .bp6-button:focus-visible");
    expect(executive).toContain("border: 1px solid #008765");
    expect(rules(executive, ".exec-brand-copy strong")).toContain("font-size: 20px");
  });
});
