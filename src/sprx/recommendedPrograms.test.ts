import { describe, expect, it } from "vitest";
import type { SessionRow } from "./clinicianModel";
import { savedRecommendedPrograms } from "./recommendedPrograms";

const program = (name: string, confirmed = true) => ({
  program_id: `id-${name}`,
  program_name: name,
  benefit_summary: `${name} benefit`,
  eligibility_reason: `${name} eligible`,
  relevance_to_barrier: `${name} relevance`,
  eligibility_confirmed: confirmed,
});

function session(over: Partial<SessionRow>): SessionRow {
  return {
    counselingId: "c1",
    opportunityId: "o1",
    mrn: 1,
    outcome: "CONVERTED",
    counselingDate: null,
    startedAt: "2026-11-01T10:00:00Z",
    clinicianName: null,
    department: null,
    drugCounseled: null,
    declineReason: null,
    lapseReason: null,
    durationMinutes: null,
    turns: [],
    programRecommendationsJson: null,
    ...over,
  };
}

describe("savedRecommendedPrograms", () => {
  it("returns the confirmed programs shown in the pop-up", () => {
    const rows = [
      session({
        programRecommendationsJson: JSON.stringify([program("Copay Help"), program("Nope", false)]),
      }),
    ];
    expect(savedRecommendedPrograms(rows, "o1")).toEqual([
      {
        programId: "id-Copay Help",
        programName: "Copay Help",
        benefitSummary: "Copay Help benefit",
        eligibilityReason: "Copay Help eligible",
        relevanceToBarrier: "Copay Help relevance",
      },
    ]);
  });

  it("uses the newest session of that opportunity only", () => {
    const rows = [
      session({
        counselingId: "old",
        startedAt: "2026-10-01T10:00:00Z",
        programRecommendationsJson: JSON.stringify([program("Old")]),
      }),
      session({
        counselingId: "new",
        startedAt: "2026-11-05T10:00:00Z",
        programRecommendationsJson: JSON.stringify([program("New")]),
      }),
      session({
        counselingId: "other",
        opportunityId: "o2",
        startedAt: "2026-11-09T10:00:00Z",
        programRecommendationsJson: JSON.stringify([program("Other")]),
      }),
    ];
    expect(savedRecommendedPrograms(rows, "o1").map((p) => p.programName)).toEqual(["New"]);
  });

  it("returns an empty list for missing, blank or unreadable data", () => {
    expect(savedRecommendedPrograms([], "o1")).toEqual([]);
    expect(savedRecommendedPrograms([session({})], "o1")).toEqual([]);
    expect(savedRecommendedPrograms([session({ programRecommendationsJson: "  " })], "o1")).toEqual(
      [],
    );
    expect(
      savedRecommendedPrograms([session({ programRecommendationsJson: "not json" })], "o1"),
    ).toEqual([]);
    expect(
      savedRecommendedPrograms([session({ programRecommendationsJson: '{"a":1}' })], "o1"),
    ).toEqual([]);
  });
});
