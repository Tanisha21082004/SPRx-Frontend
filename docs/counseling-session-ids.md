# Counseling session and Work Item IDs

## Behavior

The existing Start Patient Counseling action now allocates the Counseling Session primary key on the server:

- `COUN-YYYY-NNN`, with a minimum of three digits (001, 142, 999, 1000, ...).
- UTC year at session creation, matching the existing UTC counseling date.
- One plus the **numeric** maximum matching ID currently present for that year; not a string sort or a row count.
- A new UTC year starts at 001 when no matching sessions exist in that year.
- Existing session IDs, clinical fields, and relationships are not renamed or rewritten.

No new dataset, object type, counter object, or function identity was introduced. The existing session type has one additional optional, hidden, edit-only string property: `sessionStartRequestId`.

## Retry and compatibility

The action's existing `counselingId` input remains a UUID v4 **request token**, despite its legacy parameter name. Its display name is now Session Start Request ID. The generated session's actual primary key is the COUN-formatted ID. The UUID is stored in `sessionStartRequestId` and reused for retries of that Start request.

The backend validates opportunity/appointment/patient/clinician context before checking prior requests. A committed request is a no-op on retry; a different patient's or clinician's request is rejected. Legacy UUID-primary-key sessions still resolve through the original UUID lookup.

React polls the exact request token, checks the returned patient/opportunity/clinician context, and retains the actual returned Counseling ID for subsequent response submissions and decisions. It never selects a patient's latest historical session. Multiple matches are an error, not an arbitrary selection. Question-generator failure resumes the same created session without creating another.

## No-counter operational constraints

- **Snapshot isolation is required** for this action. Concurrent creations of the same candidate primary key must conflict, never overwrite. A failed caller retries with its original UUID; the next invocation either finds its committed request or recalculates the maximum. Do not enable read-committed behavior.
- Callers must see the complete session ID space. Row-level filtering, invisible pending external writes, or separate writers assigning these same IDs can invalidate maximum-based allocation. Do not deploy to such a configuration without a shared allocation mechanism.
- This intentionally uses existing sessions instead of a persistent counter. Deleting the highest-numbered sessions permits those numbers to be reused; retain session records if permanent non-reuse is required. An unreadable/failed scan aborts allocation rather than falling back to a local counter.
- The ID scan selects only the primary key and streams matching IDs. Large yearly volumes are subject to Functions/OSDK execution limits; an incomplete/failed scan must fail the action, not silently allocate from partial results.
- The change applies to this Start action and its callers, not unrelated generic create/import actions that accept explicit session IDs.

## Work Item IDs on Opt-in

The existing Opt In Counseling action now allocates `WI-YYYY-NNN` in the same way: UTC creation year, numeric maximum existing suffix plus one, minimum three digits, and a new year's first number 001. Existing UUID Work Item IDs are unchanged.

All **ten existing Work Item properties** remain populated: `uniqueId`, `counselingId`, `opportunityId`, `mrn`, `department`, `createdAt`, `dateCreated`, `action1`, `action2`, and `status`. `counselingId` is the actual current COUN session primary key, `status` remains OPEN, and both the Counseling Session outcome and Opportunity conversionStatus are set to `LIKELY CONVERTED` in the same edit batch. The Appointment is not edited by Opt-in.

No Work Item schema properties, counter records, datasets, object types, or function identities are added. The existing action's UUID `workItemId` input is now a technical request token, not the stored primary key. For numbered items, the existing one-item-per-opportunity/session rule provides durable replay detection: an exact linked item with recorded opt-in statuses is a no-op; inconsistent statuses or ambiguous matches are errors. Legacy UUID-item retries retain their exact-ID handling. A different session's item is never substituted.

After a successful apply, React resolves the saved item's actual `uniqueId` by the exact session/opportunity pair (or legacy UUID request key). If indexing is delayed, Retry resumes readback only without applying Opt-in again. Resolving a Work Item never reads prescription text or patient identifiers beyond the requested object IDs.

The same no-counter constraints above apply to WI IDs: snapshot isolation on **both** Start and Opt-in, complete ID visibility, retained highest-numbered history, and no conflicting external ID writers are required.

Work Item changes were covered by backend unit tests (including all ten fields, statuses, legacy/new replay handling, numeric ordering, year rollover, ambiguity, and scan failure) and frontend tests (including canonical WI readback, context mismatch, and read-only retry). The full suites passed: 95 backend tests and 552 frontend tests, plus diagnostics, frontend build, and lint. An Ontology preview confirmed Opt-in rejects an incomplete session; no eligible completed session owned by the current user was available for a successful end-to-end Opt-in preview. No Work Items or opt-in status changes were created during these tests. **Before production deployment, validate a successful Opt-in and concurrent/retry behavior using authorized completed sessions on the branch.**

## Verification and release

Verified locally: frontend production build, ESLint, full frontend test suite; backend diagnostics and full backend tests. Coverage includes numeric 999/1000 ordering, yearly reset, continuation after existing IDs, context mismatch, ambiguous requests, legacy UUID recovery, failed reads, and stable request tokens across retry.

A non-persisting function preview successfully proposed a COUN-formatted creation against available Ontology data. Branch-only Action tests created sequential sessions, including an overlapping pair of distinct Start requests; replaying a committed request produced no edits. A read-only check confirmed that the main branch's formatted-session count was unchanged. Test records are branch-only user edits, not source data or intended production history.

Before production release:

1. Confirm snapshot isolation is enabled on both Start and Opt-in actions and that all intended users have visibility of the full ID spaces. Repeat concurrent-start and concurrent-opt-in checks with representative clinician identities and authorized completed sessions.
2. Review the global branch proposal containing the schema property, function version, action binding, SDK dependency, and React code together.
3. Publish/deploy the coordinated frontend/backend change. Old loaded clients expect UUID primary keys and must be refreshed during cutover; do not switch the production action while serving only the old frontend.
4. On main, regenerate/synchronize the Developer Console SDK and function version binding through the global-branch release workflow. Verify no branch-only SDK/function binding or branch test data is unintentionally used for production.
5. Start a real authorized session and confirm its saved Counseling ID and subsequent submissions use the new format. Do not promote the branch-only test records.
