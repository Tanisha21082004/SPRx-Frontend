import { describe, expect, it, vi } from "vitest";
import {
  type DecisionDeps,
  createDecisionRequest,
  patientInitials,
  submitDecision,
} from "./counselingDecision";

const UUID = "11111111-2222-4333-8444-555555555555";
const session = { counselingId: "session-synthetic", opportunityId: "opp-synthetic" };

function deps(overrides: Partial<DecisionDeps> = {}): DecisionDeps {
  return {
    applyOptIn: vi.fn().mockResolvedValue(undefined),
    applyOptOut: vi.fn().mockResolvedValue(undefined),
    onApplied: vi.fn(),
    resolveWorkItemId: vi.fn().mockResolvedValue("WI-2026-001"),
    ...overrides,
  };
}

describe("createDecisionRequest", () => {
  it("generates a workItemId once for Opt-in only", () => {
    const newId = vi.fn(() => UUID);
    expect(createDecisionRequest("OPT_IN", session, newId).workItemId).toBe(UUID);
    expect(createDecisionRequest("OPT_OUT", session, newId).workItemId).toBeNull();
    expect(newId).toHaveBeenCalledTimes(1);
  });
  it("defaults to a UUID v4", () => {
    expect(createDecisionRequest("OPT_IN", session).workItemId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("submitDecision", () => {
  it("applies Opt-in with a stable request token but returns the actual server-assigned Work Item ID", async () => {
    const d = deps();
    const request = createDecisionRequest("OPT_IN", session, () => UUID);
    const result = await submitDecision(request, d);
    expect(d.applyOptIn).toHaveBeenCalledTimes(1);
    expect(d.applyOptIn).toHaveBeenCalledWith({
      session: "session-synthetic",
      opportunity: "opp-synthetic",
      workItemId: UUID,
    });
    expect(d.onApplied).toHaveBeenCalledWith("OPT_IN");
    expect(request.stage).toBe("applied");
    expect(result).toEqual({ kind: "OPT_IN", workItemId: "WI-2026-001" });
    expect(d.resolveWorkItemId).toHaveBeenCalledWith(request);
  });
  it("retries a failed apply with the same workItemId", async () => {
    const applyOptIn = vi
      .fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(undefined);
    const d = deps({ applyOptIn });
    const request = createDecisionRequest("OPT_IN", session, () => UUID);
    await expect(submitDecision(request, d)).rejects.toThrow("network");
    expect(request.stage).toBe("apply");
    expect(d.onApplied).not.toHaveBeenCalled();
    await submitDecision(request, d);
    expect(applyOptIn).toHaveBeenCalledTimes(2);
    expect(applyOptIn.mock.calls.map(([args]) => args.workItemId)).toEqual([UUID, UUID]);
    expect(d.onApplied).toHaveBeenCalledTimes(1);
  });
  it("never re-applies once the action succeeded", async () => {
    const d = deps();
    const request = createDecisionRequest("OPT_IN", session, () => UUID);
    await submitDecision(request, d);
    const again = await submitDecision(request, d);
    expect(d.applyOptIn).toHaveBeenCalledTimes(1);
    expect(d.onApplied).toHaveBeenCalledTimes(1);
    expect(again).toEqual({ kind: "OPT_IN", workItemId: "WI-2026-001" });
  });
  it("retries only readback when the successful opt-in is not indexed yet", async () => {
    const resolveWorkItemId = vi
      .fn()
      .mockRejectedValueOnce(new Error("not indexed"))
      .mockResolvedValueOnce("WI-2026-142");
    const d = deps({ resolveWorkItemId });
    const request = createDecisionRequest("OPT_IN", session, () => UUID);
    await expect(submitDecision(request, d)).rejects.toThrow("not indexed");
    expect(request.stage).toBe("applied");
    expect(await submitDecision(request, d)).toEqual({ kind: "OPT_IN", workItemId: "WI-2026-142" });
    expect(d.applyOptIn).toHaveBeenCalledTimes(1);
    expect(d.onApplied).toHaveBeenCalledTimes(1);
    expect(resolveWorkItemId).toHaveBeenCalledTimes(2);
  });
  it("refuses an Opt-in without a Work Item id", async () => {
    const d = deps();
    const request = { ...createDecisionRequest("OPT_IN", session, () => UUID), workItemId: null };
    await expect(submitDecision(request, d)).rejects.toThrow("Missing Work Item request id.");
    expect(d.applyOptIn).not.toHaveBeenCalled();
  });
  it("applies Opt-out", async () => {
    const d = deps();
    const result = await submitDecision(createDecisionRequest("OPT_OUT", session), d);
    expect(d.applyOptOut).toHaveBeenCalledWith({
      session: "session-synthetic",
      opportunity: "opp-synthetic",
    });
    expect(d.applyOptIn).not.toHaveBeenCalled();
    expect(d.onApplied).toHaveBeenCalledWith("OPT_OUT");
    expect(result).toEqual({ kind: "OPT_OUT" });
  });
});

describe("patientInitials", () => {
  it("shows initials only", () => {
    expect(patientInitials({ firstName: "Morgan", lastName: "Reyes" })).toBe("M.R.");
    expect(patientInitials({ firstName: null, lastName: null })).toBe("—");
  });
});
