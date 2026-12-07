import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTERS,
  type OpportunityRow,
  buildNotifications,
  computeKpis,
  departmentBreakdown,
  filterAppointments,
  hasSavedScore,
  humanizeKey,
  isCounselingComplete,
  likelihoodCategory,
  normalizeScore,
  outcomeBreakdown,
  parseMetrics,
  parseProgram,
  parseScoreInput,
  pickPrescription,
  searchOpportunities,
  sortAppointments,
  splitBullets,
  toDateOnly,
} from "./clinicianModel";

function row(overrides: Partial<OpportunityRow>): OpportunityRow {
  return {
    opportunityId: "OPP-1",
    appointmentId: "APT-1",
    firstName: "Test",
    lastName: "Patient",
    mrn: 1001,
    age: 60,
    sex: null,
    dateOfBirth: null,
    appointmentDate: "2026-11-02",
    appointmentTime: "09:00",
    department: "Cardiology",
    providerName: "Dr. A",
    appointmentType: null,
    conversionStatus: "OPEN",
    likelihoodScore: null,
    primaryBarrier: null,
    scoreRationale: null,
    barrierRationale: null,
    patientProfileSummary: null,
    primaryPayerName: null,
    insuranceType: null,
    incomeBracket: null,
    medianHouseholdIncome: null,
    city: null,
    state: null,
    zipCode: null,
    fillGapsLast90Days: null,
    opportunityValue30Day: null,
    programs: [],
    ...overrides,
  };
}

describe("likelihood scoring helpers", () => {
  it("preserves the scoring action's 0-100 values without rescaling", () => {
    expect(normalizeScore(38)).toBe(38);
    expect(normalizeScore(0)).toBe(0);
    expect(normalizeScore(1)).toBe(1);
    expect(normalizeScore(100)).toBe(100);
    expect(normalizeScore(0.82)).toBe(0.82);
    expect(normalizeScore(null)).toBeNull();
    expect(normalizeScore(Number.NaN)).toBeNull();
    expect(normalizeScore(Infinity)).toBeNull();
    expect(normalizeScore(-1)).toBeNull();
    expect(normalizeScore(101)).toBeNull();
  });

  it("bands scores and reports unscored opportunities", () => {
    expect(likelihoodCategory(90)).toBe("High");
    expect(likelihoodCategory(1)).toBe("Low");
    expect(likelihoodCategory(55)).toBe("Medium");
    expect(likelihoodCategory(12)).toBe("Low");
    expect(likelihoodCategory(null)).toBe("Not scored");
  });

  it("reuses a saved score and only needs scoring when none exists", () => {
    expect(hasSavedScore(row({ likelihoodScore: 0.4 }))).toBe(true);
    expect(hasSavedScore(row({ likelihoodScore: null }))).toBe(false);
  });

  it("accepts typed scores from 0 to 100 and rejects everything else", () => {
    expect(parseScoreInput(" 38 ")).toBe(38);
    expect(parseScoreInput("0.72")).toBe(0.72);
    expect(parseScoreInput("")).toBeNull();
    expect(parseScoreInput("abc")).toBeNull();
    expect(parseScoreInput("101")).toBeNull();
    expect(parseScoreInput("-1")).toBeNull();
  });
});

describe("appointments table", () => {
  const rows = [
    row({
      opportunityId: "A",
      firstName: "Ana",
      department: "Cardiology",
      appointmentDate: "2026-11-02",
    }),
    row({
      opportunityId: "B",
      firstName: "Ben",
      department: "Oncology",
      appointmentDate: "2026-10-26",
      conversionStatus: "CLOSED",
    }),
    row({ opportunityId: "C", firstName: "Cy", department: "Oncology", appointmentDate: null }),
  ];

  it("searches by name, MRN and id", () => {
    expect(
      filterAppointments(rows, { ...EMPTY_FILTERS, q: "ana" }).map((r) => r.opportunityId),
    ).toEqual(["A"]);
    expect(filterAppointments(rows, { ...EMPTY_FILTERS, q: "1001" })).toHaveLength(3);
  });

  it("combines department, status and date filters", () => {
    const ids = (filters: Partial<typeof EMPTY_FILTERS>): string[] =>
      filterAppointments(rows, { ...EMPTY_FILTERS, ...filters }).map((r) => r.opportunityId);
    expect(ids({ department: "Oncology" })).toEqual(["B", "C"]);
    expect(ids({ status: "CLOSED" })).toEqual(["B"]);
    expect(ids({ from: "2026-11-01" })).toEqual(["A"]);
    expect(ids({ to: "2026-10-30" })).toEqual(["B"]);
  });

  it("sorts in both directions, keeping undated rows last when ascending by date", () => {
    expect(sortAppointments(rows, "date", "asc").map((r) => r.opportunityId)).toEqual([
      "B",
      "A",
      "C",
    ]);
    expect(sortAppointments(rows, "patient", "desc").map((r) => r.opportunityId)).toEqual([
      "C",
      "B",
      "A",
    ]);
  });

  it("ranks global search results by prefix match and caps them", () => {
    const found = searchOpportunities(
      [
        row({ opportunityId: "X", firstName: "Maria" }),
        row({ opportunityId: "Y", firstName: "Amaris" }),
      ],
      "mar",
      1,
    );
    expect(found.map((r) => r.opportunityId)).toEqual(["X"]);
    expect(searchOpportunities(rows, "   ")).toEqual([]);
  });
});

