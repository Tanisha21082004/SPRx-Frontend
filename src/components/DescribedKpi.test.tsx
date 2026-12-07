import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DescribedKpi } from "./DescribedKpi";

describe("KPI tile descriptions", () => {
  it("makes a whole tile focusable and links its explanation", () => {
    const html = renderToStaticMarkup(
      <DescribedKpi label="Conversion rate" value="33.3%" description="Converted / decided." />,
    );
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Conversion rate"');
    const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`id="${id}" role="tooltip"`);
    expect(html).toContain("Converted / decided.");
    expect(html).toContain("<strong>33.3%</strong>");
  });
  it("uses a unique description ID for every tile", () => {
    const html = renderToStaticMarkup(
      <>
        <DescribedKpi label="One" value="1" description="First." />
        <DescribedKpi label="Two" value="2" description="Second." />
      </>,
    );
    const ids = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
  });
  it("preserves existing unavailable-value titles", () => {
    const html = renderToStaticMarkup(
      <DescribedKpi
        label="Eligible opportunities"
        value="—"
        valueTitle="Not available from counseling records"
        description="Requires opportunity data; missing is not zero."
      />,
    );
    expect(html).toContain('title="Not available from counseling records"');
    expect(html).toContain("missing is not zero");
  });
  it("keeps financial definitions in their dl grouping and the tooltip inside dt", () => {
    const html = renderToStaticMarkup(
      <dl>
        <DescribedKpi
          definition
          className="exec-counseling-margin exec-detail-kpi--end"
          label="Gross margin"
          value="$2.6K"
          description="26.1% of converted revenue."
        />
      </dl>,
    );
    expect(html).toContain("<dd>$2.6K</dd><dt>Gross margin<span");
    expect(html).toContain('role="tooltip"');
    expect(html).toContain("exec-counseling-margin");
    expect(html).not.toContain("<strong>");
  });
  it("escapes content instead of injecting HTML", () => {
    const html = renderToStaticMarkup(
      <DescribedKpi label="Example" value="0" description="<script>alert(1)</script>" />,
    );
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
  it("shows the same theme on hover/focus and supports reduced motion", () => {
    const css = readFileSync(new URL("./DescribedKpi.css", import.meta.url), "utf8");
    expect(css).toContain(".exec-detail-kpi:hover .exec-detail-kpi__tip");
    expect(css).toContain(".exec-detail-kpi:focus-visible .exec-detail-kpi__tip");
    expect(css).toContain("bottom: calc(100% + 10px)");
    expect(css).toContain(".exec-detail-kpi--end .exec-detail-kpi__tip");
    expect(css).toContain("background: #0b4d3b");
    expect(css).toContain("outline: 2px solid #0f7b5f");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
