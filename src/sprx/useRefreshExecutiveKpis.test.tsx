import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EXECUTIVE_KPI_KEY } from "./executiveModel";
import { createRefreshCoalescer, triggerOnce, useRefreshExecutiveKpis } from "./useRefreshExecutiveKpis";

const mocks = vi.hoisted(() => ({
  client: vi.fn(),
  invalidateQueries: vi.fn(),
  setQueryData: vi.fn(),
  recalculate: vi.fn(),
  waitForDecision: vi.fn(),
}));
vi.mock("@osdk/react", () => ({ useOsdkClient: () => mocks.client }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries, setQueryData: mocks.setQueryData }),
}));
vi.mock("./executiveKpiRefresh", () => ({
  recalculateExecutiveKpis: mocks.recalculate,
  waitForSavedDecision: mocks.waitForDecision,
}));

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function trigger() {
  let value: ReturnType<typeof useRefreshExecutiveKpis> | undefined;
  function Harness() { value = useRefreshExecutiveKpis(); return null; }
  renderToStaticMarkup(<Harness />);
  if (!value) { throw new Error("Hook was not rendered"); }
  return value;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recalculate.mockResolvedValue({ calculationVersion: 2 });
  mocks.waitForDecision.mockResolvedValue(undefined);
  mocks.invalidateQueries.mockResolvedValue(undefined);
});

describe("refresh coalescing", () => {
  it("runs once immediately and returns success", async () => {
    const runner = vi.fn().mockResolvedValue(undefined);
    await expect(createRefreshCoalescer().request(runner)).resolves.toEqual({ ok: true });
    expect(runner).toHaveBeenCalledTimes(1);
  });
  it("keeps one in-flight and one queued run; queued callers wait for the queued run", async () => {
    const coalescer = createRefreshCoalescer();
    const first = deferred();
    const second = deferred();
    const runner = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const a = coalescer.request(runner);
    const b = coalescer.request(runner);
    const c = coalescer.request(runner);
    expect(runner).toHaveBeenCalledTimes(1);
    expect(coalescer.queued).toBe(true);
    first.resolve();
    await a;
    expect(runner).toHaveBeenCalledTimes(2);
    expect(coalescer.busy).toBe(true);
    second.resolve();
    await expect(b).resolves.toEqual({ ok: true });
    await c;
    expect(coalescer.busy).toBe(false);
  });
  it("reports failure without rejecting and continues the queued run", async () => {
    const coalescer = createRefreshCoalescer();
    const first = deferred();
    const runner = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const a = coalescer.request(runner);
    const b = coalescer.request(runner);
    first.reject(new Error("synthetic failure"));
    await expect(a).resolves.toEqual({ ok: false });
    await expect(b).resolves.toEqual({ ok: true });
    expect(runner).toHaveBeenCalledTimes(2);
  });
});

describe("KPI refresh hook", () => {
  it("publishes the confirmed new snapshot before invalidating the query", async () => {
    await expect(trigger()()).resolves.toEqual({ ok: true });
    expect(mocks.recalculate).toHaveBeenCalledWith(mocks.client);
    expect(mocks.setQueryData).toHaveBeenCalledWith(EXECUTIVE_KPI_KEY, { calculationVersion: 2 });
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: EXECUTIVE_KPI_KEY });
  });
  it("waits for source indexing before recalculation after conversion", async () => {
    const indexed = deferred();
    mocks.waitForDecision.mockReturnValueOnce(indexed.promise);
    const decision = { opportunityId: "synthetic-opp", counselingId: "synthetic-session", status: "CONVERTED" };
    const completed = trigger()(decision);
    expect(mocks.waitForDecision).toHaveBeenCalledWith(mocks.client, decision);
    expect(mocks.recalculate).not.toHaveBeenCalled();
    indexed.resolve();
    await completed;
    expect(mocks.recalculate).toHaveBeenCalledTimes(1);
  });
  it("does not calculate stale KPIs if the decision never becomes readable", async () => {
    mocks.waitForDecision.mockRejectedValueOnce(new Error("index timeout"));
    await expect(trigger()({ opportunityId: "opp", counselingId: "session", status: "DECLINED" })).resolves.toEqual({ ok: false });
    expect(mocks.recalculate).not.toHaveBeenCalled();
    expect(mocks.setQueryData).not.toHaveBeenCalled();
  });
  it("returns failure to the UI instead of claiming successful refresh", async () => {
    mocks.recalculate.mockRejectedValueOnce(new Error("Refresh denied"));
    await expect(trigger()()).resolves.toEqual({ ok: false });
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();
    expect(mocks.setQueryData).not.toHaveBeenCalled();
  });
  it("refreshes once per mount guard", async () => {
    const guard = { current: false };
    const run = vi.fn();
    expect(triggerOnce(guard, run)).toBe(true);
    expect(triggerOnce(guard, run)).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
