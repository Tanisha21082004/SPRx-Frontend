# Validation UI update — Mike/Lisa visual alignment and live metrics

## User-requested presentation

The Validation assistant's box follows the actual 340B Mike Ask AI presentation: history row chat icons, timestamps, hover/focus/touch trash controls, green new button, close/reopen history controls, avatars, green user bubbles, tinted agent bubbles, wrapped Markdown tables, three-dot typing, and green send/Action controls. Styles are scoped to `.vd-page .vd-bot` and unique Validation dialog classes. No 340B SDK, Mike agent, NDC mapping, or correction-batch backend is imported or changed.

Both validation approval dialogs keep their existing data/safety logic and use Mike-style 560px/max-viewport white forms, neutral headers, required field labels, grey footers, and Apply/Cancel treatment. The separate reload-evidence control remains for safe review. The confirmation checkbox, selected Work Item bounds, actor injection, Owner criteria, and server rechecks are not removed to match the design.

The chatbot header's persistent refresh icon is removed. Recovery controls appear only on an error; the dashboard's overall Refresh data control remains.

## Action visibility regression fix

The old permanent two-button approval toolbar is removed. A card is considered only for the latest successful, uninterrupted agent reply, only after an explicit write/action request, and only when the agent's corresponding ACTION trace or exact allowlisted Action name acknowledges that request. Read-only validation/list/explanation questions show no cards, even when their text mentions available Actions. Target-specific no-eligible-candidate replies suppress the card. Requesting external closure displays only the external Action; requesting internal conversion displays only the convert Action.

This is presentation gating, not mutation inference: no Work Item IDs, confirmation values or Action parameters are taken from free-form chat text. Clicking a card opens the existing fresh-evidence selection dialog; it does not apply an Action. Changes in live eligibility remain subject to the server's final validation.

## Personal chat deletion

Trash buttons match Mike's history interaction and require a separate Delete/Cancel confirmation. The controller only accepts a confirmed session present in this app client's history for the fixed Validation agent. It prevents duplicate deletion, concurrent sends and conversation switches during deletion. The official Agent SDK deletes that selected session only; active-session state, content/trace caches and the history row are cleared after success. Failed/unknown outcomes show recovery guidance without automatic retries. Existing AIP write access must permit Sessions.deleteSession.

No Work Items, validation results, business audit records, financial records or clinical data are deleted by this feature. No real conversation deletion was executed during implementation/tests.

## Dashboard data changes

See `docs/validation-dashboard.md` for the complete definitions:
- Work queue counter: compact current/total pages, not Page N; 0/0 when empty; unknown totals remain an em dash.
- Lower panel: live active Work Items by department, **Open and In Progress only**, never a Closed series.
- Audit access: top Audit Log button beside Refresh data, Lisa-style placement; the existing SPRx drawer queries only the three validation event types and includes actorUserId/workItemId in Validation mode. Other audit drawers retain default behavior/projections.
- Open KPI: OPEN count only, not total active work or opportunities.
- Validated-today KPI: distinct successfully completed Work Item closures today from VALIDATION_COMPLETED audit events, both approved conversion directions, using the displayed local date. It is not a count of read-only AI checks and does not double-count the two audit events per pair.
- Internal revenue: the same Executive Total Revenue resolver, CURRENT KPI preference, Weekly KPI fallback and genuine YTD-marker rules. No financial/KPI write Action is triggered by reading the Validation page.
- Revenue awaiting validation stays unavailable until its business calculation is defined; no estimate is invented.

All metric reads respect existing object/property permissions. Counts and row pages may briefly reflect different snapshots during indexing; Refresh data reloads them. No week-over-week value or financial target is inferred from a current count.

## Verification

Production build, ESLint, and 645 tests passed, with 3 existing skipped tests. New coverage includes requested-only/single-Action visibility and negative responses, confirmed owned-session deletion, active-only chart/counts, distinct/local-day completion filters, exact Executive revenue source/fallback/YTD parity, compact pagination, and validation-scoped audit attribution. Fixtures are synthetic; no live messages, patient details or financial results are embedded in source/tests.

An authenticated browser, live agent parity test, and pixel-by-pixel visual comparison were not performed in this workspace. Source styles/structure were compared against Mike's AskAiPanel/askAi.css and Lisa's audit-button placement. Verify on the published Main app: read-only report without cards; explicit eligible request with one card; no eligible request without a card; no header refresh icon; safe trash confirmation; active-only graph; compact queue footer; and live metric/audit reads. Do not execute clinical approvals or delete a real conversation merely to smoke-test the release.
