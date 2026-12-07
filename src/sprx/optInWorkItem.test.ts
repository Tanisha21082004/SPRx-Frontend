import type { Client } from "@osdk/client";
import { SprxWorkItem } from "@ac-healthcare-login-page/sdk";
import { describe, expect, it, vi } from "vitest";
import { loadOptInWorkItemId } from "./optInWorkItem";

const request = {
  counselingId: "COUN-2026-142",
  opportunityId: "opp-synthetic",
  workItemId: "11111111-2222-4333-8444-555555555555",
};
const item = {
  uniqueId: "WI-2026-001",
  counselingId: request.counselingId,
  opportunityId: request.opportunityId,
};
const wait = async () => {};
function setup() {
  const fetchPage = vi.fn().mockResolvedValue({ data: [item] });
  const where = vi.fn(() => ({ fetchPage }));
  const raw = vi.fn((type: unknown) => {
    expect(type).toBe(SprxWorkItem);
    return { where };
  });
  return { client: raw as unknown as Client, where, fetchPage };
}
describe("canonical Opt-in Work Item ID", () => {
  it("returns the linked WI ID, not the UUID request token, selecting identifiers only", async () => {
    const m = setup();
    expect(await loadOptInWorkItemId(m.client, request, wait)).toBe("WI-2026-001");
    expect(m.where).toHaveBeenCalledWith({
      $or: [
        { opportunityId: request.opportunityId, counselingId: request.counselingId },
        { uniqueId: request.workItemId },
      ],
    });
    expect(m.fetchPage).toHaveBeenCalledWith({
      $pageSize: 2,
      $select: ["uniqueId", "opportunityId", "counselingId"],
    });
  });
  it("polls indexing without any additional writes", async () => {
    const m = setup();
    m.fetchPage.mockResolvedValueOnce({ data: [] });
    expect(await loadOptInWorkItemId(m.client, request, wait)).toBe(item.uniqueId);
    expect(m.fetchPage).toHaveBeenCalledTimes(2);
  });
  it("times out with a readback-only retry instruction", async () => {
    const m = setup();
    m.fetchPage.mockResolvedValue({ data: [] });
    await expect(loadOptInWorkItemId(m.client, request, wait)).rejects.toThrow(
      "without applying Opt-in again",
    );
    expect(m.fetchPage).toHaveBeenCalledTimes(9);
  });
  it("supports a legacy UUID item without a counseling link", async () => {
    const m = setup();
    m.fetchPage.mockResolvedValue({
      data: [{ ...item, uniqueId: request.workItemId, counselingId: undefined }],
    });
    expect(await loadOptInWorkItemId(m.client, request, wait)).toBe(request.workItemId);
  });
  it("rejects a different session or opportunity and never substitutes a prior item", async () => {
    for (const changed of [
      { counselingId: "old-session" },
      { opportunityId: "other-opportunity" },
    ]) {
      const m = setup();
      m.fetchPage.mockResolvedValue({ data: [{ ...item, ...changed }] });
      await expect(loadOptInWorkItemId(m.client, request, wait)).rejects.toThrow("does not match");
    }
  });
  it("rejects ambiguous results and continued pages", async () => {
    const m = setup();
    m.fetchPage.mockResolvedValue({ data: [item, { ...item, uniqueId: "WI-2026-002" }] });
    await expect(loadOptInWorkItemId(m.client, request, wait)).rejects.toThrow(
      "Multiple Work Items",
    );
    m.fetchPage.mockResolvedValue({ data: [item], nextPageToken: "synthetic-next" });
    await expect(loadOptInWorkItemId(m.client, request, wait)).rejects.toThrow(
      "Multiple Work Items",
    );
  });
});
