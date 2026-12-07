import { renderToStaticMarkup } from "react-dom/server";
import type { Client } from "@osdk/client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type SprxAuditEntry,
  auditDate,
  auditLabel,
  fetchSprxAuditPage,
  uniqueAuditEntries,
  useSprxAuditTrail,
} from "./useSprxAuditTrail";

const mocks = vi.hoisted(() => ({
  fetchPage: vi.fn(),
  client: vi.fn(),
  user: { id: "test-executive" } as { id: string } | null,
}));
vi.mock("@osdk/react", () => ({ useOsdkClient: () => mocks.client }));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ foundryUser: mocks.user }) }));
vi.mock("@tanstack/react-query", () => ({ useInfiniteQuery: vi.fn(() => ({})) }));

const entry: SprxAuditEntry = {
  logId: "test-log",
  auditAction: "OPTED_IN",
  eventTimestamp: "2026-11-26T12:00:00Z",
  actorName: "Test Clinician",
  actorType: "CLINICIAN",
  opportunityId: "test-opportunity",
  priorStatus: "OPEN",
  newStatus: "CONVERTED",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { id: "test-executive" };
  mocks.client.mockReturnValue({ fetchPage: mocks.fetchPage });
  mocks.fetchPage.mockResolvedValue({
    data: [{ ...entry, $primaryKey: "test-log" }],
    nextPageToken: "page-two",
  });
});

describe("read-only SPRx audit trail query", () => {
  it("scopes the Validation drawer to validation events and includes authoritative actor/work-item IDs", async () => {
    const where = vi.fn(() => ({ fetchPage: mocks.fetchPage }));
    mocks.client.mockReturnValue({ where, fetchPage: mocks.fetchPage });
    mocks.fetchPage.mockResolvedValue({
      data: [{ ...entry, actorName: null, actorUserId: "test-actor", workItemId: "WI-test" }],
    });
    const result = await fetchSprxAuditPage(mocks.client as unknown as Client, undefined, true);
    expect(where).toHaveBeenCalledWith({
      auditAction: { $in: ["CONVERSION_VALIDATED", "LOST_TO_EXTERNAL", "VALIDATION_COMPLETED"] },
    });
    expect(mocks.fetchPage.mock.calls[0][0].$select).toContain("actorUserId");
    expect(mocks.fetchPage.mock.calls[0][0].$select).toContain("workItemId");
    expect(result.entries[0]).toMatchObject({ actorUserId: "test-actor", workItemId: "WI-test" });
  });
  it("isolates the Validation-only audit cache from general SPRx audit history", () => {
    function ValidationProbe() {
      useSprxAuditTrail(true);
      return null;
    }
    renderToStaticMarkup(<ValidationProbe />);
    expect(vi.mocked(useInfiniteQuery).mock.calls[0][0]).toMatchObject({
      queryKey: ["sprx", "audit-trail", "test-executive", "validation"],
    });
  });
  it("queries the imported audit object with bounded projection, deterministic newest-first order", async () => {
    const result = await fetchSprxAuditPage(mocks.client as unknown as Client);
    expect(mocks.client).toHaveBeenCalledWith(expect.objectContaining({ apiName: "SprxAuditLog" }));
    expect(mocks.fetchPage).toHaveBeenCalledWith({
      $select: [
        "logId",
        "auditAction",
        "eventTimestamp",
        "actorName",
        "actorType",
        "opportunityId",
        "priorStatus",
        "newStatus",
      ],
      $orderBy: { eventTimestamp: "desc", logId: "desc" },
      $pageSize: 50,
    });
    expect(result).toEqual({ entries: [entry], nextPageToken: "page-two" });
  });

  it("passes pagination tokens only when requested", async () => {
    await fetchSprxAuditPage(mocks.client as unknown as Client, "page-two");
    expect(mocks.fetchPage).toHaveBeenCalledWith(
      expect.objectContaining({ $nextPageToken: "page-two" }),
    );
  });

  it("keeps missing fields null and uses the primary key rather than making up values", async () => {
    mocks.fetchPage.mockResolvedValue({ data: [{ $primaryKey: "log-key" }] });
    const page = await fetchSprxAuditPage(mocks.client as unknown as Client);
    expect(page.nextPageToken).toBeUndefined();
    expect(page.entries[0]).toEqual({
      logId: "log-key",
      auditAction: null,
      eventTimestamp: null,
      actorName: null,
      actorType: null,
      opportunityId: null,
      priorStatus: null,
      newStatus: null,
    });
  });

  it("propagates access/query failures so the drawer can show a retry state", async () => {
    mocks.fetchPage.mockRejectedValue(new Error("test access failure"));
    await expect(fetchSprxAuditPage(mocks.client as unknown as Client)).rejects.toThrow(
      "test access failure",
    );
  });

  function Probe() {
    useSprxAuditTrail();
    return null;
  }

  it("uses authenticated cache isolation and does not poll or persist audit records", () => {
    renderToStaticMarkup(<Probe />);
    expect(vi.mocked(useInfiniteQuery).mock.calls[0][0]).toMatchObject({
      queryKey: ["sprx", "audit-trail", "test-executive"],
      enabled: true,
      gcTime: 0,
      staleTime: 0,
      retry: false,
      refetchOnWindowFocus: false,
    });
    expect(vi.mocked(useInfiniteQuery).mock.calls[0][0]).not.toHaveProperty("refetchInterval");
  });

  it("does not fetch without an authenticated Foundry user", () => {
    mocks.user = null;
    renderToStaticMarkup(<Probe />);
    expect(vi.mocked(useInfiniteQuery).mock.calls[0][0]).toMatchObject({ enabled: false });
    expect(mocks.fetchPage).not.toHaveBeenCalled();
  });

  it("deduplicates overlapping pages without changing chronological order", () => {
    const second = { ...entry, logId: "older-log" };
    expect(uniqueAuditEntries([{ entries: [entry] }, { entries: [entry, second] }])).toEqual([
      entry,
      second,
    ]);
  });
});

describe("audit formatting", () => {
  it("humanizes exact recorded values without inventing outcomes", () => {
    expect(auditLabel("COUNSELING_RESULT_SAVED")).toBe("Counseling Result Saved");
    expect(auditLabel(null)).toBe("Not recorded");
    expect(auditLabel("  ")).toBe("Not recorded");
  });
  it("handles invalid and missing dates explicitly", () => {
    expect(auditDate(null)).toBe("Timestamp unavailable");
    expect(auditDate("invalid")).toBe("Timestamp unavailable");
    expect(auditDate(entry.eventTimestamp)).toContain("2026");
  });
});
