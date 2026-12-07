import type { Client } from "@osdk/client";
import {
  SprxCounselingSession,
  SprxOpportunity,
  spRxOpeningQuestionGenerator,
} from "@ac-healthcare-login-page/sdk";

export interface GeneratedOpeningQuestion {
  questionNumber: number;
  question: string;
  rationale: string;
  targetBarrier: string;
}

/** Read-only: the generator requires an existing session input but does not use or edit it. */
export async function getOpeningQuestion(
  client: Client,
  opportunityId: string,
): Promise<GeneratedOpeningQuestion> {
  if (!opportunityId.trim()) {
    throw new Error("Select a patient first.");
  }
  const opportunity = await client(SprxOpportunity).fetchOne(opportunityId, {
    $select: ["opportunityId", "mrn"],
  });
  if (opportunity.mrn == null) {
    throw new Error(
      "This patient has no MRN, so the required counseling record cannot be matched.",
    );
  }
  const options = {
    $pageSize: 1,
    $select: ["counselingId", "mrn", "opportunityId"] as const,
    $orderBy: {
      sessionStartTimestamp: "desc",
      counselingDate: "desc",
      counselingId: "desc",
    } as const,
  };
  // Prefer the selected opportunity's session, then the same patient's latest historical session.
  const exact = await client(SprxCounselingSession)
    .where({ mrn: opportunity.mrn, opportunityId })
    .fetchPage(options);
  let session = exact.data[0];
  if (!session) {
    const history = await client(SprxCounselingSession)
      .where({ mrn: opportunity.mrn })
      .fetchPage(options);
    session = history.data[0];
  }
  if (!session) {
    throw new Error(
      "Opening Question Generator requires an existing Counseling Session for this patient. None was found; no new session was created.",
    );
  }
  if (session.mrn !== opportunity.mrn) {
    throw new Error("The counseling record does not match the selected patient.");
  }
  const result = await client(spRxOpeningQuestionGenerator).executeFunction({
    spRxOpportunity: opportunity,
    spRxCounselingSession: session,
  });
  return {
    questionNumber: result.question_number,
    question: result.question,
    rationale: result.rationale,
    targetBarrier: result.target_barrier,
  };
}
