import { useCallback, useContext } from "react";
import { useOsdkAction } from "@osdk/react";
import { sprxCreateAuditLogEntry } from "@ac-healthcare-login-page/sdk";
import { AuthContext, type AuthorizedAppUser } from "@/auth/AuthContext";

/** Clinician Dashboard events recorded in the SPRx Audit Log (matches the action's allowed values). */
export type AuditAction =
  | "PROFILE_SUMMARY_GENERATED"
  | "LIKELIHOOD_SCORE_GENERATED"
  | "COUNSELING_STARTED"
  | "COUNSELING_RESPONSE_SUBMITTED"
  | "COUNSELING_RESULT_SAVED"
  | "OPTED_IN"
  | "OPTED_OUT"
  | "WORK_ITEM_CREATED";

export interface AuditEvent {
  opportunityId: string;
  auditAction: AuditAction;
  priorStatus?: string | null;
  newStatus?: string | null;
}

export interface AuditActor {
  actorType: "CLINICIAN" | "ADMIN";
  actorName: string;
}

/** Name recorded in the audit log per account, where it differs from the app display name. */
export const AUDIT_ACTOR_NAMES: Readonly<Record<string, string>> = {
  "dcpatel3007@outlook.com": "James Wright",
};

/** Clinician accounts are logged as CLINICIAN; everyone else who uses the dashboard as ADMIN. */
export function auditActorFor(user: AuthorizedAppUser | null): AuditActor | null {
  if (user == null) {
    return null;
  }
  const email = user.email.trim().toLowerCase();
  return {
    actorType: user.role === "SPRx_Clinician" ? "CLINICIAN" : "ADMIN",
    actorName: AUDIT_ACTOR_NAMES[email] ?? user.displayName,
  };
}

/**
 * Returns a fire-and-forget recorder. Call it only after the clinician's action has succeeded.
 * Logging never throws and never blocks or undoes the action it describes.
 */
export function useAuditLog(): (event: AuditEvent) => void {
  const { applyAction } = useOsdkAction(sprxCreateAuditLogEntry);
  // No signed-in user (e.g. outside the auth provider) simply means nothing is logged.
  const appUser = useContext(AuthContext)?.appUser ?? null;
  return useCallback(
    (event: AuditEvent) => {
      const actor = auditActorFor(appUser);
      if (actor == null || !event.opportunityId) {
        return;
      }
      try {
        void applyAction({
          opportunityId: event.opportunityId,
          auditAction: event.auditAction,
          actorType: actor.actorType,
          actorName: actor.actorName,
          priorStatus: event.priorStatus ?? null,
          newStatus: event.newStatus ?? null,
        }).catch(() => undefined);
      } catch {
        // An audit failure must not affect the clinician's workflow.
      }
    },
    [applyAction, appUser],
  );
}
