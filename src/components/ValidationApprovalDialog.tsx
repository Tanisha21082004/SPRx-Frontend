import { useId, useMemo, useRef, useState } from "react";
import { useOsdkAction, useOsdkClient, useOsdkFunction } from "@osdk/react";
import {
  SprxCounselingSession,
  SprxFinancialTransaction,
  SprxOpportunity,
  SprxWorkItem,
  sprxBulkCloseExternalFills,
  sprxBulkConvertPatients,
  validateWorkItems,
} from "@ac-healthcare-login-page/sdk";
import { Button, Dialog, Icon } from "@blueprintjs/core";
import { useQueryClient } from "@tanstack/react-query";
import { refreshAfterValidation } from "@/sprx/validationExecutiveRefresh";
import { EXECUTIVE_KPI_KEY } from "@/sprx/executiveModel";
import { APPROVAL_LABELS, type ApprovalKind } from "@/sprx/validationAgentModel";
import {
  applyValidationApproval,
  approvalCandidates,
  selectionError,
} from "@/sprx/validationApprovals";
import { ValidationPopupHeader } from "./ValidationPopupHeader";
import "./ValidationPopups.css";

export function ValidationApprovalDialog({
  kind,
  onClose,
  onApplied,
}: {
  kind: ApprovalKind;
  onClose: () => void;
  onApplied: () => void;
}): React.ReactElement {
  const titleId = useId();
  const client = useOsdkClient();
  const queries = useQueryClient();
  const report = useOsdkFunction(validateWorkItems, {
    dependsOn: [SprxWorkItem, SprxOpportunity, SprxCounselingSession, SprxFinancialTransaction],
    dedupeIntervalMs: 0,
  });
  const convert = useOsdkAction(sprxBulkConvertPatients);
  const external = useOsdkAction(sprxBulkCloseExternalFills);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const completedRef = useRef(false);
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [kpiSync, setKpiSync] = useState<"idle" | "pending" | "success" | "error">("idle");
  const syncBusy = useRef(false);
  const syncKpis = async (ids: string[]) => {
    if (syncBusy.current) { return; }
    syncBusy.current = true;
    setKpiSync("pending");
    try {
      const latest = await refreshAfterValidation(client, ids, kind);
      queries.setQueryData(EXECUTIVE_KPI_KEY, latest);
      await queries.invalidateQueries({ queryKey: ["sprx"] });
      setKpiSync("success");
      onApplied();
    } catch { setKpiSync("error"); }
    finally { syncBusy.current = false; }
  };
  const parsed = useMemo(() => {
    try {
      return {
        rows: report.data === undefined ? [] : approvalCandidates(report.data, kind),
        error: false,
      };
    } catch {
      return { rows: [], error: true };
    }
  }, [report.data, kind]);
  const issue = selectionError(parsed.rows, selected);
  const submit = async () => {
    if (
      inFlight.current ||
      completedRef.current ||
      pending ||
      completed ||
      !confirmed ||
      issue ||
      report.isLoading ||
      report.error ||
      parsed.error
    ) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      await applyValidationApproval(
        client,
        parsed.rows,
        selected,
        confirmed,
        kind === "convert" ? convert.applyAction : external.applyAction,
      );
      const savedIds = [...selected];
      setApprovedIds(savedIds);
      completedRef.current = true;
      setCompleted(true);
      setSelected([]);
      setConfirmed(false);
      void queries.invalidateQueries({ queryKey: ["sprx"] });
      void report.refetch();
      onApplied();
      void syncKpis(savedIds);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  const reloadEvidence = () => {
    setSelected([]);
    setConfirmed(false);
    setFailed(false);
    void report.refetch();
  };
  return (
    <Dialog
      isOpen
      onClose={pending ? undefined : onClose}
      canEscapeKeyClose={!pending}
      canOutsideClickClose={!pending}
      className="vd-approval-dialog vd-validation-pop vd-validation-pop--form"
      portalClassName="vd-validation-pop-portal"
      aria-labelledby={titleId}
    >
      <ValidationPopupHeader
        icon="take-action"
        title={kind === "convert" ? "Convert Patients" : "Close External Fills"}
        subtitle={APPROVAL_LABELS[kind]}
        titleId={titleId}
        onClose={pending ? undefined : onClose}
      />
      <div className="vd-approval-body vd-pop__body">
        <p className="vd-pop__notice">
          <strong>Human approval required.</strong> Review the latest PAID{" "}
          {kind === "convert" ? "INTERNAL" : "EXTERNAL"} fill evidence before submitting.
        </p>
        <p className="vd-pop__notice">
          Closes selected Work Items and marks their linked opportunities{" "}
          <strong>{kind === "convert" ? "CONVERTED" : "LOST_TO_EXTERNAL"}</strong>.{" "}
          {kind === "convert"
            ? "Also marks each exact linked Counseling Session outcome CONVERTED. Financial values and counseling dates do not change."
            : "Financial values and counseling outcomes do not change."}
        </p>
        <details className="vd-pop__safeguards">
          <summary>Approval checks</summary>
          <p>
            The server rechecks every selected item and records audit events for each Opportunity, Work Item, and changed Counseling Session outcome. Only the
            configured SPRx Owner may submit. A failed item rejects the whole batch.
          </p>
        </details>
        {report.isLoading && <p role="status">Loading current validation evidence…</p>}
        {(report.error || parsed.error) && (
          <p className="vd-pop__error" role="alert">
            Current validation evidence could not be loaded. Do not approve from an earlier chat
            response.
          </p>
        )}
        {failed && (
          <p className="vd-pop__error" role="alert">
            The approval was rejected or its result could not be confirmed. Refresh the queue and
            evidence before trying again. Nothing is resubmitted automatically.
          </p>
        )}
        {completed && (
          <p className="vd-pop__success" role="status">
            Approval completed. The queue is refreshing. Ask the agent to validate again for an
            updated report.
          </p>
        )}
        {!report.isLoading && !report.error && !parsed.error && parsed.rows.length === 0 && (
          <p>
            No eligible {kind === "convert" ? "internal" : "external"} fill candidates are currently
            available.
          </p>
        )}
        {completed && kpiSync === "pending" && <p role="status">Validation saved. Confirming linked records and refreshing executive figures…</p>}
        {completed && kpiSync === "success" && <p className="vd-pop__success" role="status">Executive figures refreshed. YTD outcome counts use the saved Counseling Sessions.</p>}
        {completed && kpiSync === "error" && <div className="vd-pop__notice" role="alert">
          <p>Validation was saved, but the executive refresh could not be confirmed. Do not repeat the conversion.</p>
          <Button onClick={() => { void syncKpis(approvedIds); }}>Retry executive refresh only</Button>
        </div>}
        <div className="vd-pop__field-head">
          <span className="vd-pop__field-label">
            Selected Work Items <span className="vd-pop__required">*</span>
          </span>
          <Button
            small
            minimal
            icon="refresh"
            disabled={pending || report.isLoading || completed}
            onClick={reloadEvidence}
          >
            Reload evidence
          </Button>
        </div>
        <div className="vd-pop__field-value">
          <span className="vd-pop__field-chip" aria-hidden="true">
            <Icon icon="cube" size={13} />
          </span>
          {selected.length ? `${selected.length} Work Item(s) selected` : "Select Work Items below"}
        </div>
        {parsed.rows.length > 0 && (
          <div className="vd-approval-table">
            <table aria-label="Selected Work Items and latest paid fill evidence">
              <thead>
                <tr>
                  <th scope="col">Select</th>
                  <th scope="col">Work Item / MRN</th>
                  <th scope="col">Medication</th>
                  <th scope="col">Latest paid fill</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map((row) => (
                  <tr key={row.workItemId}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.workItemId}`}
                        checked={selected.includes(row.workItemId)}
                        disabled={
                          pending ||
                          completed ||
                          report.isLoading ||
                          (selected.length >= 100 && !selected.includes(row.workItemId))
                        }
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setConfirmed(false);
                          setSelected((ids) =>
                            checked
                              ? [...ids, row.workItemId]
                              : ids.filter((id) => id !== row.workItemId),
                          );
                        }}
                      />
                    </td>
                    <td>
                      {row.workItemId}
                      <br />
                      MRN {row.mrn}
                    </td>
                    <td>{row.drug}</td>
                    <td>
                      {row.transactionId}
                      <br />
                      {row.fillDate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!completed && (
          <label className="vd-human-confirmation">
            <input
              type="checkbox"
              checked={confirmed}
              aria-required="true"
              disabled={pending || report.isLoading || Boolean(issue)}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I reviewed the selected {selected.length} Work Item(s) and explicitly approve this
            action.
          </label>
        )}
        {!completed && issue && <p className="vd-pop__hint">{issue}</p>}
      </div>
      <div className="vd-approval-footer vd-pop__footer">
        {!completed && (
          <Button
            className="vd-pop-btn vd-pop-btn--primary"
            aria-label="Approve selected Work Items"
            loading={pending}
            disabled={
              !confirmed ||
              Boolean(issue) ||
              report.isLoading ||
              Boolean(report.error) ||
              parsed.error
            }
            onClick={() => {
              void submit();
            }}
          >
            Submit
          </Button>
        )}
        <Button className="vd-pop-btn vd-pop-btn--neutral" disabled={pending} onClick={onClose}>
          {completed ? "Close" : "Cancel"}
        </Button>
      </div>
    </Dialog>
  );
}
