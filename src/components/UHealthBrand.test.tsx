import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { UHealthBrand } from "./UHealthBrand";

describe("shared UHealth brand", () => {
  it("renders the reference cross-and-leaf mark, bold wordmark and subtitle", () => {
    const html = renderToStaticMarkup(<UHealthBrand />);
    expect(html).toContain('class="uhealth-brand"');
    expect(html).toContain("<strong>UHealth</strong>");
    expect(html).toContain("<small>Specialty Pharmacy</small>");
    expect(html).toContain('viewBox="0 0 48 48"');
    expect(html).toContain('width="36" height="36"');
    expect(html).toContain('aria-hidden="true"');
  });
  it("uses one consistent desktop and mobile logo specification", () => {
    const css = readFileSync(new URL("./UHealthBrand.css", import.meta.url), "utf8");
    for (const rule of [
      "width: 42px",
      "height: 42px",
      "font-size: 20px",
      "font-weight: 700",
      "font-size: 12px",
      "font-weight: 600",
      "gap: 10px",
      "max-width: 600px",
    ]) {
      expect(css).toContain(rule);
    }
  });
  it("is used by all three SPRx dashboard headers", () => {
    const header = readFileSync(new URL("./ClinicianHeader.tsx", import.meta.url), "utf8");
    const clinician = readFileSync(
      new URL("../pages/ClinicianDashboard.tsx", import.meta.url),
      "utf8",
    );
    expect(header).toContain("<UHealthBrand />");
    expect(clinician).toContain("<ClinicianHeader");
    for (const page of ["SprxExecutiveDashboard", "ValidationDashboard"]) {
      const source = readFileSync(new URL(`../pages/${page}.tsx`, import.meta.url), "utf8");
      expect(source).toContain("<UHealthBrand />");
      expect(source).not.toContain("<UHealthLogo");
    }
  });
});
