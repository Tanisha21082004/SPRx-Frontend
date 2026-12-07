import { Children, type ReactElement, type ReactNode, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { Button } from "@blueprintjs/core";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ClinicianHeader } from "./ClinicianHeader";

interface Props {
  children?: ReactNode;
  icon?: string;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
}
function elements(node: ReactNode): ReactElement<Props>[] {
  if (!isValidElement<Props>(node)) {return [];}
  return [node, ...Children.toArray(node.props.children).flatMap(elements)];
}
const now = new Date(2026, 10, 26, 20);
function markup(refreshing = false): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <ClinicianHeader name="James Wright" now={now} refreshing={refreshing} onRefresh={vi.fn()} />
    </MemoryRouter>,
  );
}

describe("Executive-style clinician header", () => {
  it("keeps the clinician identity and injected date, not Sarah's name", () => {
    const html = markup();
    for (const text of [
      "UHealth",
      "Specialty Pharmacy",
      "Nov 26, 2026",
      "James Wright",
      "SPRx Clinician",
      "Good Evening",
    ])
      {expect(html).toContain(text);}
    expect(html).toContain('dateTime="2026-11-26"');
    expect(html).toContain('aria-hidden="true">JW</span>');
    expect(html).not.toContain("Sarah Chen");
  });
  it("keeps refresh and audit but removes Back to applications and delegates refresh to the existing reads", () => {
    const onRefresh = vi.fn();
    const tree = ClinicianHeader({ name: "James Wright", now, refreshing: false, onRefresh });
    const refresh = elements(tree).find(
      (node) => node.type === Button && node.props.icon === "refresh",
    );
    expect(refresh?.props.disabled).toBe(false);
    expect(refresh?.props.onClick).toBe(onRefresh);
    refresh?.props.onClick?.();
    expect(onRefresh).toHaveBeenCalledOnce();
    const html = markup();
    expect(html).not.toContain("Back to applications");
    for (const label of ["Refresh data", "View Audit Trail"])
      {expect(html).toContain(label);}
    expect(html).not.toContain('aria-label="SPRx Audit Trail"');
  });
  it("disables repeat refresh while the existing queries are fetching", () => {
    const tree = ClinicianHeader({
      name: "James Wright",
      now,
      refreshing: true,
      onRefresh: vi.fn(),
    });
    const refresh = elements(tree).find(
      (node) => node.type === Button && node.props.icon === "refresh",
    );
    expect(refresh?.props.loading).toBe(true);
    expect(refresh?.props.disabled).toBe(true);
  });
  it("preserves the desktop fit with a full-width top bar and responsive greeting actions", () => {
    const css = readFileSync(new URL("./ClinicianHeader.css", import.meta.url), "utf8");
    expect(css).toContain("height: auto");
    expect(css).toContain("min-height: 0");
    expect(css).toContain("grid-template-rows: minmax(0, 1fr)");
    expect(css).toContain("#0e6a50");
    expect(css).toContain("#17a07a");
    expect(css).toContain("border-radius: 9px");
    expect(css).toContain("max-width: 600px");
    const source = readFileSync(
      new URL("../pages/ClinicianDashboard.tsx", import.meta.url),
      "utf8",
    );
    expect(source).toContain("void opportunities.refetch()");
    expect(source).toContain("void workItems.refetch()");
  });
});
