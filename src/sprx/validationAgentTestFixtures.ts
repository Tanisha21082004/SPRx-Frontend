// Synthetic fixtures for tests only; no live agent output or patient records.
import type { Agent, Session, SessionExchangeResult } from "@osdk/foundry.aipagents";
import type { ValidationAgentController } from "./useValidationAgent";

export const testAgent: Agent = {
  rid: "test-agent",
  version: "1.0",
  metadata: {
    displayName: "Test Validation Chatbot",
    suggestedPrompts: ["Validate test work items"],
    inputPlaceholder: "Ask about conversion validation…",
  },
  parameters: {},
};
export const testSession: Session = {
  rid: "test-session",
  agentRid: "test-agent",
  agentVersion: "1.0",
  metadata: {
    title: "Test validation",
    createdTime: "2026-01-01T10:00:00Z",
    updatedTime: "2026-01-01T10:00:00Z",
    messageCount: 1,
    estimatedExpiresTime: "2026-02-01T10:00:00Z",
  },
};
export const testAgentResult: SessionExchangeResult = {
  agentMarkdownResponse:
    "## Validation Summary\n\n| Metric | Value |\n| --- | ---: |\n| Open Work Items Checked | 2 |\n\nReview the test candidates before approving.",
  parameterUpdates: {},
  interruptedOutput: false,
  sessionTraceId: "test-trace",
};
export function testAgentController(
  overrides: Partial<ValidationAgentController> = {},
): ValidationAgentController {
  return {
    agent: testAgent,
    agentError: null,
    isConnecting: false,
    sessions: [],
    historyLoading: false,
    historyError: null,
    hasMoreHistory: false,
    historyFetching: false,
    loadMoreHistory: () => undefined,
    activeSession: null,
    exchanges: [],
    contentLoading: false,
    contentError: null,
    trace: undefined,
    isSending: false,
    isDeleting: false,
    deleteError: null,
    deleteConversation: async () => true,
    sendError: null,
    pendingText: undefined,
    ready: true,
    send: async () => true,
    selectSession: () => undefined,
    newConversation: () => undefined,
    reload: async () => undefined,
    ...overrides,
  };
}
