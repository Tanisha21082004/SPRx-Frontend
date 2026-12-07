import type {
  Agent,
  Content,
  ParameterValue,
  SessionExchange,
  SessionExchangeResult,
  SessionTrace,
} from "@osdk/foundry.aipagents";
import { $ontologyRid as ONTOLOGY_RID } from "@ac-healthcare-login-page/sdk";

export const VALIDATION_AGENT_RID = "ri.aip-agents..agent.61972c83-4b90-4961-9d85-22e447ca2b43";
export const CHAT_INPUT_LIMIT = 8000;
export const VALIDATE_OPEN_PROMPT = "Validate all open work items";
export function validationSuggestionPrompts(published?: readonly string[]): string[] {
  const fallback = [
    VALIDATE_OPEN_PROMPT,
    "Which conversions need review?",
    "What is blocking validation?",
  ];
  const legacy = new Set([
    "show work items awaiting validation",
    "validate all work items",
    "mark the external fill candidated to lost",
    "mark the external fill candidate to lost",
  ]);
  const prompts = (published?.length ? published : fallback)
    .map((text) =>
      legacy.has(
        text
          .trim()
          .replace(/\s+/g, " ")
          .replace(/[?.!]+$/, "")
          .toLowerCase(),
      )
        ? VALIDATE_OPEN_PROMPT
        : text,
    )
    .filter((text) => text.trim());
  return [...new Set(prompts.length ? prompts : fallback)];
}
export function safeAgentHref(href?: string): string | undefined {
  if (!href) {
    return undefined;
  }
  if (href.startsWith("#")) {
    return href;
  }
  try {
    const base = new URL(
      import.meta.env.VITE_FOUNDRY_API_URL || "https://tanisha.usw-22.palantirfoundry.com",
    );
    const url = new URL(href, base);
    return url.protocol === "https:" && url.origin === base.origin && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
export type ApprovalKind = "convert" | "external";
export const APPROVAL_LABELS: Record<ApprovalKind, string> = {
  convert: "[SPRx] Bulk Convert Patients",
  external: "[SPRx] Bulk Close External Fills",
};
export function requestedApproval(name: string): ApprovalKind | null {
  const key = name.replace(/[^a-z0-9]/gi, "").toLowerCase();
  if (["sprxbulkconvertpatients", "bulkconvertpatients"].includes(key)) {
    return "convert";
  }
  if (["sprxbulkcloseexternalfills", "bulkcloseexternalfills"].includes(key)) {
    return "external";
  }
  return null;
}
export function approvalTools(trace?: SessionTrace): ApprovalKind[] {
  const values =
    trace?.toolCallGroups
      .flatMap((group) => group.toolCalls)
      .filter((tool) => tool.toolMetadata.type === "ACTION")
      .map((tool) => requestedApproval(tool.toolMetadata.name))
      .filter((kind): kind is ApprovalKind => kind !== null) ?? [];
  return [...new Set(values)];
}
/** UI visibility only. Never derives selected IDs or applies an Action from text. */
export function requestedApprovalCards(
  question: string,
  answer: string,
  trace?: SessionTrace,
): ApprovalKind[] {
  const text = question
    .toLowerCase()
    .replace(/[_-]/g, " ")
    .trim()
    .replace(/^(?:(?:please|can you|could you|would you)\s+)+/, "");
  if (
    /^(what|why|how|explain|describe|show|list|summarize|validate|check|review)\b/.test(text) ||
    /\b(do not|don't|never)\b/.test(text)
  ) {
    return [];
  }
  const compact = text.replace(/[^a-z0-9]/g, "");
  const explicitName = (kind: ApprovalKind) => {
    const name = APPROVAL_LABELS[kind].replace(/[^a-z0-9]/gi, "").toLowerCase();
    return (
      compact === name ||
      (/\b(run|execute|open|apply|approve|call|perform)\b/.test(text) && compact.includes(name))
    );
  };
  const intents: Record<ApprovalKind, boolean> = {
    convert:
      explicitName("convert") ||
      (/\b(convert|approve|finalize|mark)\b/.test(text) && /\binternal\b/.test(text)),
    external:
      explicitName("external") ||
      (/\b(mark|close|finalize|approve)\b/.test(text) && /\bexternal\b/.test(text)),
  };
  const signaled = approvalTools(trace);
  const responseKey = answer.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return (["convert", "external"] as const).filter((kind) => {
    if (!intents[kind]) {
      return false;
    }
    const name = APPROVAL_LABELS[kind].replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (!signaled.includes(kind) && !responseKey.includes(name)) {
      return false;
    }
    const pharmacy = kind === "convert" ? "internal" : "external";
    const unavailable = new RegExp(
      `\\b(?:no|zero|0)\\s+(?:(?:eligible|matching|current|currently|available|paid)\\s+){0,6}${pharmacy}\\b[\\s\\S]{0,90}?(?:candidate|fill|available)`,
      "i",
    );
    return (
      !unavailable.test(answer) &&
      !/\bno\s+(?:eligible|matching|open)\s+(?:work\s+items?|candidates?)\b/i.test(answer)
    );
  });
}

export function formatConversationTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return date.toDateString() === now.toDateString()
    ? `Today at ${time}`
    : `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${time}`;
}

export function conversationParameters(
  agent: Agent,
  content?: Content,
): Record<string, ParameterValue> {
  const values: Record<string, ParameterValue> = {};
  for (const [id, parameter] of Object.entries(agent.parameters)) {
    if (parameter.parameterType.type === "string" && parameter.parameterType.defaultValue != null) {
      values[id] = { type: "string", value: parameter.parameterType.defaultValue };
    }
  }
  for (const exchange of content?.exchanges ?? []) {
    for (const [id, update] of Object.entries(exchange.result.parameterUpdates)) {
      const parameter = agent.parameters[id];
      if (
        !parameter ||
        parameter.access !== "READ_WRITE" ||
        parameter.parameterType.type !== update.type
      ) {
        continue;
      }
      values[id] =
        update.type === "string"
          ? { type: "string", value: update.value }
          : {
              type: "objectSet",
              ontology: ONTOLOGY_RID,
              objectSet: { type: "reference", reference: update.value },
            };
    }
  }
  return values;
}
export function appendExchange(content: Content | undefined, exchange: SessionExchange): Content {
  const exchanges = content?.exchanges ?? [];
  if (exchanges.some((item) => item.result.sessionTraceId === exchange.result.sessionTraceId)) {
    return { exchanges };
  }
  return { exchanges: [...exchanges, exchange] };
}
export function completedExchange(text: string, result: SessionExchangeResult): SessionExchange {
  return { userInput: { text }, result };
}
export function agentErrorMessage(error: unknown): string {
  const value = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  if (value.statusCode === 401 || value.statusCode === 403) {
    return "Agent access was denied. Sign in again after enabling AIP Agents read/write API access and the agent project's access in Developer Console.";
  }
  if (String(value.errorName).includes("NoPublishedAgentVersion")) {
    return "Publish a version of the existing Validation Chatbot in Agent Studio before connecting it here.";
  }
  if (value.statusCode === 404) {
    return "The published validation agent or conversation is unavailable. Check the agent's published version and API access, then refresh.";
  }
  if (String(value.errorName).includes("InvalidParameter")) {
    return "The agent requires application context that is not available in this conversation. Check its published application variables.";
  }
  if (String(value.errorName).includes("ContextSize")) {
    return "This conversation is too long. Start a new conversation.";
  }
  return "The agent request could not be completed. Reload the conversation before sending again; the server may still be processing the previous message.";
}
