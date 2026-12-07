import { Agents, Contents, Sessions } from "@osdk/foundry.aipagents";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validationAgentApi } from "./validationAgentApi";
import { VALIDATION_AGENT_RID } from "./validationAgentModel";

vi.mock("./ontologyClient", () => ({ platformClient: { testClient: true } }));
vi.mock("@osdk/foundry.aipagents", () => ({
  Agents: { get: vi.fn() },
  Sessions: { list: vi.fn(), create: vi.fn(), blockingContinue: vi.fn(), deleteSession: vi.fn() },
  Contents: { get: vi.fn() },
  SessionTraces: { get: vi.fn() },
}));
beforeEach(() => vi.clearAllMocks());
describe("existing Chatbot Studio SDK service", () => {
  it("deletes only the selected session under the fixed Validation agent", async () => {
    await validationAgentApi.deleteSession("test-session");
    expect(Sessions.deleteSession).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      VALIDATION_AGENT_RID,
      "test-session",
      { preview: true },
    );
  });
  it("uses the supplied agent RID and latest published metadata, not a different model", async () => {
    await validationAgentApi.getAgent();
    expect(Agents.get).toHaveBeenCalledWith(expect.anything(), VALIDATION_AGENT_RID, {
      preview: true,
    });
    await validationAgentApi.getAgent("1.0");
    expect(Agents.get).toHaveBeenLastCalledWith(expect.anything(), VALIDATION_AGENT_RID, {
      preview: true,
      version: "1.0",
    });
  });
  it("pins new sessions to that agent version and resumes server-side content by session RID", async () => {
    await validationAgentApi.createSession("1.0");
    expect(Sessions.create).toHaveBeenCalledWith(
      expect.anything(),
      VALIDATION_AGENT_RID,
      { agentVersion: "1.0" },
      { preview: true },
    );
    await validationAgentApi.getContent("test-session");
    expect(Contents.get).toHaveBeenCalledWith(
      expect.anything(),
      VALIDATION_AGENT_RID,
      "test-session",
      { preview: true },
    );
  });
  it("sends exact text and conversation parameters without injecting a prompt or context override", async () => {
    const parameters = { scope: { type: "string" as const, value: "test" } };
    await validationAgentApi.continueSession("test-session", "validate test items\n", parameters);
    expect(Sessions.blockingContinue).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      VALIDATION_AGENT_RID,
      "test-session",
      { userInput: { text: "validate test items\n" }, parameterInputs: parameters },
      { preview: true },
    );
  });
  it("pages only this agent's app-client conversation history", async () => {
    await validationAgentApi.listSessions("test-next");
    expect(Sessions.list).toHaveBeenCalledWith(expect.anything(), VALIDATION_AGENT_RID, {
      preview: true,
      pageSize: 25,
      pageToken: "test-next",
    });
  });
});
