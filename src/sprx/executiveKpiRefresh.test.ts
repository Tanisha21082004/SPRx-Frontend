import type { Client } from "@osdk/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchExecutiveKpi } from "./useExecutiveData";
import { recalculateExecutiveKpis, waitForIndexedValue, waitForSavedDecision, KPI_SYNC_MESSAGE } from "./executiveKpiRefresh";

vi.mock("./useExecutiveData", () => ({ fetchExecutiveKpi: vi.fn() }));
const fetchKpi = vi.mocked(fetchExecutiveKpi);
const snapshot = (version: number, status = "SUCCESS") => ({ calculationVersion: version, calculatedAt: `time-${version}`, refreshStatus: status }) as NonNullable<Awaited<ReturnType<typeof fetchExecutiveKpi>>>;
const wait = vi.fn().mockResolvedValue(undefined);

beforeEach(() => { vi.clearAllMocks(); });

describe("indexed snapshot confirmation", () => {
  it("retries reads until a condition is true", async () => {
    const check = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
    await waitForIndexedValue(check, wait);
    expect(check).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
  });
  it("bounds the wait and reports stale figures rather than success", async () => {
    const check = vi.fn().mockResolvedValue(false);
    await expect(waitForIndexedValue(check, wait, 3)).rejects.toThrow(KPI_SYNC_MESSAGE);
    expect(check).toHaveBeenCalledTimes(3);
  });
  it("calculates once and waits for a successful newer snapshot", async () => {
    const applyAction = vi.fn().mockResolvedValue(undefined);
    const client = vi.fn(() => ({ applyAction })) as unknown as Client;
    fetchKpi.mockResolvedValueOnce(snapshot(1)).mockResolvedValueOnce(snapshot(1)).mockResolvedValueOnce(snapshot(2, "ERROR")).mockResolvedValueOnce(snapshot(2));
    await expect(recalculateExecutiveKpis(client, wait)).resolves.toEqual(snapshot(2));
    expect(applyAction).toHaveBeenCalledTimes(1);
    expect(applyAction).toHaveBeenCalledWith({});
    expect(wait).toHaveBeenCalledTimes(2);
  });
  it("never repeats the action when the snapshot fails to advance", async () => {
    const applyAction = vi.fn().mockResolvedValue(undefined);
    const client = vi.fn(() => ({ applyAction })) as unknown as Client;
    fetchKpi.mockResolvedValue(snapshot(1));
    await expect(recalculateExecutiveKpis(client, wait)).rejects.toThrow(KPI_SYNC_MESSAGE);
    expect(applyAction).toHaveBeenCalledTimes(1);
  });
  it("does not retry a denied action", async () => {
    const applyAction = vi.fn().mockRejectedValue(new Error("Denied"));
    const client = vi.fn(() => ({ applyAction })) as unknown as Client;
    fetchKpi.mockResolvedValue(snapshot(1));
    await expect(recalculateExecutiveKpis(client, wait)).rejects.toThrow("Denied");
    expect(fetchKpi).toHaveBeenCalledTimes(1);
    expect(applyAction).toHaveBeenCalledTimes(1);
  });
});

describe("conversion source indexing barrier", () => {
  it("confirms provisional Opt-in without reading or waiting for an Appointment change", async () => {
    const opportunity = vi.fn().mockResolvedValue({ conversionStatus: "LIKELY CONVERTED", appointmentId: "unchanged-appointment" });
    const session = vi.fn().mockResolvedValue({ outcome: "LIKELY CONVERTED" });
    const client = vi.fn((type: { apiName: string }) => {
      if (type.apiName === "SprxOpportunity") {
        return { fetchOne: opportunity };
      }
      if (type.apiName === "SprxCounselingSession") {
        return { fetchOne: session };
      }
      throw new Error("Appointment must not be read for provisional Opt-in");
    }) as unknown as Client;
    await expect(waitForSavedDecision(client, { opportunityId: "synthetic-opp", counselingId: "synthetic-session", status: "LIKELY CONVERTED" }, async () => undefined)).resolves.toBeUndefined();
    expect(client).toHaveBeenCalledTimes(2);
  });

  it.each(["CONVERTED", "DECLINED"])("waits for opportunity, session and appointment %s before returning", async (status) => {
    const opportunity = vi.fn().mockResolvedValue({ conversionStatus: status, appointmentId: "synthetic-appointment" });
    const session = vi.fn().mockResolvedValue({ outcome: status });
    const fetchPage = vi.fn().mockResolvedValueOnce({ data: [{ conversionStatus: "OPEN" }] }).mockResolvedValue({ data: [{ conversionStatus: status }] });
    const client = vi.fn((type: { apiName: string }) => {
      if (type.apiName === "SprxOpportunity") { return { fetchOne: opportunity }; }
      if (type.apiName === "SprxCounselingSession") { return { fetchOne: session }; }
      return { where: () => ({ fetchPage }) };
    }) as unknown as Client;
    await waitForSavedDecision(client, { opportunityId: "synthetic-opp", counselingId: "synthetic-session", status }, wait);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(opportunity).toHaveBeenCalledWith("synthetic-opp", { $select: ["conversionStatus", "appointmentId"] });
    expect(session).toHaveBeenCalledWith("synthetic-session", { $select: ["outcome"] });
  });
  it("does not accept a stale opportunity or session", async () => {
    const client = vi.fn((type: { apiName: string }) => ({ fetchOne: async () => type.apiName === "SprxOpportunity" ? { conversionStatus: "OPEN" } : { outcome: "CONVERTED" } })) as unknown as Client;
    await expect(waitForSavedDecision(client, { opportunityId: "opp", counselingId: "session", status: "CONVERTED" }, wait)).rejects.toThrow(KPI_SYNC_MESSAGE);
  });
});
