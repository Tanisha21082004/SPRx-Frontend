import type { OpportunityRow } from "./clinicianModel";

export type CounselingDecision = "OPT_IN" | "OPT_OUT";

export interface DecisionRequest {
  decision: CounselingDecision;
  counselingId: string;
  opportunityId: string;
  /** Generated once per Opt-in decision and reused by every Retry (the action is idempotent per id). */
  workItemId: string | null;
  /** "apply" until the action succeeds, then "applied" so a Retry never re-applies it. */
  stage: "apply" | "applied";
}

export type DecisionResult = { kind: "OPT_IN"; workItemId: string } | { kind: "OPT_OUT" };

export interface DecisionDeps {
  applyOptIn: (args: {
    session: string;
    opportunity: string;
    workItemId: string;
  }) => Promise<unknown>;
  applyOptOut: (args: { session: string; opportunity: string }) => Promise<unknown>;
  /** Called once, right after the action has been applied successfully. */
  onApplied: (decision: CounselingDecision) => void;
  /** Loads the canonical server-assigned WI ID after a successful action. */
  resolveWorkItemId: (request: DecisionRequest) => Promise<string>;
}

export const DECISION_STATUS: Record<CounselingDecision, string> = {
  OPT_IN: "LIKELY CONVERTED",
  OPT_OUT: "DECLINED",
};

export function createDecisionRequest(
  decision: CounselingDecision,
  session: { counselingId: string; opportunityId: string },
  newId: () => string = () => crypto.randomUUID(),
): DecisionRequest {
  return {
    decision,
    counselingId: session.counselingId,
    opportunityId: session.opportunityId,
    workItemId: decision === "OPT_IN" ? newId() : null,
    stage: "apply",
  };
}

/** Initials only (e.g. "M.R."), so a confirmation never shows the full patient name. */
export function patientInitials(row: Pick<OpportunityRow, "firstName" | "lastName">): string {
  const letters = [row.firstName, row.lastName]
    .map((part) => part?.trim().charAt(0).toLocaleUpperCase("en-US") ?? "")
    .filter((letter) => letter !== "");
  return letters.length === 0 ? "—" : letters.map((letter) => `${letter}.`).join("");
}

/**
 * Apply the Opt-in / Opt-out action once. Mutates request.stage so a Retry after a successful apply
 * never re-applies it; a Retry after a failed apply reuses the same workItemId (idempotent action).
 * Resolve the actual stored Work Item ID after apply. If indexing/readback fails, Retry resumes
 * readback only; it must never apply Opt-in again after a known successful action.
 */
export async function submitDecision(
  request: DecisionRequest,
  deps: DecisionDeps,
): Promise<DecisionResult> {
  if (request.decision === "OPT_IN" && request.workItemId == null) {
    throw new Error("Missing Work Item request id.");
  }

  if (request.stage === "apply") {
    if (request.decision === "OPT_IN") {
      await deps.applyOptIn({
        session: request.counselingId,
        opportunity: request.opportunityId,
        workItemId: request.workItemId as string,
      });
    } else {
      await deps.applyOptOut({
        session: request.counselingId,
        opportunity: request.opportunityId,
      });
    }
    request.stage = "applied";
    deps.onApplied(request.decision);
  }

  return request.decision === "OPT_IN"
    ? { kind: "OPT_IN", workItemId: await deps.resolveWorkItemId(request) }
    : { kind: "OPT_OUT" };
}
