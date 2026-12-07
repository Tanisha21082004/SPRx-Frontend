import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardIdentityText } from "./DashboardIdentityText";

describe("SPRx dashboard header role captions", () => {
  it.each([
    ["Sarah Chen", "SPRx Executive"],
    ["James Wright", "SPRx Clinician"],
    ["Olivia Brown", "Compliance Reviewer"],
  ])("preserves %s and places %s directly beneath it", (name, roleLabel) => {
    const html = renderToStaticMarkup(<DashboardIdentityText name={name} roleLabel={roleLabel} />);
    expect(html).toBe(`<span class="dashboard-identity-text"><strong class="dashboard-identity-text__name">${name}</strong><small class="dashboard-identity-text__role">${roleLabel}</small></span>`);
    expect(html).not.toMatch(/<(button|a|input|select)\b/);
  });

  it("stacks the caption under the name in smaller text", () => {
    const css = readFileSync(new URL("./DashboardIdentityText.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.dashboard-identity-text\s*\{[^}]*display:\s*grid/);
    expect(css).toMatch(/\.dashboard-identity-text__role\s*\{[^}]*font-size:\s*11px/);
  });
});
