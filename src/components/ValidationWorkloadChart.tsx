import type { CSSProperties } from "react";
import { Icon, Spinner } from "@blueprintjs/core";
import type { ValidationWorkload } from "@/sprx/validationWorkload";
import { KpiBarIllustration } from "./KpiBarIllustration";

export function OpenWorkloadGraphic({ data }: { data?: ValidationWorkload }): React.ReactElement {
  const rows = [...(data?.departments ?? [])].sort((a, b) => b.open - a.open).slice(0, 7);
  if (rows.filter((row) => row.open > 0).length < 2) {
    return (
      <KpiBarIllustration
        label="Open work items"
        description={
          data
            ? rows.map((row) => `${row.label}: ${row.open} open`).join("; ") ||
              "No open Work Items."
            : "Counts are not loaded."
        }
      />
    );
  }
  const max = Math.max(1, ...rows.map((row) => row.open));
  return (
    <svg
      className="vd-chart vd-chart--bars"
      viewBox="0 0 150 84"
      role="img"
      aria-label={
        data
          ? "Open Work Items by department, not a time trend"
          : "Open Work Item counts not loaded"
      }
    >
      <desc>
        {data
          ? rows.map((row) => `${row.label}: ${row.open} open`).join("; ") || "No open Work Items"
          : "Open counts unavailable"}
      </desc>
      {rows.map((row, index) => {
        const height = (row.open / max) * 56;
        return (
          <rect
            key={row.department}
            x={index * 22}
            y={76 - height}
            width="16"
            height={height}
            rx="4"
            fill="currentColor"
          >
            <desc>{`${row.label}: ${row.open}`}</desc>
          </rect>
        );
      })}
    </svg>
  );
}

/** Graph-only scope is OPEN. The queue's independent Open/In Progress filter remains unchanged. */
export function ValidationWorkloadChart({
  data,
  isLoading,
  error,
  onRefresh,
}: {
  data?: ValidationWorkload;
  isLoading: boolean;
  error?: unknown;
  onRefresh: () => void;
}): React.ReactElement {
  const max = Math.max(1, ...(data?.departments.map((row) => row.open) ?? []));
  return (
    <section className="vd-panel vd-workload" aria-labelledby="vd-workload-title">
      <header className="vd-panel-heading">
        <span className="vd-panel-icon">
          <Icon icon="horizontal-bar-chart" size={19} />
        </span>
        <h2 id="vd-workload-title">Open Work Items by department</h2>
      </header>
      <div className="vd-workload-legend">
        <span>
          <i className="vd-workload-open" />
          Open{data && !error ? ` · ${data.openCount}` : ""}
        </span>
      </div>
      <div className="vd-workload-body" aria-busy={isLoading}>
        {isLoading && (
          <p className="vd-workload-state" role="status">
            <Spinner size={18} />
            {data ? "Updating counts and department names…" : "Loading open Work Item counts…"}
          </p>
        )}
        {Boolean(error) && (
          <p className="vd-workload-state" role="alert">
            Counts or department names could not be refreshed.
            {data ? " Known snapshot shown below." : ""}{" "}
            <button type="button" onClick={onRefresh}>
              Retry
            </button>
          </p>
        )}
        {data && data.departments.length === 0 && !isLoading && !error && (
          <p className="vd-workload-state">No department records are available.</p>
        )}
        {data && data.departments.length > 0 && (
          <figure
            className="vd-workload-figure"
            aria-label="Open Work Items by department, including zero-count departments"
          >
            <div
              className="vd-workload-bars"
              aria-hidden="true"
              style={{ "--vd-workload-rows": data.departments.length } as CSSProperties}
            >
              {data.departments.map((row) => (
                <div className="vd-workload-row" key={row.department}>
                  <span className="vd-workload-department">
                    {row.label}
                  </span>
                  <div className="vd-workload-track">
                    <span
                      className="vd-workload-open"
                      style={{ width: `${(row.open / max) * 100}%` }}
                    />
                  </div>
                  <strong>{row.open}</strong>
                </div>
              ))}
            </div>
            <table className="vd-sr-only">
              <caption>Open Work Item counts for all catalogue departments</caption>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Open</th>
                </tr>
              </thead>
              <tbody>
                {data.departments.map((row) => (
                  <tr key={row.department}>
                    <th>{row.label}</th>
                    <td>{row.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
        )}
      </div>
      <footer className="vd-workload-caption">
        {error ? "Known status snapshot" : "Current status snapshot"} · OPEN Work Items only
      </footer>
    </section>
  );
}
