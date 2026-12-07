import type { Client } from "@osdk/client";
import { SprxWorkItem } from "@ac-healthcare-login-page/sdk";
import { describe, expect, it, vi } from "vitest";
import {
  VALIDATION_ACTIVE_STATUSES,
  loadValidationDepartments,
  loadValidationWorkPage,
  validationCreatedLabel,
  validationStatus,
} from "./validationWorkQueue";

function setup() {
  const fetchPage = vi.fn().mockResolvedValue({
    data: [
      { uniqueId: "WI-test-1", mrn: 101, status: "OPEN" },
      { uniqueId: "WI-test-2", status: "IN_PROGRESS" },
      { uniqueId: "WI-test-3", status: "CLOSED" },
      { uniqueId: "WI-test-4", status: "COMPLETED" },
      { uniqueId: "WI-test-5", status: undefined },
    ],
    nextPageToken: "test-next",
  });
  const aggregate = vi.fn().mockResolvedValue([
    { $group: { department: "Oncology" }, $count: 1 },
    { $group: { department: "Cardiology" }, $count: 2 },
    { $group: { department: "" }, $count: 1 },
    { $group: {}, $count: 1 },
  ]);
  const where = vi.fn();
  const set = { where, fetchPage, aggregate };
  where.mockReturnValue(set);
  const raw = vi.fn((resource: unknown) => {
    expect(resource).toBe(SprxWorkItem);
    return set;
  });
  return { client: raw as unknown as Client, raw, where, fetchPage, aggregate };
}
describe("read-only Validation Work Item queue", () => {
  it("pushes the active-only filter to Foundry, selects only table fields, and excludes nonactive response rows", async () => {
    const m = setup();
    const page = await loadValidationWorkPage(m.client, "");
    expect(m.where).toHaveBeenCalledExactlyOnceWith({
      status: { $in: VALIDATION_ACTIVE_STATUSES },
    });
    expect(m.fetchPage).toHaveBeenCalledWith({
      $select: ["uniqueId", "mrn", "department", "status", "createdAt", "dateCreated"],
      $orderBy: { createdAt: "desc", uniqueId: "asc" },
      $pageSize: 20,
    });
    expect(page.rows.map((row) => row.uniqueId)).toEqual(["WI-test-1", "WI-test-2"]);
    expect(page.nextPageToken).toBe("test-next");
    expect(VALIDATION_ACTIVE_STATUSES).not.toContain("CLOSED");
    expect(VALIDATION_ACTIVE_STATUSES).not.toContain("COMPLETED");
  });
  it("applies department and continuation token without loading all Work Items", async () => {
    const m = setup();
    await loadValidationWorkPage(m.client, "Oncology", "test-cursor");
    expect(m.where).toHaveBeenNthCalledWith(2, { department: "Oncology" });
    expect(m.fetchPage.mock.calls[0][0].$nextPageToken).toBe("test-cursor");
    expect(m.fetchPage).toHaveBeenCalledTimes(1);
  });
  it("loads department options using a status-filtered aggregation, never patient rows", async () => {
    const m = setup();
    expect(await loadValidationDepartments(m.client)).toEqual(["Cardiology", "Oncology"]);
    expect(m.where).toHaveBeenCalledWith({ status: { $in: VALIDATION_ACTIVE_STATUSES } });
    expect(m.aggregate).toHaveBeenCalledWith({
      $select: { $count: "unordered" },
      $groupBy: { department: "exact" },
    });
    expect(m.fetchPage).not.toHaveBeenCalled();
  });
  it("propagates permission/network errors rather than reporting a successful empty queue", async () => {
    const m = setup();
    m.fetchPage.mockRejectedValue(new Error("Access denied"));
    await expect(loadValidationWorkPage(m.client, "")).rejects.toThrow("Access denied");
  });
  it.each(["OPEN", "Open", "open"])("labels %s as Open", (status) =>
    expect(validationStatus(status)).toBe("Open"),
  );
  it.each(["IN_PROGRESS", "IN PROGRESS", "In Progress", "in_progress"])(
    "labels %s as In Progress",
    (status) => expect(validationStatus(status)).toBe("In Progress"),
  );
  it.each(["CLOSED", "COMPLETED", "DECLINED", "CANCELLED", "", undefined])(
    "rejects status %s",
    (status) => expect(validationStatus(status)).toBeNull(),
  );
  it("uses UTC creation time, falls back to legacy dateCreated, and never displays Invalid Date", () => {
    expect(validationCreatedLabel({ createdAt: "2026-11-27T00:30:00Z" })).toBe("Nov 27, 2026");
    expect(validationCreatedLabel({ createdAt: "bad", dateCreated: "2026-11-26" })).toBe(
      "Nov 26, 2026",
    );
    expect(validationCreatedLabel({})).toBe("—");
  });
});
