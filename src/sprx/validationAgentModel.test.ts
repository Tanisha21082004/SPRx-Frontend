import { describe, expect, it } from "vitest";
import {
  agentErrorMessage,
  appendExchange,
  approvalTools,
  completedExchange,
  conversationParameters,
  formatConversationTime,
  requestedApproval,
  requestedApprovalCards,
  safeAgentHref,
  validationSuggestionPrompts,
} from "./validationAgentModel";
import { testAgent, testAgentResult } from "./validationAgentTestFixtures";

describe("existing validation agent conversation model", () => {
  it("uses the final read-only suggestion and replaces old or retracted labels without duplicate chips", () => {
    expect(validationSuggestionPrompts()[0]).toBe("Validate all open work items");
    expect(
      validationSuggestionPrompts([
        "  Show   work items awaiting validation?",
        "Mark the external fill candidated to lost",
        "Which conversions need review?",
      ]),
    ).toEqual(["Validate all open work items", "Which conversions need review?"]);
  });
  it("never shows Action cards for initial or read-only validation/report questions", () => {
    const answer =
      "Use [SPRx] Bulk Convert Patients or [SPRx] Bulk Close External Fills after review.";
    for (const question of [
      "",
      "validate all work items",
      "show work items awaiting validation",
      "how does [SPRx] Bulk Convert Patients work?",
      "do not close external fills",
    ]) {
      expect(requestedApprovalCards(question, answer)).toEqual([]);
    }
  });
  it("shows only the explicitly requested Action acknowledged by the agent", () => {
    const answer = "[SPRx] Bulk Convert Patients and [SPRx] Bulk Close External Fills";
    expect(requestedApprovalCards("mark the external fill candidated to lost", answer)).toEqual([
      "external",
    ]);
    expect(requestedApprovalCards("convert the internal fill candidated", answer)).toEqual([
      "convert",
    ]);
    expect(requestedApprovalCards("run [SPRx] Bulk Convert Patients", answer)).toEqual(["convert"]);
    expect(requestedApprovalCards("close external fills", "I am checking your request.")).toEqual(
      [],
    );
  });
  it("suppresses unavailable candidates even when the response mentions the Action name", () => {
    expect(
      requestedApprovalCards(
        "convert internal fills",
        "No internal fill candidate is currently available to convert using [SPRx] Bulk Convert Patients.",
      ),
    ).toEqual([]);
    expect(
      requestedApprovalCards(
        "close external fills",
        "No eligible external fill candidates for [SPRx] Bulk Close External Fills.",
      ),
    ).toEqual([]);
  });
  it("formats chat history timestamps like Mike without invalid dates", () => {
    const now = new Date(2026, 0, 2, 12);
    expect(formatConversationTime(new Date(2026, 0, 2, 10).toISOString(), now)).toContain(
      "Today at",
    );
    expect(formatConversationTime(new Date(2026, 0, 1, 10).toISOString(), now)).toContain(
      "Jan 1 at",
    );
    expect(formatConversationTime("invalid", now)).toBe("");
  });
  it("preserves the server Markdown and exact user message, and deduplicates saved trace IDs", () => {
    const exchange = completedExchange("validate all test work items\n", testAgentResult);
    const first = appendExchange(undefined, exchange);
    expect(first.exchanges[0].result.agentMarkdownResponse).toBe(
      testAgentResult.agentMarkdownResponse,
    );
    expect(first.exchanges[0].userInput.text).toBe("validate all test work items\n");
    expect(appendExchange(first, exchange).exchanges).toHaveLength(1);
  });
  it("keeps defaults and replays only matching READ_WRITE parameter updates for this session", () => {
    const agent = {
      ...testAgent,
      parameters: {
        scope: {
          access: "READ_WRITE" as const,
          parameterType: { type: "string" as const, defaultValue: "default" },
        },
        fixed: {
          access: "READ_ONLY" as const,
          parameterType: { type: "string" as const, defaultValue: "unchanged" },
        },
        selected: {
          access: "READ_WRITE" as const,
          parameterType: { type: "objectSet" as const, expectedObjectTypes: ["test-type"] },
        },
      },
    };
    const content = {
      exchanges: [
        completedExchange("test", {
          ...testAgentResult,
          parameterUpdates: {
            scope: { type: "string" as const, value: "updated" },
            fixed: { type: "string" as const, value: "do not use" },
            selected: { type: "objectSet" as const, value: "ri.object-set.main.object-set.test" },
            unknown: { type: "string" as const, value: "ignore" },
          },
        }),
      ],
    };
    const values = conversationParameters(agent, content);
    expect(values.scope).toEqual({ type: "string", value: "updated" });
    expect(values.fixed).toEqual({ type: "string", value: "unchanged" });
    expect(values.selected).toMatchObject({
      type: "objectSet",
      objectSet: { type: "reference", reference: "ri.object-set.main.object-set.test" },
    });
    expect(values).not.toHaveProperty("unknown");
  });
  it("recognizes only the two allowlisted approval tools; a trace never applies an Action", () => {
    expect(requestedApproval("[SPRx] Bulk Convert Patients")).toBe("convert");
    expect(requestedApproval("sprx-bulk-close-external-fills")).toBe("external");
    expect(requestedApproval("other action")).toBeNull();
    expect(
      approvalTools({
        id: "test",
        status: "COMPLETE",
        toolCallGroups: [
          {
            toolCalls: [
              {
                toolMetadata: { type: "ACTION", name: "[SPRx] Bulk Convert Patients" },
                input: { inputs: {} },
              },
              {
                toolMetadata: { type: "FUNCTION", name: "[SPRx] Bulk Close External Fills" },
                input: { inputs: {} },
              },
            ],
          },
        ],
      }),
    ).toEqual(["convert"]);
  });
  it.each([
    "javascript:alert(1)",
    "data:text/html,unsafe",
    "https://example.com/",
    "//example.com/path",
    "/\\example.com/path",
  ])("blocks unsafe or external agent link %s", (href) => {
    expect(safeAgentHref(href)).toBeUndefined();
  });
  it("allows same-enrollment links and anchor references", () => {
    expect(safeAgentHref("/workspace/test")).toBe(
      "https://tanisha.usw-22.palantirfoundry.com/workspace/test",
    );
    expect(safeAgentHref("#summary")).toBe("#summary");
  });
  it("provides setup and recovery errors without exposing raw server details", () => {
    expect(agentErrorMessage({ statusCode: 403, message: "private context" })).toContain(
      "AIP Agents read/write",
    );
    expect(agentErrorMessage({ errorName: "NoPublishedAgentVersion" })).toContain(
      "Publish a version",
    );
    expect(agentErrorMessage(new Error("private content"))).not.toContain("private content");
    expect(agentErrorMessage(new Error("timeout"))).toContain("Reload the conversation");
  });
});
