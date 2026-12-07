import type { Client } from "@osdk/client";
import {
  SprxAppointment,
  SprxCounselingSession,
  SprxOpportunity,
  spRxOpeningQuestionGenerator,
  sprxStartPatientCounseling,
} from "@ac-healthcare-login-page/sdk";
import type { GeneratedOpeningQuestion } from "./openingQuestion";

export interface SessionStartRequest {
  /** UUID idempotency token; the server allocates the actual COUN-YYYY-NNN primary key. */
  counselingId: string;
  opportunityId: string;
  appointmentId: string;
  clinicianId: string;
  clinicianName: string;
  actionApplied: boolean;
}
export type ApplySessionStart = (params: sprxStartPatientCounseling.Params) => Promise<unknown>;

/** One write per request, then bounded exact-ID reads. Never substitute an older session. */
export async function createSessionAndOpeningQuestion(
  client: Client,
  request: SessionStartRequest,
  apply: ApplySessionStart,
  onCreated: () => void,
  wait: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 1500)),
): Promise<GeneratedOpeningQuestion & { counselingId: string }> {
  if (!request.opportunityId || !request.appointmentId) {
    throw new Error("Select a patient appointment first.");
  }
  if (!request.clinicianId || !request.clinicianName.trim()) {
    throw new Error("Your signed-in clinician identity is required.");
  }
  const [opportunity, appointment] = await Promise.all([
    client(SprxOpportunity).fetchOne(request.opportunityId, {
      $select: ["opportunityId", "appointmentId", "mrn"],
    }),
    client(SprxAppointment).fetchOne(request.appointmentId, { $select: ["appointmentId", "mrn"] }),
  ]);
  if (
    opportunity.appointmentId !== request.appointmentId ||
    opportunity.mrn == null ||
    opportunity.mrn !== appointment.mrn
  ) {
    throw new Error("The selected appointment does not match this patient opportunity.");
  }
  if (!request.actionApplied) {
    await apply({
      opportunity,
      appointment,
      counselingId: request.counselingId,
      clinicianName: request.clinicianName,
    });
    request.actionApplied = true;
    onCreated();
  }

  // User edits may be indexed after action completion; only poll this request's exact new object.
  for (let attempt = 0; attempt < 9; attempt += 1) {
    if (attempt > 0) {
      await wait();
    }
    let matches;
    try {
      matches = await client(SprxCounselingSession)
        .where({
          $or: [
            { sessionStartRequestId: request.counselingId },
            // Retain recovery of a UUID session created before the deployment.
            { counselingId: request.counselingId },
          ],
        })
        .fetchPage({
          $pageSize: 2,
          $select: ["counselingId", "sessionStartRequestId", "opportunityId", "mrn", "clinicianId"],
        });
    } catch {
      continue;
    }
    if (matches.data.length > 1) {
      throw new Error(
        "This start request matches multiple sessions. Contact support before retrying.",
      );
    }
    const session = matches.data[0];
    if (!session) {continue;}
    if (
      (session.sessionStartRequestId !== request.counselingId &&
        session.counselingId !== request.counselingId) ||
      session.opportunityId !== request.opportunityId ||
      session.mrn !== opportunity.mrn ||
      session.clinicianId !== request.clinicianId
    ) {
      throw new Error(
        "The new counseling session does not match this patient and clinician. No question was generated.",
      );
    }
    const result = await client(spRxOpeningQuestionGenerator).executeFunction({
      spRxOpportunity: opportunity,
      spRxCounselingSession: session,
    });
    return {
      counselingId: session.counselingId,
      questionNumber: result.question_number,
      question: result.question,
      rationale: result.rationale,
      targetBarrier: result.target_barrier,
    };
  }
  throw new Error(
    "The session was created, but is not readable yet. Use Retry to load the same session without creating another.",
  );
}
