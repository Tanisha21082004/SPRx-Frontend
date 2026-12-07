import type { Client } from "@osdk/client";
import {
  SprxCounselingSession,
  SprxOpportunity,
  spRxNextQuestionGeneratorAndProgramRecommender,
} from "@ac-healthcare-login-page/sdk";
import { describe, expect, it, vi } from "vitest";
import {
  type SubmitRequest,
  createSubmitRequest,
  parseSavedStep,
  submitCounselingTurn,
  validateAgentResult,
} from "./counselingSubmit";

// Synthetic data only.
const opportunity = { opportunityId: "opp-A", appointmentId: "appt-A", mrn: 101 };
const opening = {
  questionNumber: 1,
  question: "Synthetic question 1?",
  rationale: "Synthetic rationale",
  targetBarrier: "COST",
};
const nextQuestion = {
  question_number: 2,
  question: "Synthetic question 2?",
  rationale: "Synthetic rationale 2",
  target_barrier: "ACCESS",
  session_complete: false,
  preliminary_outcome: "",
  programs: [],
  recommendation_narrative: "",
};
const program = {
  program_id: "prog-1",
  program_name: "Synthetic Copay Card",
  benefit_summary: "Lowers copay",
  eligibility_confirmed: true,
  eligibility_reason: "Commercial coverage",
  relevance_to_barrier: "Addresses cost",
};
const completion = {
  ...nextQuestion,
  question: "",
  question_number: 0,
  session_complete: true,
  programs: [program, { ...program, program_id: "prog-2", eligibility_confirmed: false }],
  recommendation_narrative: "Synthetic narrative",
};

interface FakeSession {
  counselingId: string;
  opportunityId: string;
  mrn: number;
  conversationTurnsArray: Array<{ turnId: string }>;
  sessionComplete: boolean;
  lastSubmittedTurnId?: string;
  nextAgentForTurnId?: string;
  nextAgentResponseJson?: string;
  programRecommendationsJson?: string;
}

function setup(agentResult: unknown = nextQuestion, initial: Partial<FakeSession> = {}) {
  const state: FakeSession = {
    counselingId: "session-A",
    opportunityId: "opp-A",
    mrn: 101,
    conversationTurnsArray: [],
    sessionComplete: false,
    ...initial,
  };
  const readSession = vi.fn(async () => ({ ...state }));
  const executeFunction = vi.fn(async () => agentResult);
  const applySubmit = vi.fn(async (params: { turnId: string }) => {
    if (state.lastSubmittedTurnId === params.turnId) {
      return; // duplicate retry: no edits
    }
    state.conversationTurnsArray = [...state.conversationTurnsArray, { turnId: params.turnId }];
    state.lastSubmittedTurnId = params.turnId;
  });
  const applySave = vi.fn(async (params: { turnId: string; agentResponseJson: string }) => {
    if (state.nextAgentForTurnId === params.turnId) {
      return; // first saved result wins
    }
    const parsed = JSON.parse(params.agentResponseJson);
    state.nextAgentForTurnId = params.turnId;
    state.nextAgentResponseJson = params.agentResponseJson;
    if (parsed.session_complete) {
      state.sessionComplete = true;
      state.programRecommendationsJson = JSON.stringify(
        parsed.programs.filter((p: { eligibility_confirmed: boolean }) => p.eligibility_confirmed),
      );
    }
  });
  const raw = vi.fn((resource: unknown) => {
    if (resource === SprxOpportunity) {
      return { fetchOne: vi.fn().mockResolvedValue(opportunity) };
    }
    if (resource === SprxCounselingSession) {
      return { fetchOne: readSession };
    }
    if (resource === spRxNextQuestionGeneratorAndProgramRecommender) {
      return { executeFunction };
    }
    throw new Error("Unexpected resource");
  });
  const onWrite = vi.fn();
  const deps = { applySubmit, applySave, onWrite, wait: async () => {}, attempts: 3 };
  return { client: raw as unknown as Client, state, readSession, executeFunction, deps };
}

const request = (response = "Synthetic answer", turnId = "turn-1"): SubmitRequest =>
  createSubmitRequest("session-A", "opp-A", opening, response, turnId);

