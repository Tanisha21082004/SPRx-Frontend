import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, Callout, Icon, NonIdealState, Spinner, Tag } from "@blueprintjs/core";
import type { IconName } from "@blueprintjs/icons";
import CounselingWorkspace from "@/components/CounselingWorkspace";
import ProgramRecommendations from "@/components/ProgramRecommendations";
import StatusPill from "@/components/StatusPill";
import { ClinicianHeader } from "@/components/ClinicianHeader";
import WorkItemsTable from "@/components/WorkItemsTable";
import {
  APPOINTMENT_WINDOW_DAYS,
  type Clock,
  type LikelihoodCategory,
  type OpportunityRow,
  appointmentsEmptyText,
  appointmentsHeaderText,
  formatCurrency,
  hasSavedScore,
  initials,
  isCounselingComplete,
  isUpcomingOpenAppointment,
  likelihoodCategory,
  localToday,
  normalizeScore,
  parseProgram,
  patientName,
  pickPrescription,
  resolveSelectedRow,
  sortAppointments,
  splitBullets,
  systemClock,
  upcomingOpenAppointments,
} from "@/sprx/clinicianModel";
import { avatarTone } from "@/sprx/clinicianPresentation";
import { counselingStepState } from "@/sprx/counselingSteps";
import { savedRecommendedPrograms } from "@/sprx/recommendedPrograms";
import {
  useAppointmentDrug,
  useOpportunities,
  usePatientPrescriptions,
  usePatientSessions,
  useWorkItems,
} from "@/sprx/useClinicianData";
import { useCounselingSubmit } from "@/sprx/useCounselingSubmit";
import { useLikelihoodScore } from "@/sprx/useLikelihoodScore";
import { useProfileSummary } from "@/sprx/useProfileSummary";
import { useStartCounseling } from "@/sprx/useStartCounseling";
import "./ClinicianDashboard.css";
import "./ClinicianExecutiveTheme.css";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatScore(score: number | null): string {
  const normalized = normalizeScore(score);
  return normalized == null ? "—" : String(normalized);
}

