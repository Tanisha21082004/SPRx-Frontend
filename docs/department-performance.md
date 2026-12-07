# Department Performance: Opportunity + Counseling Session

This table and its department opportunity brief use a separate, versioned server result:
`Executive KPI (CURRENT).programTotalsJson.opportunityDepartmentPerformance`.
The result marker is `opportunity-counseling-v1`, schemaVersion 1. It is not a new object type.

## Rules

- Start with unique Opportunity IDs. Department comes from Opportunity.department.
- Join Counseling Session.opportunityId to Opportunity.opportunityId, validating the MRN when
  the Opportunity exists. Count each opportunity once, not once per counseling session.
- The latest complete, timestamped, explicitly linked CONVERTED/DECLINED session determines the
  terminal outcome; otherwise use the Opportunity's conversionStatus. In-progress conversations
  and generated recommendations do not imply enrollment. Conflicting simultaneous decisions fail closed.
- Retain historical explicitly linked terminal sessions after an opportunity leaves the rolling
  source. Use the saved session department; missing departments are shown as Unknown rather than
  inferred from another appointment or another opportunity for the same patient.
- Legacy counseling history without opportunityId is excluded from the opportunity-level join, but can contribute to the department fallback below.
- Total = OPEN + CONVERTED + DECLINED; rate = CONVERTED / Total; Converted shows converted/total.
- Potential Revenue = sum of available 30-day estimates on OPEN opportunities only, using the
  same `prescriptionJson.estimated_opportunity_value_for_30day` parsing rules as the clinician
  page. Arrays sum valid entries. Missing/invalid values are not guessed: no open opportunities
  yields zero; open opportunities with no usable estimates yield unavailable (—). The server
  result retains missing-value counts for audit.

## Latest Counseling Session fallback and capture classification

For a department absent from usable opportunity metrics, select MAX(counseling_date) per MRN,
matching the supplied pipeline. Null MRNs/dates cannot join back and are excluded. Same-date
conflicting outcomes use the maximum known session_start_timestamp; null timestamps are ignored
by MAX. If differing outcomes still tie, abort refresh with a data-quality error, retaining the old
snapshot rather than silently classifying the patient. Same-outcome duplicate sessions never add
another patient within a department.

The pipeline does not filter sessionComplete or require opportunityId, so neither filter is added
to this fallback. Its conversion denominator is distinct MRNs with latest dated counseling records
in that department, including in-progress/not-converted outcomes; numerator is CONVERTED.
Declined counts DECLINED. Open opportunities and estimated revenue cannot be inferred and stay —.
A genuine zero in an existing opportunity department is not replaced with another denominator.
The UI labels each metric source and lets every capture department be selected even if neither
performance source has a row. Selection never falls back silently to a different department.

Financial capture (user rule, 2026-11-17) uses only the Financial Transaction object; counseling
and opportunity outcomes never reclassify a transaction:

- Capture Rate = INTERNAL transactions / all transactions (distinct transactionId) per department.
- Gross Revenue = payerPaidAmount + patientCopayCollected over INTERNAL transactions.
- Gross Margin = grossMargin (missing as 0) over INTERNAL transactions.
- Missed Opportunity Revenue = wacMissedOpportunity (missing as 0) over transactions not captured.

The headline financial cards use the same rule, so the department rows sum to the headline totals.
The brief exposes available financial data separately from unavailable opportunity metrics.
No underlying pharmacy fill or patient decision is rewritten.

## Other scopes

Capture Rate by Department and financial headline metrics follow the Financial Transaction-only rule above.
The Patient Counseling / Active Programs summary retains its existing appointment-based scope,
which is stated on the screen. The old Department Performance pipeline rows are not used to fill
this new table: they have a different denominator and potential-revenue definition.

## Deployment

Merge the Python function, refresh-action binding and React changes together. Publish the React
app from Main, run Refresh Executive KPIs on Main, then verify the new source marker and table.
Until the new snapshot exists, the UI prompts for Refresh data rather than showing old definitions.
No patient decisions or source records are changed by this reporting change.
