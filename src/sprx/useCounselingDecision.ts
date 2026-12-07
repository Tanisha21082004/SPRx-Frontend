import { useRef, useState } from "react";
import { useOsdkAction, useOsdkClient } from "@osdk/react";
import { sprxOptInCounseling, sprxOptOutCounseling } from "@ac-healthcare-login-page/sdk";
import { useQueryClient } from "@tanstack/react-query";
import { useAuditLog } from "./auditLog";
import {
  type CounselingDecision,
  DECISION_STATUS,
  type DecisionRequest,
  type DecisionResult,
  createDecisionRequest,
  submitDecision,
} from "./counselingDecision";
import { loadOptInWorkItemId } from "./optInWorkItem";
import { SESSIONS_KEY, WORK_ITEMS_KEY, usePatchOpportunity } from "./useClinicianData";
import { useRefreshExecutiveKpis } from "./useRefreshExecutiveKpis";
import type { ActiveCounselingSession } from "./useStartCounseling";

/** Ontology edits can take a moment to be indexed; re-read Work Items once more after this delay. */
export const WORK_ITEMS_REFRESH_DELAY_MS = 5000;

/** Opt-in / Opt-out for a completed counseling session. One decision per popup; Retry reuses it. */
export function useCounselingDecision(session: ActiveCounselingSession | null) {
  const client = useOsdkClient();
  const { applyAction: applyOptIn } = useOsdkAction(sprxOptInCounseling);
  const { applyAction: applyOptOut } = useOsdkAction(sprxOptOutCounseling);
  const queryClient = useQueryClient();
  const refreshExecutiveKpis = useRefreshExecutiveKpis();
  const patchOpportunity = usePatchOpportunity();
  const audit = useAuditLog();
  const request = useRef<DecisionRequest | null>(null);
  const inFlight = useRef(false);
  const done = useRef(false);
  const [pending, setPending] = useState<CounselingDecision | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<DecisionResult | null>(null);
  const [kpiSync, setKpiSync] = useState<"idle" | "pending" | "success" | "error">("idle");

  const run = async (decision: CounselingDecision | null): Promise<void> => {
    // Synchronous guard: a second click before React rerenders is ignored.
    if (inFlight.current || done.current) {
      return;
    }
    if (request.current == null) {
      if (decision == null || session == null) {
        return;
      }
      // One workItemId per decision; Retry reuses the stored request.
      request.current = createDecisionRequest(decision, session);
    }
    const current = request.current;
    inFlight.current = true;
    setPending(current.decision);
    setError(null);
    try {
      const outcome = await submitDecision(current, {
        applyOptIn: (args) => applyOptIn(args),
        applyOptOut: (args) => applyOptOut(args),
        resolveWorkItemId: (savedRequest) => loadOptInWorkItemId(client, savedRequest),
        onApplied: (applied) => {
          audit({
            opportunityId: current.opportunityId,
            auditAction: applied === "OPT_IN" ? "OPTED_IN" : "OPTED_OUT",
            priorStatus: "OPEN",
            newStatus: DECISION_STATUS[applied],
          });
          patchOpportunity(current.opportunityId, { conversionStatus: DECISION_STATUS[applied] });
          void queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
          if (applied === "OPT_IN") {
            // Opt-in also creates the Work Item, so record that as its own audit entry.
            audit({ opportunityId: current.opportunityId, auditAction: "WORK_ITEM_CREATED" });
            // The new Work Item is listed in the dashboard's Work Items table.
            void queryClient.invalidateQueries({ queryKey: WORK_ITEMS_KEY });
            setTimeout(
              () => void queryClient.invalidateQueries({ queryKey: WORK_ITEMS_KEY }),
              WORK_ITEMS_REFRESH_DELAY_MS,
            );
          }
          if (applied === "OPT_IN") { return; }
          // Opt-in is provisional: only Opt-out triggers the executive outcome refresh.
          // Wait for the saved source records to be indexed before calculating the KPI snapshot.
          // Failure here must never invite a second conversion or create another Work Item.
          setKpiSync("pending");
          void refreshExecutiveKpis({
            opportunityId: current.opportunityId,
            counselingId: current.counselingId,
            status: DECISION_STATUS[applied],
          }).then((refreshed) => setKpiSync(refreshed.ok ? "success" : "error"));
        },
      });
      done.current = true;
      setResult(outcome);
    } catch (caught) {
      setError(caught);
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  };

  return {
    choose: (decision: CounselingDecision) => run(decision),
    retry: () => run(null),
    pending,
    error,
    result,
    kpiSync,
    /** A decision was attempted; the other choice stays locked so a Retry cannot conflict with it. */
    attempted: request.current?.decision ?? null,
  };
}
