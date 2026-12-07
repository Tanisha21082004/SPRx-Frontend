import type { Client } from "@osdk/client";
import {
  SprxAppointment,
  SprxCounselingSession,
  SprxOpportunity,
  spRxOpeningQuestionGenerator,
} from "@ac-healthcare-login-page/sdk";
import { describe, expect, it, vi } from "vitest";
import { type SessionStartRequest, createSessionAndOpeningQuestion } from "./sessionStart";

const id = "e7c1b6c2-475b-409f-8c64-6193f6390a51";
const opportunity = { opportunityId: "opp-A", appointmentId: "appt-A", mrn: 101 };
const appointment = { appointmentId: "appt-A", mrn: 101 };
const session = {
  counselingId: "COUN-2026-142",
  sessionStartRequestId: id,
  opportunityId: "opp-A",
  mrn: 101,
  clinicianId: "clinician-A",
};
const result = {
  question_number: 1,
  question: "Test question?",
  rationale: "Test rationale",
  target_barrier: "COST",
};
const request = (): SessionStartRequest => ({
  counselingId: id,
  opportunityId: "opp-A",
  appointmentId: "appt-A",
  clinicianId: "clinician-A",
  clinicianName: "Clinician Example",
  actionApplied: false,
});
const wait = async () => {};
function setup() {
  const readOpportunity = vi.fn().mockResolvedValue(opportunity);
  const readAppointment = vi.fn().mockResolvedValue(appointment);
  const readSession = vi.fn().mockResolvedValue({ data: [session] });
  const where = vi.fn((_filter: unknown) => ({ fetchPage: readSession }));
  const executeFunction = vi.fn().mockResolvedValue(result);
  const raw = vi.fn((resource: unknown) => {
    if (resource === SprxOpportunity) {return { fetchOne: readOpportunity };}
    if (resource === SprxAppointment) {return { fetchOne: readAppointment };}
    if (resource === SprxCounselingSession) {return { where };}
    if (resource === spRxOpeningQuestionGenerator) {return { executeFunction };}
    throw new Error("Unexpected resource");
  });
  const apply = vi.fn().mockResolvedValue(undefined);
  const onCreated = vi.fn();
  return {
    client: raw as unknown as Client,
    raw,
    readOpportunity,
    readAppointment,
    readSession,
    where,
    executeFunction,
    apply,
    onCreated,
  };
}

