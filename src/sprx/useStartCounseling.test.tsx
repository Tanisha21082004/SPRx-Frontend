import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GeneratedOpeningQuestion } from "./openingQuestion";
import { createSessionAndOpeningQuestion } from "./sessionStart";
import { useStartCounseling } from "./useStartCounseling";

const stateWrites = vi.hoisted(() => [] as unknown[]);
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    // The server-rendered harness cannot rerender; capture writes to verify the
    // active session uses the server ID rather than the UUID request token.
    useState: (initial: unknown) => [initial, (value: unknown) => stateWrites.push(value)],
  };
});
const authState = vi.hoisted(() => ({ id: "clinician-A" }));
vi.mock("@osdk/react", () => ({
  useOsdkClient: () => ({}),
  useOsdkAction: () => ({ applyAction: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn().mockResolvedValue(undefined) }),
}));
vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    foundryUser: { id: authState.id, givenName: "Test", familyName: "Clinician" },
  }),
}));
vi.mock("./useClinicianData", () => ({ SESSIONS_KEY: ["test-sessions"] }));
vi.mock("./auditLog", () => ({ useAuditLog: () => () => undefined }));
vi.mock("./sessionStart", () => ({ createSessionAndOpeningQuestion: vi.fn() }));
const refreshKpis = vi.hoisted(() => vi.fn());
vi.mock("./useRefreshExecutiveKpis", () => ({ useRefreshExecutiveKpis: () => refreshKpis }));
const answer: GeneratedOpeningQuestion & { counselingId: string } = {
  counselingId: "COUN-2026-142",
  questionNumber: 1,
  question: "Test?",
  rationale: "Test rationale",
  targetBarrier: "COST",
};

function controls() {
  let value: ReturnType<typeof useStartCounseling> | undefined;
  function Harness() {
    value = useStartCounseling({ opportunityId: "opp-A", appointmentId: "appt-A" });
    return null;
  }
  renderToStaticMarkup(<Harness />);
  if (!value) {
    throw new Error("Hook was not rendered");
  }
  return value;
}

beforeEach(() => {
  vi.clearAllMocks();
  stateWrites.length = 0;
  authState.id = "clinician-A";
  vi.mocked(createSessionAndOpeningQuestion).mockResolvedValue(answer);
});

describe("Start click request guard", () => {
  it("retains the returned COUN ID for subsequent session actions, not the UUID token", async () => {
    await controls().start();
    expect(stateWrites).toContainEqual({ counselingId: "COUN-2026-142", opportunityId: "opp-A" });
    const token = vi.mocked(createSessionAndOpeningQuestion).mock.calls[0][1].counselingId;
    expect(token).not.toBe(answer.counselingId);
    expect(stateWrites).not.toContainEqual({ counselingId: token, opportunityId: "opp-A" });
  });
  it("ignores a rapid double-click while the first request is in flight", async () => {
    let finish: ((value: typeof answer) => void) | undefined;
    vi.mocked(createSessionAndOpeningQuestion).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const hook = controls();
    const first = hook.start();
    await hook.start();
    expect(createSessionAndOpeningQuestion).toHaveBeenCalledTimes(1);
    finish?.(answer);
    await first;
  });
  it("generates a new UUID for each new successful Start click", async () => {
    const hook = controls();
    await hook.start();
    await hook.start();
    const [first, second] = vi.mocked(createSessionAndOpeningQuestion).mock.calls;
    expect(first[1].counselingId).not.toBe(second[1].counselingId);
    expect(first[1].opportunityId).toBe("opp-A");
    expect(second[1].appointmentId).toBe("appt-A");
  });
  it("retains the same request UUID for a failed start's explicit retry", async () => {
    vi.mocked(createSessionAndOpeningQuestion).mockRejectedValueOnce(new Error("Question failed"));
    const hook = controls();
    await hook.start();
    await hook.start();
    const [first, second] = vi.mocked(createSessionAndOpeningQuestion).mock.calls;
    expect(first[1]).toBe(second[1]);
    expect(first[1].counselingId).toBe(second[1].counselingId);
  });
  it("does not start a request without authenticated clinician identity", async () => {
    authState.id = "";
    await controls().start();
    expect(createSessionAndOpeningQuestion).not.toHaveBeenCalled();
  });
});

describe("executive KPI refresh after Start", () => {
  it("refreshes once after the session is created", async () => {
    vi.mocked(createSessionAndOpeningQuestion).mockImplementationOnce(
      async (_client, _request, _apply, onCreated) => {
        onCreated();
        return answer;
      },
    );
    await controls().start();
    expect(refreshKpis).toHaveBeenCalledTimes(1);
  });
  it("does not refresh when the session could not be created", async () => {
    vi.mocked(createSessionAndOpeningQuestion).mockRejectedValueOnce(new Error("Start failed"));
    await controls().start();
    expect(refreshKpis).not.toHaveBeenCalled();
  });
});
