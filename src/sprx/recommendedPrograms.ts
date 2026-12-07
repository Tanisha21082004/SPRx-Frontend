import type { SessionRow } from "./clinicianModel";
import { type RecommendedProgram, confirmedPrograms } from "./counselingSubmit";

/**
 * The programs the Program Recommendations pop-up shows for an opportunity, read back from its newest
 * counseling session that has saved recommendations (only eligibility-confirmed programs, as in the
 * pop-up). Unreadable or missing data yields an empty list rather than an error.
 */
export function savedRecommendedPrograms(
  sessions: readonly SessionRow[],
  opportunityId: string,
): RecommendedProgram[] {
  const newest = sessions
    .filter(
      (session) =>
        session.opportunityId === opportunityId &&
        session.programRecommendationsJson != null &&
        session.programRecommendationsJson.trim() !== "",
    )
    .sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""))[0];
  if (newest?.programRecommendationsJson == null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(newest.programRecommendationsJson);
    return Array.isArray(parsed) ? confirmedPrograms(parsed) : [];
  } catch {
    return [];
  }
}