describe("create a fresh numbered session, then generate its opening question", () => {
  it("sends a UUID request token but returns the actual server-allocated counseling ID", async () => {
    const mock = setup();
    mock.executeFunction.mockImplementation(async () => {
      expect(mock.onCreated).toHaveBeenCalledTimes(1);
      return result;
    });
    const active = request();
    expect(
      await createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait),
    ).toEqual({
      counselingId: "COUN-2026-142",
      questionNumber: 1,
      question: result.question,
      rationale: result.rationale,
      targetBarrier: "COST",
    });
    expect(mock.apply).toHaveBeenCalledExactlyOnceWith({
      opportunity,
      appointment,
      counselingId: id,
      clinicianName: "Clinician Example",
    });
    expect(mock.where).toHaveBeenCalledWith({
      $or: [{ sessionStartRequestId: id }, { counselingId: id }],
    });
    expect(mock.readSession).toHaveBeenCalledWith({
      $pageSize: 2,
      $select: ["counselingId", "sessionStartRequestId", "opportunityId", "mrn", "clinicianId"],
    });
    expect(mock.executeFunction).toHaveBeenCalledExactlyOnceWith({
      spRxOpportunity: opportunity,
      spRxCounselingSession: session,
    });
    expect(active.actionApplied).toBe(true);
  });
  it("creates separate request tokens for separate deliberate starts", async () => {
    const mock = setup();
    const second = { ...request(), counselingId: "e7c1b6c2-475b-409f-8c64-6193f6390a52" };
    await createSessionAndOpeningQuestion(mock.client, request(), mock.apply, mock.onCreated, wait);
    mock.readSession.mockResolvedValue({
      data: [
        { ...session, counselingId: "COUN-2026-143", sessionStartRequestId: second.counselingId },
      ],
    });
    const created = await createSessionAndOpeningQuestion(
      mock.client,
      second,
      mock.apply,
      mock.onCreated,
      wait,
    );
    expect(created.counselingId).toBe("COUN-2026-143");
    expect(mock.apply).toHaveBeenCalledTimes(2);
    expect(mock.apply.mock.calls[0][0].counselingId).not.toBe(
      mock.apply.mock.calls[1][0].counselingId,
    );
  });
  it("polls only the exact request without repeating the write", async () => {
    const mock = setup();
    mock.readSession.mockResolvedValueOnce({ data: [] });
    await createSessionAndOpeningQuestion(mock.client, request(), mock.apply, mock.onCreated, wait);
    expect(mock.readSession).toHaveBeenCalledTimes(2);
    for (const [filter] of mock.where.mock.calls) {
      expect(filter).toEqual({ $or: [{ sessionStartRequestId: id }, { counselingId: id }] });
    }
    expect(mock.apply).toHaveBeenCalledTimes(1);
  });
  it("retains a successful create when the question fails and retries only the read and generator", async () => {
    const mock = setup();
    const active = request();
    mock.executeFunction.mockRejectedValueOnce(new Error("Question unavailable"));
    await expect(
      createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait),
    ).rejects.toThrow("Question unavailable");
    await createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait);
    expect(mock.apply).toHaveBeenCalledTimes(1);
    expect(mock.onCreated).toHaveBeenCalledTimes(1);
    expect(mock.executeFunction).toHaveBeenCalledTimes(2);
  });
  it("retains the same request after indexing timeout without falling back to old history", async () => {
    const mock = setup();
    const active = request();
    mock.readSession.mockRejectedValue(new Error("Not indexed"));
    await expect(
      createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait),
    ).rejects.toThrow("Use Retry");
    expect(active.actionApplied).toBe(true);
    expect(mock.readSession).toHaveBeenCalledTimes(9);
    expect(mock.executeFunction).not.toHaveBeenCalled();
    mock.readSession.mockResolvedValue({ data: [session] });
    await createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait);
    expect(mock.apply).toHaveBeenCalledTimes(1);
  });
  it("keeps the UUID if an action response fails so the backend can deduplicate that retry", async () => {
    const mock = setup();
    const active = request();
    mock.apply.mockRejectedValueOnce(new Error("Connection lost"));
    await expect(
      createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait),
    ).rejects.toThrow("Connection lost");
    expect(mock.readSession).not.toHaveBeenCalled();
    expect(mock.onCreated).not.toHaveBeenCalled();
    await createSessionAndOpeningQuestion(mock.client, active, mock.apply, mock.onCreated, wait);
    expect(mock.apply.mock.calls.map(([params]) => params.counselingId)).toEqual([id, id]);
  });
  it("still resolves a UUID session created before deployment", async () => {
    const mock = setup();
    mock.readSession.mockResolvedValue({
      data: [{ ...session, counselingId: id, sessionStartRequestId: undefined }],
    });
    const created = await createSessionAndOpeningQuestion(
      mock.client,
      request(),
      mock.apply,
      mock.onCreated,
      wait,
    );
    expect(created.counselingId).toBe(id);
  });
  it("rejects a session for another request instead of silently using it", async () => {
    const mock = setup();
    mock.readSession.mockResolvedValue({
      data: [{ ...session, sessionStartRequestId: "another-request" }],
    });
    await expect(
      createSessionAndOpeningQuestion(mock.client, request(), mock.apply, mock.onCreated, wait),
    ).rejects.toThrow("does not match");
    expect(mock.executeFunction).not.toHaveBeenCalled();
  });
  it("rejects ambiguous matches", async () => {
    const mock = setup();
    mock.readSession.mockResolvedValue({
      data: [session, { ...session, counselingId: "COUN-2026-143" }],
    });
    await expect(
      createSessionAndOpeningQuestion(mock.client, request(), mock.apply, mock.onCreated, wait),
    ).rejects.toThrow("multiple sessions");
    expect(mock.executeFunction).not.toHaveBeenCalled();
  });
  it("rejects a session associated with a different patient, opportunity, or clinician", async () => {
    for (const changed of [
      { mrn: 202 },
      { opportunityId: "opp-B" },
      { clinicianId: "clinician-B" },
    ]) {
      const mock = setup();
      mock.readSession.mockResolvedValue({ data: [{ ...session, ...changed }] });
      await expect(
        createSessionAndOpeningQuestion(mock.client, request(), mock.apply, mock.onCreated, wait),
      ).rejects.toThrow("does not match");
      expect(mock.executeFunction).not.toHaveBeenCalled();
    }
  });
  it("does not apply an action to a mismatched selected appointment", async () => {
    const mock = setup();
    mock.readOpportunity.mockResolvedValue({ ...opportunity, appointmentId: "appt-B" });
    await expect(
      createSessionAndOpeningQuestion(mock.client, request(), mock.apply, mock.onCreated, wait),
    ).rejects.toThrow("selected appointment");
    expect(mock.apply).not.toHaveBeenCalled();
  });
  it("requires authenticated clinician and selected appointment context before loading objects", async () => {
    const mock = setup();
    for (const changed of [{ clinicianId: "" }, { appointmentId: "" }]) {
      await expect(
        createSessionAndOpeningQuestion(
          mock.client,
          { ...request(), ...changed },
          mock.apply,
          mock.onCreated,
          wait,
        ),
      ).rejects.toThrow();
    }
    expect(mock.raw).not.toHaveBeenCalled();
  });
});
