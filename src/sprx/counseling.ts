import { Actions } from "@osdk/foundry.ontologies";
import {
  SprxCounselingSession,
  SprxOpportunity,
  spRxOpeningQuestionGenerator,
} from "@ac-healthcare-login-page/sdk";
import type { OpportunityRow } from "./clinicianModel";
import { ONTOLOGY_RID, osdk, platformClient } from "./ontologyClient";
import { extractSessionIdFromEdits, pickLatestSession } from "./sessionEdits";

const CREATE_SESSION_ACTION = "sprx-create-or-modify-counseling-session";
const IN_PROGRESS = "IN_PROGRESS";

export interface OpeningQuestion {
  question: string;
  questionNumber: number;
  rationale: string;
  targetBarrier: string;
  counselingId: string;
  /** True when an existing IN_PROGRESS session was reused instead of creating a new one. */
  resumed: boolean;
}

export interface Clinician {
  id: string;
  name: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findInProgressSession(
  opportunityId: string,
): Promise<SprxCounselingSession.OsdkInstance | null> {
  const page = await osdk(SprxCounselingSession)
    .where({ opportunityId, outcome: IN_PROGRESS })
    .fetchPage({ $pageSize: 25 });
  return (
    pickLatestSession(
      page.data.map((session) => ({
        counselingId: String(session.$primaryKey),
        sessionStartTimestamp: session.sessionStartTimestamp ?? null,
        session,
      })),
    )?.session ?? null
  );
}

/** Newly created objects can take a moment to become readable, so retry briefly. */
async function fetchSessionWithRetry(
  counselingId: string,
): Promise<SprxCounselingSession.OsdkInstance> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      return await osdk(SprxCounselingSession).fetchOne(counselingId);
    } catch (error) {
      lastError = error;
      await sleep(750 * (attempt + 1));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Counseling session was not readable after creation");
}

async function waitForInProgressSession(
  opportunityId: string,
): Promise<SprxCounselingSession.OsdkInstance | null> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const session = await findInProgressSession(opportunityId);
    if (session != null) {
      return session;
    }
    await sleep(1000);
  }
  return null;
}

/**
 * Start Counseling for one opportunity:
 *  1. reuse the opportunity's IN_PROGRESS counseling session if one exists (no duplicates),
 *  2. otherwise create one through the existing "[SPRx]Create or Modify Counseling Session" action,
 *  3. ask the existing "[SPRx]Opening Question Generator" function for the opening question.
 */
export async function startCounseling(
  row: OpportunityRow,
  drugForConversion: string | null,
  clinician: Clinician,
): Promise<OpeningQuestion> {
  if (row.mrn == null) {
    throw new Error(
      "This opportunity has no MRN, so a counseling session cannot be linked to a patient.",
    );
  }

  let session = await findInProgressSession(row.opportunityId);
  const resumed = session != null;

  if (session == null) {
    const now = new Date();
    const parameters: Record<string, string | number> = {
      clinicianId: clinician.id,
      clinicianName: clinician.name,
      counselingDate: now.toISOString().slice(0, 10),
      mrn: row.mrn,
      opportunityId: row.opportunityId,
      outcome: IN_PROGRESS,
      sessionStartTimestamp: now.toISOString(),
    };
    if (row.department != null) {
      parameters.department = row.department;
    }
    if (drugForConversion != null) {
      parameters.drugCounseled = drugForConversion;
    }

    const response = await Actions.apply(platformClient, ONTOLOGY_RID, CREATE_SESSION_ACTION, {
      parameters,
      options: { returnEdits: "ALL" },
    });

    const createdId = extractSessionIdFromEdits(response.edits);
    session =
      createdId != null
        ? await fetchSessionWithRetry(createdId)
        : await waitForInProgressSession(row.opportunityId);

    if (session == null) {
      throw new Error(
        "The counseling session was created but is not readable yet. Wait a few seconds and click Start Counseling again; the existing session will be resumed.",
      );
    }
  }

  const opportunity = await osdk(SprxOpportunity).fetchOne(row.opportunityId);
  const result = await osdk(spRxOpeningQuestionGenerator).executeFunction({
    spRxOpportunity: opportunity,
    spRxCounselingSession: session,
  });

  return {
    question: result.question,
    questionNumber: result.question_number,
    rationale: result.rationale,
    targetBarrier: result.target_barrier,
    counselingId: String(session.$primaryKey),
    resumed,
  };
}