function formatDate(value: string | null): string {
  if (value == null) {
    return "—";
  }
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function Avatar({
  row,
  size = "md",
}: {
  row: Pick<OpportunityRow, "firstName" | "lastName">;
  size?: "md" | "lg";
}): React.ReactElement {
  return (
    <span
      className={`cd-avatar cd-avatar--${size} cd-avatar--${avatarTone(row)}`}
      aria-hidden="true"
    >
      {initials(row)}
    </span>
  );
}

const DONUT_RADIUS = 52;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

/** Likelihood score (0-100) as a ring that fills clockwise, with the number and category inside. */
function ScoreDonut({
  score,
  category,
}: {
  score: number | null;
  category: LikelihoodCategory;
}): React.ReactElement {
  const normalized = normalizeScore(score);
  const filled = normalized == null ? 0 : (normalized / 100) * DONUT_CIRCUMFERENCE;
  const tone = category === "Not scored" ? "none" : category.toLowerCase();
  return (
    <div
      className={`cd-donut cd-donut--${tone}`}
      role="img"
      aria-label={
        normalized == null
          ? "Likelihood score: not scored"
          : `Likelihood score ${normalized} out of 100, ${category}`
      }
    >
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle className="cd-donut__track" cx="64" cy="64" r={DONUT_RADIUS} />
        {normalized != null && normalized > 0 && (
          <circle
            className="cd-donut__arc"
            cx="64"
            cy="64"
            r={DONUT_RADIUS}
            strokeDasharray={`${filled} ${DONUT_CIRCUMFERENCE}`}
          />
        )}
      </svg>
      <div className="cd-donut__label" aria-hidden="true">
        <strong>{formatScore(score)}</strong>
        <span>{category}</span>
      </div>
    </div>
  );
}

function PanelCard({
  id,
  icon,
  title,
  tone = "teal",
  action,
  children,
}: {
  id: string;
  icon: IconName;
  title: string;
  tone?: "teal" | "amber" | "emerald" | "indigo" | "rose";
  action?: React.ReactNode;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className={`cd-pcard cd-pcard--${tone}`} aria-labelledby={id}>
      <header className="cd-pcard__header">
        <span className="cd-pcard__icon" aria-hidden="true">
          <Icon icon={icon} size={16} />
        </span>
        <h3 id={id}>{title}</h3>
        {action != null && <div className="cd-pcard__action">{action}</div>}
      </header>
      <div className="cd-pcard__body">{children}</div>
    </section>
  );
}

function BulletText({ text, empty }: { text: string | null; empty: string }): React.ReactElement {
  const lines = text == null ? [] : splitBullets(text);
  if (lines.length === 0) {
    return <p className="cd-empty">{empty}</p>;
  }
  if (lines.length === 1) {
    return <p className="cd-prose">{lines[0]}</p>;
  }
  return (
    <ul className="cd-bullets">
      {lines.map((line, index) => (
        <li key={`${index}-${line}`}>{line}</li>
      ))}
    </ul>
  );
}

function FieldRow({ label, value }: { label: string; value: React.ReactNode }): React.ReactElement {
  return (
    <div className="cd-row">
      <dt>{label}</dt>
      <dd>{value == null || value === "" ? "—" : value}</dd>
    </div>
  );
}

export function OpportunityPanel({
  row,
  onWorkspaceOpenChange,
}: {
  row: OpportunityRow;
  /** Lets the dashboard keep this row selected while its counseling / program popup is open. */
  onWorkspaceOpenChange: (open: boolean) => void;
}): React.ReactElement {
  const counselingFlow = useStartCounseling(row);
  const conversation = useCounselingSubmit(counselingFlow.session, counselingFlow.question);
  const [workspaceOpen, setWorkspaceOpenState] = useState(false);
  const setWorkspaceOpen = (open: boolean): void => {
    setWorkspaceOpenState(open);
    onWorkspaceOpenChange(open);
  };

  const drug = useAppointmentDrug(row.appointmentId);
  const drugSettled = row.appointmentId == null || drug.isSuccess || drug.isError;
  const prescriptions = usePatientPrescriptions(row.mrn);
  const patientSessions = usePatientSessions(row.mrn);
  const likelihood = useLikelihoodScore(row);

  const counselingComplete = isCounselingComplete(
    (patientSessions.data ?? []).filter((s) => s.opportunityId === row.opportunityId),
  );
  const prescription = useMemo(
    () => (drugSettled ? pickPrescription(prescriptions.data ?? [], drug.data ?? null) : null),
    [drugSettled, prescriptions.data, drug.data],
  );
  const prescriptionLoading = row.mrn != null && (prescriptions.isPending || !drugSettled);

  // The programs shown in the Program Recommendations pop-up: live while it is open, then the saved ones.
  const recommendedPrograms = useMemo(
    () =>
      conversation.recommendations?.programs ??
      savedRecommendedPrograms(patientSessions.data ?? [], row.opportunityId),
    [conversation.recommendations, patientSessions.data, row.opportunityId],
  );

  const profileSummary = useProfileSummary(row);
  const generatingSummary = profileSummary.isPending;
  const generatingScore = likelihood.isPending;
  const drugName = prescriptionLoading ? "Loading…" : (prescription?.drugName ?? null);
  const category = likelihoodCategory(row.likelihoodScore);
  const steps = counselingStepState(row, {
    summaryPending: Boolean(generatingSummary),
    scorePending: Boolean(generatingScore),
    counselingPending: Boolean(counselingFlow.isPending),
  });
  const scoreHintId = `cd-score-hint-${row.opportunityId}`;
  const startHintId = `cd-start-hint-${row.opportunityId}`;
  const showScoreHint = !steps.canCalculateScore && steps.scoreHint != null;
  const showStartHint = !steps.canStartCounseling && steps.startHint != null;

  return (
    <aside className="cd-panel" aria-label={`Details for ${patientName(row)}`}>
      <header className="cd-panel__header">
        <Avatar row={row} size="lg" />
        <div className="cd-panel__who">
          <p className="cd-eyebrow">{row.opportunityId}</p>
          <h2>{patientName(row)}</h2>
          <div className="cd-chips">
            <span className="cd-chip">MRN {row.mrn ?? "—"}</span>
            {row.age != null && <span className="cd-chip">{row.age} yrs</span>}
            {row.sex != null && <span className="cd-chip">{row.sex}</span>}
            {row.department != null && <span className="cd-chip">{row.department}</span>}
          </div>
        </div>
      </header>

      <PanelCard id="cd-sec-details" icon="properties" title="Opportunity Details" tone="indigo">
        <dl className="cd-rows">
          <FieldRow
            label="Conversion Status"
            value={
              row.conversionStatus != null ? <StatusPill status={row.conversionStatus} /> : null
            }
          />
          <FieldRow
            label="Ext. Pharmacy Name"
            value={prescriptionLoading ? "Loading…" : prescription?.pharmacyName}
          />
          <FieldRow label="Drug Name" value={drugName} />
          <FieldRow
            label="Drug Brand"
            value={prescriptionLoading ? "Loading…" : prescription?.drugBrand}
          />
          <FieldRow label="Provider Name" value={row.providerName} />
        </dl>
      </PanelCard>

      <PanelCard
        id="cd-sec-summary"
        tone="teal"
        icon="person"
        title="Profile Summary"
        action={
          <div className="cd-btnrow">
            <Button
              small
              outlined
              intent="primary"
              icon="predictive-analysis"
              text={generatingSummary ? "Generating Summary…" : "Generate Patient Profile Summary"}
              loading={generatingSummary}
              disabled={generatingSummary}
              onClick={() => void profileSummary.generate()}
            />
          </div>
        }
      >
        <BulletText
          text={row.patientProfileSummary}
          empty="No profile summary has been saved for this patient yet."
        />
        <div aria-live="polite" aria-busy={generatingSummary}>
          {generatingSummary && <p>Generating and saving the selected patient’s summary…</p>}
          {profileSummary.message && (
            <Callout intent="primary" icon="info-sign" className="cd-callout">
              {profileSummary.message}
            </Callout>
          )}
          {profileSummary.error != null && (
            <Callout intent="danger" icon="error" className="cd-callout">
              Could not generate and save this patient’s summary:{" "}
              {errorMessage(profileSummary.error)}
            </Callout>
          )}
        </div>
      </PanelCard>

      <PanelCard
        id="cd-sec-score"
        tone="amber"
        icon="target"
        title="Likelihood Score"
        action={
          <div className="cd-btnrow">
            <Button
              small
              outlined
              intent="warning"
              icon="predictive-analysis"
              text={
                hasSavedScore(row) ? "Recalculate Likelihood Score" : "Calculate Likelihood Score"
              }
              loading={generatingScore}
              disabled={!steps.canCalculateScore}
              aria-describedby={showScoreHint ? scoreHintId : undefined}
              onClick={() => void likelihood.calculate()}
            />
            {showScoreHint && (
              <p id={scoreHintId} className="cd-muted cd-step-hint">
                {steps.scoreHint}
              </p>
            )}
          </div>
        }
      >
        <div className="cd-score">
          <ScoreDonut score={row.likelihoodScore} category={category} />
          <dl className="cd-score__facts">
            <div>
              <dt>Barrier</dt>
              <dd>{row.barrierRationale?.trim() || row.primaryBarrier || "—"}</dd>
            </div>
            <div>
              <dt>Drug Name</dt>
              <dd>{drugName ?? "—"}</dd>
            </div>
          </dl>
        </div>
        <div aria-live="polite" aria-busy={generatingScore}>
          {generatingScore && (
            <p>Calculating and saving the selected patient’s score and rationale…</p>
          )}
          {likelihood.message && (
            <Callout
              intent={likelihood.refreshPending ? "warning" : "success"}
              className="cd-callout"
            >
              {likelihood.message}
            </Callout>
          )}
          {likelihood.error != null && (
            <Callout intent="danger" icon="error" className="cd-callout">
              Could not calculate and save this patient’s score: {errorMessage(likelihood.error)}
            </Callout>
          )}
        </div>
      </PanelCard>

      <PanelCard
        id="cd-sec-rationale"
        icon="lightbulb"
        title="Likelihood Score Rationale"
        tone="emerald"
      >
        <BulletText
          text={row.scoreRationale}
          empty="No score rationale has been saved for this patient yet."
        />
        {generatingScore && (
          <p className="cd-muted" role="status">
            Updating from the same saved scoring action…
          </p>
        )}
      </PanelCard>

      {(recommendedPrograms.length > 0 || (counselingComplete && row.programs.length > 0)) && (
        <PanelCard id="cd-sec-programs" icon="heart" title="Recommended Programs" tone="rose">
          {recommendedPrograms.length > 0 ? (
            <ul className="cd-programs">
              {recommendedPrograms.map((program, index) => (
                <li key={`${index}-${program.programId}`}>
                  <div className="cd-programs__title">
                    <strong>{program.programName}</strong>
                  </div>
                  <dl className="cd-program-facts">
                    <dt>Benefit</dt>
                    <dd>{program.benefitSummary || "—"}</dd>
                    <dt>Eligibility</dt>
                    <dd>{program.eligibilityReason || "—"}</dd>
                    <dt>Relevance</dt>
                    <dd>{program.relevanceToBarrier || "—"}</dd>
                  </dl>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="cd-programs">
              {row.programs.map((summary, index) => {
                const program = parseProgram(summary);
                return (
                  <li key={`${index}-${program.title}`}>
                    <div className="cd-programs__title">
                      <strong>{program.title}</strong>
                      {program.active != null && (
                        <Tag minimal round intent={program.active ? "success" : "none"}>
                          {program.active ? "Active" : "Inactive"}
                        </Tag>
                      )}
                    </div>
                    {program.details.map((detail) => (
                      <p key={detail} className="cd-muted cd-small">
                        {detail}
                      </p>
                    ))}
                  </li>
                );
              })}
            </ul>
          )}
        </PanelCard>
      )}

      <div className="cd-panel__footer">
        {counselingFlow.error != null && (
          <Callout intent="danger" icon="error" className="cd-callout">
            {errorMessage(counselingFlow.error)}
          </Callout>
        )}
        {row.mrn == null && (
          <p className="cd-muted cd-small">
            This opportunity has no MRN, so counseling can&apos;t start.
          </p>
        )}
        <Button
          large
          fill
          intent="primary"
          icon="chat"
          text={`${counselingFlow.canRetry ? "Retry Counseling" : "Start Counseling"} for ${patientName(row)}`}
          loading={counselingFlow.isPending}
          disabled={!steps.canStartCounseling}
          aria-describedby={showStartHint ? startHintId : undefined}
          onClick={() => {
            setWorkspaceOpen(true);
            void counselingFlow.start();
          }}
        />
        {showStartHint && (
          <p id={startHintId} className="cd-muted cd-step-hint">
            {steps.startHint}
          </p>
        )}
      </div>

      {workspaceOpen && conversation.recommendations != null && (
        <ProgramRecommendations
          patient={row}
          recommendations={conversation.recommendations}
          session={counselingFlow.session}
          onClose={() => setWorkspaceOpen(false)}
        />
      )}
      {workspaceOpen && conversation.recommendations == null && (
        <CounselingWorkspace
          patient={row}
          question={conversation.question}
          loading={counselingFlow.isPending}
          error={counselingFlow.error != null ? errorMessage(counselingFlow.error) : null}
          onRetry={counselingFlow.canRetry ? () => void counselingFlow.start() : undefined}
          onSubmit={counselingFlow.session != null ? conversation.submit : undefined}
          onRetrySubmit={conversation.canRetry ? conversation.retry : undefined}
          submitting={conversation.isPending}
          submitError={conversation.error != null ? errorMessage(conversation.error) : null}
          onClose={() => setWorkspaceOpen(false)}
        />
      )}
    </aside>
  );
}

/** This is James Wright's clinician dashboard, so his name is shown in the header. */
const CLINICIAN_NAME = "James Wright";

/** The one-screen layout (no page scrolling) only applies at the two-column desktop width. */
const DESKTOP_QUERY = "(min-width: 1200px)";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Keeps the Appointments and Work Items cards on screen without scrollbars and without blank space:
 * the stack is laid out at the column width and, if it is taller than the space the window leaves
 * for it, shrunk uniformly until it fits. The stack is then given exactly the available height, so
 * when there is spare room the two cards stretch (their rows grow) to fill it down to the bottom.
 * Re-fits on resize, font load and every render (data loads, selection). Below the desktop width
 * the page scrolls normally and nothing is scaled or stretched.
 */
function useFitStack() {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  const fit = () => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) {
      return;
    }
    if (typeof window.matchMedia !== "function" || !window.matchMedia(DESKTOP_QUERY).matches) {
      inner.style.width = "";
      inner.style.height = "";
      inner.style.transform = "";
      return;
    }
    const width = outer.clientWidth;
    const height = outer.clientHeight;
    if (!width || !height) {
      return;
    }
    const naturalHeight = (scale: number) => {
      inner.style.width = `${width / scale}px`;
      // Measure the cards at their natural height (not stretched).
      inner.style.height = "";
      inner.style.transform = "";
      return inner.offsetHeight;
    };
    let scale = 1;
    for (let step = 0; step < 6; step += 1) {
      const next = Math.min(1, height / naturalHeight(scale));
      const settled = Math.abs(next - scale) < 0.002;
      scale = next;
      if (settled) {
        break;
      }
    }
    // A wider layout is never taller, so shrinking once more is always safe.
    const finalHeight = naturalHeight(scale);
    if (finalHeight * scale > height) {
      scale = Math.min(1, height / finalHeight);
    }
    inner.style.width = `${width / scale}px`;
    // Fill the column exactly: spare height is shared by the cards, so no blank space remains.
    inner.style.height = `${height / scale}px`;
    inner.style.transform = scale < 1 ? `scale(${scale})` : "";
  };

  useIsomorphicLayoutEffect(fit);

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => fit());
    observer.observe(outer);
    void document.fonts?.ready.then(() => fit());
    return () => observer.disconnect();
    // `fit` only reads refs, so it is safe to set this up once.
  }, []);

  return { outerRef, innerRef };
}

