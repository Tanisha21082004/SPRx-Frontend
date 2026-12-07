import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { validationDailyTrend } from "@/sprx/validationMiniGraphs";
import { InternalRevenueGauge, ValidatedTodayGraphic } from "./ValidationMiniGraphs";
import { ValidationPopupHeader } from "./ValidationPopupHeader";

describe("original Validation mini-graph shapes and Mike popup header", () => {
  it("builds seven real local-day completion buckets, deduplicating records within each day", () => {
    const now = new Date(2026, 10, 29, 18);
    const stamp = new Date(2026, 10, 29, 10).toISOString();
    const points = validationDailyTrend(now, [
      { workItemId: "WI-test-1", eventTimestamp: stamp },
      { workItemId: "WI-test-1", eventTimestamp: stamp },
      { workItemId: "WI-test-2", eventTimestamp: stamp },
    ]);
    expect(points).toHaveLength(7);
    expect(points[6].count).toBe(2);
    expect(points[0].count).toBe(0);
    const html = renderToStaticMarkup(<ValidatedTodayGraphic points={points} />);
    expect(html).toContain("vd-chart--donut");
    expect(html).not.toContain("<rect ");
    expect(html).toContain("last 7 local days");
    expect(html).toContain("2026-11-29: 2");
  });
  it("keeps a clearly illustrative orange graph when zero or unavailable without inventing a financial gauge target", () => {
    for (const points of [undefined, [{ date: "2026-11-29", count: 0 }]]) {
      const html = renderToStaticMarkup(<ValidatedTodayGraphic points={points} />);
      expect(html).toContain('data-illustrative="true"');
      expect(html).toContain("Illustrative");
      expect(html).toContain("vd-chart--donut");
      expect(html.match(/<circle /g)?.length).toBeGreaterThan(0);
      expect(html).not.toContain("<rect ");
      expect(html).toContain("does not represent observations or a completion percentage");
    }
    const gauge = renderToStaticMarkup(<InternalRevenueGauge available ytd />);
    expect(gauge).toContain("vd-chart--gauge");
    expect(gauge).toContain(">YTD</text>");
    expect(gauge).toContain("no financial target percentage");
    expect(gauge).not.toContain("strokeDasharray");
  });
  it("renders the Mike-style icon, title, subtitle and close control with scoped rounded form styles", () => {
    const html = renderToStaticMarkup(
      <ValidationPopupHeader
        icon="take-action"
        title="Close External Fills"
        subtitle="[SPRx] Bulk Close External Fills"
        titleId="test-title"
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain('class="vd-pop__header"');
    expect(html).toContain('id="test-title"');
    expect(html).toContain('aria-label="Close"');
    const css = readFileSync(new URL("./ValidationPopups.css", import.meta.url), "utf8");
    expect(css).toContain("border-radius: 24px");
    expect(css).toContain("#0e6a50");
    expect(css).toContain("#17a07a");
    expect(css).toContain("999px");
    expect(css).not.toContain(".sc-pop");
  });
});
