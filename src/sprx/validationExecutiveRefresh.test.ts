import type { Client } from "@osdk/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recalculateExecutiveKpis } from "./executiveKpiRefresh";
import { refreshAfterValidation } from "./validationExecutiveRefresh";

vi.mock("./executiveKpiRefresh", async (original) => ({
  ...(await original<typeof import("./executiveKpiRefresh")>()),
  recalculateExecutiveKpis: vi.fn(),
}));
function setup() {
  const works = [
    { uniqueId: "wi-1", opportunityId: "opp-1", counselingId: "session-1", status: "CLOSED" },
  ];
  const opportunities = [{ opportunityId: "opp-1", conversionStatus: "CONVERTED" }];
  const sessions = [{ counselingId: "session-1", opportunityId: "opp-1", outcome: "CONVERTED" }];
  const fetch = vi.fn(async (apiName: string) => ({
    data:
      apiName === "SprxWorkItem" ? works : apiName === "SprxOpportunity" ? opportunities : sessions,
  }));
  const raw = vi.fn((type: { apiName: string }) => ({
    where: () => ({ fetchPage: () => fetch(type.apiName) }),
  }));
  return { client: raw as unknown as Client, raw, fetch, works, opportunities, sessions };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(recalculateExecutiveKpis).mockResolvedValue(null);
});
describe("executive refresh after approved validation", () => {
  it("confirms all three exact linked records before calculating once", async () => {
    const m = setup();
    await refreshAfterValidation(m.client, ["wi-1"], "convert");
    expect(m.fetch.mock.calls.map(([name]) => name)).toEqual([
      "SprxWorkItem",
      "SprxOpportunity",
      "SprxCounselingSession",
    ]);
    expect(recalculateExecutiveKpis).toHaveBeenCalledExactlyOnceWith(m.client, undefined);
  });
  it("waits for delayed session indexing and never replays conversion", async () => {
    const m = setup();
    m.sessions[0].outcome = "LIKELY CONVERTED";
    const wait = vi.fn(async () => {
      m.sessions[0].outcome = "CONVERTED";
    });
    await refreshAfterValidation(m.client, ["wi-1"], "convert", wait);
    expect(wait).toHaveBeenCalledOnce();
    expect(recalculateExecutiveKpis).toHaveBeenCalledOnce();
  });
  it("does not calculate from a mismatched or unconverted linked session", async () => {
    const m = setup();
    m.sessions[0].opportunityId = "other-opportunity";
    await expect(
      refreshAfterValidation(m.client, ["wi-1"], "convert", async () => {}),
    ).rejects.toThrow("KPI update could not be confirmed");
    expect(recalculateExecutiveKpis).not.toHaveBeenCalled();
  });
  it("external closure does not require or edit a counseling outcome", async () => {
    const m = setup();
    m.opportunities[0].conversionStatus = "LOST_TO_EXTERNAL";
    await refreshAfterValidation(m.client, ["wi-1"], "external");
    expect(m.fetch.mock.calls.map(([name]) => name)).not.toContain("SprxCounselingSession");
  });
  it("propagates refresh failure without any approval action or status writes", async () => {
    const m = setup();
    vi.mocked(recalculateExecutiveKpis).mockRejectedValueOnce(new Error("Denied"));
    await expect(refreshAfterValidation(m.client, ["wi-1"], "convert")).rejects.toThrow("Denied");
    expect(m.works[0].status).toBe("CLOSED");
    expect(recalculateExecutiveKpis).toHaveBeenCalledOnce();
  });
  it("rejects empty, duplicate or oversized saved selections before any read", async () => {
    const m = setup();
    for (const ids of [[], ["wi-1", "wi-1"], Array.from({ length: 101 }, (_, i) => `wi-${i}`)]) {
      await expect(refreshAfterValidation(m.client, ids, "convert")).rejects.toThrow(
        "1–100 distinct",
      );
    }
    expect(m.raw).not.toHaveBeenCalled();
  });
});
