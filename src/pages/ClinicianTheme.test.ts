import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(new URL("./ClinicianDashboard.css", import.meta.url), "utf8");
const popup = readFileSync(
  new URL("../components/CounselingWorkspace.css", import.meta.url),
  "utf8",
);

function rules(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Array.from(
    css.matchAll(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g")),
    (match) => match[1],
  ).join("\n");
}

describe("Clinician matches the Sarah Chen / UHealth visual theme", () => {
  it("uses Sarah's mint canvas, green palette, font and card shadow", () => {
    const root = rules(page, ".cd-shell.cd-light");
    expect(root).toContain("--cd-ink: #1c2b26");
    expect(root).toContain("--cd-muted: #5f7068");
    expect(root).toContain("--cd-teal: #0f7b5f");
    expect(root).toContain("--cd-teal-dark: #0b4d3b");
    expect(root).toContain("linear-gradient(160deg, #eef8f3 0%, #f7fbf9 45%, #e8f5ef 100%)");
    expect(root).toContain("0 6px 24px rgba(15, 123, 95, 0.08)");
    expect(root).toContain('"Source Sans Pro", system-ui, Avenir, Helvetica, Arial, sans-serif');
  });

  it("uses the same green gradient on the page and every popup header", () => {
    const gradient = "linear-gradient(120deg, #0e6a50 0%, #17a07a 100%)";
    expect(rules(page, ".cd-light .cd-hero")).toContain(gradient);
    expect(rules(popup, ".cq-dialog.cd-light-dialog > .bp6-dialog-header")).toContain(gradient);
    expect(page).toContain(".cd-light .cd-hero::before");
    expect(popup).toContain(".cq-dialog.cd-light-dialog > .bp6-dialog-header::before");
    expect(rules(page, ".cd-light .cd-hero h1")).toContain("color: #ffffff");
    expect(rules(page, ".cd-light .cd-identity strong")).toContain("color: #ffffff");
    expect(rules(page, ".cd-light .cd-hero__date")).toContain("rgba(255, 255, 255, 0.16)");
    expect(rules(page, ".cd-shell.cd-light .cd-hero a:focus-visible")).toContain(
      "outline-color: #ffffff",
    );
  });

  it("matches Sarah's frosted backdrop, 24px popup corners and deep green shadow", () => {
    const backdrop = rules(popup, ".cd-light-portal .bp6-overlay-backdrop");
    expect(backdrop).toContain("rgba(7, 40, 30, 0.45)");
    expect(backdrop).toContain("backdrop-filter: blur(5px)");
    const root = rules(popup, ".cq-dialog.cd-light-dialog.bp6-dialog");
    expect(root).toContain("border-radius: 24px");
    expect(root).toContain("0 28px 70px rgba(7, 40, 30, 0.35)");
    expect(root).toContain("--cdl-line: #dcebe4");
  });

  it("themes dialog fields, footer, discard confirmation and result states", () => {
    expect(rules(popup, ".cq-dialog.cd-light-dialog .cq-field")).toContain("background: #f4fbf8");
    expect(rules(popup, ".cq-dialog.cd-light-dialog .cq-footer")).toContain(
      "linear-gradient(#ffffff, #f4fbf8)",
    );
    expect(rules(popup, ".cq-dialog.cd-light-dialog .cq-discard")).toContain(
      "background: #fff9ec",
    );
    expect(rules(popup, ".cq-dialog.cd-light-dialog .bp6-callout.bp6-intent-success")).toContain(
      "background: #d9f3e7",
    );
    expect(rules(popup, ".cq-dialog.cd-light-dialog .bp6-callout.bp6-intent-danger")).toContain(
      "background: #fbe2e6",
    );
    expect(popup).toContain("linear-gradient(135deg, #0f7b5f 0%, #17a07a 100%)");
    expect(popup).toContain("linear-gradient(135deg, #b42d43 0%, #dc4f66 100%)");
    expect(rules(popup, ".cq-dialog.cd-light-dialog .bp6-button")).toContain("min-height: 46px");
  });

  it("keeps popup styles scoped, keyboard focus visible and reduced-motion support", () => {
    const themed = popup.slice(popup.indexOf("/* Sarah's green gradient header"));
    expect(themed).not.toMatch(/(?:^|\n)(?:body|html|:root)\s*\{/);
    expect(popup).toContain("@media (prefers-reduced-motion: reduce)");
    expect(popup).toContain("@media (max-width: 540px)");
    expect(popup).toContain("outline: 2px solid #0f7b5f");
    expect(popup).toContain(".cq-dialog.cd-light-dialog .bp6-button:disabled");
  });
});