describe("submitCounselingTurn", () => {
  it("submits the displayed values, then generates and saves the next question", async () => {
    const t = setup();
    const req = request();
    const step = await submitCounselingTurn(t.client, req, t.deps);

    expect(t.deps.applySubmit).toHaveBeenCalledTimes(1);
    expect(t.deps.applySubmit.mock.calls[0][0]).toMatchObject({
      turnId: "turn-1",
      expectedTurnCount: 0,
      questionNumber: 1,
      question: opening.question,
      rationale: opening.rationale,
      barrier: opening.targetBarrier,
      response: "Synthetic answer",
      opportunity,
    });
    // The Next query receives the refreshed session that contains the submitted turn.
    const fnArgs = (t.executeFunction.mock.calls[0] as unknown[])[0] as {
      spRxCounselingSession: FakeSession;
    };
    expect(fnArgs.spRxCounselingSession.lastSubmittedTurnId).toBe("turn-1");
    expect(t.deps.applySave).toHaveBeenCalledWith(
      expect.objectContaining({
        turnId: "turn-1",
        agentResponseJson: JSON.stringify(nextQuestion),
      }),
    );
    expect(t.deps.onWrite).toHaveBeenCalledTimes(2);
    expect(step).toEqual({
      kind: "question",
      question: {
        questionNumber: 2,
        question: nextQuestion.question,
        rationale: nextQuestion.rationale,
        targetBarrier: "ACCESS",
      },
    });
    expect(req.stage).toBe("load");
  });

  it("sends the saved turn count for later questions", async () => {
    const t = setup(
      { ...nextQuestion, question_number: 4 },
      { conversationTurnsArray: [{ turnId: "a" }, { turnId: "b" }] },
    );
    const req = createSubmitRequest(
      "session-A",
      "opp-A",
      { ...opening, questionNumber: 3 },
      "Synthetic answer",
      "turn-3",
    );
    const step = await submitCounselingTurn(t.client, req, t.deps);
    expect(t.deps.applySubmit.mock.calls[0][0]).toMatchObject({
      expectedTurnCount: 2,
      questionNumber: 3,
    });
    expect(step.kind === "question" && step.question.questionNumber).toBe(4);
  });

  it("returns saved confirmed programs and narrative when the session completes", async () => {
    const t = setup(completion);
    const step = await submitCounselingTurn(t.client, request(), t.deps);
    expect(step).toEqual({
      kind: "complete",
      recommendations: {
        narrative: "Synthetic narrative",
        programs: [
          {
            programId: "prog-1",
            programName: "Synthetic Copay Card",
            benefitSummary: "Lowers copay",
            eligibilityReason: "Commercial coverage",
            relevanceToBarrier: "Addresses cost",
          },
        ],
      },
    });
  });

  it("resumes after a failed generation without repeating the Submit write", async () => {
    const t = setup();
    t.executeFunction.mockRejectedValueOnce(new Error("Agent unavailable"));
    const req = request();
    await expect(submitCounselingTurn(t.client, req, t.deps)).rejects.toThrow("Agent unavailable");
    expect(req.stage).toBe("generate");
    const step = await submitCounselingTurn(t.client, req, t.deps);
    expect(t.deps.applySubmit).toHaveBeenCalledTimes(1);
    expect(req.turnId).toBe("turn-1");
    expect(step.kind).toBe("question");
  });

  it("resumes after a failed save without repeating Submit or generation", async () => {
    const t = setup();
    t.deps.applySave.mockRejectedValueOnce(new Error("Save failed"));
    const req = request();
    await expect(submitCounselingTurn(t.client, req, t.deps)).rejects.toThrow("Save failed");
    expect(req.stage).toBe("save");
    await submitCounselingTurn(t.client, req, t.deps);
    expect(t.deps.applySubmit).toHaveBeenCalledTimes(1);
    expect(t.executeFunction).toHaveBeenCalledTimes(1);
    expect(t.deps.applySave).toHaveBeenCalledTimes(2);
  });

  it("does not repeat the write when the turn is already saved (duplicate retry)", async () => {
    const t = setup(nextQuestion, {
      lastSubmittedTurnId: "turn-1",
      conversationTurnsArray: [{ turnId: "turn-1" }],
    });
    await submitCounselingTurn(t.client, request(), t.deps);
    expect(t.deps.applySubmit).not.toHaveBeenCalled();
  });

  it("keeps the confirm stage when the session is not readable yet, then retries without a write", async () => {
    const t = setup();
    t.deps.applySubmit.mockResolvedValueOnce(undefined); // write accepted but not yet indexed
    const req = request();
    await expect(submitCounselingTurn(t.client, req, t.deps)).rejects.toThrow(
      "without resubmitting",
    );
    expect(req.stage).toBe("confirm");
    t.state.lastSubmittedTurnId = "turn-1";
    await submitCounselingTurn(t.client, req, t.deps);
    expect(t.deps.applySubmit).toHaveBeenCalledTimes(1);
  });

  it("uses the saved result when another result was saved first", async () => {
    const savedFirst = { ...nextQuestion, question: "Saved first question?" };
    const t = setup(nextQuestion);
    t.deps.applySave.mockImplementationOnce(async () => {
      // Simulate a concurrent save winning: the action returns no edits for this payload.
      t.state.nextAgentForTurnId = "turn-1";
      t.state.nextAgentResponseJson = JSON.stringify(savedFirst);
    });
    const step = await submitCounselingTurn(t.client, request(), t.deps);
    expect(step.kind === "question" && step.question.question).toBe("Saved first question?");
  });

  it("skips generation and save when the session already has this turn's result", async () => {
    const t = setup(nextQuestion, {
      lastSubmittedTurnId: "turn-1",
      nextAgentForTurnId: "turn-1",
      nextAgentResponseJson: JSON.stringify(nextQuestion),
    });
    const req = request();
    req.stage = "generate";
    await submitCounselingTurn(t.client, req, t.deps);
    expect(t.executeFunction).not.toHaveBeenCalled();
    expect(t.deps.applySave).not.toHaveBeenCalled();
    expect(t.deps.applySubmit).not.toHaveBeenCalled();
  });

  it("rejects blank responses and completed sessions before writing", async () => {
    const t = setup();
    await expect(submitCounselingTurn(t.client, request("   "), t.deps)).rejects.toThrow(
      "Enter a response",
    );
    const done = setup(nextQuestion, { sessionComplete: true });
    await expect(submitCounselingTurn(done.client, request(), done.deps)).rejects.toThrow(
      "already complete",
    );
    expect(t.deps.applySubmit).not.toHaveBeenCalled();
    expect(done.deps.applySubmit).not.toHaveBeenCalled();
  });

  it("does not save an invalid agent result", async () => {
    const t = setup({ ...nextQuestion, question_number: 3 });
    const req = request();
    await expect(submitCounselingTurn(t.client, req, t.deps)).rejects.toThrow(
      "expected question 2",
    );
    expect(t.deps.applySave).not.toHaveBeenCalled();
    expect(req.stage).toBe("generate");
  });
});

