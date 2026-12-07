import { type OpportunityRow, normalizeScore } from "./clinicianModel";

export const SCORE_STEP_HINT = "Generate the patient profile summary first.";
export const START_STEP_HINT = "Calculate the likelihood score first.";

export interface CounselingStepPending {
  summaryPending: boolean;
  scorePending: boolean;
  counselingPending: boolean;
}

export interface CounselingStepState {
  /** Calculate / Recalculate Likelihood Score is clickable. */
  canCalculateScore: boolean;
  /** Start / Retry Counseling is clickable (step order + MRN / appointment / pending checks). */
  canStartCounseling: boolean;
  /** Shown under the disabled score button when the profile summary step is missing. */
  scoreHint: string | null;
  /** Shown under the disabled counseling button when an earlier step is missing. */
  startHint: string | null;
}

/** A saved profile summary is any non-blank text. */
export function hasSavedSummary(row: Pick<OpportunityRow, "patientProfileSummary">): boolean {
  return (row.patientProfileSummary ?? "").trim() !== "";
}

/** A saved likelihood score is a finite number within 0-100. */
export function hasValidSavedScore(row: Pick<OpportunityRow, "likelihoodScore">): boolean {
  return normalizeScore(row.likelihoodScore) != null;
}

/**
 * Enforces the per-patient step order using the saved opportunity values:
 * 1) profile summary, 2) likelihood score, 3) counseling.
 */
export function counselingStepState(
  row: Pick<OpportunityRow, "patientProfileSummary" | "likelihoodScore" | "mrn" | "appointmentId">,
  { summaryPending, scorePending, counselingPending }: CounselingStepPending,
): CounselingStepState {
  const summarySaved = hasSavedSummary(row);
  const scoreSaved = hasValidSavedScore(row);
  const canCalculateScore = summarySaved && !summaryPending && !scorePending;
  const missingIdentifiers = row.mrn == null || !row.appointmentId;
  const canStartCounseling =
    summarySaved &&
    scoreSaved &&
    !summaryPending &&
    !scorePending &&
    !counselingPending &&
    !missingIdentifiers;
  return {
    canCalculateScore,
    canStartCounseling,
    scoreHint: summarySaved ? null : SCORE_STEP_HINT,
    startHint: !summarySaved ? SCORE_STEP_HINT : !scoreSaved ? START_STEP_HINT : null,
  };
}
