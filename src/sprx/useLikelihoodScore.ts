import { useRef, useState } from "react";
import { useOsdkAction, useOsdkClient } from "@osdk/react";
import { SprxOpportunity, sprxGenerateAndSaveLikelihoodScore } from "@ac-healthcare-login-page/sdk";
import { useAuditLog } from "./auditLog";
import type { OpportunityRow } from "./clinicianModel";
import { calculateAndReadAssessment } from "./likelihoodGeneration";
import { usePatchOpportunity } from "./useClinicianData";
import { useRefreshExecutiveKpis } from "./useRefreshExecutiveKpis";

export function useLikelihoodScore(row: OpportunityRow) {
  const client = useOsdkClient();
  const refreshExecutiveKpis = useRefreshExecutiveKpis();
  const { applyAction } = useOsdkAction(sprxGenerateAndSaveLikelihoodScore);
  const patch = usePatchOpportunity();
  const audit = useAuditLog();
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refreshPending, setRefreshPending] = useState(false);

  const calculate = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    setMessage(null);
    setRefreshPending(false);
    try {
      const result = await calculateAndReadAssessment(
        row.opportunityId,
        row,
        async (id) => {
          const opportunity = await client(SprxOpportunity).fetchOne(id, {
            $select: ["opportunityId"],
          });
          return applyAction({ sprxOpportunity: opportunity });
        },
        async (id) => {
          const latest = await client(SprxOpportunity).fetchOne(id, {
            $select: [
              "opportunityId",
              "likelihoodScore",
              "scoreRational",
              "primaryBarrier",
              "barrierRational",
            ],
          });
          return {
            opportunityId: latest.opportunityId ?? String(latest.$primaryKey),
            likelihoodScore: latest.likelihoodScore ?? null,
            scoreRationale: latest.scoreRational ?? null,
            primaryBarrier: latest.primaryBarrier ?? null,
            barrierRationale: latest.barrierRational ?? null,
          };
        },
        () => new Promise((resolve) => setTimeout(resolve, 1500)),
      );
      audit({ opportunityId: row.opportunityId, auditAction: "LIKELIHOOD_SCORE_GENERATED" });
      // The score was generated and saved; recompute executive KPIs in the background.
      refreshExecutiveKpis();
      if (result.assessment != null) {
        const { likelihoodScore, scoreRationale, primaryBarrier, barrierRationale } =
          result.assessment;
        // Patch only scoring fields, so concurrent summary updates are preserved.
        patch(result.opportunityId, {
          likelihoodScore,
          scoreRationale,
          primaryBarrier,
          barrierRationale,
        });
      }
      setRefreshPending(result.status === "pending");
      setMessage(
        result.status === "pending"
          ? "Calculation completed, but the full saved assessment is not readable yet. Refresh the appointments in a few seconds."
          : result.status === "unchanged"
            ? "Calculation completed. The latest saved score, barrier, and rationale are unchanged."
            : "Likelihood score, barrier, and rationale calculated and saved.",
      );
    } catch (failure) {
      setError(failure);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return { calculate, isPending, error, message, refreshPending };
}
