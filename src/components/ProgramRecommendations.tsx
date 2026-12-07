import { useId, useState } from "react";
import { Button, Callout, Dialog } from "@blueprintjs/core";
import { type OpportunityRow, isOpenStatus, patientName } from "@/sprx/clinicianModel";
import type { ProgramRecommendations as Recommendations } from "@/sprx/counselingSubmit";
import { useCounselingDecision } from "@/sprx/useCounselingDecision";
import { KPI_SYNC_MESSAGE } from "@/sprx/executiveKpiRefresh";
import type { ActiveCounselingSession } from "@/sprx/useStartCounseling";
import "./CounselingWorkspace.css";
import "./CounselingExecutiveTheme.css";

interface ProgramRecommendationsProps {
  patient: OpportunityRow;
  recommendations: Recommendations;
  /** The completed counseling session the decision is recorded against. */
  session: ActiveCounselingSession | null;
  onClose: () => void;
}

export const WORK_ITEM_CREATED_MESSAGE =
  "Work Item created. It is listed under Work Items on the dashboard.";
export const DECLINED_MESSAGE = "Opportunity marked Declined.";

function errorText(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "The selection could not be saved.";
}

export default function ProgramRecommendations({
  patient,
  recommendations,
  session,
  onClose,
}: ProgramRecommendationsProps): React.ReactElement {
  const id = useId();
  const { programs, narrative } = recommendations;
  const decision = useCounselingDecision(session);
  const [confirmOptOut, setConfirmOptOut] = useState(false);
  const alreadyDecided =
    patient.conversionStatus != null &&
    !isOpenStatus(patient.conversionStatus) &&
    decision.result == null;
  const locked =
    session == null ||
    alreadyDecided ||
    decision.result != null ||
    decision.pending != null ||
    decision.attempted != null;
  const { result } = decision;

  return (
    <Dialog
      isOpen
      title={`Program Recommendations · ${patientName(patient)}`}
      className="cq-dialog cd-light-dialog"
      portalClassName="cd-light-portal"
      onClose={onClose}
      canOutsideClickClose={false}
    >
      <div className="cq-content">
        <section className="cq-field" aria-labelledby={`${id}-programs`}>
          <h2 id={`${id}-programs`}>Recommended programs</h2>
          {programs.length === 0 ? (
            <p>No eligible programs were confirmed for this patient.</p>
          ) : (
            <ul className="cq-programs">
              {programs.map((program, index) => (
                <li key={`${index}-${program.programId}`}>
                  <h3>{program.programName}</h3>
                  <dl>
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
          )}
        </section>
        <section className="cq-field" aria-labelledby={`${id}-narrative`}>
          <h2 id={`${id}-narrative`}>Recommendation</h2>
          <p>{narrative || "—"}</p>
        </section>

        {result?.kind === "OPT_IN" && (
          <Callout intent="success" role="status">
            {WORK_ITEM_CREATED_MESSAGE}
          </Callout>
        )}
        {result?.kind === "OPT_OUT" && (
          <Callout intent="none" role="status">
            {DECLINED_MESSAGE}
          </Callout>
        )}
        {result?.kind === "OPT_OUT" && decision.kpiSync === "pending" && (
          <Callout role="status">Decision saved. Updating executive KPIs…</Callout>
        )}
        {result?.kind === "OPT_OUT" && decision.kpiSync === "success" && (
          <Callout intent="success" role="status">Executive KPIs updated.</Callout>
        )}
        {result?.kind === "OPT_OUT" && decision.kpiSync === "error" && (
          <Callout intent="warning" role="alert">{KPI_SYNC_MESSAGE}</Callout>
        )}
        {alreadyDecided && (
          <Callout role="status">{`Opportunity already ${patient.conversionStatus}.`}</Callout>
        )}
        {decision.error != null && (
          <Callout intent="danger" role="alert">
            <p>{errorText(decision.error)}</p>
            <Button small disabled={decision.pending != null} onClick={() => void decision.retry()}>
              Retry
            </Button>
          </Callout>
        )}

        <footer className="cq-footer">
          <Button outlined onClick={onClose}>
            Close
          </Button>
          <Button
            intent="success"
            disabled={locked}
            loading={decision.pending === "OPT_IN"}
            onClick={() => {
              setConfirmOptOut(false);
              void decision.choose("OPT_IN");
            }}
          >
            Opt-in
          </Button>
          {confirmOptOut && !locked ? (
            <>
              <Button minimal onClick={() => setConfirmOptOut(false)}>
                Cancel
              </Button>
              <Button intent="danger" onClick={() => void decision.choose("OPT_OUT")}>
                Confirm opt-out
              </Button>
            </>
          ) : (
            <Button
              intent="danger"
              outlined
              disabled={locked}
              loading={decision.pending === "OPT_OUT"}
              onClick={() => setConfirmOptOut(true)}
            >
              Opt-out
            </Button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
