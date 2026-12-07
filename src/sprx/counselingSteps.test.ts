import { describe, expect, it } from "vitest";
import {
  SCORE_STEP_HINT,
  START_STEP_HINT,
  counselingStepState,
  hasSavedSummary,
  hasValidSavedScore,
} from "./counselingSteps";

const idle = { summaryPending: false, scorePending: false, counselingPending: false };
const base = { mrn: 1001, appointmentId: "APT1" };

describe("counselingStepState", () => {
  it("disables score and counseling when no summary is saved", () => {
    const state = counselingStepState(
      { ...base, patientProfileSummary: null, likelihoodScore: null },
      idle,
    );
    expect(state).toEqual({
      canCalculateScore: false,
      canStartCounseling: false,
      scoreHint: SCORE_STEP_HINT,
      startHint: SCORE_STEP_HINT,
    });
  });

  it("enables score but not counseling when only the summary is saved", () => {
    const state = counselingStepState(
      { ...base, patientProfileSummary: "Summary", likelihoodScore: null },
      idle,
    );
    expect(state.canCalculateScore).toBe(true);
    expect(state.scoreHint).toBeNull();
    expect(state.canStartCounseling).toBe(false);
    expect(state.startHint).toBe(START_STEP_HINT);
  });

  it("enables counseling when summary and score are saved", () => {
    const state = counselingStepState(
      { ...base, patientProfileSummary: "Summary", likelihoodScore: 72 },
      idle,
    );
    expect(state).toEqual({
      canCalculateScore: true,
      canStartCounseling: true,
      scoreHint: null,
      startHint: null,
    });
  });

  it("accepts a saved score of 0 and 100", () => {
    for (const likelihoodScore of [0, 100]) {
      expect(
        counselingStepState({ ...base, patientProfileSummary: "S", likelihoodScore }, idle)
          .canStartCounseling,
      ).toBe(true);
    }
  });

  it("disables score and counseling while the summary is generating", () => {
    const state = counselingStepState(
      { ...base, patientProfileSummary: "Summary", likelihoodScore: 50 },
      { ...idle, summaryPending: true },
    );
    expect(state.canCalculateScore).toBe(false);
    expect(state.canStartCounseling).toBe(false);
  });

  it("disables score and counseling while the score is calculating", () => {
    const state = counselingStepState(
      { ...base, patientProfileSummary: "Summary", likelihoodScore: 50 },
      { ...idle, scorePending: true },
    );
    expect(state.canCalculateScore).toBe(false);
    expect(state.canStartCounseling).toBe(false);
  });

  it("disables counseling while counseling is starting", () => {
    const state = counselingStepState(
      { ...base, patientProfileSummary: "Summary", likelihoodScore: 50 },
      { ...idle, counselingPending: true },
    );
    expect(state.canCalculateScore).toBe(true);
    expect(state.canStartCounseling).toBe(false);
    expect(state.startHint).toBeNull();
  });

  it("keeps the MRN and appointment requirements", () => {
    const ready = { patientProfileSummary: "Summary", likelihoodScore: 50 };
    expect(
      counselingStepState({ ...ready, mrn: null, appointmentId: "APT1" }, idle).canStartCounseling,
    ).toBe(false);
    expect(
      counselingStepState({ ...ready, mrn: 1001, appointmentId: null }, idle).canStartCounseling,
    ).toBe(false);
    expect(
      counselingStepState({ ...ready, mrn: 1001, appointmentId: "" }, idle).canStartCounseling,
    ).toBe(false);
  });

  it("treats blank or whitespace summaries as missing", () => {
    for (const patientProfileSummary of ["", "   ", "\n\t "]) {
      const state = counselingStepState(
        { ...base, patientProfileSummary, likelihoodScore: 80 },
        idle,
      );
      expect(state.canCalculateScore).toBe(false);
      expect(state.canStartCounseling).toBe(false);
      expect(state.scoreHint).toBe(SCORE_STEP_HINT);
      expect(hasSavedSummary({ patientProfileSummary })).toBe(false);
    }
  });

  it("treats invalid scores as missing", () => {
    for (const likelihoodScore of [null, -1, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      const state = counselingStepState(
        { ...base, patientProfileSummary: "Summary", likelihoodScore },
        idle,
      );
      expect(state.canCalculateScore).toBe(true);
      expect(state.canStartCounseling).toBe(false);
      expect(state.startHint).toBe(START_STEP_HINT);
      expect(hasValidSavedScore({ likelihoodScore })).toBe(false);
    }
  });
});
