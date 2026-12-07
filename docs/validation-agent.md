# Validation assistant — existing Chatbot Studio agent

Latest refinements (the final Validate-all-open suggestion, immediate composer clearing, green Mike popup, catalogue zero departments and pending-revenue card) are documented in `docs/validation-pending-revenue.md`.

The Mike-style UI, requested-only Action cards, confirmed chat-history deletion, compact page counter, active-only graph and live KPI changes are described in `docs/validation-ui-update.md`. The same agent and approval safeguards below remain in place.

## Connection and response parity

The existing Validation assistant panel on `/sprx/validation` connects to :resource[ri.aip-agents..agent.61972c83-4b90-4961-9d85-22e447ca2b43] using the official `@osdk/foundry.aipagents` SDK and the signed-in user's platform client. No alternative agent, LLM, copied prompt, custom retrieval override, fabricated summary, or client-computed chat response is introduced.

New conversations resolve published agent metadata and pin the returned version when creating the server session. Follow-ups continue that session, including its read/write string and object-set parameter updates. Resumed conversations load metadata for their stored agent version rather than silently switching to a newer configuration. The user message and final `agentMarkdownResponse` are preserved, not rewritten. The current implementation waits for the complete response (blockingContinue), with progress shown while it runs; it does not stream tokens.

Markdown headings, lists, code, and GFM tables are rendered inside the existing panel. Tables now wrap within fixed-width, Mike-style message bubbles instead of requiring a horizontal scroll. Raw HTML is not executed, remote images are not fetched, and links are limited to the enrollment origin. Tool activity shows names/types only; private trace thoughts, raw tool inputs, and raw function outputs are not displayed or logged.

This is not an embedded copy of Agent Studio's proprietary widget renderer. Its native citation/action widgets may differ from the app's Markdown and explicit approval controls. Identical wording across fresh LLM runs is not guaranteed. For comparison, use the same published agent version, user identity, application context and prompt in new conversations at similar times; changing data and conversation history can change the answer.

## History and requests

History is paginated from the agent-session service and searchable within loaded pages. The API returns this application's OAuth-client sessions only: conversations created in Agent Studio or another application are not listed. New conversation does not delete older sessions. Each history row now has a Mike-style trash button with a separate explicit confirmation. Only a session loaded from this app's fixed-agent history is eligible; successful deletion clears its active view/content/trace cache and removes its history row. No Work Items, validation results or audit records are deleted. Expired/inaccessible sessions show recovery errors.

Chat content, draft text, raw tool payloads and report data are not persisted in localStorage/sessionStorage or source files. TanStack Query holds platform API responses in memory under user/agent/session-scoped keys; conversation content/trace caches have zero inactive retention. The pre-existing OAuth token storage is separate from message storage.

One request per session is allowed at a time. A synchronous in-flight guard prevents rapid duplicate sends and switching conversations during a request. Network failures never automatically resend a message; the user reloads the saved conversation before deciding to send again, because the server may already have received a failed/timed-out blocking request. Returned exchanges are deduplicated by trace ID. Enter sends; Shift+Enter adds a line; composing IME input is not submitted. Maximum input length is 8000 characters.

## Human-approved Actions

The two existing, server-guarded Actions appear only as the corresponding requested/agent-acknowledged Action card beneath the latest eligible reply, then open separate confirmation dialogs. They are not permanently shown after a read-only validation report:

- :resource[ri.actions.main.action-type.130433af-7873-49ea-b36b-95cabd5cb3f3]
- :resource[ri.actions.main.action-type.5ecb1cfc-0db4-4665-9205-6ebca1738523]

A tool trace can highlight a recognized Action name, but never applies it or preselects Work Item IDs. Free-form chat text is never parsed into an automatic mutation. Approval tools are distinct from the agent's historical response, and the user must explicitly open a dialog.

Each dialog calls the existing read-only validateWorkItems function to load current eligible candidates. It shows Work Item IDs, MRNs, drugs and latest evidence transaction/date, requires an explicit selection of 1-100 items with one per opportunity, and requires a separate unchecked human-confirmation checkbox. Only then are the exact selected object references loaded and one confirmed Action invoked. There is no editable actor override: the existing Actions inject current_user_id and enforce their existing Owner/org criteria and server-side evidence checks.

After success, the Work Item/other SPRx query caches are invalidated and fresh evidence is requested. The original agent answer is not changed into a fabricated updated answer: ask the agent to validate again for a current report. Unknown submission outcomes are not automatically retried. Session/financial records remain unchanged under the existing Action logic.

Keep **Ask for approval** enabled in the agent's own tool policy. Frontend dialogs do not override server-side agent tool configuration; a Boolean input alone is not proof of human approval. This task does not modify the agent, its instructions, its tool policies, or the underlying approval functions/criteria.

## Developer Console and authentication

The user confirmed enabling AIP Chatbots/AIP Agents read/write API access and the agent project's access in the existing Developer Console application. `src/client.ts` now requests the official scopes `api:aip-agents-read` and `api:aip-agents-write` alongside the two existing Ontology scopes. Users may need a fresh sign-in to grant the new scopes. No token or client secret is hardcoded.

The existing generated Ontology SDK was updated to include the Financial Transaction type, read-only validator v0.2.0, and both approval Actions. Existing Work Item, Session, Opportunity and Audit imports remain. The SDK dependency is v0.24.0. No resource schema, dataset, agent configuration, role, or backend function was changed by this frontend integration.

Required platform operations are Agents.get; Sessions.create/list/blockingContinue/deleteSession; Contents.get; and SessionTraces.get, plus the existing Ontology operations used by the validator/approval forms. All are called with preview=true as required for the beta Agent API. Errors explain missing authorization, an unpublished agent, unsupported application context, or network problems without exposing raw server payloads.

## Verification and release acceptance

Production build, ESLint and the full 660-test suite passed (3 existing tests skipped). Tests use synthetic fixtures and mocked SDK/network calls. Coverage includes same-agent/version routing, exact request/Markdown preservation, parameter replay, history/user/session isolation, duplicate-send prevention, timeout behavior without auto-resend, GFM tables, script/image/link safety, trace-thought exclusion, selection/evidence filtering and explicit approval boundaries. Existing queue/role/layout tests remain passing. Existing SSR/chunk-size warnings remain.

A live exchange was **not** verified from this Code Workspace: its network could not resolve the public enrollment hostname, and its available proxy returned a route-level 404 for the read-only Agent endpoint. This is not proof that the configured browser application lacks access, nor a successful live parity test. No business approval Actions were run during testing.

After publication, perform acceptance with the signed-in Owner:
1. Refresh/re-authenticate for the added AIP scopes. Confirm the panel shows its actual published agent version.
2. Ask `validate all work items` in a new app conversation and compare its content/tables with the same published agent in Agent Studio. Do not compare against a different draft/version, old conversation context, or old dataset snapshot.
3. Verify follow-ups, new conversation, app-specific history/reload, error recovery, and table scrolling.
4. Review agent Action proposals without submitting live approvals. Exercise explicit selection/confirmation and final status/audit refresh only with authorized test records; retain snapshot-isolation/concurrent-approval checks required by the existing backend release.
5. The separate audit placeholder is now an active-only workload graph, audit access is a top button, and three KPI cards read real object/Executive sources as documented in `docs/validation-dashboard.md`. Revenue awaiting validation now uses its own read-only validationCenterKpis v0.3.0; the other three numeric sources remain unchanged. No KPI is populated by scraping chat text.