export default function ClinicianDashboard({
  clock = systemClock,
}: {
  /** Injectable clock for the appointments window (tests); defaults to the system clock. */
  clock?: Clock;
} = {}): React.ReactElement {
  const opportunities = useOpportunities();
  const workItems = useWorkItems();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Opportunity whose counseling / program popup is open; it stays selected until the popup closes. */
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const allRows = useMemo(
    () => sortAppointments(opportunities.data ?? [], "date", "asc"),
    [opportunities.data],
  );
  /** Local calendar "today", evaluated once per mount (a reload picks up a new day). */
  const [windowToday] = useState(() => localToday(clock));
  /** Local time used for the greeting and the long date in the subline. */
  const [now] = useState(() => clock());
  const isVisible = useCallback(
    (row: OpportunityRow) => isUpcomingOpenAppointment(row, windowToday, APPOINTMENT_WINDOW_DAYS),
    [windowToday],
  );
  /** The Appointments table lists only OPEN opportunities within today..today+14 days. */
  const rows = useMemo(
    () => upcomingOpenAppointments(allRows, windowToday, APPOINTMENT_WINDOW_DAYS),
    [allRows, windowToday],
  );
  const selected = resolveSelectedRow(allRows, selectedId, pinnedId, isVisible);
  const effectiveSelectedId = selected?.opportunityId ?? null;
  const { outerRef, innerRef } = useFitStack();

  return (
    <div className="cd-shell cd-light">
      <ClinicianHeader
        name={CLINICIAN_NAME}
        now={now}
        refreshing={Boolean(opportunities.isFetching || workItems.isFetching)}
        onRefresh={() => {
          void opportunities.refetch();
          void workItems.refetch();
        }}
      />
      <main className="cd-main">

        <div className="cd-content">
          <div className="cd-stack-fit" ref={outerRef}>
            <div className="cd-stack" ref={innerRef}>
              <section className="cd-card" aria-label="Appointments">
                <header className="cd-card__header">
                  <h2>
                    <span className="cd-card__heading-icon" aria-hidden="true">
                      <Icon icon="calendar" size={18} />
                    </span>
                    Appointments
                  </h2>
                  <span className="cd-muted">{appointmentsHeaderText(rows.length)}</span>
                </header>

                {opportunities.isPending && (
                  <div className="cd-state">
                    <Spinner size={32} />
                    <p>Loading opportunities from Foundry…</p>
                  </div>
                )}
                {opportunities.isError && (
                  <NonIdealState
                    icon="error"
                    title="Could not load opportunities"
                    description={errorMessage(opportunities.error)}
                    action={<Button onClick={() => void opportunities.refetch()}>Retry</Button>}
                  />
                )}
                {opportunities.isSuccess && rows.length === 0 && (
                  <NonIdealState icon="search" title={appointmentsEmptyText()} />
                )}
                {opportunities.isSuccess && rows.length > 0 && (
                  <div className="cd-table-wrap cd-table-wrap--fit">
                    <table className="cd-table cd-table--appointments">
                      <colgroup>
                        <col className="cd-col--date" />
                        <col className="cd-col--patient" />
                        <col className="cd-col--department" />
                        <col className="cd-col--provider" />
                        <col className="cd-col--type" />
                        <col className="cd-col--value" />
                        <col className="cd-col--status" />
                      </colgroup>
                      <thead>
                        <tr>
                          <th>
                            <span className="cd-th__line">Appointment</span>
                          </th>
                          <th>
                            <span className="cd-th__line">Patient</span>
                          </th>
                          <th>
                            <span className="cd-th__line">Department</span>
                          </th>
                          <th>
                            <span className="cd-th__line">Provider</span>
                          </th>
                          <th aria-label="Appointment Type" title="Appointment Type">
                            <span className="cd-th__line">Appointment</span>{" "}
                            <span className="cd-th__line">Type</span>
                          </th>
                          <th
                            className="cd-th--value"
                            aria-label="Opportunity Value for 30 Days Supply"
                            title="Opportunity Value for 30 Days Supply"
                          >
                            <span className="cd-th__line">Opportunity Value</span>{" "}
                            <span className="cd-th__line">for 30 Days Supply</span>
                          </th>
                          <th>
                            <span className="cd-th__line">Status</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => {
                          const isSelected = row.opportunityId === effectiveSelectedId;
                          return (
                            <tr
                              key={row.opportunityId}
                              className={isSelected ? "is-selected" : undefined}
                              tabIndex={0}
                              aria-selected={isSelected}
                              onClick={() => setSelectedId(row.opportunityId)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  setSelectedId(row.opportunityId);
                                }
                              }}
                            >
                              <td data-label="Appointment">
                                <strong>{formatDate(row.appointmentDate)}</strong>
                                <span className="cd-muted">{row.appointmentTime ?? ""}</span>
                              </td>
                              <td data-label="Patient">
                                <div className="cd-patient">
                                  <Avatar row={row} />
                                  <div>
                                    <strong>{patientName(row)}</strong>
                                    <span className="cd-muted">MRN {row.mrn ?? "—"}</span>
                                  </div>
                                </div>
                              </td>
                              <td data-label="Department">{row.department ?? "—"}</td>
                              <td data-label="Provider">{row.providerName ?? "—"}</td>
                              <td data-label="Appointment Type">
                                {row.appointmentType != null ? (
                                  <span className="cd-chip">{row.appointmentType}</span>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td
                                className="cd-value"
                                data-label="Opportunity Value for 30 Days Supply"
                              >
                                {formatCurrency(row.opportunityValue30Day)}
                              </td>
                              <td data-label="Status">
                                <StatusPill status={row.conversionStatus} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <WorkItemsTable
                items={workItems.data}
                opportunities={allRows}
                isPending={workItems.isPending}
                error={workItems.isError ? workItems.error : null}
                onRetry={() => void workItems.refetch()}
              />
            </div>
          </div>

          {selected != null ? (
            <OpportunityPanel
              key={selected.opportunityId}
              row={selected}
              onWorkspaceOpenChange={(open) => {
                setPinnedId(open ? selected.opportunityId : null);
                if (!open && !isVisible(selected)) {
                  // The decision closed this opportunity: move on to the first visible appointment.
                  setSelectedId(rows[0]?.opportunityId ?? null);
                }
              }}
            />
          ) : (
            opportunities.isSuccess &&
            rows.length > 0 && (
              <aside className="cd-panel cd-panel--empty">
                <NonIdealState
                  icon={
                    <span className="cd-empty-icon" aria-hidden="true">
                      <Icon icon="clipboard" size={28} color="#0f6b78" />
                    </span>
                  }
                  iconMuted={false}
                  title="Select an appointment"
                  description="Choose a row to see that patient's opportunity details, profile summary and likelihood score."
                />
              </aside>
            )
          )}
        </div>
      </main>
    </div>
  );
}
