import { useId, useState } from "react";
import { Button, Callout, Drawer, Icon, NonIdealState, Spinner } from "@blueprintjs/core";
import {
  type SprxAuditEntry,
  auditDate,
  auditLabel,
  uniqueAuditEntries,
  useSprxAuditTrail,
} from "@/sprx/useSprxAuditTrail";
import "./SprxAuditTrail.css";

function statusTone(status: string | null): string {
  switch (status?.trim().toUpperCase()) {
    case "CONVERTED":
      return "success";
    case "DECLINED":
      return "danger";
    case "OPEN":
      return "open";
    default:
      return "neutral";
  }
}

export function AuditEntryCard({ entry }: { entry: SprxAuditEntry }): React.ReactElement {
  const date = auditDate(entry.eventTimestamp);
  return (
    <li className="exec-audit-card">
      <div className="exec-audit-card__head">
        <strong>{auditLabel(entry.auditAction)}</strong>
        {entry.newStatus && (
          <span className={`exec-audit-status exec-audit-status--${statusTone(entry.newStatus)}`}>
            {auditLabel(entry.newStatus)}
          </span>
        )}
      </div>
      <div className="exec-audit-card__meta">
        {date === "Timestamp unavailable" ? (
          <span>{date}</span>
        ) : (
          <time dateTime={entry.eventTimestamp!}>{date}</time>
        )}
        <span>{entry.actorName?.trim() || entry.actorUserId?.trim() || "Actor not recorded"}</span>
        {entry.actorType && <span>{auditLabel(entry.actorType)}</span>}
      </div>
      {entry.opportunityId && (
        <p>
          <strong>Opportunity</strong> {entry.opportunityId}
        </p>
      )}
      {entry.workItemId && (
        <p>
          <strong>Work Item</strong> {entry.workItemId}
        </p>
      )}
      {(entry.priorStatus || entry.newStatus) && (
        <p className="exec-audit-card__transition">
          <span className="exec-audit-sr-only">Status change: </span>
          {auditLabel(entry.priorStatus)} <span aria-hidden="true">→</span>{" "}
          <span className="exec-audit-sr-only">to </span>
          {auditLabel(entry.newStatus)}
        </p>
      )}
      <small className="exec-audit-card__id">Log ID: {entry.logId}</small>
    </li>
  );
}

export function SprxAuditDrawer({
  onClose,
  titleId,
  hideContext = false,
  validationOnly = false,
}: {
  onClose: () => void;
  titleId: string;
  hideContext?: boolean;
  validationOnly?: boolean;
}): React.ReactElement {
  const query = useSprxAuditTrail(validationOnly);
  const entries = uniqueAuditEntries(query.data?.pages ?? []);
  return (
    <Drawer
      isOpen
      onClose={onClose}
      size="min(480px, 100vw)"
      className="exec-audit-drawer"
      portalClassName="exec-audit-portal"
      aria-labelledby={titleId}
    >
      <header className="exec-audit-header">
        <span className="exec-audit-header__icon" aria-hidden="true">
          <Icon icon="history" size={22} />
        </span>
        <div className="exec-audit-header__text">
          <h2 id={titleId}>{validationOnly ? "Validation Audit Trail" : "SPRx Audit Trail"}</h2>
          <p>
            {validationOnly
              ? "Validation dashboard activity · newest first"
              : "Recorded SPRx activity · newest first"}
          </p>
        </div>
        <Button
          minimal
          icon="cross"
          aria-label="Close audit trail"
          onClick={onClose}
          className="exec-audit-close"
        />
      </header>
      {!hideContext && (
        <div className="exec-audit-toolbar">
          <span>Read-only · SPRx Audit Log</span>
          <Button
            outlined
            small
            icon="refresh"
            loading={query.isFetching && !query.isFetchingNextPage}
            disabled={query.isFetchingNextPage}
            onClick={() => void query.refetch()}
          >
            Refresh audit
          </Button>
        </div>
      )}
      <div className="exec-audit-body" aria-busy={query.isFetching} aria-live="polite">
        {query.isPending && (
          <div className="exec-audit-state">
            <Spinner size={26} />
            <p>Loading audit entries…</p>
          </div>
        )}
        {query.isError && (
          <Callout intent="danger" title="Could not load the audit trail">
            Check your Foundry access and try again. Any entries already loaded remain below.
            <Button
              outlined
              small
              onClick={() =>
                void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())
              }
            >
              Retry audit
            </Button>
          </Callout>
        )}
        {!query.isPending && !query.isError && entries.length === 0 && (
          <NonIdealState
            icon="history"
            title="No audit entries yet"
            description={
              validationOnly
                ? "Completed validation actions visible to your account will appear here. Read-only checks do not create audit entries."
                : "Recorded SPRx activity visible to your account will appear here."
            }
          />
        )}
        {entries.length > 0 && (
          <ol className="exec-audit-list">
            {entries.map((entry) => (
              <AuditEntryCard key={entry.logId} entry={entry} />
            ))}
          </ol>
        )}
        {query.hasNextPage && (
          <Button
            outlined
            className="exec-audit-more"
            loading={query.isFetchingNextPage}
            disabled={query.isFetching && !query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            Load more
          </Button>
        )}
      </div>
      {!hideContext && (
        <footer className="exec-audit-footer">
          Only records permitted by your Foundry access are shown.
        </footer>
      )}
    </Drawer>
  );
}

/** The data hook is not mounted until opened; closing discards the ephemeral audit query cache. */
export function SprxAuditTrailButton({
  hideContext = false,
  validationOnly = false,
  label = "View Audit Trail",
  className = "",
}: {
  hideContext?: boolean;
  validationOnly?: boolean;
  label?: string;
  className?: string;
} = {}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <>
      <Button
        outlined
        icon="history"
        className={`exec-audit-trigger ${className}`.trim()}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      {open && (
        <SprxAuditDrawer
          titleId={titleId}
          onClose={() => setOpen(false)}
          hideContext={hideContext}
          validationOnly={validationOnly}
        />
      )}
    </>
  );
}
