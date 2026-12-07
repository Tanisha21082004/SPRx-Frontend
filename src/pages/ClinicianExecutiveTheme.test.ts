import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const page = read("./ClinicianExecutiveTheme.css");
const popup = read("../components/CounselingExecutiveTheme.css");
const executive = read("./SprxExecutiveDashboard.css");
const audit = read("../components/SprxAuditTrail.css");
const basePopup = read("../components/CounselingWorkspace.css");

describe("Executive curves and surfaces in Clinician, without size changes", () => {
  it("matches Executive panel, table, icon and action corner radii", () => {
    expect(executive).toContain("--ex-radius: 14px");
    expect(page).toContain("border-radius: 14px");
    for (const radius of ["12px", "9px", "8px"]) {
      expect(executive).toContain(`border-radius: ${radius}`);
      expect(page).toContain(`border-radius: ${radius}`);
    }
    expect(audit).toContain("border-radius: 24px 0 0 24px");
    expect(basePopup).toContain("border-radius: 24px");
    expect(popup).toMatch(/\.cq-response textarea\s*\{[^}]*border-radius: 9px/);
    expect(popup).toMatch(/\.bp6-button\s*\{[^}]*border-radius: 9px/);
    expect(popup).toMatch(/\.cq-field:first-child\s*\{[^}]*border-radius: 14px/);
  });

  it("uses the Executive ink, pastel washes, outlines and shadows", () => {
    for (const value of [
      "#1c2b26",
      "#0f7b5f",
      "#e4f6ec",
      "#ffefe0",
      "#fdebef",
      "#008765",
      "#00694f",
    ]) {
      expect(executive).toContain(value);
      expect(page).toContain(value);
    }
    const shadow = "0 6px 24px rgba(15, 123, 95, 0.08)";
    expect(executive).toContain(shadow);
    expect(page).toContain(shadow);
    expect(popup).toContain("#f4fbf8");
    expect(popup).toContain("background-image: none");
  });

  it("never overrides sizes, layout, padding, text size or scrolling", () => {
    const css = `${page}\n${popup}`.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(
      /(?:^|[;{])\s*(?:(?:min-|max-)?(?:width|height)|padding(?:-[\w-]+)?|margin(?:-[\w-]+)?|font-size|line-height|display|position|grid[\w-]*|flex[\w-]*|gap|overflow[\w-]*|transform|resize)\s*:/m,
    );
    expect(css).not.toContain("pointer-events:");
    expect(css).not.toContain("!important");
  });

  it("loads after the base page and both popup styles, including portal content", () => {
    const source = read("./ClinicianDashboard.tsx");
    expect(source.indexOf('import "./ClinicianExecutiveTheme.css"')).toBeGreaterThan(
      source.indexOf('import "./ClinicianDashboard.css"'),
    );
    for (const file of ["CounselingWorkspace", "ProgramRecommendations"]) {
      const component = read(`../components/${file}.tsx`);
      expect(component.indexOf('import "./CounselingExecutiveTheme.css"')).toBeGreaterThan(
        component.indexOf('import "./CounselingWorkspace.css"'),
      );
      expect(component).toContain('className="cq-dialog cd-light-dialog"');
      expect(component).toContain('portalClassName="cd-light-portal"');
    }
  });

  it("keeps disabled controls and mobile selection styling distinct", () => {
    expect(page).toContain(":disabled");
    expect(popup).toContain(":disabled");
    expect(popup).toContain(".bp6-disabled");
    expect(page).toContain("cursor: not-allowed");
    expect(popup).toContain("cursor: not-allowed");
    expect(page).toContain("@media (max-width: 900px)");
    expect(page).toContain(".cd-table--static tbody tr:hover");
    expect(basePopup).toContain("@media (prefers-reduced-motion: reduce)");
    expect(basePopup).toContain("outline: 2px solid #0f7b5f");
    expect(basePopup).toContain(".cq-discard");
    expect(basePopup).toContain(".bp6-intent-danger");
    expect(basePopup).toContain(".bp6-intent-warning");
  });

  it("scopes the overrides to Clinician and its dialog classes", () => {
    for (const css of [page, popup]) {
      expect(css).not.toMatch(/(?:^|\n)(?:html|body|:root|\.exec-clinic|\.vd-page|\.sc-page)\s*\{/);
    }
    expect(page).not.toMatch(/(?:^|\n)\.bp6-/);
    expect(popup).not.toMatch(/(?:^|\n)\.bp6-/);
  });
});
