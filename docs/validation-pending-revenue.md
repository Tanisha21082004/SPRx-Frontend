# Pending-revenue card and final Validation refinements

## One-card integration

Only **Revenue awaiting validation** uses :resource[ri.function-registry.main.function.0a472a76-b987-41c1-948d-4df4c50d3444], published Python v0.3.0 with API name `validationCenterKpis(timezone)` and app SDK v0.25.0. The user explicitly retained the Open, validated-today, and Executive Total Revenue value sources. Those three values are not replaced by this function.

The function was narrowed to the requested pending-revenue calculation rather than executing unused YTD/audit KPIs from the supplied all-four-metric example. It queries caller-visible OPEN Work Items, validates exact session/opportunity/patient/episode and completed opt-in context, then chooses each eligible item's latest matching **PAID** fill on or before the explicit IANA-zone local today. Drug-name/brand containment and date/ID ordering match existing helpers. PENDING, COMPLETED and future rows are ignored per the user's confirmed rule, not allowed to displace an earlier eligible paid fill. An as-of cutoff is intentional for this KPI; the existing validator/Actions themselves were not modified.

Only latest INTERNAL fills contribute actual payer-paid plus collected copay. Transactions shared by several Work Items are counted once. No Opportunity potential revenue, per-item estimates, assumed amounts, financial bookings, status changes or result datasets are used. Missing/invalid money makes the primary amount null/unavailable, not zero. Actual zero and credits are valid. Decimal arithmetic rounds the final result to cents.

Blocked/review contexts are excluded and flagged. The card shows **Verified portion** when coverage is incomplete, and its tooltip describes the exclusions; it does not estimate missing revenue. Missing money shows an em dash and review state. The JSON contract is checked for schema/metric/currency/caller-visible scope and quality counters. Read/parse failures show unavailable rather than a fabricated value.

This is a queue subtotal of existing recorded payments. The same transactions can already be in Executive internal revenue; the two cards are **not disjoint revenue to add together**. The pending scalar supplies no historical revenue series. Its retained decorative line is explicitly labeled as having no historical trend; no week-over-week figure is invented.

## Original three mini-graph designs

The user asked to keep purple bars for Open Work Items, orange bars for Records validated today, and the teal gauge for Internal revenue. Open bars continue to use actual department counts. Orange bars now use complete, permission-filtered validation-completion event rows for seven local days, deduplicating Work Items per day; loading/partial/error history does not generate a sample peak. This extra read changes the graphic only, not the existing distinct-today count definition. The teal outline is restored without inventing a revenue target or progress percentage; the value remains the shared Executive resolver and genuine YTD marker.

## Department graph, queue and chat

- The lower graph now displays **OPEN only**. In Progress and Closed have no series/legend. The queue's independent Open/In Progress filter and active-page totals are unchanged.
- All caller-visible names from the existing SprxDepartmentPerformance catalogue are merged with current Work Item department buckets. Known departments without open items appear with 0; names are not hardcoded. Catalogue reads select only department and fully page. Loading/error states do not silently assert complete catalogue coverage.
- The final first suggestion is **Validate all open work items**. Old Show-awaiting and the retracted external-fill suggestion labels are replaced/deduplicated in the frontend even when provided by published metadata. Agent instructions/configuration remain untouched.
- Sending clears the composer immediately rather than waiting for blockingContinue to finish. Submitted text remains in the pending chat bubble. Failures restore an empty draft without auto-resending or overwriting a newer draft. The hook's synchronous in-flight guard still prevents duplicate calls.

## Correct Mike popup UI

The earlier neutral white Action form was not the current Mike form. The actual Mike `ChatActions.tsx` uses Sarah's shared green icon/title/subtitle popup header, rounded mint field container and centered pill Submit/Cancel footer. Validation now reproduces that visual structure through uniquely scoped ValidationPopupHeader/ValidationPopups styles, including backdrop blur, radius, gradient and responsive sizing. Both business Actions and the personal-delete dialog use it; no 340B backend, agent, NDC input or SDK is imported.

Validation-specific evidence tables, explicit selected Work Items, required confirmation, 1-100 bounds, Owner/actor criteria, safe failure behavior and server checks are retained. Reload evidence moves into the field area instead of adding a third footer action. No candidate is auto-selected from chat text to imitate Mike's inputs. No real approval or personal chat deletion was executed during development.

## Verification

Backend diagnostics, read-only preview and all 50 Python tests passed (35 existing plus 15 new KPI tests). Frontend production build, lint and 660 tests passed, with three existing skipped tests. Coverage includes strict money/null/zero parsing, only-one-card routing, duplicate transaction prevention, paid/as-of rules and context guards, all-catalogue zero departments, Open-only graph, daily mini-graph behavior, popup structure, composer clear/restore and the final suggestion. Existing role, approval, audit and revenue-resolver regressions remain passing.

An authenticated browser parity/pixel test and live approval/deletion test were not performed. After publication, use an authorized account to review the card/quality tooltip, all department labels/zeros, suggestion, empty composer while sending and popup appearance. Keep human approval enabled and use only approved test records for mutation acceptance.
