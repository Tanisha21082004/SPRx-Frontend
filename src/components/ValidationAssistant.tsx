import { useState } from "react";
import ReactMarkdown from "react-markdown";
import type { Session } from "@osdk/foundry.aipagents";
import { Button, Dialog, Icon, InputGroup, Spinner, TextArea, Tooltip } from "@blueprintjs/core";
import remarkGfm from "remark-gfm";
import { useValidationAgent } from "@/sprx/useValidationAgent";
import {
  APPROVAL_LABELS,
  type ApprovalKind,
  CHAT_INPUT_LIMIT,
  agentErrorMessage,
  formatConversationTime,
  requestedApprovalCards,
  safeAgentHref,
  validationSuggestionPrompts,
} from "@/sprx/validationAgentModel";
import { ValidationApprovalDialog } from "./ValidationApprovalDialog";
import "./ValidationAssistant.css";
import { ValidationPopupHeader } from "./ValidationPopupHeader";
import "./ValidationPopups.css";

export function AgentMarkdown({ text }: { text: string }): React.ReactElement {
  return (
    <div className="vd-agent-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          a: ({ href, children }) =>
            safeAgentHref(href) ? (
              <a href={safeAgentHref(href)} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ alt }) => <span>[Image: {alt || "not displayed"}]</span>,
          table: ({ children }) => (
            <div className="vd-agent-table-wrap">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

export function ValidationAssistant({
  onApproved,
}: {
  onApproved?: () => void;
}): React.ReactElement {
  const chat = useValidationAgent();
  // Start with more room for validation chat; saved conversations remain available via the toggle.
  const [historyOpen, setHistoryOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [approval, setApproval] = useState<ApprovalKind | null>(null);
  const [approvalStatus, setApprovalStatus] = useState("");
  const [toDelete, setToDelete] = useState<Session | null>(null);
  const busy = chat.isSending || chat.isDeleting;
  const suggestions = validationSuggestionPrompts(chat.agent?.metadata.suggestedPrompts);
  const sessions = chat.sessions.filter((item) =>
    item.metadata.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  const problem = chat.agentError || chat.contentError || chat.sendError;
  const latest = chat.exchanges[chat.exchanges.length - 1];
  const actionKinds =
    latest && !busy && !problem && !latest.result.interruptedOutput
      ? requestedApprovalCards(
          latest.userInput.text,
          latest.result.agentMarkdownResponse,
          chat.trace,
        )
      : [];
  const send = async (text: string) => {
    if (!chat.ready || busy || !text.trim() || text.length > CHAT_INPUT_LIMIT) {
      return;
    }
    // Clear immediately, not after blockingContinue finishes. The pending chat
    // bubble keeps the submitted text; failed requests restore an empty draft.
    setDraft("");
    try {
      await chat.send(text);
    } catch {
      setDraft((current) => current || text); /* No automatic resend. */
    }
  };
  const fresh = () => {
    if (busy) {
      return;
    }
    chat.newConversation();
    setDraft("");
    setApprovalStatus("");
  };
  const remove = async () => {
    if (!toDelete || busy) {
      return;
    }
    try {
      if (await chat.deleteConversation(toDelete, true)) {
        setToDelete(null);
        setDraft("");
      }
    } catch {
      /* Keep confirmation open and show the deletion error, without retries. */
    }
  };
  const connected = Boolean(chat.agent && !chat.agentError);
  return (
    <section
      className="vd-assistant vd-panel"
      data-agent-connected="true"
      aria-labelledby="vd-assistant-title"
    >
      <header className="vd-panel-heading">
        <span className="vd-panel-icon">
          <Icon icon="lightning" size={19} />
        </span>
        <h2 id="vd-assistant-title">Validation assistant</h2>
      </header>
      <div className={historyOpen ? "vd-bot" : "vd-bot vd-bot--no-history"}>
        <aside
          id="vd-chat-history"
          className="vd-bot__history"
          aria-label="Conversation history"
          hidden={!historyOpen}
        >
          <div className="vd-bot__history-head">
            <span>Chat history</span>
            <span className="vd-bot__history-tools">
              <Tooltip content="New conversation" placement="bottom">
                <Button
                  className="vd-bot__new"
                  icon="plus"
                  aria-label="New conversation"
                  disabled={busy}
                  onClick={fresh}
                />
              </Tooltip>
              <span className="vd-bot__divider" aria-hidden="true" />
              <Tooltip content="Close chat history" placement="bottom">
                <Button
                  className="vd-bot__close"
                  icon="cross"
                  variant="minimal"
                  aria-label="Close conversation history"
                  onClick={() => setHistoryOpen(false)}
                />
              </Tooltip>
            </span>
          </div>
          <InputGroup
            className="vd-bot__search"
            leftIcon="search"
            placeholder="Search…"
            value={search}
            onValueChange={setSearch}
            round
            small
            aria-label="Search conversation history"
          />
          <span className="vd-bot__history-scope">Conversations from this app only.</span>
          <div className="vd-bot__sessions">
            {chat.historyLoading && (
              <p className="vd-bot__note" role="status">
                <Spinner size={12} /> Loading…
              </p>
            )}
            {chat.historyError && (
              <p className="vd-bot__note vd-bot__note--error" role="alert">
                History could not be loaded.{" "}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void chat.reload();
                  }}
                >
                  Reload history
                </button>
              </p>
            )}
            {!chat.historyLoading && !chat.historyError && sessions.length === 0 && (
              <p className="vd-bot__note">
                {search ? "No matching conversations" : "No conversations yet"}
              </p>
            )}
            {sessions.map((item) => (
              <div
                key={item.rid}
                className={`vd-bot__session-row${chat.activeSession?.rid === item.rid ? " is-active" : ""}`}
              >
                <button
                  type="button"
                  className="vd-bot__session"
                  disabled={busy}
                  aria-current={chat.activeSession?.rid === item.rid ? "true" : undefined}
                  onClick={() => {
                    chat.selectSession(item);
                    setDraft("");
                    setApprovalStatus("");
                  }}
                >
                  <Icon icon="chat" size={12} />
                  <span className="vd-bot__session-text">
                    <strong>{item.metadata.title || "New conversation"}</strong>
                    <small>{formatConversationTime(item.metadata.updatedTime)}</small>
                  </span>
                </button>
                <Tooltip content="Delete conversation" placement="right">
                  <Button
                    className="vd-bot__delete"
                    icon="trash"
                    variant="minimal"
                    size="small"
                    aria-label={`Delete conversation ${item.metadata.title || "Untitled conversation"}`}
                    disabled={busy}
                    onClick={() => setToDelete(item)}
                  />
                </Tooltip>
              </div>
            ))}
            {chat.hasMoreHistory && (
              <button
                type="button"
                className="vd-bot__load-more"
                disabled={chat.historyFetching || busy}
                onClick={chat.loadMoreHistory}
              >
                {chat.historyFetching ? "Loading…" : "Load more conversations"}
              </button>
            )}
          </div>
        </aside>
        <div className="vd-bot__main">
          <div className="vd-bot__agent">
            {!historyOpen && (
              <Tooltip content="Open chat history" placement="bottom">
                <Button
                  className="vd-bot__open-history"
                  icon="history"
                  variant="minimal"
                  aria-label="Open conversation history"
                  aria-expanded={false}
                  aria-controls="vd-chat-history"
                  onClick={() => setHistoryOpen(true)}
                />
              </Tooltip>
            )}
            <span className="vd-bot__avatar" aria-hidden="true">
              <Icon icon="predictive-analysis" size={16} />
            </span>
            <span>
              <strong className="vd-bot__assistant-title">
                <span
                  className={`vd-bot__dot${connected ? "" : " is-offline"}`}
                  aria-hidden="true"
                />
                SPRx Validation Assistant
              </strong>
              <small>
                {chat.isSending
                  ? "Agent is responding…"
                  : chat.isConnecting
                    ? "Connecting to validation agent…"
                    : !connected
                      ? "Agent connection unavailable"
                      : null}
              </small>
            </span>
          </div>
          <div
            className="vd-bot__messages"
            role="log"
            aria-label="Validation conversation"
            aria-live="polite"
            aria-busy={chat.isSending}
          >
            {chat.exchanges.length === 0 && !chat.isSending && !chat.contentLoading ? (
              <div className="vd-bot__welcome">
                <span className="vd-bot__avatar vd-bot__avatar--large" aria-hidden="true">
                  <Icon icon="predictive-analysis" size={28} />
                </span>
                <h3>Hi, I’m AIP</h3>
                <p>
                  Clarity for every conversion review.
                  <br />
                  Ask about work items and conversion outcomes.
                </p>
                <div className="vd-bot__chips">
                  {suggestions.slice(0, 3).map((text) => (
                    <button
                      className="vd-bot__chip"
                      type="button"
                      key={text}
                      disabled={!chat.ready || busy}
                      onClick={() => {
                        void send(text);
                      }}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chat.exchanges.map((exchange, index) => (
                <div className="vd-bot__exchange" key={exchange.result.sessionTraceId}>
                  <div className="vd-bot__row vd-bot__row--user">
                    <div className="vd-bot__bubble vd-bot__bubble--user">
                      <span className="vd-sr-only">You: </span>
                      {exchange.userInput.text}
                    </div>
                  </div>
                  <div className="vd-bot__row vd-bot__row--agent">
                    <span className="vd-bot__avatar vd-bot__avatar--small" aria-hidden="true">
                      <Icon icon="predictive-analysis" size={12} />
                    </span>
                    <article
                      className="vd-bot__bubble vd-bot__bubble--agent"
                      aria-label="Validation agent response"
                    >
                      <AgentMarkdown text={exchange.result.agentMarkdownResponse} />
                      {exchange.result.interruptedOutput && (
                        <p role="status">
                          This response was interrupted. Reload the conversation before sending
                          again.
                        </p>
                      )}
                    </article>
                  </div>
                  {index === chat.exchanges.length - 1 && actionKinds.length > 0 && (
                    <div className="vd-act">
                      {actionKinds.map((kind) => (
                        <div className="vd-act__card" key={kind}>
                          <span className="vd-act__icon" aria-hidden="true">
                            <Icon icon="endorsed" size={16} />
                          </span>
                          <span className="vd-act__text">
                            <strong>{APPROVAL_LABELS[kind]}</strong>
                            <small>
                              Review the latest eligible{" "}
                              {kind === "convert" ? "internal" : "external"} fill candidates
                            </small>
                          </span>
                          <Button
                            className="vd-act__run"
                            text="Review"
                            disabled={busy}
                            onClick={() => setApproval(kind)}
                            aria-label={`Review ${APPROVAL_LABELS[kind]}`}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {chat.isSending && (
              <div className="vd-bot__row vd-bot__row--user">
                <div className="vd-bot__bubble vd-bot__bubble--user">{chat.pendingText}</div>
              </div>
            )}
            {(chat.isSending || chat.contentLoading) && (
              <div className="vd-bot__row vd-bot__row--agent">
                <span className="vd-bot__avatar vd-bot__avatar--small" aria-hidden="true">
                  <Icon icon="predictive-analysis" size={12} />
                </span>
                <div
                  className="vd-bot__bubble vd-bot__bubble--agent vd-bot__typing"
                  role="status"
                  aria-label="Thinking"
                >
                  <span />
                  <span />
                  <span />
                  <span className="vd-sr-only">AIP is working on your request…</span>
                </div>
              </div>
            )}
            {chat.trace && (
              <details className="vd-bot__activity">
                <summary>Tool activity</summary>
                <ul>
                  {chat.trace.toolCallGroups
                    .flatMap((group) => group.toolCalls)
                    .map((tool, index) => (
                      <li key={index}>
                        {tool.toolMetadata.name}
                        {tool.toolMetadata.type === "ACTION"
                          ? " — human review required"
                          : tool.output?.type === "failure"
                            ? " — tool reported an error"
                            : ""}
                      </li>
                    ))}
                </ul>
              </details>
            )}
            {approvalStatus && (
              <p className="vd-bot__status" role="status">
                {approvalStatus}
              </p>
            )}
            <div ref={(node) => node?.scrollIntoView?.({ block: "nearest" })} />
          </div>
          {problem && (
            <div className="vd-bot__error" role="alert">
              {agentErrorMessage(problem)}{" "}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void chat.reload();
                }}
              >
                Reload conversation
              </button>
            </div>
          )}
          <form
            className="vd-bot__input"
            onSubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
          >
            <TextArea
              value={draft}
              placeholder={
                chat.agent?.metadata.inputPlaceholder || "Ask about conversion validation…"
              }
              aria-label="Ask about conversion validation"
              aria-describedby="vd-assistant-help"
              fill
              rows={1}
              disabled={busy}
              maxLength={CHAT_INPUT_LIMIT}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
            />
            <span id="vd-assistant-help" className="vd-sr-only">
              Enter to send; Shift+Enter for a new line. Approval Actions require separate selection
              and human confirmation.
            </span>
            <Button
              type="submit"
              className="vd-bot__send"
              icon="send-message"
              aria-label="Send message"
              disabled={!chat.ready || busy || !draft.trim()}
            />
          </form>
        </div>
      </div>
      {toDelete && (
        <Dialog
          isOpen
          aria-labelledby="vd-delete-conversation-title"
          portalClassName="vd-validation-pop-portal"
          className="vd-chat-delete-dialog vd-validation-pop vd-validation-pop--confirm"
          onClose={chat.isDeleting ? undefined : () => setToDelete(null)}
          canOutsideClickClose={!chat.isDeleting}
          canEscapeKeyClose={!chat.isDeleting}
        >
          <ValidationPopupHeader
            icon="trash"
            title="Delete conversation?"
            subtitle="Validation chat history"
            titleId="vd-delete-conversation-title"
            onClose={chat.isDeleting ? undefined : () => setToDelete(null)}
          />
          <div className="vd-chat-delete-body vd-pop__body">
            <p>
              <strong>{toDelete.metadata.title || "Untitled conversation"}</strong>
            </p>
            <p>This conversation will be removed from your chat history. This can’t be undone.</p>
            <p>Work Items, validation results and audit records are not deleted.</p>
            {chat.deleteError && (
              <p role="alert">
                The deletion could not be confirmed. Reload history before trying again. No retry
                occurs automatically.{" "}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void chat.reload().then(() => setToDelete(null));
                  }}
                >
                  Reload history
                </button>
              </p>
            )}
          </div>
          <div className="vd-chat-delete-footer vd-pop__footer">
            <Button
              className="vd-pop-btn vd-pop-btn--danger"
              intent="danger"
              text="Delete"
              loading={chat.isDeleting}
              onClick={() => {
                void remove();
              }}
            />
            <Button
              className="vd-pop-btn vd-pop-btn--neutral"
              text="Cancel"
              disabled={chat.isDeleting}
              onClick={() => setToDelete(null)}
            />
          </div>
        </Dialog>
      )}
      {approval && (
        <ValidationApprovalDialog
          key={approval}
          kind={approval}
          onClose={() => setApproval(null)}
          onApplied={() => {
            setApprovalStatus(
              "Approval completed. Ask the agent to validate again for the current results.",
            );
            onApproved?.();
          }}
        />
      )}
    </section>
  );
}