describe("agent result validation", () => {
  it("requires a nonempty next question numbered previous + 1, at most 7", () => {
    expect(() => validateAgentResult({ ...nextQuestion, question: " " }, 1)).toThrow(
      "did not return a next question",
    );
    expect(() => validateAgentResult({ ...nextQuestion, question_number: 1 }, 1)).toThrow();
    expect(() => validateAgentResult({ ...nextQuestion, question_number: 8 }, 7)).toThrow();
    expect(() => validateAgentResult("not an object", 1)).toThrow("unreadable");
  });
  it("requires a program list on completion and shows only confirmed programs", () => {
    expect(() => validateAgentResult({ ...completion, programs: null }, 7)).toThrow(
      "without a program list",
    );
    expect(() =>
      validateAgentResult({ ...completion, programs: [{ program_name: "x" }] }, 7),
    ).toThrow("malformed");
    const step = validateAgentResult(completion, 7);
    expect(
      step.kind === "complete" && step.recommendations.programs.map((p) => p.programId),
    ).toEqual(["prog-1"]);
  });
  it("reports unreadable saved JSON and handles an empty saved program list", () => {
    expect(() => parseSavedStep({ nextAgentResponseJson: "{bad" }, 1)).toThrow("could not be read");
    expect(() => parseSavedStep({}, 1)).toThrow("missing");
    const step = parseSavedStep(
      { nextAgentResponseJson: JSON.stringify(completion), programRecommendationsJson: "[]" },
      7,
    );
    expect(step).toEqual({
      kind: "complete",
      recommendations: { programs: [], narrative: "Synthetic narrative" },
    });
  });
});
