import { useRef, useState } from "react";
import { useOsdkAction, useOsdkClient } from "@osdk/react";
import {
  sprxSaveCounselingAgentResult,
  sprxSubmitCounselingResponse,
} from "@ac-healthcare-login-page/sdk";
import { useQueryClient } from "@tanstack/react-query";
import { useAuditLog } from "./auditLog";
import {
  type ProgramRecommendations,
  type SubmitRequest,
  createSubmitRequest,
  submitCounselingTurn,
} from "./counselingSubmit";
import type { GeneratedOpeningQuestion } from "./openingQuestion";
import { SESSIONS_KEY } from "./useClinicianData";
import { useRefreshExecutiveKpis } from "./useRefreshExecutiveKpis";
import type { ActiveCounselingSession } from "./useStartCounseling";

interface ConversationState {
  counselingId: string;
  question: GeneratedOpeningQuestion | null;
  recommendations: ProgramRecommendations | null;
}

/**
 * In-memory counseling conversation for the session created by Start.
 * `openingQuestion` is the question shown before any response is submitted.
 */
export function useCounselingSubmit(
  session: ActiveCounselingSession | null,
  openingQuestion: GeneratedOpeningQuestion | null,
) {
  const client = useOsdkClient();
  const { applyAction: applySubmit } = useOsdkAction(sprxSubmitCounselingResponse);
  const { applyAction: applySave } = useOsdkAction(sprxSaveCounselingAgentResult);
  const audit = useAuditLog();
  const queryClient = useQueryClient();
  const refreshExecutiveKpis = useRefreshExecutiveKpis();
  const request = useRef<SubmitRequest | null>(null);
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  // Failures are keyed to their session so a new Start never shows a stale error or Retry.
  const [failure, setFailure] = useState<{ counselingId: string | null; error: unknown } | null>(
    null,
  );
  const [conversation, setConversation] = useState<ConversationState | null>(null);

  const current =
    session != null && conversation?.counselingId === session.counselingId ? conversation : null;
  const question = current ? current.question : openingQuestion;
  const recommendations = current?.recommendations ?? null;
  const complete = recommendations != null;
  const failed = failure != null && failure.counselingId === (session?.counselingId ?? null);

  /** Resolves true when the conversation advanced (the caller then clears its draft). */
  const run = async (response: string | null): Promise<boolean> => {
    // Synchronous guard: a second click before rerender is ignored.
    if (inFlight.current) {
      return false;
    }
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    try {
      if (session == null || question == null || complete) {
        throw new Error("There is no active counseling question to answer.");
      }
      if (request.current?.counselingId !== session.counselingId) {
        request.current = null;
      }
      if (request.current == null) {
        if (response == null) {
          throw new Error("There is no failed submission to retry.");
        }
        // A new turnId per new submission; a Retry reuses the stored request and turnId.
        request.current = createSubmitRequest(
          session.counselingId,
          session.opportunityId,
          question,
          response,
        );
      }
      const step = await submitCounselingTurn(client, request.current, {
        applySubmit: async (args) => {
          const applied = await applySubmit(args);
          audit({
            opportunityId: session.opportunityId,
            auditAction: "COUNSELING_RESPONSE_SUBMITTED",
          });
          return applied;
        },
        applySave: async (args) => {
          const applied = await applySave(args);
          audit({ opportunityId: session.opportunityId, auditAction: "COUNSELING_RESULT_SAVED" });
          return applied;
        },
        onWrite: () => {
          void queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
        },
      });
      setConversation({
        counselingId: session.counselingId,
        question: step.kind === "question" ? step.question : null,
        recommendations: step.kind === "complete" ? step.recommendations : null,
      });
      request.current = null;
      if (step.kind === "complete") {
        // Session completed: recompute executive KPIs in the background (non-blocking).
        refreshExecutiveKpis();
      }
      return true;
    } catch (caught) {
      setFailure({ counselingId: session?.counselingId ?? null, error: caught });
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return {
    submit: (response: string) => run(response),
    retry: () => run(null),
    question,
    recommendations,
    complete,
    isPending,
    error: failed ? failure.error : null,
    // Retry only when a stored request (same turnId) exists for this session.
    canRetry: failed && request.current?.counselingId === session?.counselingId,
  };
}
