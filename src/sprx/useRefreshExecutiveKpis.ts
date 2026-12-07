import { useCallback } from "react";
import { useOsdkClient } from "@osdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { EXECUTIVE_KPI_KEY } from "./executiveModel";
import {
  type SavedDecision,
  recalculateExecutiveKpis,
  waitForSavedDecision,
} from "./executiveKpiRefresh";

export type RefreshRunner = () => Promise<unknown>;
export type RefreshResult = { ok: true } | { ok: false };

interface PendingRefresh {
  runner: RefreshRunner;
  promise: Promise<RefreshResult>;
  resolve: (value: RefreshResult | PromiseLike<RefreshResult>) => void;
}

/** One active refresh plus one queued refresh; failures are returned, never thrown. */
export function createRefreshCoalescer() {
  let inFlight = false;
  let pending: PendingRefresh | null = null;

  const start = async (runner: RefreshRunner): Promise<RefreshResult> => {
    inFlight = true;
    let result: RefreshResult;
    try {
      await runner();
      result = { ok: true };
    } catch {
      result = { ok: false };
    }
    inFlight = false;
    const next = pending;
    pending = null;
    if (next != null) {
      next.resolve(start(next.runner));
    }
    return result;
  };

  return {
    request(runner: RefreshRunner): Promise<RefreshResult> {
      if (!inFlight) {
        return start(runner);
      }
      if (pending != null) {
        pending.runner = runner;
        return pending.promise;
      }
      let resolve!: PendingRefresh["resolve"];
      const promise = new Promise<RefreshResult>((r) => { resolve = r; });
      pending = { runner, promise, resolve };
      return promise;
    },
    get busy() { return inFlight; },
    get queued() { return pending != null; },
  };
}

/** StrictMode-safe once-per-mount trigger. */
export function triggerOnce(guard: { current: boolean }, trigger: () => void): boolean {
  if (guard.current) { return false; }
  guard.current = true;
  try { trigger(); } catch { /* A refresh never interrupts a saved conversion. */ }
  return true;
}

/** Isolate coalescing by OSDK client (including authentication and branch context). */
const refreshers = new WeakMap<object, ReturnType<typeof createRefreshCoalescer>>();

export function useRefreshExecutiveKpis() {
  const client = useOsdkClient();
  const queryClient = useQueryClient();
  return useCallback(async (decision?: SavedDecision): Promise<RefreshResult> => {
    try {
      // Every decision waits independently, before coalescing, so rapid conversions are not dropped.
      if (decision) {
        await waitForSavedDecision(client, decision);
      }
      let refresher = refreshers.get(client);
      if (!refresher) {
        refresher = createRefreshCoalescer();
        refreshers.set(client, refresher);
      }
      return await refresher.request(async () => {
        const latest = await recalculateExecutiveKpis(client);
        queryClient.setQueryData(EXECUTIVE_KPI_KEY, latest);
        await queryClient.invalidateQueries({ queryKey: EXECUTIVE_KPI_KEY });
      });
    } catch {
      return { ok: false };
    }
  }, [client, queryClient]);
}
