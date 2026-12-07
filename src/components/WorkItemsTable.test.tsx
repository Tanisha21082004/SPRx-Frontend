import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { OpportunityRow, WorkItemRow } from "@/sprx/clinicianModel";
import WorkItemsTable, { WORK_ITEMS_EMPTY_MESSAGE } from "./WorkItemsTable";

const opportunities = [
  {
    opportunityId: "OPP-1",
    firstName: "Synthetic",
    lastName: "Alpha",
    mrn: 5001,
    conversionStatus: "CONVERTED",
  },
  {
    opportunityId: "OPP-2",
    firstName: "Synthetic",
    lastName: "Beta",
    mrn: 5002,
    conversionStatus: "OPEN",
  },
] as OpportunityRow[];

const items: WorkItemRow[] = [
  {
    uniqueId: "wi-1",
    opportunityId: "OPP-1",
    dateCreated: "2026-10-30",
    action1: "Cancel synthetic Rx",
    action2: "Create synthetic Rx",
    status: "OPEN",
  },
  {
    uniqueId: "wi-2",
    opportunityId: "OPP-UNKNOWN",
    dateCreated: null,
    action1: null,
    action2: null,
    status: null,
  },
];

function render(props: Partial<Parameters<typeof WorkItemsTable>[0]> = {}): string {
  return renderToStaticMarkup(
    <WorkItemsTable
      items={items}
      opportunities={opportunities}
      isPending={false}
      error={null}
      onRetry={vi.fn()}
      {...props}
    />,
  );
}

describe("Work Items table", () => {
  it("renders a titled card with the Appointments table styles and all columns", () => {
    const html = render();
    expect(html).toContain("Work Items");
    const heading = html.match(/<h2>([\s\S]*?)<\/h2>/);
    expect(heading![1]).toContain('class="cd-card__heading-icon" aria-hidden="true"');
    expect(heading![1]).toMatch(/data-icon="clipboard"|bp6-icon-clipboard/);
    expect(html).toContain('class="cd-card"');
    expect(html).toContain("cd-table");
    for (const header of [
      "Date Created",
      "Patient",
      "Action 1",
      "Action 2",
      "Linked Opportunity",
      "Status",
    ]) {
      expect(html).toContain(`<th>${header}</th>`);
    }
    expect(html).toContain("2 work items");
  });
  it("renders rows with patient lookup, actions, linked opportunity and status", () => {
    const html = render();
    expect(html).toContain("Oct 30, 2026");
    expect(html).toContain("Synthetic Alpha");
    expect(html).toContain("MRN 5001");
    expect(html).toContain("Cancel synthetic Rx");
    expect(html).toContain("Create synthetic Rx");
    expect(html).toContain("OPP-1 — Converted");
    expect(html).toContain("OPEN");
    expect(html.indexOf("wi-1")).toBe(-1); // uniqueId is a key, not displayed
  });
  it("falls back to the opportunityId when the patient is not loaded", () => {
    const html = render({ items: [items[1]] });
    expect(html).toContain("OPP-UNKNOWN");
    expect(html).not.toContain("MRN");
    expect(html).not.toContain("— Converted");
    expect(html).toContain("1 work item<");
  });
  it("shows the empty state", () => {
    const html = render({ items: [] });
    expect(html).toContain(WORK_ITEMS_EMPTY_MESSAGE);
    expect(WORK_ITEMS_EMPTY_MESSAGE).toBe("No work items yet.");
    expect(html).not.toContain("<table");
  });
  it("shows the loading state", () => {
    const html = render({ items: undefined, isPending: true });
    expect(html).toContain("Loading work items from Foundry…");
    expect(html).not.toContain("<table");
  });
  it("shows the error state with Retry", () => {
    const html = render({ items: undefined, error: new Error("Synthetic load failure") });
    expect(html).toContain("Could not load work items");
    expect(html).toContain("Synthetic load failure");
    expect(html).toContain("Retry");
    expect(html).not.toContain("<table");
  });
});
