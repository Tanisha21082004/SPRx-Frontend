# Validation UI polish: zero-value graphics, audit design and outer scrolling

## KPI artwork without changing values

Latest design distinction: **Records validated today now uses an orange donut-style graphic**, while Open Work Items keeps purple bars. When real seven-day completion data exists, ring segments show daily shares, not a goal percentage. Zero/unavailable data uses a labeled illustrative completion ring. The KPI count, data queries and 60px chart slot are unchanged.

Open Work Items and Records validated today keep visible bar-chart artwork when their data is missing, zero, or too sparse for a useful miniature chart. The reusable SVG is explicitly labeled **Illustrative** visually, in its accessible label, and in the tooltip: its fixed decorative heights are not real counts or a time trend. The actual KPI number and data/coverage/loading/error behavior are not changed. Where sufficient real series exist, the existing actual-data mini-chart remains.

The lower department graph, Revenue awaiting validation function, Executive internal-revenue source and today's distinct completion definition remain unchanged. No decorative values enter calculations, reports or audit records.

## Clinician design, Validation data only

The top control now uses **View Audit Trail**, with the Clinician header's exact outlined white/green button styling. The same shared drawer configuration hides the extra context/Refresh toolbar and footer, matching Clinician's presentation. Its heading/subtitle still identify Validation context.

**validationOnly remains true.** The existing server-side event filter includes only CONVERSION_VALIDATED, LOST_TO_EXTERNAL and VALIDATION_COMPLETED. Clinician profile/counseling/opt-in events are not mixed into this drawer. A Validation drawer can correctly be empty before a final validation Action completes. The empty-state text explains that read-only checks do not create business audit entries. Caller permissions, event filtering, lazy loading and bounded pagination are preserved.

## No box/grid resizing

No KPI height variable, card width, grid ratio, panel dimension or responsive breakpoint was changed. CSS relational selectors scope document/root overflow:hidden and 100dvh height/min-height reset **only while `.vd-page` exists**, removing the outer dashboard scroll without locking other routes. Existing inner chat, table, history, chart and popup scrolling stays available for long content.

This is not a promise that arbitrary smaller viewports can display a desktop arrangement without the existing responsive panel switching; those rules remain unchanged as requested. No content is programmatically deleted, no metrics are fabricated, and no browser-zoom transform is introduced.

## Verification

Production build, lint and all 663 frontend tests passed (3 existing skipped tests). Tests cover fallback SVG visibility for zero/missing/sparse values, explicit illustration labeling, real-series retention, Clinician-style audit props with Validation-only filtering, route-scoped scroll locking and unchanged card/grid constants. Existing role, numeric, Action-confirmation and history regressions pass. Existing router SSR/chunk-size warnings remain.

No authenticated browser/pixel test or live approval/deletion was performed. After publication, refresh the app and review the unchanged layout, zero-value artwork, scoped Validation audit data and absence of the outer scrollbar. Necessary inner scrolling is deliberately retained.
