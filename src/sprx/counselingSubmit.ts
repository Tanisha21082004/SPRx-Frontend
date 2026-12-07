import type { Client } from "@osdk/client";
import {
  SprxCounselingSession,
  SprxOpportunity,
  spRxNextQuestionGeneratorAndProgramRecommender,
  sprxSaveCounselingAgentResult,
  sprxSubmitCounselingResponse,
} from "@ac-healthcare-login-page/sdk";
import { RESPONSE_DRAFT_LIMIT } from "./counselingWorkspaceModel";
import type { GeneratedOpeningQuestion } from "./openingQuestion";

export const MAX_QUESTIONS = 7;

export interface RecommendedProgram {
  programId: string;
  programName: string;
  benefitSummary: string;
  eligibilityReason: string;
  relevanceToBarrier: string;
}

export interface ProgramRecommendations {
  programs: RecommendedProgram[];
  narrative: string;
}

export type CounselingStep =
  | { kind: "question"; question: GeneratedOpeningQuestion }
  | { kind: "complete"; recommendations: ProgramRecommendations };

/** Resumable stages. A failure keeps the stage so Retry never repeats a completed write. */
export type SubmitStage = "submit" | "confirm" | "generate" | "save" | "load";

/** Held in component memory only (never browser storage). */
export interface SubmitRequest {
  turnId: string;
  counselingId: string;
  opportunityId: string;
  questionNumber: number;
  question: string;
  rationale: string;
  barrier: string;
  response: string;
  stage: SubmitStage;
  agentResponseJson: string | null;
}

export type ApplySubmit = (params: sprxSubmitCounselingResponse.Params) => Promise<unknown>;
export type ApplySave = (params: sprxSaveCounselingAgentResult.Params) => Promise<unknown>;

export interface SubmitDeps {
  applySubmit: ApplySubmit;
  applySave: ApplySave;
  /** Called after each successful write so session queries can be invalidated. */
  onWrite: () => void;
  wait?: () => Promise<void>;
  attempts?: number;
}

const SESSION_FIELDS = [
  "counselingId",
  "opportunityId",
  "mrn",
  "conversationTurnsArray",
  "sessionComplete",
  "lastSubmittedTurnId",
  "nextAgentForTurnId",
  "nextAgentResponseJson",
  "programRecommendationsJson",
] as const;

