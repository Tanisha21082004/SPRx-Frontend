import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type CounselingStep, submitCounselingTurn } from "./counselingSubmit";
import { useCounselingSubmit } from "./useCounselingSubmit";

vi.mock("@osdk/react", () => ({
  useOsdkClient: () => ({}),
  useOsdkAction: () => ({ applyAction: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn().mockResolvedValue(undefined) }),
}));
vi.mock("./useClinicianData", () => ({ SESSIONS_KEY: ["test-sessions"] }));
const refreshKpis = vi.hoisted(() => vi.fn());
vi.mock("./useRefreshExecutiveKpis", () => ({ useRefreshExecutiveKpis: () => refreshKpis }));
vi.mock("./counselingSubmit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./counselingSubmit")>()),
  submitCounselingTurn: vi.fn(),
}));

const question = {
  questionNumber: 1,
  question: "Synthetic question?",
  rationale: "Synthetic rationale",
  targetBarrier: "COST",
};
const next: CounselingStep = { kind: "question", question: { ...question, questionNumber: 2 } };

function controls() {
  let value: ReturnType<typeof useCounselingSubmit> | undefined;
  function Harness() {
    value = useCounselingSubmit({ counselingId: "session-A", opportunityId: "opp-A" }, question);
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
  vi.mocked(submitCounselingTurn).mockResolvedValue(next);
});

describe("Submit click guard", () => {
  it("ignores a second click while the first submission is in flight", async () => {
    let finish: ((step: CounselingStep) => void) | undefined;
    vi.mocked(submitCounselingTurn).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const hook = controls();
    const first = hook.submit("Synthetic answer");
    expect(await hook.submit("Synthetic answer")).toBe(false);
    expect(submitCounselingTurn).toHaveBeenCalledTimes(1);
    finish?.(next);
    expect(await first).toBe(true);
  });
  it("uses a new turnId for each new submission", async () => {
    const hook = controls();
    await hook.submit("Answer one");
    await hook.submit("Answer two");
    const [a, b] = vi.mocked(submitCounselingTurn).mock.calls;
    expect(a[1].turnId).not.toBe(b[1].turnId);
    expect(a[1]).toMatchObject({ counselingId: "session-A", questionNumber: 1, barrier: "COST" });
  });
  it("retries the same stored request (same turnId and payload) after a failure", async () => {
    vi.mocked(submitCounselingTurn).mockRejectedValueOnce(new Error("Agent unavailable"));
    const hook = controls();
    expect(await hook.submit("Synthetic answer")).toBe(false);
    expect(await hook.retry()).toBe(true);
    const [a, b] = vi.mocked(submitCounselingTurn).mock.calls;
    expect(b[1]).toBe(a[1]);
    expect(b[1].turnId).toBe(a[1].turnId);
    expect(b[1].response).toBe("Synthetic answer");
  });
  it("does not run Retry without a failed submission", async () => {
    expect(await controls().retry()).toBe(false);
    expect(submitCounselingTurn).not.toHaveBeenCalled();
  });
});

describe("executive KPI refresh after Submit", () => {
  const complete: CounselingStep = {
    kind: "complete",
    recommendations: { programs: [], narrative: "Synthetic narrative" },
  };
  it("refreshes once when the submission completes the session", async () => {
    vi.mocked(submitCounselingTurn).mockResolvedValueOnce(complete);
    expect(await controls().submit("Synthetic answer")).toBe(true);
    expect(refreshKpis).toHaveBeenCalledTimes(1);
  });
  it("does not refresh while the session is still asking questions", async () => {
    expect(await controls().submit("Synthetic answer")).toBe(true);
    expect(refreshKpis).not.toHaveBeenCalled();
  });
  it("does not refresh when the submission fails", async () => {
    vi.mocked(submitCounselingTurn).mockRejectedValueOnce(new Error("Agent unavailable"));
    expect(await controls().submit("Synthetic answer")).toBe(false);
    expect(refreshKpis).not.toHaveBeenCalled();
  });
});
