import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OpportunityRow } from "./clinicianModel";
import { calculateAndReadAssessment } from "./likelihoodGeneration";
import { useLikelihoodScore } from "./useLikelihoodScore";

vi.mock("@osdk/react", () => ({
  useOsdkClient: () => ({}),
  useOsdkAction: () => ({ applyAction: vi.fn() }),
}));
vi.mock("./useClinicianData", () => ({ usePatchOpportunity: () => vi.fn() }));
vi.mock("./likelihoodGeneration", () => ({ calculateAndReadAssessment: vi.fn() }));
const refreshKpis = vi.hoisted(() => vi.fn());
vi.mock("./useRefreshExecutiveKpis", () => ({ useRefreshExecutiveKpis: () => refreshKpis }));

const row = { opportunityId: "opp-A" } as OpportunityRow;

function controls() {
  let value: ReturnType<typeof useLikelihoodScore> | undefined;
  function Harness() {
    value = useLikelihoodScore(row);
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
});

describe("executive KPI refresh after likelihood scoring", () => {
  it("refreshes once after the score is generated and saved", async () => {
    vi.mocked(calculateAndReadAssessment).mockResolvedValueOnce({
      opportunityId: "opp-A",
      assessment: {
        likelihoodScore: 70,
        scoreRationale: "Synthetic",
        primaryBarrier: "COST",
        barrierRationale: "Synthetic",
      },
      status: "refreshed",
    });
    await controls().calculate();
    expect(refreshKpis).toHaveBeenCalledTimes(1);
  });
  it("does not refresh when scoring fails", async () => {
    vi.mocked(calculateAndReadAssessment).mockRejectedValueOnce(new Error("Scoring failed"));
    await controls().calculate();
    expect(refreshKpis).not.toHaveBeenCalled();
  });
});
