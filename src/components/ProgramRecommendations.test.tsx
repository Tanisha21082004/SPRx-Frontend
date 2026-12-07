import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OpportunityRow } from "@/sprx/clinicianModel";
import type { useCounselingDecision } from "@/sprx/useCounselingDecision";
import ProgramRecommendations, {
  DECLINED_MESSAGE,
  WORK_ITEM_CREATED_MESSAGE,
} from "./ProgramRecommendations";

type DecisionState = ReturnType<typeof useCounselingDecision>;
const state = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/sprx/useCounselingDecision", () => ({
  useCounselingDecision: () => state.current,
}));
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

function decision(overrides: Partial<DecisionState> = {}): DecisionState {
  return {
    choose: vi.fn(),
    retry: vi.fn(),
    pending: null,
    error: null,
    result: null,
    kpiSync: "idle",
    attempted: null,
    ...overrides,
  };
}

const patient = {
  opportunityId: "OPP-1001",
  firstName: "Morgan",
  lastName: "Reyes",
  conversionStatus: "OPEN",
} as OpportunityRow;
const session = { counselingId: "session-synthetic", opportunityId: "OPP-1001" };
const recommendations = {
  narrative: "Synthetic narrative",
  programs: [
    {
      programId: "prog-1",
      programName: "Synthetic Copay Card",
      benefitSummary: "Lowers copay",
      eligibilityReason: "Commercial coverage",
      relevanceToBarrier: "Addresses cost",
    },
  ],
};

function render(row: OpportunityRow = patient): string {
  return renderToStaticMarkup(
    <ProgramRecommendations
      patient={row}
      recommendations={recommendations}
      session={session}
      onClose={vi.fn()}
    />,
  );
}

const button = (html: string, label: string) =>
  html.match(new RegExp(`<button[^>]*>(?:(?!</button>)[\\s\\S])*?${label}`))?.[0] ?? "";

beforeEach(() => {
  state.current = decision();
});

describe("program recommendations popup", () => {
  it.each([
    ["pending", "Updating executive KPIs"],
    ["success", "Executive KPIs updated."],
    ["error", "Previously calculated figures may still be shown"],
  ] as const)("shows the %s KPI sync state separately from conversion success", (kpiSync, text) => {
    state.current = decision({ result: { kind: "OPT_OUT" }, kpiSync });
    const html = render();
    expect(html).toContain(DECLINED_MESSAGE);
    expect(html).toContain(text);
    if (kpiSync === "error") {
      expect(html).toContain("do not repeat the patient conversion");
      expect(html).not.toContain(">Retry<");
    }
  });

  it("lists saved programs and the narrative", () => {
    const html = render();
    for (const text of [
      "Program Recommendations",
      "Morgan Reyes",
      "Synthetic Copay Card",
      "Lowers copay",
      "Commercial coverage",
      "Addresses cost",
      "Synthetic narrative",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("Selection is not saved yet");
  });
  it("shows an empty state when no programs were confirmed", () => {
    const html = renderToStaticMarkup(
      <ProgramRecommendations
        patient={patient}
        recommendations={{ programs: [], narrative: "" }}
        session={session}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain("No eligible programs were confirmed for this patient.");
  });
  it("enables Opt-in and Opt-out for an open opportunity", () => {
    const html = render();
    expect(button(html, "Opt-in")).not.toContain("disabled");
    expect(button(html, "Opt-out")).not.toContain("disabled");
  });
  it("shows a short confirmation instead of a Work Item card after Opt-in", () => {
    state.current = decision({
      attempted: "OPT_IN",
      result: { kind: "OPT_IN", workItemId: "11111111-2222-4333-8444-555555555555" },
    });
    const html = render({ ...patient, conversionStatus: "CONVERTED" });
    expect(WORK_ITEM_CREATED_MESSAGE).toBe(
      "Work Item created. It is listed under Work Items on the dashboard.",
    );
    expect(html).toContain(WORK_ITEM_CREATED_MESSAGE);
    for (const text of [
      "Work Item Created — Prescription Transition Required",
      "Action 1",
      "Action 2",
      "Linked to",
      "M.R.",
      "11111111-2222-4333-8444-555555555555",
      "Opportunity already",
    ]) {
      expect(html).not.toContain(text);
    }
    expect(button(html, "Opt-in")).toContain("disabled");
    expect(button(html, "Opt-out")).toContain("disabled");
  });
  it("shows the declined message and disables both buttons after Opt-out", () => {
    state.current = decision({ attempted: "OPT_OUT", result: { kind: "OPT_OUT" } });
    const html = render({ ...patient, conversionStatus: "DECLINED" });
    expect(html).toContain(DECLINED_MESSAGE);
    expect(button(html, "Opt-in")).toContain("disabled");
    expect(button(html, "Opt-out")).toContain("disabled");
  });
  it("shows the error with Retry and keeps the decision buttons locked", () => {
    state.current = decision({ attempted: "OPT_IN", error: new Error("Synthetic failure") });
    const html = render();
    expect(html).toContain("Synthetic failure");
    expect(button(html, "Retry")).not.toContain("disabled");
    expect(button(html, "Opt-in")).toContain("disabled");
    expect(button(html, "Opt-out")).toContain("disabled");
  });
  it("disables both buttons when the opportunity was already decided", () => {
    const html = render({ ...patient, conversionStatus: "DECLINED" });
    expect(html).toContain("Opportunity already DECLINED.");
    expect(button(html, "Opt-in")).toContain("disabled");
    expect(button(html, "Opt-out")).toContain("disabled");
  });
});

  it.each(["pending", "success", "error"] as const)("does not show the %s executive KPI message after provisional Opt-in", (kpiSync) => {
    state.current = decision({ result: { kind: "OPT_IN", workItemId: "wi-test" }, kpiSync });
    const html = render();
    expect(html).toContain(WORK_ITEM_CREATED_MESSAGE);
    expect(html).not.toContain("Updating executive KPIs");
    expect(html).not.toContain("Executive KPIs updated");
    expect(html).not.toContain("Previously calculated figures");
  });
