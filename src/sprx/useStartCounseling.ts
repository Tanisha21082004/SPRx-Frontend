import { useRef, useState } from "react";
import { useOsdkAction, useOsdkClient } from "@osdk/react";
import { sprxStartPatientCounseling } from "@ac-healthcare-login-page/sdk";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { useAuditLog } from "./auditLog";
import type { OpportunityRow } from "./clinicianModel";
import type { GeneratedOpeningQuestion } from "./openingQuestion";
import { type SessionStartRequest, createSessionAndOpeningQuestion } from "./sessionStart";
import { SESSIONS_KEY } from "./useClinicianData";
import { useRefreshExecutiveKpis } from "./useRefreshExecutiveKpis";

export interface ActiveCounselingSession {
  counselingId: string;
  opportunityId: string;
}

export function useStartCounseling(row: Pick<OpportunityRow, "opportunityId" | "appointmentId">) {
  const client = useOsdkClient();
  const { applyAction } = useOsdkAction(sprxStartPatientCounseling);
  const queryClient = useQueryClient();
  const refreshExecutiveKpis = useRefreshExecutiveKpis();
  const { foundryUser } = useAuth();
  const audit = useAuditLog();
  const request = useRef<SessionStartRequest | null>(null);
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [question, setQuestion] = useState<GeneratedOpeningQuestion | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  // The active session stays available after Start so Submit can append to it.
  const [session, setSession] = useState<ActiveCounselingSession | null>(null);

  const start = async () => {
    // Synchronous guard also handles two clicks before React has rerendered the disabled button.
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    setQuestion(null);
    setSession(null);
    try {
      const clinicianName =
        [foundryUser?.givenName, foundryUser?.familyName].filter(Boolean).join(" ").trim() ||
        foundryUser?.username ||
        "";
      if (!foundryUser?.id || !clinicianName || !row.appointmentId) {
        throw new Error(
          "A selected appointment and your signed-in clinician identity are required.",
        );
      }
      if (!request.current) {
        request.current = {
          counselingId: crypto.randomUUID(),
          opportunityId: row.opportunityId,
          appointmentId: row.appointmentId,
          clinicianId: foundryUser.id,
          clinicianName,
          actionApplied: false,
        };
      }
      const result = await createSessionAndOpeningQuestion(
        client,
        request.current,
        applyAction,
        () => {
          // The record exists even if the later opening-question call fails.
          void queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
          audit({ opportunityId: row.opportunityId, auditAction: "COUNSELING_STARTED" });
          // Session created: recompute executive KPIs in the background (non-blocking).
          refreshExecutiveKpis();
        },
      );
      setQuestion(result);
      setSession({
        counselingId: result.counselingId,
        opportunityId: request.current.opportunityId,
      });
      request.current = null;
      setCanRetry(false);
    } catch (failure) {
      setError(failure);
      setCanRetry(request.current != null);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return { start, isPending, error, question, canRetry, session };
}