describe("dashboard aggregates", () => {
  it("counts open and upcoming opportunities and derives the conversion rate from final outcomes", () => {
    const kpis = computeKpis(
      [row({}), row({ appointmentDate: "2026-10-01" }), row({ conversionStatus: "CLOSED" })],
      [
        { outcome: "CONVERTED" },
        { outcome: "CONVERTED" },
        { outcome: "DECLINED" },
        { outcome: "IN_PROGRESS" },
      ],
      "2026-10-28",
    );
    expect(kpis).toEqual({
      openOpportunities: 2,
      upcomingAppointments: 2,
      conversions: 2,
      declines: 1,
      conversionRate: 2 / 3,
    });
  });

  it("returns a null rate when nothing has a final outcome", () => {
    expect(computeKpis([], [], "2026-10-28").conversionRate).toBeNull();
  });

  it("breaks counts down by outcome and department", () => {
    expect(outcomeBreakdown([{ outcome: "A" }, { outcome: "B" }, { outcome: "A" }])[0]).toEqual({
      outcome: "A",
      count: 2,
    });
    expect(departmentBreakdown([row({}), row({}), row({ department: null })])).toEqual([
      { department: "Cardiology", count: 2 },
      { department: "Unassigned", count: 1 },
    ]);
  });

  it("builds notifications only from real conditions", () => {
    expect(buildNotifications([], [], "2026-10-28")).toEqual([]);
    const items = buildNotifications(
      [row({ appointmentDate: "2026-10-28" })],
      [{ outcome: "IN_PROGRESS" }],
      "2026-10-28",
    );
    expect(items.map((i) => i.id)).toEqual(["today", "unscored", "in-progress"]);
  });
});

describe("counseling & prescriptions", () => {
  it("is complete only after a final outcome", () => {
    expect(isCounselingComplete([{ outcome: "IN_PROGRESS" }])).toBe(false);
    expect(isCounselingComplete([{ outcome: "NO_ANSWER" }])).toBe(false);
    expect(isCounselingComplete([{ outcome: "CONVERTED" }])).toBe(true);
    expect(isCounselingComplete([{ outcome: "DECLINED" }])).toBe(true);
  });

  const tecfidera = { drugName: "Dimethyl Fumarate", drugBrand: "Tecfidera" };
  const imbruvica = { drugName: "Ibrutinib", drugBrand: "Imbruvica" };

  it("matches the drug for conversion by name or brand", () => {
    expect(pickPrescription([tecfidera, imbruvica], "ibrutinib")).toBe(imbruvica);
    expect(pickPrescription([tecfidera, imbruvica], "Tecfidera")).toBe(tecfidera);
  });

  it("uses a sole prescription but never guesses between several", () => {
    expect(pickPrescription([tecfidera], null)).toBe(tecfidera);
    expect(pickPrescription([tecfidera, imbruvica], null)).toBeNull();
    expect(pickPrescription([tecfidera, imbruvica], "Unknown drug")).toBeNull();
  });
});

describe("stored text helpers", () => {
  it("shows program names instead of raw JSON", () => {
    expect(
      parseProgram(
        '{"program_id":"P2","program_name":"Discount","note":"Lower cost","active":true}',
      ),
    ).toEqual({ title: "Discount", active: true, details: ["Lower cost"] });
    expect(parseProgram("Plain program").title).toBe("Plain program");
  });

  it("labels stored metrics without inventing keys", () => {
    expect(parseMetrics('{"gap_count_90d":5,"total_fills":1,"nested":{"a":1}}')).toEqual([
      { label: "Gap count 90d", value: "5" },
      { label: "Total fills", value: "1" },
    ]);
    expect(parseMetrics(null)).toEqual([]);
    expect(humanizeKey("avg_gap_days")).toBe("Avg gap days");
  });

  it("drops blank lines and bullet markers", () => {
    expect(splitBullets("• First point\n\n- Second point\n  * Third")).toEqual([
      "First point",
      "Second point",
      "Third",
    ]);
  });

  it("keeps only the calendar date", () => {
    expect(toDateOnly("2026-11-02T00:00:00Z")).toBe("2026-11-02");
    expect(toDateOnly(null)).toBeNull();
  });
});
