import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { OpportunityRow } from "@/sprx/clinicianModel";
import CounselingWorkspace from "./CounselingWorkspace";
import ProgramRecommendations from "./ProgramRecommendations";

vi.mock("@/sprx/useCounselingDecision", () => ({
  useCounselingDecision: () => ({
    choose: vi.fn(),
    retry: vi.fn(),
    pending: null,
    error: null,
    result: null,
    attempted: null,
  }),
}));
// Blueprint renders Dialogs in a portal; expose the props that reach the portal and dialog.
vi.mock("@blueprintjs/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@blueprintjs/core")>();
  return {
    ...actual,
    Dialog: ({
      children,
      title,
      className,
      portalClassName,
    }: {
      children: ReactNode;
      title: string;
      className?: string;
      portalClassName?: string;
    }) => (
      <div data-portal-class={portalClassName}>
        <div role="dialog" aria-label={title} className={className}>
          {children}
        </div>
      </div>
    ),
  };
});

const patient = {
  opportunityId: "OPP-1",
  firstName: "Alex",
  lastName: "Example",
  mrn: 12345,
  conversionStatus: "OPEN",
  programs: [],
} as unknown as OpportunityRow;

const DIALOG_CLASS = 'class="cq-dialog cd-light-dialog"';
const PORTAL_CLASS = 'data-portal-class="cd-light-portal"';

describe("clinician popups use the Sarah Chen green dialog theme", () => {
  it("Counseling Session dialog gets the light dialog and portal classes (no bp6-dark)", () => {
    const html = renderToStaticMarkup(
      <CounselingWorkspace
        patient={patient}
        question={{ question: "Q?", questionNumber: 1, rationale: "R", targetBarrier: "COST" }}
        loading={false}
        error={null}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain(DIALOG_CLASS);
    expect(html).toContain(PORTAL_CLASS);
    expect(html).not.toContain("bp6-dark");
    expect(html).not.toContain("aurora");
  });

  it("Program Recommendations dialog gets the light dialog and portal classes (no bp6-dark)", () => {
    const html = renderToStaticMarkup(
      <ProgramRecommendations
        patient={patient}
        recommendations={{ programs: [], narrative: "N" }}
        session={{ counselingId: "c-1", opportunityId: "OPP-1" }}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain(DIALOG_CLASS);
    expect(html).toContain(PORTAL_CLASS);
    expect(html).not.toContain("bp6-dark");
    expect(html).not.toContain("aurora");
  });
});

describe("light dialog CSS", () => {
  const css = readFileSync(new URL("./CounselingWorkspace.css", import.meta.url), "utf8");
  function ruleBody(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = css.matchAll(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g"));
    return Array.from(matches, (match) => match[1]).join("\n");
  }
  function fontSizeRem(selector: string): number {
    const match = /font-size:\s*([\d.]+)rem/.exec(ruleBody(selector));
    expect(match, `${selector} sets a rem font-size`).not.toBeNull();
    return Number(match?.[1]);
  }

  it("removes the dark aurora dialog theme", () => {
    expect(css).not.toContain("cd-aurora");
    expect(css).not.toContain("bp6-dark");
  });

  it("puts a white background and dark ink on the dialog root", () => {
    const root = ruleBody(".cq-dialog.cd-light-dialog.bp6-dialog");
    expect(root).toMatch(/background-color:\s*#ffffff/);
    expect(root).toMatch(/(?:^|\n)\s*color:\s*var\(--cdl-ink\)/);
    expect(root).toMatch(/--cdl-ink:\s*#1c2b26/);
    expect(root).toContain("border-radius: 24px");
  });

  it("styles a light textarea with a teal focus ring", () => {
    const textarea = ruleBody(".cq-dialog.cd-light-dialog .cq-response textarea");
    expect(textarea).toMatch(/background-color:\s*#ffffff/);
    expect(textarea).toMatch(/(?:^|\n)\s*color:\s*var\(--cdl-ink\)/);
    expect(css).toMatch(
      /\.cd-light-dialog \.cq-response textarea:focus,[^{]*\{[^}]*outline: 2px solid #0f7b5f/,
    );
  });

  it("uses teal primary for Submit / Opt-in and a rose outline for Opt-out", () => {
    const primary = ruleBody(
      ".cq-dialog.cd-light-dialog .bp6-button.bp6-intent-success,\n.cq-dialog.cd-light-dialog .bp6-button.bp6-outlined.bp6-intent-success",
    );
    expect(primary).toContain("background: #0f7b5f");
    expect(primary).toContain("border: 1px solid #0f7b5f");
    expect(primary).toContain("color: #ffffff");
    expect(css).toMatch(/bp6-intent-success:hover[^{]*\{[^}]*background: #0b4d3b/);
    const optOut = ruleBody(
      ".cq-dialog.cd-light-dialog .bp6-button.bp6-outlined.bp6-intent-danger",
    );
    expect(optOut).toContain("color: #a3263b");
    expect(optOut).toContain("background: #ffffff");
    expect(optOut).toContain("border: 1px solid #eab0ba");
  });

  it("meets the readability scale", () => {
    expect(fontSizeRem(".cq-dialog.cd-light-dialog .cq-field p")).toBeGreaterThanOrEqual(0.9375);
    expect(fontSizeRem(".cq-dialog.cd-light-dialog .cq-response textarea")).toBe(0.9375);
    expect(fontSizeRem(".cq-dialog.cd-light-dialog .bp6-button")).toBe(0.9375);
    expect(fontSizeRem(".cq-dialog.cd-light-dialog .cq-response small")).toBeGreaterThanOrEqual(
      0.8125,
    );
    expect(fontSizeRem(".cq-dialog.cd-light-dialog > .bp6-dialog-header .bp6-heading")).toBe(1.125);
  });
});
