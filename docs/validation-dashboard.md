# Validation Dashboard

Latest visual-only polish is in `docs/validation-ui-polish.md`: zero-value/sparse mini-chart artwork, Clinician-style View Audit Trail with Validation-only events, and route-scoped outer scroll removal without resizing panels.

Latest pending-revenue, OPEN-only catalogue graph, restored mini-graphs, composer and popup refinements are detailed in `docs/validation-pending-revenue.md`.

## Access and scope

The `/sprx/validation` route remains Owner-only through `SPRX_VALIDATION_ROLES`. Olivia Brown is the displayed dashboard persona, not a new login identity. Other dashboard roles, routes, agents, backend functions, datasets, and business Action criteria are unchanged.

## Work queue and page counter

The queue reads the existing SprxWorkItem type with a server-side inclusion filter for OPEN and IN_PROGRESS / IN PROGRESS (including existing capitalization aliases) and repeats active-status checks before display. Its five columns remain Work item, Patient / MRN, Department, Status, and Created; no patient-name lookup is added.

Rows use 20-item cursor pages selecting only the six displayed ID/MRN/department/status/date fields. Department filtering and Refresh reset the cursor. The footer now uses the compact **current / total** style, such as `1 / 1` or `2 / 3`, and `0 / 0` for empty results—not the old `Page 1` label. Total pages come from the same active-status server aggregation used by the workload chart; if totals are unavailable, an em dash is shown instead of a fabricated total. Concurrent data changes can briefly put row and count snapshots out of step; refresh returns to page one.

## Live KPI definitions

- **Open work items:** count of OPEN Work Item objects only. In Progress and Closed do not contribute. The accompanying small bars show actual OPEN counts by department, not a made-up historical trend.
- **Records validated today:** exact distinct Work Item IDs with a VALIDATION_COMPLETED audit event for a Work Item closure (newStatus CLOSED) produced by either of the two human approval Actions. The event must fall within local midnight inclusive to next local midnight exclusive, matching the dashboard's displayed local date. Two audit events per approved pair are not double-counted. Running the read-only chatbot validator does not count as completing human validation. Refresh updates the displayed day/window; no fictional week comparison is shown.
- **Internal revenue:** uses the exact SPRx Executive Total Revenue sources/resolver: CURRENT SprxExecutiveKpi.grossRevenueInternal first, Weekly KPI capture totals as the same fallback through resolveTopKpis. This is gross internal revenue (payer paid plus copay), not gross margin, an agent's candidate impact, or a new client-calculated ledger. Its YTD label follows the Executive dashboard's real headlinePeriod/source marker; an unmarked fallback is not falsely labeled YTD. The existing Executive KPI read/poll and department breakdown are reused without invoking a financial/KPI write Action. If the Executive snapshot itself is stale, it must be recalculated through that existing workflow.
- **Revenue awaiting validation:** the read-only Python validationCenterKpis v0.3.0 returns actual verified payments from the latest matching PAID INTERNAL fills through today for eligible OPEN Work Items, deduplicated by transaction ID. Missing/invalid money is unavailable, not zero; blocked/review contexts are excluded with visible coverage warnings. No Opportunity estimates or financial writes. Only this card uses the new function; the other three numeric sources remain unchanged. The decorative line is not a historical revenue trend.

The two count metrics use read-only @osdk/react aggregations. Loading/error states are distinct from successful zero counts. The overall Refresh data control reloads queue, workload counts, today's completion count and the existing revenue sources. Human approval success requests the same reads; Ontology indexing can lag briefly, so refresh again if needed.

## Lower graph and top audit access

The former Recent audit activity placeholder box is replaced by **Open Work Items by department**, an OPEN-only graph. In Progress and Closed series/legends are removed. Every caller-visible name from SprxDepartmentPerformance is included, even with zero open work; active Work Item buckets not in the catalogue are retained and null departments appear as Unassigned. Only department names are loaded from the fully paged catalogue. The queue still uses its separate Open/In Progress filter and totals. The graph is a current snapshot, not a time trend or revenue chart, with accessible equivalents and loading/error states.

Audit access moves beside Refresh data into a top **View Audit Trail** button using the Clinician-style outlined control and hidden-context drawer layout. Only the design is shared; the Validation-only data scope is retained. Only validation events (CONVERSION_VALIDATED, LOST_TO_EXTERNAL, VALIDATION_COMPLETED) are loaded in this mode, newest first and in bounded pages. Data is fetched only when the drawer opens. The Validation mode additionally reads actorUserId and workItemId so the new approval audit entries display authoritative actor attribution even when actorName is absent. No extra admin/name-lookup scope is requested. Existing Executive/Clinician audit-button defaults and default query projections remain unchanged.

## Validation assistant design and Actions

The same existing validation agent and server-side conversation service remain connected; see `docs/validation-agent.md` for setup and response parity. Its box now follows the actual Mike Ask AI design: history/search/new/close controls, per-row trash button with explicit delete confirmation, timestamps, avatars, green user bubbles, tinted assistant bubbles, wrapped tables, typing dots and a green send button. No Mike NDC logic, 340B SDK, or other agent is imported.

The persistent chatbot-header refresh icon is removed. Error recovery controls appear only when a request fails. The permanent pair of approval buttons is also removed: a read-only `validate all work items` response displays no approval card. Only the corresponding explicitly requested and agent-acknowledged Action can appear under the latest successful, uninterrupted response. A no-eligible-candidate response suppresses its card. These checks control visibility only; they never derive selected IDs or perform writes from chat text.

Both validation Action forms now use Mike's current green icon/title/subtitle header, rounded mint fields, 480px/max-viewport form and centered pill Submit/Cancel buttons. Reload evidence is in the field area, not a third footer button. Validation-specific evidence, bounded selection, Owner authorization, confirmation and server rechecks remain intact. Personal chat deletion is a separate confirmed Agent session deletion; it does not delete Work Items, validation/audit records, or clinical data.

## Verification

Production build and lint passed; 660 tests passed with 3 existing skipped tests. Coverage includes active-only aggregation/rendering and OPEN-only KPI counts, local day windows and distinct completion counting, Executive revenue preference/fallback/YTD parity, compact pagination, audit scoping/attribution, explicit request-only Action visibility, safe Markdown, per-user/session history and confirmed deletion, and unchanged route access.

No live business approval or chat deletion was executed for these tests. An authenticated browser and pixel-by-pixel visual comparison were not run in this workspace. Verify the published panel with an authorized account: compare Mike-style layout, request validation with no Action cards, explicitly request an eligible Action, check its separate confirmation form, and inspect the audit drawer/counts using authorized test records. Keep the existing backend snapshot-isolation and agent Ask for approval policies required by the previous release.
