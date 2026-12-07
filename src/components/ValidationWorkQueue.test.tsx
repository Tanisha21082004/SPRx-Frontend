import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ValidationQueue } from "@/sprx/useValidationWorkQueue";
import { ValidationWorkQueue } from "./ValidationWorkQueue";

function queue(overrides: Partial<ValidationQueue> = {}): ValidationQueue {
  return {
    rows: [],
    department: "",
    departments: ["Oncology"],
    departmentsError: false,
    catalogueLoading: false,
    catalogueError: undefined,
    workload: undefined,
    summaryLoading: false,
    summaryError: undefined,
    totalPages: 1,
    isLoading: false,
    isFetching: false,
    isError: false,
    pageNumber: 1,
    hasPrevious: false,
    hasNext: false,
    setDepartment: vi.fn(),
    previous: vi.fn(),
    next: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  };
}
const render = (overrides: Partial<ValidationQueue> = {}) =>
  renderToStaticMarkup(<ValidationWorkQueue queue={queue(overrides)} />);
describe("Validation work queue table", () => {
  it("renders active Work Item IDs, MRNs, department, status, and creation date; excludes closed/completed rows", () => {
    const html = render({
      rows: [
        {
          uniqueId: "WI-synthetic-open",
          mrn: 101,
          department: "Oncology",
          status: "OPEN",
          createdAt: "2026-11-27T12:00:00Z",
        },
        {
          uniqueId: "WI-synthetic-progress",
          mrn: 102,
          status: "IN_PROGRESS",
          dateCreated: "2026-11-26",
        },
        { uniqueId: "WI-synthetic-closed", status: "CLOSED" },
        { uniqueId: "WI-synthetic-complete", status: "COMPLETED" },
      ],
    });
    expect(html).toContain("WI-synthetic-open");
    expect(html).toContain("WI-synthetic-progress");
    expect(html).toContain("MRN 101");
    expect(html).toContain("Oncology");
    expect(html).toContain(">Open</span>");
    expect(html).toContain(">In Progress</span>");
    expect(html).toContain("Nov 27, 2026");
    expect(html).not.toContain("WI-synthetic-closed");
    expect(html).not.toContain("WI-synthetic-complete");
    expect(html).toContain("2 work items on this page");
    expect(html).not.toContain("Invalid Date");
  });
  it("keeps the existing five columns, enables department filtering and provides cursor pagination", () => {
    const html = render({ hasNext: true, rows: [{ uniqueId: "WI-synthetic", status: "OPEN" }] });
    expect(html.match(/scope="col"/g)).toHaveLength(5);
    expect(html).toContain('aria-label="Validation work queue"');
    expect(html).toContain('<option value="Oncology">Oncology</option>');
    expect(html.match(/<select[^>]*>/)?.[0]).not.toContain("disabled");
    expect(html).toContain("1 / 2");
    expect(html).not.toContain("Page 1");
    expect(html).toMatch(/aria-label="Previous work queue page"[^>]*disabled/);
    expect(html.match(/<button[^>]*aria-label="Next work queue page"[^>]*>/)?.[0]).not.toContain(
      "disabled",
    );
  });
  it("uses the compact current / total page counter and keeps zero / zero only for empty data", () => {
    expect(render()).toContain("0 / 0");
    expect(
      render({
        rows: [{ uniqueId: "WI-test", status: "OPEN" }],
        pageNumber: 2,
        totalPages: 3,
        hasPrevious: true,
        hasNext: true,
      }),
    ).toContain("2 / 3");
  });
  it("distinguishes empty, loading, and failed data states with a retry action", () => {
    expect(render()).toContain("No open or in-progress work items match this department.");
    expect(render({ isLoading: true, isFetching: true })).toContain(
      "Loading validation work items…",
    );
    const html = render({ isError: true });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Retry");
    expect(html).not.toContain("No open or in-progress work items");
  });
});
