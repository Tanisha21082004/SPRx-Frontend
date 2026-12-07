import { renderToStaticMarkup } from "react-dom/server";
import type { Agent, Content, Session } from "@osdk/foundry.aipagents";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useValidationAgent } from "./useValidationAgent";
import { validationAgentApi } from "./validationAgentApi";
import { VALIDATION_AGENT_RID } from "./validationAgentModel";
import { testAgent, testAgentResult, testSession } from "./validationAgentTestFixtures";

const state = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  cache: new Map<string, unknown>(),
  historySessions: [] as Session[],
  removed: vi.fn(),
  agent: undefined as Agent | undefined,
  retryFlags: [] as unknown[],
  invalidated: vi.fn(),
  cancelled: vi.fn().mockResolvedValue(undefined),
  resets: 0,
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => {
    const index = state.cursor++;
    if (!(index in state.slots)) {
      state.slots[index] = initial;
    }
    return [
      state.slots[index],
      (value: unknown) => {
        state.slots[index] = typeof value === "function" ? value(state.slots[index]) : value;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const index = state.cursor++;
    if (!(index in state.slots)) {
      state.slots[index] = { current: initial };
    }
    return state.slots[index];
  },
}));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ foundryUser: { id: "test-user" } }) }));
vi.mock("./validationAgentApi", () => ({
  validationAgentApi: {
    getAgent: vi.fn(),
    listSessions: vi.fn(),
    createSession: vi.fn(),
    deleteSession: vi.fn(),
    getContent: vi.fn(),
    continueSession: vi.fn(),
    getTrace: vi.fn(),
  },
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    getQueryData: (key: readonly unknown[]) => state.cache.get(JSON.stringify(key)),
    setQueryData: (key: readonly unknown[], update: unknown) => {
      const name = JSON.stringify(key);
      state.cache.set(name, typeof update === "function" ? update(state.cache.get(name)) : update);
    },
    cancelQueries: state.cancelled,
    removeQueries: state.removed,
    invalidateQueries: state.invalidated,
  }),
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => {
    const data = queryKey[3] === "agent" ? state.agent : state.cache.get(JSON.stringify(queryKey));
    return {
      data,
      error: null,
      isError: false,
      isPending: data === undefined,
      isSuccess: data !== undefined,
      isFetching: false,
      refetch: vi.fn().mockResolvedValue(undefined),
    };
  },
  useInfiniteQuery: () => ({
    data: { pages: [{ data: state.historySessions }] },
    error: null,
    isPending: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn().mockResolvedValue(undefined),
  }),
  useMutation: (options: { retry: boolean; mutationFn: (text: string) => Promise<void> }) => {
    state.retryFlags.push(options.retry);
    return {
      isPending: false,
      error: null,
      variables: undefined,
      mutateAsync: options.mutationFn,
      reset: () => {
        state.resets += 1;
      },
    };
  },
}));
function controls() {
  state.cursor = 0;
  let value: ReturnType<typeof useValidationAgent> | undefined;
  function Harness() {
    value = useValidationAgent();
    return null;
  }
  renderToStaticMarkup(<Harness />);
  if (!value) {
    throw new Error("Hook not rendered");
  }
  return value;
}
beforeEach(() => {
  vi.clearAllMocks();
  state.slots.length = 0;
  state.cache.clear();
  state.historySessions = [];
  state.retryFlags.length = 0;
  vi.mocked(validationAgentApi.deleteSession).mockResolvedValue(undefined);
  state.agent = testAgent;
  vi.mocked(validationAgentApi.createSession).mockResolvedValue(testSession);
  vi.mocked(validationAgentApi.continueSession).mockResolvedValue(testAgentResult);
});
describe("server-side Validation Agent conversation lifecycle", () => {
  it("deletes only a confirmed, owned app conversation and clears its content/trace caches", async () => {
    const owned = { ...testSession, agentRid: VALIDATION_AGENT_RID };
    const other = { ...owned, rid: "another-test-session" };
    state.historySessions = [owned, other];
    const historyKey = ["validation-agent", "test-user", VALIDATION_AGENT_RID, "sessions"];
    state.cache.set(JSON.stringify(historyKey), {
      pages: [{ data: [owned, other] }],
      pageParams: [undefined],
    });
    let hook = controls();
    hook.selectSession(owned);
    hook = controls();
    expect(await hook.deleteConversation(owned, false)).toBe(false);
    expect(validationAgentApi.deleteSession).not.toHaveBeenCalled();
    expect(await hook.deleteConversation(owned, true)).toBe(true);
    expect(validationAgentApi.deleteSession).toHaveBeenCalledExactlyOnceWith(owned.rid);
    expect(controls().activeSession).toBeNull();
    expect(state.removed).toHaveBeenCalledWith({
      queryKey: ["validation-agent", "test-user", VALIDATION_AGENT_RID, "content", owned.rid],
      exact: true,
    });
    const cached = state.cache.get(JSON.stringify(historyKey)) as { pages: { data: Session[] }[] };
    expect(cached.pages[0].data.map((item) => item.rid)).toEqual([other.rid]);
  });
  it("rejects deletion of a conversation not loaded from this app's fixed agent history", async () => {
    await expect(
      controls().deleteConversation({ ...testSession, agentRid: "other-agent" }, true),
    ).rejects.toThrow("from this app");
    expect(validationAgentApi.deleteSession).not.toHaveBeenCalled();
  });
  it("prevents duplicate deletion and sending while a deletion is in flight", async () => {
    const owned = { ...testSession, agentRid: VALIDATION_AGENT_RID };
    state.historySessions = [owned];
    let finish: (() => void) | undefined;
    vi.mocked(validationAgentApi.deleteSession).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const hook = controls();
    const first = hook.deleteConversation(owned, true);
    expect(await hook.deleteConversation(owned, true)).toBe(false);
    expect(await hook.send("new question")).toBe(false);
    finish?.();
    await first;
    expect(validationAgentApi.deleteSession).toHaveBeenCalledTimes(1);
    expect(validationAgentApi.continueSession).not.toHaveBeenCalled();
  });
  it("creates one version-pinned session and continues that same session for follow-ups", async () => {
    let hook = controls();
    expect(await hook.send("first test question")).toBe(true);
    hook = controls();
    expect(hook.exchanges[0].result.agentMarkdownResponse).toBe(
      testAgentResult.agentMarkdownResponse,
    );
    vi.mocked(validationAgentApi.continueSession).mockResolvedValue({
      ...testAgentResult,
      sessionTraceId: "test-trace-2",
    });
    await hook.send("follow-up");
    expect(validationAgentApi.createSession).toHaveBeenCalledExactlyOnceWith("1.0");
    expect(validationAgentApi.continueSession).toHaveBeenNthCalledWith(
      1,
      "test-session",
      "first test question",
      {},
    );
    expect(validationAgentApi.continueSession).toHaveBeenNthCalledWith(
      2,
      "test-session",
      "follow-up",
      {},
    );
    const content = state.cache.get(
      JSON.stringify([
        "validation-agent",
        "test-user",
        VALIDATION_AGENT_RID,
        "content",
        "test-session",
      ]),
    );
    expect((content as Content | undefined)?.exchanges).toHaveLength(2);
  });
  it("rejects a rapid duplicate send and prevents switching sessions while a request is in flight", async () => {
    let finish: ((value: typeof testAgentResult) => void) | undefined;
    vi.mocked(validationAgentApi.continueSession).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const hook = controls();
    const first = hook.send("test question");
    expect(await hook.send("duplicate")).toBe(false);
    hook.newConversation();
    hook.selectSession({ ...testSession, rid: "other-session" });
    await Promise.resolve();
    finish?.(testAgentResult);
    await first;
    expect(validationAgentApi.continueSession).toHaveBeenCalledTimes(1);
    expect(controls().activeSession?.rid).toBe("test-session");
  });
  it("never automatically resends after a network failure and retains the created session", async () => {
    vi.mocked(validationAgentApi.continueSession).mockRejectedValueOnce(new Error("timeout"));
    await expect(controls().send("test question")).rejects.toThrow("timeout");
    expect(validationAgentApi.continueSession).toHaveBeenCalledTimes(1);
    expect(validationAgentApi.createSession).toHaveBeenCalledTimes(1);
    expect(controls().activeSession?.rid).toBe("test-session");
    expect(state.retryFlags.every((value) => value === false)).toBe(true);
  });
  it("does not send before metadata is ready or for empty/oversized input", async () => {
    state.agent = undefined;
    expect(await controls().send("hello")).toBe(false);
    state.agent = testAgent;
    expect(await controls().send(" ")).toBe(false);
    expect(await controls().send("x".repeat(8001))).toBe(false);
    expect(validationAgentApi.createSession).not.toHaveBeenCalled();
  });
  it("starts a new conversation without deleting saved history", async () => {
    await controls().send("test");
    controls().newConversation();
    expect(controls().activeSession).toBeNull();
    expect(state.invalidated).toHaveBeenCalledWith({
      queryKey: ["validation-agent", "test-user", VALIDATION_AGENT_RID, "agent", "latest"],
      exact: true,
    });
  });
});
