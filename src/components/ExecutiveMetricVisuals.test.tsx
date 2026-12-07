import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CaptureDepartment } from "@/sprx/executiveModel";
import { CaptureRing, DepartmentBars, MarginBar } from "./ExecutiveMetricVisuals";

function row(department: string, revenue: number | null, missed = revenue): CaptureDepartment {
  return {
    department,
    grossRevenue: revenue,
    missedRevenue: missed,
    grossMargin: null,
    captureRate: null,
    written: null,
    internal: null,
    external: null,
  };
}

describe("presentation-only executive KPI visuals", () => {
  it("draws the capture ring using the same fraction as the displayed rate", () => {
    const html = renderToStaticMarkup(<CaptureRing ratio={0.311} />);
    expect(html).toContain('aria-label="Current capture rate: 31.1%"');
    expect(html).toContain(`stroke-dasharray="${0.311 * (2 * Math.PI * 26)} ${2 * Math.PI * 26}"`);
    expect(html).toContain("exec-kpi-ring__arc");
  });

  it.each([0, 1])("supports a real capture rate at the %s boundary", (ratio) => {
    const html = renderToStaticMarkup(<CaptureRing ratio={ratio} />);
    expect(html).toContain("exec-kpi-ring__arc");
    expect(html).not.toContain("unavailable");
  });

  it.each([null, -0.2, 1.2, Number.NaN, Number.POSITIVE_INFINITY])(
    "does not turn invalid capture data (%s) into an invented ring",
    (ratio) => {
      const html = renderToStaticMarkup(<CaptureRing ratio={ratio} />);
      expect(html).toContain("Capture rate unavailable");
      expect(html).not.toContain('class="exec-kpi-ring__arc"');
    },
  );

  it("draws margin share as a current-value progress bar, not a historical trend", () => {
    const html = renderToStaticMarkup(<MarginBar ratio={0.27} />);
    expect(html).toContain("27% of revenue");
    expect(html).toContain('style="width:27%"');
    expect(html).not.toMatch(/last week|increase|decrease|trend/i);
  });

  it.each([null, -0.1, 1.1, Number.NaN])("handles unavailable margin share (%s)", (ratio) => {
    const html = renderToStaticMarkup(<MarginBar ratio={ratio} />);
    expect(html).toContain("Margin share unavailable");
    expect(html).not.toContain('class="exec-kpi-progress"');
  });

  it("uses department totals with proportional heights and an explicit non-trend label", () => {
    const rows = [row("Oncology", 200), row("Cardiology", 100)];
    const html = renderToStaticMarkup(<DepartmentBars rows={rows} measure="grossRevenue" />);
    expect(html).toContain("current totals, not a time trend");
    expect(html).toContain("Oncology: $200; Cardiology: $100");
    expect(html).toContain('height="36"');
    expect(html).toContain('height="18"');
    expect(html).toContain("By department");
  });

  it("uses missed revenue rather than gross revenue for the missed-opportunity bars", () => {
    const html = renderToStaticMarkup(
      <DepartmentBars rows={[row("Oncology", 1000, 25)]} measure="missedRevenue" />,
    );
    expect(html).toContain("Missed opportunity revenue by department");
    expect(html).toContain("Oncology: $25");
    expect(html).not.toContain("$1K");
  });

  it("does not draw pretend bars when totals are zero", () => {
    const html = renderToStaticMarkup(
      <DepartmentBars rows={[row("Cardiology", 0)]} measure="grossRevenue" />,
    );
    expect(html).toContain('height="0"');
    expect(html).toContain("Cardiology: $0");
    expect(html).not.toContain("NaN");
  });

  it.each([null, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "omits a breakdown with missing or unplottable values (%s) rather than substituting samples",
    (value) => {
      const html = renderToStaticMarkup(
        <DepartmentBars rows={[row("Cardiology", value)]} measure="grossRevenue" />,
      );
      expect(html).toBe("");
    },
  );

  it("does not plot an empty series", () => {
    expect(renderToStaticMarkup(<DepartmentBars rows={[]} measure="grossRevenue" />)).toBe("");
  });
});
