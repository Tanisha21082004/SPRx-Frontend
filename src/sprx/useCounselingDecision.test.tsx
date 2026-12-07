import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DecisionRequest, type DecisionResult, submitDecision } from "./counselingDecision";
import { WORK_ITEMS_REFRESH_DELAY_MS, useCounselingDecision } from "./useCounselingDecision";

const mocks = vi.hoisted(() => ({
  invalidateQueries: vi.fn(),
  patchOpportunity: vi.fn(),
  refreshKpis: vi.fn(),
}));
vi.mock("@osdk/react", () => ({
  useOsdkClient: () => ({}),
  useOsdkAction: () => ({ applyAction: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));
vi.mock("./useClinicianData", () => ({
  SESSIONS_KEY: ["test-sessions"],
  WORK_ITEMS_KEY: ["test-work-items"],
  usePatchOpportunity: () => mocks.patchOpportunity,
}));
vi.mock("./useRefreshExecutiveKpis", () => ({ useRefreshExecutiveKpis: () => mocks.refreshKpis }));
vi.mock("./counselingDecision", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./counselingDecision")>()),
  submitDecision: vi.fn(),
}));

const optedOut: DecisionResult = { kind: "OPT_OUT" };
const optedIn: DecisionResult = { kind: "OPT_IN", workItemId: "wi-synthetic" };

function controls() {
  let value: ReturnType<typeof useCounselingDecision> | undefined;
  function Harness() {
    value = useCounselingDecision({ counselingId: "session-A", opportunityId: "opp-A" });
    return null;
  }
  renderToStaticMarkup(<Harness />);
  if (!value) {
    throw new Error("Hook was not rendered");
  }
  return value;
}

const requests = () =>
  vi.mocked(submitDecision).mock.calls.map(([request]) => request as DecisionRequest);

const applying = (result: DecisionResult) =>
  vi.mocked(submitDecision).mockImplementationOnce(async (request, deps) => {
    deps.onApplied(request.decision);
    return result;
  });

const workItemInvalidations = () =>
  mocks.invalidateQueries.mock.calls.filter(
    ([filters]) => (filters as { queryKey: string[] }).queryKey[0] === "test-work-items",
  ).length;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.refreshKpis.mockResolvedValue({ ok: true });
  vi.mocked(submitDecision).mockResolvedValue(optedOut);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("decision click guard", () => {
  it("applies once when Opt-in is double-clicked", async () => {
    let finish: ((r: DecisionResult) => void) | undefined;
    vi.mocked(submitDecision).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const hook = controls();
    const first = hook.choose("OPT_IN");
    await hook.choose("OPT_IN");
    await hook.choose("OPT_OUT");
    expect(submitDecision).toHaveBeenCalledTimes(1);
    finish?.(optedOut);
    await first;
  });
  it("ignores further clicks after a decision succeeded", async () => {
    const hook = controls();
    await hook.choose("OPT_OUT");
    await hook.choose("OPT_IN");
    await hook.retry();
    expect(submitDecision).toHaveBeenCalledTimes(1);
  });
});

describe("Retry", () => {
  it("reuses the same request and workItemId after a failure", async () => {
    vi.mocked(submitDecision).mockRejectedValueOnce(new Error("synthetic failure"));
    const hook = controls();
    await hook.choose("OPT_IN");
    await hook.retry();
    const [first, second] = requests();
    expect(submitDecision).toHaveBeenCalledTimes(2);
    expect(second).toBe(first);
    expect(first.decision).toBe("OPT_IN");
    expect(first.workItemId).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("keeps the original decision even if the other button is clicked after a failure", async () => {
    vi.mocked(submitDecision).mockRejectedValueOnce(new Error("synthetic failure"));
    const hook = controls();
    await hook.choose("OPT_IN");
    await hook.choose("OPT_OUT");
    expect(requests().map((r) => r.decision)).toEqual(["OPT_IN", "OPT_IN"]);
  });
  it("does nothing when there is no attempted decision", async () => {
    await controls().retry();
    expect(submitDecision).not.toHaveBeenCalled();
  });
});

describe("executive KPI refresh after a decision", () => {
  it("does not recalculate executive KPIs for provisional Opt-in", async () => {
    applying(optedIn);
    await controls().choose("OPT_IN");
    expect(mocks.refreshKpis).not.toHaveBeenCalled();
  });
  it("refreshes once after Opt-out succeeds", async () => {
    applying(optedOut);
    await controls().choose("OPT_OUT");
    expect(mocks.refreshKpis).toHaveBeenCalledTimes(1);
  });
  it("does not refresh when the decision action fails", async () => {
    vi.mocked(submitDecision).mockRejectedValueOnce(new Error("synthetic failure"));
    await controls().choose("OPT_OUT");
    expect(mocks.refreshKpis).not.toHaveBeenCalled();
  });
});

describe("Work Items refresh after a decision", () => {
  it("invalidates the Work Items query right after Opt-in succeeds, and once more later", async () => {
    vi.useFakeTimers();
    applying(optedIn);
    await controls().choose("OPT_IN");
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["test-work-items"] });
    expect(workItemInvalidations()).toBe(1);
    vi.advanceTimersByTime(WORK_ITEMS_REFRESH_DELAY_MS);
    expect(workItemInvalidations()).toBe(2);
    expect(mocks.patchOpportunity).toHaveBeenCalledWith("opp-A", { conversionStatus: "LIKELY CONVERTED" });
  });
  it("does not invalidate Work Items after Opt-out", async () => {
    vi.useFakeTimers();
    applying(optedOut);
    await controls().choose("OPT_OUT");
    vi.advanceTimersByTime(WORK_ITEMS_REFRESH_DELAY_MS);
    expect(workItemInvalidations()).toBe(0);
  });
  it("does not invalidate Work Items when Opt-in fails", async () => {
    vi.mocked(submitDecision).mockRejectedValueOnce(new Error("synthetic failure"));
    await controls().choose("OPT_IN");
    expect(workItemInvalidations()).toBe(0);
  });
});
