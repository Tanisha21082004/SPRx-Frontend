import { useMemo } from "react";
import { Button, Icon, NonIdealState, Spinner } from "@blueprintjs/core";
import StatusPill from "@/components/StatusPill";
import {
  type OpportunityRow,
  type WorkItemRow,
  linkedOpportunityLabel,
  workItemPatient,
} from "@/sprx/clinicianModel";

export const WORK_ITEMS_EMPTY_MESSAGE = "No work items yet.";

interface WorkItemsTableProps {
  items: readonly WorkItemRow[] | undefined;
  /** Loaded opportunities, used to look up the patient and conversion status of each Work Item. */
  opportunities: readonly OpportunityRow[];
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatCreated(value: string | null): string {
  if (value == null || value.trim() === "") {
    return "—";
  }
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function WorkItemsTable({
  items,
  opportunities,
  isPending,
  error,
  onRetry,
}: WorkItemsTableProps): React.ReactElement {
  const byId = useMemo(
    () => new Map(opportunities.map((row) => [row.opportunityId, row] as const)),
    [opportunities],
  );

  return (
    <section className="cd-card" aria-label="Work Items">
      <header className="cd-card__header">
        <h2>
          <span className="cd-card__heading-icon" aria-hidden="true">
            <Icon icon="clipboard" size={18} />
          </span>
          Work Items
        </h2>
        {items != null && error == null && (
          <span className="cd-muted">
            {`${items.length} work item${items.length === 1 ? "" : "s"}`}
          </span>
        )}
      </header>

      {isPending && (
        <div className="cd-state">
          <Spinner size={32} />
          <p>Loading work items from Foundry…</p>
        </div>
      )}
      {!isPending && error != null && (
        <NonIdealState
          icon="error"
          title="Could not load work items"
          description={errorMessage(error)}
          action={<Button onClick={onRetry}>Retry</Button>}
        />
      )}
      {!isPending && error == null && items != null && items.length === 0 && (
        <NonIdealState icon="clipboard" title={WORK_ITEMS_EMPTY_MESSAGE} />
      )}
      {!isPending && error == null && items != null && items.length > 0 && (
        <div className="cd-table-wrap">
          <table className="cd-table cd-table--static">
            <thead>
              <tr>
                <th>Date Created</th>
                <th>Patient</th>
                <th>Action 1</th>
                <th>Action 2</th>
                <th>Linked Opportunity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const patient = workItemPatient(item, byId);
                return (
                  <tr key={item.uniqueId}>
                    <td>
                      <strong>{formatCreated(item.dateCreated)}</strong>
                    </td>
                    <td>
                      <strong>{patient.name}</strong>
                      {patient.found && <span className="cd-muted">MRN {patient.mrn ?? "—"}</span>}
                    </td>
                    <td>{item.action1 || "—"}</td>
                    <td>{item.action2 || "—"}</td>
                    <td>{linkedOpportunityLabel(item, byId)}</td>
                    <td>
                      <StatusPill status={item.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