export function createSubmitRequest(
  counselingId: string,
  opportunityId: string,
  question: GeneratedOpeningQuestion,
  response: string,
  turnId: string = crypto.randomUUID(),
): SubmitRequest {
  return {
    turnId,
    counselingId,
    opportunityId,
    questionNumber: question.questionNumber,
    question: question.question,
    rationale: question.rationale,
    barrier: question.targetBarrier,
    response,
    stage: "submit",
    agentResponseJson: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Validates a next-question / completion payload against the question that was just answered. */
export function validateAgentResult(
  value: unknown,
  answeredQuestionNumber: number,
): CounselingStep {
  if (!isRecord(value)) {
    throw new Error("The counseling agent returned an unreadable result.");
  }
  if (value.session_complete === true) {
    if (!Array.isArray(value.programs)) {
      throw new Error("The counseling agent completed without a program list.");
    }
    return {
      kind: "complete",
      recommendations: {
        programs: confirmedPrograms(value.programs),
        narrative: text(value.recommendation_narrative),
      },
    };
  }
  const question = text(value.question).trim();
  if (!question) {
    throw new Error("The counseling agent did not return a next question.");
  }
  const number = value.question_number;
  if (
    typeof number !== "number" ||
    number !== answeredQuestionNumber + 1 ||
    number > MAX_QUESTIONS
  ) {
    throw new Error(
      `The counseling agent returned question ${String(number)}; expected question ${answeredQuestionNumber + 1} of at most ${MAX_QUESTIONS}.`,
    );
  }
  return {
    kind: "question",
    question: {
      questionNumber: number,
      question,
      rationale: text(value.rationale),
      targetBarrier: text(value.target_barrier),
    },
  };
}

/** Only programs whose eligibility was explicitly confirmed are shown. */
export function confirmedPrograms(programs: unknown[]): RecommendedProgram[] {
  return programs
    .map((program, index) => {
      if (!isRecord(program) || typeof program.eligibility_confirmed !== "boolean") {
        throw new Error(`Recommended program ${index + 1} is malformed.`);
      }
      return program;
    })
    .filter(
      (program) => program.eligibility_confirmed === true && text(program.program_name).trim(),
    )
    .map((program) => ({
      programId: text(program.program_id),
      programName: text(program.program_name),
      benefitSummary: text(program.benefit_summary),
      eligibilityReason: text(program.eligibility_reason),
      relevanceToBarrier: text(program.relevance_to_barrier),
    }));
}

function parseJson(json: string, label: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new Error(`The saved ${label} could not be read.`);
  }
}

/** The saved session value is canonical (first saved result wins), not the local generator output. */
export function parseSavedStep(
  session: { nextAgentResponseJson?: string; programRecommendationsJson?: string },
  answeredQuestionNumber: number,
): CounselingStep {
  if (!session.nextAgentResponseJson) {
    throw new Error("The saved counseling agent result is missing.");
  }
  const step = validateAgentResult(
    parseJson(session.nextAgentResponseJson, "counseling agent result"),
    answeredQuestionNumber,
  );
  if (step.kind !== "complete") {
    return step;
  }
  const saved = session.programRecommendationsJson
    ? parseJson(session.programRecommendationsJson, "program recommendations")
    : [];
  if (!Array.isArray(saved)) {
    throw new Error("The saved program recommendations are not a list.");
  }
  return {
    kind: "complete",
    recommendations: {
      programs: confirmedPrograms(saved),
      narrative: step.recommendations.narrative,
    },
  };
}

/**
 * Submit -> confirm exact turn -> generate -> save (first wins) -> reload canonical result.
 * Mutates request.stage so a Retry resumes after the last completed stage with the same turnId.
 */
export async function submitCounselingTurn(
  client: Client,
  request: SubmitRequest,
  deps: SubmitDeps,
): Promise<CounselingStep> {
  const wait = deps.wait ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 1500)));
  const attempts = deps.attempts ?? 9;
  if (!request.response.trim() || request.response.length > RESPONSE_DRAFT_LIMIT) {
    throw new Error(`Enter a response of 1-${RESPONSE_DRAFT_LIMIT} characters.`);
  }
  if (request.questionNumber < 1 || request.questionNumber > MAX_QUESTIONS) {
    throw new Error("This question number is outside the counseling sequence.");
  }
  const opportunity = await client(SprxOpportunity).fetchOne(request.opportunityId, {
    $select: ["opportunityId", "appointmentId", "mrn"],
  });
  const readSession = () =>
    client(SprxCounselingSession).fetchOne(request.counselingId, { $select: SESSION_FIELDS });
  const poll = async (
    done: (s: Awaited<ReturnType<typeof readSession>>) => boolean,
    message: string,
  ) => {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (attempt > 0) {
        await wait();
      }
      const current = await readSession();
      if (done(current)) {
        return current;
      }
    }
    throw new Error(message);
  };

  let session = await readSession();
  if (session.opportunityId !== request.opportunityId || session.mrn !== opportunity.mrn) {
    throw new Error("This counseling session does not match the selected patient.");
  }

  if (request.stage === "submit") {
    if (session.lastSubmittedTurnId !== request.turnId) {
      if (session.sessionComplete === true) {
        throw new Error("This counseling session is already complete.");
      }
      await deps.applySubmit({
        session,
        opportunity,
        turnId: request.turnId,
        expectedTurnCount: session.conversationTurnsArray?.length ?? 0,
        questionNumber: request.questionNumber,
        question: request.question,
        rationale: request.rationale,
        barrier: request.barrier,
        response: request.response,
      });
      deps.onWrite();
    }
    request.stage = "confirm";
  }

  session = await poll(
    (s) => s.lastSubmittedTurnId === request.turnId,
    "The response was saved, but the session has not updated yet. Use Retry to continue without resubmitting.",
  );
  if (request.stage === "confirm") {
    request.stage = "generate";
  }

  if (request.stage === "generate") {
    if (session.nextAgentForTurnId === request.turnId) {
      request.stage = "load";
    } else {
      const result = await client(spRxNextQuestionGeneratorAndProgramRecommender).executeFunction({
        spRxOpportunity: opportunity,
        spRxCounselingSession: session,
      });
      // Reject unusable output before saving it, since the first saved result wins.
      validateAgentResult(result, request.questionNumber);
      request.agentResponseJson = JSON.stringify(result);
      request.stage = "save";
    }
  }

  if (request.stage === "save" && request.agentResponseJson != null) {
    await deps.applySave({
      session,
      opportunity,
      turnId: request.turnId,
      agentResponseJson: request.agentResponseJson,
    });
    request.stage = "load";
    deps.onWrite();
  }

  session = await poll(
    (s) => s.nextAgentForTurnId === request.turnId && !!s.nextAgentResponseJson,
    "The next question was saved, but the session has not updated yet. Use Retry to reload it.",
  );
  return parseSavedStep(session, request.questionNumber);
}
