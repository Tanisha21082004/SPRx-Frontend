import { type ReactElement, type ReactNode, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ValidationAgentController } from "@/sprx/useValidationAgent";
import {
  testAgent,
  testAgentController,
  testAgentResult,
  testSession,
} from "@/sprx/validationAgentTestFixtures";
import { AgentMarkdown, ValidationAssistant } from "./ValidationAssistant";

const state = vi.hoisted(() => ({
  value: undefined as ValidationAgentController | undefined,
  slots: [] as unknown[],
  cursor: 0,
}));
vi.mock("@/sprx/useValidationAgent", () => ({ useValidationAgent: () => state.value }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => {
    const index = state.cursor++;
    if (!(index in state.slots)) {
      state.slots[index] = initial;
    }
    return [
      state.slots[index],
      (update: unknown) => {
        state.slots[index] = typeof update === "function" ? update(state.slots[index]) : update;
      },
    ];
  },
}));
vi.mock("@blueprintjs/core", () => ({
  Icon: ({ icon }: { icon: string }) => <span data-icon={icon} />,
  Spinner: () => <span role="progressbar" />,
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  Button: ({
    children,
    text,
    disabled,
    loading,
    onClick,
    className,
    type,
    "aria-label": label,
  }: {
    children?: ReactNode;
    text?: string;
    disabled?: boolean;
    loading?: boolean;
    onClick?: () => void;
    className?: string;
    type?: "button" | "submit";
    "aria-label"?: string;
  }) => (
    <button
      type={type ?? "button"}
      className={className}
      disabled={disabled || loading}
      onClick={onClick}
      aria-label={label}
    >
      {text ?? children}
    </button>
  ),
  Dialog: ({ isOpen, title, children }: { isOpen: boolean; title: string; children: ReactNode }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
  InputGroup: ({ value, "aria-label": label }: { value: string; "aria-label": string }) => (
    <input value={value} aria-label={label} readOnly />
  ),
  TextArea: ({
    value,
    disabled,
    "aria-label": label,
  }: {
    value: string;
    disabled: boolean;
    "aria-label": string;
  }) => <textarea value={value} disabled={disabled} aria-label={label} readOnly />,
}));
vi.mock("./ValidationApprovalDialog", () => ({
  ValidationApprovalDialog: () => <div>Approval form</div>,
}));
function render() {
  state.cursor = 0;
  return renderToStaticMarkup(<ValidationAssistant />);
}
function tree() {
  state.cursor = 0;
  return ValidationAssistant({});
}
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) {
    return node.flatMap(elements);
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) {
    return [];
  }
  return [node as ReactElement<Record<string, unknown>>, ...elements(node.props.children)];
}
beforeEach(() => {
  state.value = testAgentController();
  state.slots.length = 0;
  state.cursor = 0;
});
describe("Mike-style Validation assistant", () => {
  it("uses the final Validate all open work items suggestion even when published metadata has the old chip", () => {
    state.value = testAgentController({
      agent: {
        ...testAgent,
        metadata: {
          ...testAgent.metadata,
          suggestedPrompts: ["Show work items awaiting validation"],
        },
      },
    });
    const html = render();
    expect(html).toContain("Validate all open work items");
    expect(html).not.toContain("Show work items awaiting validation");
    expect(html).not.toContain("Mark the external fill candidated to lost");
  });
  it("clears the composer immediately while a submitted request is still waiting", async () => {
    let finish: ((accepted: boolean) => void) | undefined;
    const send = vi.fn().mockReturnValue(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
    );
    state.value = testAgentController({ send });
    let nodes = elements(tree());
    const input = nodes.find(
      (node) => node.props["aria-label"] === "Ask about conversion validation",
    )!;
    (input.props.onChange as (event: { target: { value: string } }) => void)({
      target: { value: "Validate all open work items" },
    });
    nodes = elements(tree());
    (
      nodes.find((node) => node.type === "form")!.props.onSubmit as (event: {
        preventDefault: () => void;
      }) => void
    )({ preventDefault: vi.fn() });
    expect(
      elements(tree()).find(
        (node) => node.props["aria-label"] === "Ask about conversion validation",
      )!.props.value,
    ).toBe("");
    expect(send).toHaveBeenCalledExactlyOnceWith("Validate all open work items");
    finish?.(true);
    await Promise.resolve();
  });
  it("restores failed submitted text without resending it automatically", async () => {
    const send = vi.fn().mockRejectedValue(new Error("network"));
    state.value = testAgentController({ send });
    let nodes = elements(tree());
    (
      nodes.find((node) => node.props["aria-label"] === "Ask about conversion validation")!.props
        .onChange as (event: { target: { value: string } }) => void
    )({ target: { value: "Test question" } });
    nodes = elements(tree());
    (
      nodes.find((node) => node.type === "form")!.props.onSubmit as (event: {
        preventDefault: () => void;
      }) => void
    )({ preventDefault: vi.fn() });
    await Promise.resolve();
    expect(
      elements(tree()).find(
        (node) => node.props["aria-label"] === "Ask about conversion validation",
      )!.props.value,
    ).toBe("Test question");
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("keeps the existing panel and has new/close/search/send controls but no header refresh icon", () => {
    const html = render();
    expect(html).toContain('class="vd-assistant vd-panel"');
    expect(html).toContain('class="vd-bot vd-bot--no-history"');
    expect(html).toContain("SPRx Validation Assistant");
    expect(html).toContain('aria-label="New conversation"');
    expect(html).toContain('aria-label="Close conversation history"');
    expect(html.match(/<textarea[^>]*>/)?.[0]).not.toContain("disabled");
    expect(html).toContain("Validate test work items");
    expect(html).not.toContain('aria-label="Reload conversation"');
    expect(html).not.toContain('class="vd-act__card"');
  });
  it("renders an unchanged read-only Markdown report with Mike-style bubbles and NO Action buttons", () => {
    state.value = testAgentController({
      activeSession: testSession,
      exchanges: [{ userInput: { text: "validate all work items" }, result: testAgentResult }],
    });
    const html = render();
    expect(html).toContain("<h2>Validation Summary</h2>");
    expect(html).toContain("<table>");
    expect(html).toContain("Review the test candidates before approving.");
    expect(html).toContain("vd-bot__bubble--agent");
    expect(html).toContain("vd-bot__bubble--user");
    expect(html).not.toContain("[SPRx] Bulk Convert Patients");
    expect(html).not.toContain("[SPRx] Bulk Close External Fills");
    expect(html).not.toContain("Human approval tools");
  });
  it("shows only the requested external Action beneath the corresponding explicit Action reply", () => {
    state.value = testAgentController({
      exchanges: [
        {
          userInput: { text: "mark the external fill candidated to lost" },
          result: {
            ...testAgentResult,
            agentMarkdownResponse: "Review the requested [SPRx] Bulk Close External Fills action.",
          },
        },
      ],
    });
    const html = render();
    expect(html).toContain('class="vd-act__card"');
    expect(html).toContain("[SPRx] Bulk Close External Fills");
    expect(html).not.toContain("[SPRx] Bulk Convert Patients");
  });
  it("does not show a convert Action when the agent says no internal candidate is available", () => {
    state.value = testAgentController({
      exchanges: [
        {
          userInput: { text: "convert the internal fill candidated" },
          result: {
            ...testAgentResult,
            agentMarkdownResponse:
              "No internal fill candidate is currently available to convert with [SPRx] Bulk Convert Patients.",
          },
        },
      ],
    });
    expect(render()).not.toContain('class="vd-act__card"');
  });
  it("requires an explicit confirmation dialog before deleting a chat, and supports cancellation", async () => {
    const remove = vi.fn().mockResolvedValue(true);
    state.value = testAgentController({
      sessions: [testSession],
      activeSession: testSession,
      deleteConversation: remove,
    });
    let nodes = elements(tree());
    const trash = nodes.find((node) =>
      String(node.props["aria-label"]).startsWith("Delete conversation "),
    );
    expect(trash).toBeDefined();
    (trash!.props.onClick as () => void)();
    expect(remove).not.toHaveBeenCalled();
    expect(render()).toContain("This can’t be undone");
    nodes = elements(tree());
    (nodes.find((node) => node.props.text === "Cancel")!.props.onClick as () => void)();
    expect(remove).not.toHaveBeenCalled();
    nodes = elements(tree());
    (
      nodes.find((node) => String(node.props["aria-label"]).startsWith("Delete conversation "))!
        .props.onClick as () => void
    )();
    nodes = elements(tree());
    (nodes.find((node) => node.props.text === "Delete")!.props.onClick as () => void)();
    await Promise.resolve();
    expect(remove).toHaveBeenCalledExactlyOnceWith(testSession, true);
  });
  it("does not execute raw HTML, fetch images, or create unsafe/external links", () => {
    const html = renderToStaticMarkup(
      <AgentMarkdown
        text={
          "<script>alert(1)</script>\n\n![private](https://example.com/collect)\n\n[unsafe](javascript:alert(1)) [external](https://example.com/) [Foundry](/workspace/test)"
        }
      />,
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain('href="javascript');
    expect(html).not.toContain('href="https://example.com');
    expect(html).toContain('href="https://tanisha.usw-22.palantirfoundry.com/workspace/test"');
  });
  it("uses typing dots and disables input during a request", () => {
    state.value = testAgentController({ isSending: true, pendingText: "test question" });
    const html = render();
    expect(html).toContain("vd-bot__typing");
    expect(html).toContain("AIP is working on your request");
    expect(html).toMatch(/<textarea[^>]*disabled/);
  });
  it("shows safe recovery messages without a permanent refresh button", () => {
    state.value = testAgentController({
      agent: undefined,
      agentError: Object.assign(new Error("private details"), { statusCode: 403 }),
      ready: false,
    });
    const html = render();
    expect(html).toContain("AIP Agents read/write");
    expect(html).not.toContain("private details");
    expect(html).toContain("Reload conversation");
    expect(html).not.toContain("vd-reload-chat");
  });
  it("does not reveal trace thoughts or raw tool payloads", () => {
    state.value = testAgentController({
      trace: {
        id: "test",
        status: "COMPLETE",
        toolCallGroups: [
          {
            toolCalls: [
              {
                toolMetadata: { name: "validate_work_items", type: "FUNCTION" },
                input: { thought: "private reasoning", inputs: {} },
              },
            ],
          },
        ],
      },
    });
    const html = render();
    expect(html).toContain("validate_work_items");
    expect(html).not.toContain("private reasoning");
  });
});


describe("Validation chat history default visibility", () => {
  const history = () => elements(tree()).find((item) => item.props.id === "vd-chat-history");
  const button = (label: string) => elements(tree()).find((item) => item.props["aria-label"] === label);

  it("starts collapsed with an accessible control to reopen saved history", () => {
    expect(history()?.props.hidden).toBe(true);
    expect(render()).toContain("vd-bot vd-bot--no-history");
    const open = button("Open conversation history");
    expect(open?.props["aria-controls"]).toBe("vd-chat-history");
    expect(open?.props["aria-expanded"]).toBe(false);
    expect(open?.props.onClick).toBeTypeOf("function");
  });

  it("can open and close the panel without changing the saved conversations or controller", () => {
    state.value = testAgentController({ sessions: [testSession] });
    const controller = state.value;
    const saved = [...controller.sessions];
    (button("Open conversation history")?.props.onClick as () => void)();
    expect(history()?.props.hidden).toBe(false);
    expect(button("Open conversation history")).toBeUndefined();
    (button("Close conversation history")?.props.onClick as () => void)();
    expect(history()?.props.hidden).toBe(true);
    expect(state.value).toBe(controller);
    expect(state.value.sessions).toEqual(saved);
  });

  it("starts collapsed again on a fresh dashboard mount even if the previous panel was open", () => {
    (button("Open conversation history")?.props.onClick as () => void)();
    expect(history()?.props.hidden).toBe(false);
    state.slots.length = 0;
    state.cursor = 0;
    expect(history()?.props.hidden).toBe(true);
    expect(button("Open conversation history")).toBeDefined();
  });
});
