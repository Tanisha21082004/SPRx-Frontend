import { useRef, useState } from "react";
import { useOsdkAction, useOsdkClient } from "@osdk/react";
import { SprxOpportunity, sprxGenerateAndSaveProfileSummary } from "@ac-healthcare-login-page/sdk";
import { useAuditLog } from "./auditLog";
import type { OpportunityRow } from "./clinicianModel";
import { generateAndReadSummary } from "./summaryGeneration";
import { usePatchOpportunity } from "./useClinicianData";

/** One click generates and saves through the existing AI Logic and Modify Profile Summary action. */
export function useProfileSummary(row: OpportunityRow) {
  const client = useOsdkClient();
  const { applyAction } = useOsdkAction(sprxGenerateAndSaveProfileSummary);
  const patch = usePatchOpportunity();
  const audit = useAuditLog();
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);

  const generate = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await generateAndReadSummary(
        row.opportunityId,
        row.patientProfileSummary,
        async (id) => {
          const opportunity = await client(SprxOpportunity).fetchOne(id, {
            $select: ["opportunityId"],
          });
          return applyAction({ sprxOpportunity: opportunity });
        },
        async (id) => {
          const latest = await client(SprxOpportunity).fetchOne(id, {
            $select: ["patientProfileSummary"],
          });
          return latest.patientProfileSummary ?? null;
        },
        () => new Promise((resolve) => setTimeout(resolve, 1500)),
      );
      audit({ opportunityId: row.opportunityId, auditAction: "PROFILE_SUMMARY_GENERATED" });
      if (result.refreshed) {
        patch(result.opportunityId, { patientProfileSummary: result.summary });
        setMessage(
          "Profile summary generated and saved. The latest available summary is shown below.",
        );
      } else {
        setMessage(
          "Generation completed, but the saved summary is not readable yet. Refresh the appointments in a few seconds.",
        );
      }
    } catch (failure) {
      setError(failure);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return { generate, isPending, error, message };
}
