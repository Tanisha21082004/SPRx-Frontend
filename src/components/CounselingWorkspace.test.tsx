import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { OpportunityRow } from "@/sprx/clinicianModel";
import type { GeneratedOpeningQuestion } from "@/sprx/openingQuestion";
import CounselingWorkspace from "./CounselingWorkspace";

vi.mock("@blueprintjs/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@blueprintjs/core")>();
  return {
    ...actual,
    Dialog: ({ children, title }: { children: ReactNode; title: string }) => (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ),
  };
});
const patient: OpportunityRow = {
  opportunityId: "synthetic-opportunity",
  appointmentId: null,
  firstName: "Alex",
  lastName: "Example",
  mrn: 12345,
  age: 50,
  sex: null,
  dateOfBirth: null,
  appointmentDate: null,
  appointmentTime: null,
  department: "Test department",
  providerName: null,
  appointmentType: null,
  conversionStatus: null,
  likelihoodScore: null,
  primaryBarrier: "COST",
  scoreRationale: null,
  barrierRationale: "Saved barrier",
  patientProfileSummary: "Saved briefing",
  primaryPayerName: "Test payer",
  insuranceType: "Test coverage",
  incomeBracket: null,
  medianHouseholdIncome: null,
  city: null,
  state: null,
  zipCode: null,
  fillGapsLast90Days: null,
  opportunityValue30Day: null,
  programs: [],
};
const question: GeneratedOpeningQuestion = {
  question: "Test returned question?",
  questionNumber: 1,
  rationale: "Test returned rationale",
  targetBarrier: "COST",
};
function render(options: { loading?: boolean; error?: string; empty?: boolean } = {}) {
  return renderToStaticMarkup(
    <CounselingWorkspace
      patient={patient}
      question={options.loading || options.error || options.empty ? null : question}
      loading={!!options.loading}
      error={options.error ?? null}
      onClose={vi.fn()}
    />,
  );
}

describe("simple counseling popup", () => {
  it("shows the selected patient's name and the four requested fields", () => {
    const html = render();
    for (const text of [
      "Alex Example",
      "Question 1",
      "Rationale",
      "Barrier",
      "Response",
      question.question,
      question.rationale,
      question.targetBarrier,
    ]) {
      expect(html).toContain(text);
    }
  });
  it("removes the sidebar, progress steps, briefing, session reference, and extra controls", () => {
    const html = render();
    for (const text of [
      "Selected patient",
      "Guided conversation",
      "Listen first",
      "Medication in focus",
      "View session reference",
      "End Session",
      "Clear draft",
      "Read saved patient briefing",
      "Test payer",
      "12345",
    ]) {
      expect(html).not.toContain(text);
    }
    expect(html).not.toContain("<aside");
  });
  it("keeps Submit disabled without a response or a connected submit handler", () => {
    const html = render();
    expect(html).toContain("Response is not saved until you submit.");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*?Submit/);
    expect(html).toContain('maxLength="4000"');
  });
  it("shows loading without any fabricated question", () => {
    const html = render({ loading: true });
    expect(html).toContain("Loading opening question");
    expect(html).not.toContain(question.question);
    expect(html).toMatch(/<textarea[^>]*disabled/);
  });
  it("surfaces the actual generator error", () => {
    const html = render({ error: "Generator unavailable" });
    expect(html).toContain("Generator unavailable");
    expect(html).toContain('role="alert"');
    expect(html).not.toContain(question.question);
  });
  it("does not substitute stored barrier or rationale for a missing generated question", () => {
    const html = render({ empty: true });
    expect(html).toContain("No question available.");
    expect(html).not.toContain("Saved barrier");
    expect(html).not.toContain("Saved briefing");
  });
  it("shows a same-session retry control after a creation or question failure", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={null}
        loading={false}
        error="The session was created, but the question failed."
        onClose={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(html).toContain("Retry");
    expect(html).toContain("Retry this same session request; do not create another session.");
    expect(html).toContain("Response is not saved until you submit.");
  });
  it("does not add a retry control to a successfully generated question", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={question}
        loading={false}
        error={null}
        onClose={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(html).not.toContain("Retry this same session request");
  });
  it("renders plain returned question text safely", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={{ ...question, question: "<script>unsafe</script>" }}
        loading={false}
        error={null}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
  it("keeps Submit disabled for a blank draft even when submitting is connected", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={question}
        loading={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
      />,
    );
    expect(html).toMatch(
      /<button[^>]*disabled[^>]*title="Save this response[^"]*"[^>]*>[\s\S]*?Submit/,
    );
  });
  it("shows the submission error with a same-turn Retry and locks the response", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={question}
        loading={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
        onRetrySubmit={vi.fn().mockResolvedValue(true)}
        submitError="Agent unavailable"
      />,
    );
    expect(html).toContain("Agent unavailable");
    expect(html).toContain("Continue this same response; it will not be submitted twice.");
    expect(html).toMatch(/<textarea[^>]*disabled/);
    expect(html).not.toMatch(/>Submit</);
    expect(html).toContain(question.question);
  });
  it("shows progress while a submission is in flight", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={question}
        loading={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={vi.fn().mockResolvedValue(true)}
        submitting
      />,
    );
    expect(html).toContain("Saving response and loading the next question");
    expect(html).toMatch(/<textarea[^>]*disabled/);
  });
});
