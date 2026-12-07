import { useRef, useState } from "react";
import type { Content, ListSessionsResponse, Session } from "@osdk/foundry.aipagents";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { validationAgentApi } from "./validationAgentApi";
import {
  CHAT_INPUT_LIMIT,
  VALIDATION_AGENT_RID,
  appendExchange,
  completedExchange,
  conversationParameters,
} from "./validationAgentModel";

export function useValidationAgent() {
  const { foundryUser } = useAuth();
  const userId = foundryUser?.id;
  const client = useQueryClient();
  const base = ["validation-agent", userId, VALIDATION_AGENT_RID] as const;
  const [session, setSession] = useState<Session | null>(null);
  const inFlight = useRef(false);
  const deleting = useRef(false);
  const agent = useQuery({
    queryKey: [...base, "agent", session?.agentVersion ?? "latest"],
    queryFn: () => validationAgentApi.getAgent(session?.agentVersion),
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const history = useInfiniteQuery({
    queryKey: [...base, "sessions"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => validationAgentApi.listSessions(pageParam),
    getNextPageParam: (page) => page.nextPageToken,
    enabled: Boolean(userId),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const content = useQuery({
    queryKey: [...base, "content", session?.rid],
    queryFn: () => validationAgentApi.getContent(session!.rid),
    enabled: Boolean(userId && session),
    staleTime: 15_000,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const sendMutation = useMutation({
    retry: false,
    mutationFn: async (text: string) => {
      if (!agent.data) {
        throw new Error("Agent is not ready");
      }
      let target = session;
      if (!target) {
        target = await validationAgentApi.createSession(agent.data.version);
        client.setQueryData([...base, "content", target.rid], { exchanges: [] });
        setSession(target);
      }
      const key = [...base, "content", target.rid];
      const previous = client.getQueryData<Content>(key) ?? content.data;
      const result = await validationAgentApi.continueSession(
        target.rid,
        text,
        conversationParameters(agent.data, previous),
      );
      await client.cancelQueries({ queryKey: key, exact: true });
      client.setQueryData<Content>(key, (existing) =>
        appendExchange(existing, completedExchange(text, result)),
      );
      void client.invalidateQueries({ queryKey: [...base, "sessions"] });
    },
  });
  const deleteMutation = useMutation({
    retry: false,
    mutationFn: async (target: Session) => {
      const known = history.data?.pages.some((page) =>
        page.data.some((item) => item.rid === target.rid && item.agentRid === VALIDATION_AGENT_RID),
      );
      if (!known) {
        throw new Error("Select a conversation from this app's validation history.");
      }
      await validationAgentApi.deleteSession(target.rid);
      setSession((current) => (current?.rid === target.rid ? null : current));
      client.removeQueries({ queryKey: [...base, "content", target.rid], exact: true });
      client.removeQueries({ queryKey: [...base, "trace", target.rid] });
      client.setQueryData<InfiniteData<ListSessionsResponse>>([...base, "sessions"], (previous) =>
        previous
          ? {
              ...previous,
              pages: previous.pages.map((page) => ({
                ...page,
                data: page.data.filter((item) => item.rid !== target.rid),
              })),
            }
          : previous,
      );
      await client.invalidateQueries({ queryKey: [...base, "sessions"] });
    },
  });
  const exchanges = content.data?.exchanges ?? [];
  const last = exchanges[exchanges.length - 1];
  const trace = useQuery({
    queryKey: [...base, "trace", session?.rid, last?.result.sessionTraceId],
    queryFn: () => validationAgentApi.getTrace(session!.rid, last!.result.sessionTraceId),
    enabled: Boolean(session && last),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const ready = Boolean(
    agent.data && !agent.isError && !agent.isFetching && (!session || content.isSuccess),
  );
  return {
    agent: agent.data,
    agentError: agent.error,
    isConnecting: agent.isPending,
    sessions: history.data?.pages.flatMap((page) => page.data) ?? [],
    historyLoading: history.isPending,
    historyError: history.error,
    hasMoreHistory: Boolean(history.hasNextPage),
    historyFetching: history.isFetchingNextPage,
    loadMoreHistory: () => {
      void history.fetchNextPage();
    },
    activeSession: session,
    exchanges,
    contentLoading: Boolean(session && content.isPending),
    contentError: content.error,
    trace: trace.data,
    isSending: sendMutation.isPending,
    isDeleting: deleteMutation.isPending,
    deleteError: deleteMutation.error,
    deleteConversation: async (target: Session, confirmed: boolean): Promise<boolean> => {
      if (!confirmed || inFlight.current || deleting.current) {
        return false;
      }
      deleting.current = true;
      try {
        await deleteMutation.mutateAsync(target);
        return true;
      } finally {
        deleting.current = false;
      }
    },
    sendError: sendMutation.error,
    pendingText: sendMutation.isPending ? sendMutation.variables : undefined,
    ready,
    send: async (text: string): Promise<boolean> => {
      if (
        inFlight.current ||
        deleting.current ||
        !ready ||
        !text.trim() ||
        text.length > CHAT_INPUT_LIMIT
      ) {
        return false;
      }
      inFlight.current = true;
      try {
        await sendMutation.mutateAsync(text);
        return true;
      } finally {
        inFlight.current = false;
      }
    },
    selectSession: (selected: Session) => {
      if (inFlight.current || deleting.current) {
        return;
      }
      sendMutation.reset();
      deleteMutation.reset();
      setSession(selected);
    },
    newConversation: () => {
      if (inFlight.current || deleting.current) {
        return;
      }
      sendMutation.reset();
      deleteMutation.reset();
      setSession(null);
      void client.invalidateQueries({ queryKey: [...base, "agent", "latest"], exact: true });
    },
    reload: async () => {
      if (inFlight.current || deleting.current) {
        return;
      }
      await Promise.all([
        agent.refetch(),
        history.refetch(),
        ...(session ? [content.refetch()] : []),
      ]);
      // No resend: a failed blockingContinue may already have reached the agent.
      sendMutation.reset();
      deleteMutation.reset();
    },
  };
}
export type ValidationAgentController = ReturnType<typeof useValidationAgent>;
