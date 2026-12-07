import { describe, expect, it, vi } from "vitest";
import {
  type AssessmentRead,
  type SavedAssessment,
  calculateAndReadAssessment,
  isCompleteAssessment,
} from "./likelihoodGeneration";

const previous: SavedAssessment = {
  likelihoodScore: null,
  scoreRationale: null,
  primaryBarrier: null,
  barrierRationale: null,
};
const saved: AssessmentRead = {
  opportunityId: "selected-opportunity",
  likelihoodScore: 38,
  scoreRationale: "Prior conversion supports transfer; the documented copay remains a barrier.",
  primaryBarrier: "COST",
  barrierRationale: "High copay with no confirmed eligible assistance.",
};
const wait = async () => {};

describe("selected patient likelihood calculation", () => {
  it("applies once to the selected opportunity and returns the same saved score, rationale, and barrier", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const read = vi.fn().mockResolvedValue(saved);
    const result = await calculateAndReadAssessment(
      saved.opportunityId,
      previous,
      apply,
      read,
      wait,
    );
    expect(apply).toHaveBeenCalledExactlyOnceWith(saved.opportunityId);
    expect(read).toHaveBeenCalledExactlyOnceWith(saved.opportunityId);
    expect(result).toEqual({
      opportunityId: saved.opportunityId,
      assessment: saved,
      status: "refreshed",
    });
    expect(result.assessment?.scoreRationale).toBe(saved.scoreRationale);
  });

  it("polls until the full saved assessment is readable without re-running the action", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const read = vi
      .fn()
      .mockResolvedValueOnce({ ...saved, ...previous })
      .mockResolvedValueOnce({ ...saved, scoreRationale: null })
      .mockResolvedValue(saved);
    expect(
      (await calculateAndReadAssessment(saved.opportunityId, previous, apply, read, wait))
        .assessment,
    ).toEqual(saved);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("updates the rationale even if the numeric score did not change", async () => {
    const before = { ...saved, scoreRationale: "Earlier rationale" };
    const result = await calculateAndReadAssessment(
      saved.opportunityId,
      before,
      async () => {},
      async () => saved,
      wait,
    );
    expect(result.status).toBe("refreshed");
    expect(result.assessment?.scoreRationale).toBe(saved.scoreRationale);
  });

  it("also detects a barrier-rationale-only change", async () => {
    const result = await calculateAndReadAssessment(
      saved.opportunityId,
      { ...saved, barrierRationale: "Earlier barrier" },
      async () => {},
      async () => saved,
      wait,
    );
    expect(result.status).toBe("refreshed");
    expect(result.assessment?.barrierRationale).toBe(saved.barrierRationale);
  });

  it("accepts an identical regenerated assessment, including a saved zero score", async () => {
    const zero = { ...saved, likelihoodScore: 0 };
    const result = await calculateAndReadAssessment(
      saved.opportunityId,
      zero,
      async () => {},
      async () => zero,
      wait,
    );
    expect(result.status).toBe("unchanged");
    expect(result.assessment?.likelihoodScore).toBe(0);
  });

  it("does not read or report success when the scoring action fails", async () => {
    const read = vi.fn();
    await expect(
      calculateAndReadAssessment(
        saved.opportunityId,
        previous,
        async () => {
          throw new Error("Not permitted");
        },
        read,
        wait,
      ),
    ).rejects.toThrow("Not permitted");
    expect(read).not.toHaveBeenCalled();
  });

  it("reports refresh failure separately without repeating a successful write", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const read = vi.fn().mockRejectedValue(new Error("Indexing"));
    const result = await calculateAndReadAssessment(
      saved.opportunityId,
      previous,
      apply,
      read,
      wait,
    );
    expect(result.status).toBe("pending");
    expect(result.assessment).toBeNull();
    expect(apply).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(9);
  });

  it("never displays an assessment for another patient opportunity", async () => {
    await expect(
      calculateAndReadAssessment(
        saved.opportunityId,
        previous,
        async () => {},
        async () => ({ ...saved, opportunityId: "other-opportunity" }),
        wait,
      ),
    ).rejects.toThrow("different opportunity");
  });

  it("requires a selection before invoking the action", async () => {
    const apply = vi.fn();
    await expect(calculateAndReadAssessment(" ", previous, apply, vi.fn(), wait)).rejects.toThrow(
      "Select a patient",
    );
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not publish a partial assessment with missing rationale", async () => {
    const result = await calculateAndReadAssessment(
      saved.opportunityId,
      previous,
      async () => {},
      async () => ({ ...saved, scoreRationale: "" }),
      wait,
    );
    expect(result.assessment).toBeNull();
    expect(result.status).toBe("pending");
  });

  it("accepts 0 and 1 as saved values and rejects invalid or incomplete results", () => {
    for (const score of [0, 1, 38, 100]) {
      expect(isCompleteAssessment({ ...saved, likelihoodScore: score })).toBe(true);
    }
    for (const score of [null, NaN, Infinity, -1, 101]) {
      expect(isCompleteAssessment({ ...saved, likelihoodScore: score })).toBe(false);
    }
    expect(isCompleteAssessment({ ...saved, primaryBarrier: " " })).toBe(false);
    expect(isCompleteAssessment({ ...saved, barrierRationale: null })).toBe(false);
  });
});
