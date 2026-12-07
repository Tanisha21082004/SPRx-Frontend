# Direct-source executive KPI cards

## Scope

The four executive headline cards and Patient Counseling panel no longer read their values from
`SprxExecutiveKpi` or `SprxWeeklyKpi`. Department Performance and the opportunity brief now also read direct Counseling Session outcomes
(YTD) and direct OPEN Opportunity estimates (current snapshot). Capture tables and Active Programs
retain their existing summaries. No ingestion pipeline or financial amounts were changed.

The Financial Transaction object is backed by `SpRx_financial_transactions`. The application reads it
through the OSDK, so Foundry object permissions remain enforced. Dataset additions must be built/synced
and indexed in that object before the app can read them. This does not bypass indexing by downloading
dataset files into the browser.

## YTD rules (retained)

Both panels use January 1 through the current UTC calendar date, inclusive. Financials use
`transactionDate`; counseling counts use `counselingDate`. Missing dates, prior years, and future dates
are excluded. The window rolls over when an open dashboard crosses UTC midnight. The four financial
card headings always retain `· YTD`, including loading and error states.

| Card | Direct-source rule |
| --- | --- |
| Total revenue | Sum of payer paid amount + collected copay for INTERNAL transactions |
| Operating margin | Sum of gross margin for INTERNAL transactions |
| Overall capture rate | INTERNAL transaction count / all transaction count; no rate when the denominator is zero |
| Estimated missed opportunity | Sum of WAC missed opportunity for EXTERNAL transactions |

Financial sums and counts are server-side OSDK aggregations; individual financial records are not
loaded into the browser. Department mini-bars use the same direct-source aggregation. Null department
and pharmacy groups are included; an independent total count verifies aggregation coverage, so a
group-limit truncation cannot silently understate the headline totals. Missing amounts retain the
existing zero-contribution rule. Pharmacy classification is case/whitespace normalized. Opportunity
conversion does not reclassify an EXTERNAL transaction as INTERNAL.

## Patient Counseling

- Count distinct YTD counseling IDs, not appointments or opportunities.
- Converted: outcome CONVERTED (case/whitespace normalized).
- Not converted: all other included sessions; declined is a subset, not an additional category.
- Declined: outcome DECLINED. Session completion alone is not conversion.
- Revenue: YTD Financial Transaction payer + copay amounts for distinct MRNs with a converted YTD
  counseling session. Each transaction is aggregated once even when the patient has multiple sessions.
  This preserves the existing revenue definition, including its lack of a pharmacy-type filter.
- Gross margin: the existing 26.1% estimate on converted revenue, not a new margin definition.

The session query fetches all pages before publishing totals, selecting only counseling ID/date,
outcome and MRN. No names, conversations, or other patient details are loaded for these metrics. Data
is kept in the authenticated OSDK cache, not local storage. Read errors are shown rather than replaced
with potentially stale Executive KPI values.

## Validation and decision workflow

- Opt-in remains provisional: current Session outcome and Opportunity conversion status become
  LIKELY CONVERTED; one OPEN Work Item is created. It does not request an executive recalculation or
  display executive KPI sync messages. The Work Item confirmation remains.
- Opt-out uses the existing action to set the current Session outcome and Opportunity to DECLINED.
  The existing executive refresh remains, and direct department counts pick up the saved outcome.
- Bulk Convert Patients function 0.4.0 atomically sets the exact linked Session outcome and Opportunity
  status CONVERTED and closes the Work Item, preserving evidence checks, explicit approval, access
  checks, dates and financial amounts. A third audit event records a changed Session outcome.
- The action must be bound to function 0.4.0 by deploying the Ontology-only action-binding proposal.
  Publishing a function on main alone does not replace an older action version pin.
- Successful validation locks out repeat submission immediately. The app polls read-only confirmation
  of the selected closed Work Items and their exact linked Opportunity/Session outcomes before
  requesting one executive recalculation. A separate read/refresh-only retry never reapplies approval.
- No historical closed Work Items are backfilled by this update. YTD counts still require a valid
  counselingDate in this year; original dates are not overwritten to force a KPI increase.
- Revenue only changes when the newly converted patient's qualifying YTD financial transactions were
  not already included. Validation does not create or duplicate revenue.

Department rate is CONVERTED / all YTD Counseling Sessions in that department. Every stored outcome
contributes to the denominator, including LIKELY CONVERTED, DECLINED, other values, and blank/null
outcomes. The Converted fraction uses the same total (for example, 2/10 = 20%). Not converted equals
all sessions minus converted; declined remains its separately counted subset. With zero sessions the
rate is unavailable, not zero. Counts use the Session's own department. Open counts and potential revenue use distinct
OPEN Opportunity objects and their parsed 30-day estimate; incomplete pages or source errors do not
become fake zero values. Grouped session totals are checked against an independent source count.

## Refresh

The OSDK hooks own initial reads, caching, and action-driven invalidation. Counseling sessions also
subscribe to object updates. A visibility-aware 15-second revalidation timer and focus/visibility
listeners reload the direct source reads to pick up incremental financial indexing and changes made
in another browser. Background-tab polling is paused, overlapping timer reads are coalesced, and all
timers/listeners are removed on unmount. Automatic revalidation never applies write actions.

Manual Refresh data reloads the direct sources independently of the existing legacy department KPI
calculation; denial/failure of that calculation must not prevent the highlighted cards from reloading.
The other sections retain their existing refresh behavior.

## Verification

- Unit tests for direct financial formulas, incremental changes, aggregation coverage, zero data,
  null/unknown groups, UTC year boundaries, distinct counseling IDs/MRNs, pending and declined outcomes.
- Hook tests for object selection, YTD query predicates, all-page gating, revenue filtering, failures,
  and manual source reloading.
- Dashboard rendering tests demonstrate stale Executive KPI values are ignored for the highlighted
  cards, YTD labels remain present, and unchanged department panels retain their existing behavior.
- Run `npm run build`, `npm run lint`, and `npm run test` before publishing.
