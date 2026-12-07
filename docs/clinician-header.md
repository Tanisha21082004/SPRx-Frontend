# Executive-style Clinician header

The Clinician page now has the same header hierarchy as SPRx Executive:

- Full-width green UHealth top bar, date pill and clinician identity.
- A separate greeting with the clinician's name and a short clinical-workflow subtitle.
- Refresh data and View Audit Trail actions below the top bar. The dashboard Back to applications control was subsequently removed at the user's request.

`ClinicianHeader` is presentational. It receives the existing dashboard clock and clinician name.
Refresh delegates to the existing opportunities and work-items query `refetch` methods; repeat
refresh is disabled while either query is fetching. It does not trigger counseling, KPI mutation,
or other write actions. Audit uses the existing read-only audit drawer and Foundry permissions.

The clinical panels, selection/step gating, popups, authentication and counseling actions are unchanged.
The main area retains its desktop fit and mobile behavior. Header styles are scoped under the
Clinician root, with a `:has(> .cd-header)` rule to outrank the base root's `display: block` regardless
of stylesheet load order.

Verification:

- Build and lint pass; all unit tests pass.
- Tests cover date/identity/greeting, action placement, refresh callback/loading state, Back-link removal,
  initially closed audit drawer and the retained clinical workflow tests.
- Temporary headless Chromium header-layout fixture (real styles and header, placeholder clinical
  panels) checked 1919×1033, 1440×900, 1366×768, 1280×720, 1024×768, 390×844, 375×667. No header/action
  clipping or overlap was detected; desktop viewport sizing was preserved. This was not an
  authenticated live-data end-to-end test.
