import { useId, useReducer } from "react";
import { Button, Dialog } from "@blueprintjs/core";
import { type OpportunityRow, patientName } from "@/sprx/clinicianModel";
import {
  EMPTY_RESPONSE_DRAFT,
  RESPONSE_DRAFT_LIMIT,
  hasResponseDraft,
  responseDraftReducer,
} from "@/sprx/counselingWorkspaceModel";
import type { GeneratedOpeningQuestion } from "@/sprx/openingQuestion";
import "./CounselingWorkspace.css";
import "./CounselingExecutiveTheme.css";

interface CounselingWorkspaceProps {
  patient: OpportunityRow;
  question: GeneratedOpeningQuestion | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry?: () => void;
  /** Resolves true when the response was saved and the next step loaded. */
  onSubmit?: (response: string) => Promise<boolean>;
  /** Resumes a failed submission from its last completed stage (same turn). */
  onRetrySubmit?: () => Promise<boolean>;
  submitting?: boolean;
  submitError?: string | null;
}

export default function CounselingWorkspace({
  patient,
  question,
  loading,
  error,
  onClose,
  onRetry,
  onSubmit,
  onRetrySubmit,
  submitting = false,
  submitError = null,
}: CounselingWorkspaceProps): React.ReactElement {
  const [draft, dispatch] = useReducer(responseDraftReducer, EMPTY_RESPONSE_DRAFT);
  const responseId = useId();
  const ready = question != null && !loading && error == null;
  // A failed submission keeps its payload; the text is locked until Retry succeeds.
  const retryingSubmit = onRetrySubmit != null;
  const canSubmit =
    ready &&
    onSubmit != null &&
    !submitting &&
    !retryingSubmit &&
    hasResponseDraft(draft.response) &&
    draft.response.length <= RESPONSE_DRAFT_LIMIT;
  const requestClose = () => {
    if (hasResponseDraft(draft.response)) {
      dispatch({ type: "confirm-close" });
    } else {
      onClose();
    }
  };
  const advance = async (action: Promise<boolean>) => {
    if (await action) {
      dispatch({ type: "clear" });
    }
  };

  return (
    <Dialog
      isOpen
      title={`Counseling Session · ${patientName(patient)}`}
      className="cq-dialog cd-light-dialog"
      portalClassName="cd-light-portal"
      onClose={requestClose}
      canOutsideClickClose={false}
    >
      <div className="cq-content">
        <section
          className="cq-field"
          aria-labelledby={`${responseId}-question`}
          aria-live="polite"
          aria-busy={loading || submitting}
        >
          <h2 id={`${responseId}-question`}>
            Question{ready ? ` ${question.questionNumber}` : ""}
          </h2>
          {error ? (
            <p role="alert" className="cq-error">
              {error}
            </p>
          ) : (
            <p>
              {loading
                ? "Loading opening question…"
                : question?.question || "No question available."}
            </p>
          )}
        </section>
        <section className="cq-field" aria-labelledby={`${responseId}-rationale`}>
          <h2 id={`${responseId}-rationale`}>Rationale</h2>
          <p>{ready ? question.rationale || "—" : "—"}</p>
        </section>
        <section className="cq-field" aria-labelledby={`${responseId}-barrier`}>
          <h2 id={`${responseId}-barrier`}>Barrier</h2>
          <p>{ready ? question.targetBarrier || "—" : "—"}</p>
        </section>
        <div className="cq-field cq-response">
          <label htmlFor={responseId}>Response</label>
          <textarea
            id={responseId}
            rows={3}
            value={draft.response}
            disabled={!ready || submitting || retryingSubmit}
            maxLength={RESPONSE_DRAFT_LIMIT}
            aria-describedby={`${responseId}-help`}
            onChange={(event) => dispatch({ type: "edit", value: event.target.value })}
          />
          <small id={`${responseId}-help`}>
            {submitting
              ? "Saving response and loading the next question…"
              : "Response is not saved until you submit."}
          </small>
          {submitError && (
            <p role="alert" className="cq-error">
              {submitError}
            </p>
          )}
        </div>
        <footer className="cq-footer">
          {draft.confirmClose ? (
            <div className="cq-discard" role="alert">
              <p>Discard the unsaved response?</p>
              <Button outlined onClick={() => dispatch({ type: "keep-editing" })}>
                Keep editing
              </Button>
              <Button intent="danger" onClick={onClose}>
                Discard and close
              </Button>
            </div>
          ) : (
            <>
              <Button outlined onClick={requestClose}>
                Close
              </Button>
              {error && onRetry && (
                <Button
                  outlined
                  onClick={onRetry}
                  disabled={loading}
                  title="Retry this same session request; do not create another session."
                >
                  Retry
                </Button>
              )}
              {ready && onRetrySubmit ? (
                <Button
                  intent="success"
                  outlined
                  loading={submitting}
                  disabled={submitting}
                  title="Continue this same response; it will not be submitted twice."
                  onClick={() => void advance(onRetrySubmit())}
                >
                  Retry
                </Button>
              ) : (
                <Button
                  intent="success"
                  outlined
                  loading={submitting}
                  disabled={!canSubmit}
                  title={
                    onSubmit
                      ? "Save this response and get the next question."
                      : "Response saving is not connected."
                  }
                  onClick={() => {
                    if (canSubmit) {
                      void advance(onSubmit(draft.response));
                    }
                  }}
                >
                  Submit
                </Button>
              )}
            </>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
