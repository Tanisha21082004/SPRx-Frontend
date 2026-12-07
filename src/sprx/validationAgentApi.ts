import { Agents, Contents, SessionTraces, Sessions } from "@osdk/foundry.aipagents";
import type { ParameterValue } from "@osdk/foundry.aipagents";
import { platformClient } from "./ontologyClient";
import { VALIDATION_AGENT_RID } from "./validationAgentModel";

const options = { preview: true };
/** Existing published agent only: no alternate model, prompt rewrite, or context override. */
export const validationAgentApi = {
  getAgent: (version?: string) =>
    Agents.get(platformClient, VALIDATION_AGENT_RID, {
      ...options,
      ...(version ? { version } : {}),
    }),
  listSessions: (pageToken?: string) =>
    Sessions.list(platformClient, VALIDATION_AGENT_RID, {
      ...options,
      pageSize: 25,
      ...(pageToken ? { pageToken } : {}),
    }),
  createSession: (agentVersion: string) =>
    Sessions.create(platformClient, VALIDATION_AGENT_RID, { agentVersion }, options),
  deleteSession: (sessionRid: string) =>
    Sessions.deleteSession(platformClient, VALIDATION_AGENT_RID, sessionRid, options),
  getContent: (sessionRid: string) =>
    Contents.get(platformClient, VALIDATION_AGENT_RID, sessionRid, options),
  continueSession: (
    sessionRid: string,
    text: string,
    parameterInputs: Record<string, ParameterValue>,
  ) =>
    Sessions.blockingContinue(
      platformClient,
      VALIDATION_AGENT_RID,
      sessionRid,
      { userInput: { text }, parameterInputs },
      options,
    ),
  getTrace: (sessionRid: string, traceId: string) =>
    SessionTraces.get(platformClient, VALIDATION_AGENT_RID, sessionRid, traceId, options),
};
