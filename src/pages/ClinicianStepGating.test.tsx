import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OpportunityRow } from "@/sprx/clinicianModel";
import { OpportunityPanel } from "./ClinicianDashboard";

const pending = vi.hoisted(() => ({ summary: false, score: false, counseling: false }));

const query = (value: unknown) => ({
  data: value,
  isPending: false,
  isError: false,
  isSuccess: true,
  error: null,
  refetch: () => undefined,
});

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ appUser: { displayName: "Test Clinician" } }),
}));
vi.mock("react-router-dom", () => ({ Link: () => null }));
vi.mock("@/sprx/useClinicianData", () => ({
  useOpportunities: () => query([]),
  useSessions: () => query([]),
  useWorkItems: () => query([]),
  useAppointmentDrug: () => query(null),
  usePatientPrescriptions: () => query([]),
  usePatientSessions: () => query([]),
}));
vi.mock("@/components/WorkItemsTable", () => ({ default: () => null }));
vi.mock("@/components/CounselingWorkspace", () => ({ default: () => null }));
vi.mock("@/components/ProgramRecommendations", () => ({ default: () => null }));
vi.mock("@/sprx/useCounselingSubmit", () => ({ useCounselingSubmit: () => ({}) }));
vi.mock("@/sprx/useLikelihoodScore", () => ({
  useLikelihoodScore: () => ({ isPending: pending.score }),
}));
vi.mock("@/sprx/useProfileSummary", () => ({
  useProfileSummary: () => ({ isPending: pending.summary }),
}));
vi.mock("@/sprx/useStartCounseling", () => ({
  useStartCounseling: () => ({ isPending: pending.counseling }),
}));

function row(overrides: Partial<OpportunityRow>): OpportunityRow {
  return {
    opportunityId: "o1",
    conversionStatus: "OPEN",
    firstName: "Pat",
    lastName: "Lee",
    mrn: 1001,
    appointmentId: "APT1",
    patientProfileSummary: null,
    likelihoodScore: null,
    programs: [],
    ...overrides,
  } as OpportunityRow;
}

function render(r: OpportunityRow): string {
  return renderToStaticMarkup(<OpportunityPanel row={r} onWorkspaceOpenChange={() => undefined} />);
}

/** Returns the opening <button> tag for the button containing the given label. */
function buttonTag(html: string, label: string): string {
  const buttons = Array.from(html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g), (m) => m[0]);
  const match = buttons.find((b) => b.includes(label));
  expect(match, `button "${label}"`).toBeDefined();
  return match!.match(/<button[^>]*>/)![0];
}

const SUMMARY = "Generate Patient Profile Summary";
const SCORE = "Calculate Likelihood Score";
const START = "Start Counseling for Pat Lee";

describe("Clinician patient panel step gating", () => {
  beforeEach(() => {
    pending.summary = false;
    pending.score = false;
    pending.counseling = false;
  });

  it("disables score and counseling with hints when no summary is saved", () => {
    const html = render(row({}));
    expect(buttonTag(html, SUMMARY)).not.toContain("disabled");
    const score = buttonTag(html, SCORE);
    expect(score).toContain('disabled=""');
    expect(score).toContain('aria-describedby="cd-score-hint-o1"');
    const start = buttonTag(html, START);
    expect(start).toContain('disabled=""');
    expect(start).toContain('aria-describedby="cd-start-hint-o1"');
    expect(html).toContain(
      '<p id="cd-score-hint-o1" class="cd-muted cd-step-hint">Generate the patient profile summary first.</p>',
    );
    expect(html).toContain(
      '<p id="cd-start-hint-o1" class="cd-muted cd-step-hint">Generate the patient profile summary first.</p>',
    );
  });

  it("treats a whitespace summary as missing", () => {
    const html = render(row({ patientProfileSummary: "   ", likelihoodScore: 70 }));
    expect(buttonTag(html, "Recalculate Likelihood Score")).toContain('disabled=""');
    expect(buttonTag(html, START)).toContain('disabled=""');
  });

  it("enables score but keeps counseling gated on the score", () => {
    const html = render(row({ patientProfileSummary: "Saved summary" }));
    const score = buttonTag(html, SCORE);
    expect(score).not.toContain("disabled");
    expect(score).not.toContain("aria-describedby");
    expect(html).not.toContain("cd-score-hint-o1");
    expect(buttonTag(html, START)).toContain('disabled=""');
    expect(html).toContain(
      '<p id="cd-start-hint-o1" class="cd-muted cd-step-hint">Calculate the likelihood score first.</p>',
    );
  });

  it("enables counseling immediately when summary and score are already saved", () => {
    const html = render(row({ patientProfileSummary: "Saved summary", likelihoodScore: 64 }));
    const start = buttonTag(html, START);
    expect(start).not.toContain("disabled");
    expect(start).not.toContain("aria-describedby");
    expect(html).not.toContain("cd-step-hint");
  });

  it("disables score and counseling while the summary is generating", () => {
    pending.summary = true;
    const html = render(row({ patientProfileSummary: "Saved summary", likelihoodScore: 64 }));
    expect(buttonTag(html, "Generating Summary")).toContain('disabled=""');
    expect(buttonTag(html, "Recalculate Likelihood Score")).toContain('disabled=""');
    expect(buttonTag(html, START)).toContain('disabled=""');
  });

  it("disables counseling while the score is calculating", () => {
    pending.score = true;
    const html = render(row({ patientProfileSummary: "Saved summary", likelihoodScore: 64 }));
    expect(buttonTag(html, SUMMARY)).not.toContain("disabled");
    expect(buttonTag(html, START)).toContain('disabled=""');
  });

  it("keeps the missing MRN rule", () => {
    const html = render(
      row({ mrn: null, patientProfileSummary: "Saved summary", likelihoodScore: 64 }),
    );
    expect(buttonTag(html, START)).toContain('disabled=""');
  });
});
