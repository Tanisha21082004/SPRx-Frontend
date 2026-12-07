import type { Client } from "@osdk/client";
import {
  SprxCounselingSession,
  SprxOpportunity,
  spRxOpeningQuestionGenerator,
} from "@ac-healthcare-login-page/sdk";
import { describe, expect, it, vi } from "vitest";
import { getOpeningQuestion } from "./openingQuestion";

const opportunity = { opportunityId: "selected-opportunity", mrn: 100 };
const session = {
  counselingId: "existing-session",
  mrn: 100,
  opportunityId: "selected-opportunity",
};
const generated = {
  question_number: 1,
  question: "Test opening question?",
  rationale: "Test rationale.",
  target_barrier: "COST",
};
function setup(
  options: { mrn?: number | null; exact?: (typeof session)[]; history?: (typeof session)[] } = {},
) {
  const patient = { ...opportunity, mrn: options.mrn === undefined ? 100 : options.mrn };
  const fetchOne = vi.fn().mockResolvedValue(patient);
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce({ data: options.exact ?? [session] })
    .mockResolvedValue({ data: options.history ?? [] });
  const where = vi.fn(() => ({ fetchPage }));
  const executeFunction = vi.fn().mockResolvedValue(generated);
  const raw = vi.fn((resource: unknown) => {
    if (resource === SprxOpportunity) {return { fetchOne };}
    if (resource === SprxCounselingSession) {return { where };}
    if (resource === spRxOpeningQuestionGenerator) {return { executeFunction };}
    throw new Error("Unexpected resource: this flow must be read-only.");
  });
  return {
    client: raw as unknown as Client,
    patient,
    fetchOne,
    fetchPage,
    where,
    executeFunction,
    raw,
  };
}

describe("direct opening question generator", () => {
  it("calls the requested generator once with the selected opportunity and its real existing session", async () => {
    const mock = setup();
    expect(await getOpeningQuestion(mock.client, "selected-opportunity")).toEqual({
      questionNumber: 1,
      question: generated.question,
      rationale: generated.rationale,
      targetBarrier: "COST",
    });
    expect(mock.fetchOne).toHaveBeenCalledWith("selected-opportunity", {
      $select: ["opportunityId", "mrn"],
    });
    expect(mock.where).toHaveBeenCalledExactlyOnceWith({
      mrn: 100,
      opportunityId: "selected-opportunity",
    });
    expect(mock.executeFunction).toHaveBeenCalledExactlyOnceWith({
      spRxOpportunity: mock.patient,
      spRxCounselingSession: session,
    });
    expect(mock.raw.mock.calls.map(([resource]) => resource)).toEqual([
      SprxOpportunity,
      SprxCounselingSession,
      spRxOpeningQuestionGenerator,
    ]);
  });
  it("falls back only to the same patient's latest historical session", async () => {
    const historical = { ...session, opportunityId: "earlier-opportunity" };
    const mock = setup({ exact: [], history: [historical] });
    await getOpeningQuestion(mock.client, "selected-opportunity");
    expect(mock.where).toHaveBeenNthCalledWith(2, { mrn: 100 });
    expect(mock.executeFunction).toHaveBeenCalledWith({
      spRxOpportunity: mock.patient,
      spRxCounselingSession: historical,
    });
    expect(mock.fetchPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        $pageSize: 1,
        $orderBy: { sessionStartTimestamp: "desc", counselingDate: "desc", counselingId: "desc" },
      }),
    );
  });
  it("does not create a session or call the generator when the required existing session is absent", async () => {
    const mock = setup({ exact: [], history: [] });
    await expect(getOpeningQuestion(mock.client, "selected-opportunity")).rejects.toThrow(
      "no new session was created",
    );
    expect(mock.executeFunction).not.toHaveBeenCalled();
    expect(
      mock.raw.mock.calls.every(
        ([resource]) => resource === SprxOpportunity || resource === SprxCounselingSession,
      ),
    ).toBe(true);
  });
  it("rejects a counseling session belonging to another patient", async () => {
    const mock = setup({ exact: [{ ...session, mrn: 200 }] });
    await expect(getOpeningQuestion(mock.client, "selected-opportunity")).rejects.toThrow(
      "does not match",
    );
    expect(mock.executeFunction).not.toHaveBeenCalled();
  });
  it("requires a selection before querying anything", async () => {
    const mock = setup();
    await expect(getOpeningQuestion(mock.client, " ")).rejects.toThrow("Select a patient");
    expect(mock.raw).not.toHaveBeenCalled();
  });
  it("uses the current opportunity's MRN and fails clearly if it is missing", async () => {
    const mock = setup({ mrn: null });
    await expect(getOpeningQuestion(mock.client, "selected-opportunity")).rejects.toThrow("no MRN");
    expect(mock.where).not.toHaveBeenCalled();
    expect(mock.executeFunction).not.toHaveBeenCalled();
  });
  it("surfaces generator errors without retrying an AI call or generating substitute content", async () => {
    const mock = setup();
    mock.executeFunction.mockRejectedValue(new Error("Generator unavailable"));
    await expect(getOpeningQuestion(mock.client, "selected-opportunity")).rejects.toThrow(
      "Generator unavailable",
    );
    expect(mock.executeFunction).toHaveBeenCalledTimes(1);
  });
});
