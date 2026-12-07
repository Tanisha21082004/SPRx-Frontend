import type { OpportunityRow } from "./clinicianModel";

/** All four values come from the same saved Opportunity, never from a client-side scoring formula. */
export type SavedAssessment = Pick<
  OpportunityRow,
  "likelihoodScore" | "scoreRationale" | "primaryBarrier" | "barrierRationale"
>;

export interface AssessmentRead extends SavedAssessment {
  opportunityId: string;
}

export interface AssessmentResult {
  opportunityId: string;
  assessment: SavedAssessment | null;
  status: "refreshed" | "unchanged" | "pending";
}

export function isCompleteAssessment(value: SavedAssessment): boolean {
  return (
    value.likelihoodScore != null &&
    Number.isFinite(value.likelihoodScore) &&
    value.likelihoodScore >= 0 &&
    value.likelihoodScore <= 100 &&
    Boolean(value.scoreRationale?.trim()) &&
    Boolean(value.primaryBarrier?.trim()) &&
    Boolean(value.barrierRationale?.trim())
  );
}

function sameAssessment(a: SavedAssessment, b: SavedAssessment): boolean {
  return (
    a.likelihoodScore === b.likelihoodScore &&
    a.scoreRationale === b.scoreRationale &&
    a.primaryBarrier === b.primaryBarrier &&
    a.barrierRationale === b.barrierRationale
  );
}

/** Apply once; retry only reads for eventual consistency. Never re-run the scorer on a read failure. */
export async function calculateAndReadAssessment(
  opportunityId: string,
  previous: SavedAssessment,
  apply: (id: string) => Promise<unknown>,
  read: (id: string) => Promise<AssessmentRead>,
  wait: () => Promise<void>,
): Promise<AssessmentResult> {
  if (!opportunityId.trim()) {
    throw new Error("Select a patient opportunity first.");
  }
  await apply(opportunityId);
  let latest: AssessmentRead | null = null;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    if (attempt > 0) {
      await wait();
    }
    let candidate: AssessmentRead;
    try {
      candidate = await read(opportunityId);
    } catch {
      continue;
    }
    if (candidate.opportunityId !== opportunityId) {
      throw new Error(
        "The saved assessment belongs to a different opportunity. It was not displayed.",
      );
    }
    if (!isCompleteAssessment(candidate)) {
      continue;
    }
    latest = candidate;
    if (!sameAssessment(candidate, previous)) {
      return { opportunityId, assessment: candidate, status: "refreshed" };
    }
  }
  return {
    opportunityId,
    assessment: latest,
    status: latest ? "unchanged" : "pending",
  };
}
