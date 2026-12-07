import { Icon } from "@blueprintjs/core";
import type { ValidationQueue } from "@/sprx/useValidationWorkQueue";
import { validationCreatedLabel, validationStatus } from "@/sprx/validationWorkQueue";

export function ValidationWorkQueue({ queue }: { queue: ValidationQueue }): React.ReactElement {
  const rows = queue.rows.filter((item) => validationStatus(item.status) !== null);
  const emptyMessage = queue.isLoading
    ? "Loading validation work items…"
    : queue.isError
      ? "Work items could not be loaded."
      : "No open or in-progress work items match this department.";
  return (
    <section className="vd-panel vd-queue" aria-labelledby="vd-queue-title">
      <header className="vd-panel-heading">
        <span className="vd-panel-icon">
          <Icon icon="download" size={19} />
        </span>
        <h2 id="vd-queue-title">Validation work queue</h2>
        <label className="vd-department">
          <span className="vd-sr-only">Filter by department</span>
          <select
            value={queue.department}
            onChange={(event) => queue.setDepartment(event.target.value)}
          >
            <option value="">All departments</option>
            {queue.departments.map((department) => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </select>
        </label>
      </header>
      {queue.isError && (
        <div className="vd-queue-message" role="alert">
          Unable to refresh the work queue.{" "}
          <button type="button" onClick={queue.refresh}>
            Retry
          </button>
        </div>
      )}
      {queue.departmentsError && (
        <p className="vd-queue-message" role="status">
          Department options and page totals could not be loaded. Use Refresh data to retry.
        </p>
      )}
      <div className="vd-table-wrap" aria-busy={queue.isFetching}>
        <table className="vd-table" aria-label="Validation work queue">
          <thead>
            <tr>
              {["Work item", "Patient / MRN", "Department", "Status", "Created"].map((column) => (
                <th scope="col" key={column}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.uniqueId}>
                <td>{item.uniqueId}</td>
                <td>{item.mrn == null ? "—" : `MRN ${item.mrn}`}</td>
                <td>{item.department?.trim() || "—"}</td>
                <td>
                  <span
                    className={`vd-work-status vd-work-status--${validationStatus(item.status) === "Open" ? "open" : "progress"}`}
                  >
                    {validationStatus(item.status)}
                  </span>
                </td>
                <td>{validationCreatedLabel(item)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <div className="vd-empty" role="status">
                    {emptyMessage}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer className="vd-table-footer">
        <span aria-live="polite">
          {queue.isLoading
            ? "Loading work items…"
            : queue.isError
              ? "Work queue unavailable"
              : `${rows.length} work item${rows.length === 1 ? "" : "s"} on this page`}
        </span>
        <div className="vd-pagination" aria-label="Validation work queue pagination">
          <button
            type="button"
            aria-label="Previous work queue page"
            onClick={queue.previous}
            disabled={!queue.hasPrevious || queue.isFetching}
          >
            <Icon icon="chevron-left" size={14} />
          </button>
          <span>
            {rows.length === 0 && !queue.hasPrevious && !queue.hasNext
              ? "0 / 0"
              : `${queue.pageNumber} / ${queue.totalPages === null ? "—" : Math.max(queue.totalPages, queue.pageNumber + (queue.hasNext ? 1 : 0))}`}
          </span>
          <button
            type="button"
            aria-label="Next work queue page"
            onClick={queue.next}
            disabled={!queue.hasNext || queue.isFetching}
          >
            <Icon icon="chevron-right" size={14} />
          </button>
        </div>
      </footer>
    </section>
  );
}
