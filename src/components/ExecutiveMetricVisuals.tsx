import { useId } from "react";
import { money, percent, type CaptureDepartment } from "@/sprx/executiveModel";

/** Presentation-only helpers. These consume the already-resolved dashboard values, not new data. */
function validRatio(value: number | null): value is number {
  return value != null && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function CaptureRing({ ratio }: { ratio: number | null }): React.ReactElement {
  const gradientId = useId();
  const valid = validRatio(ratio);
  const circumference = 2 * Math.PI * 26;
  return (
    <div
      className="exec-kpi-ring"
      role="img"
      aria-label={valid ? `Current capture rate: ${percent(ratio)}` : "Capture rate unavailable"}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#0a7a49" />
            <stop offset="100%" stopColor="#20c46f" />
          </linearGradient>
        </defs>
        <circle className="exec-kpi-ring__track" cx="32" cy="32" r="26" />
        {valid && (
          <circle
            className="exec-kpi-ring__arc"
            cx="32"
            cy="32"
            r="26"
            stroke={`url(#${gradientId})`}
            strokeDasharray={`${ratio * circumference} ${circumference}`}
          />
        )}
      </svg>
      <span aria-hidden="true">{valid ? percent(ratio) : "—"}</span>
    </div>
  );
}

export function MarginBar({ ratio }: { ratio: number | null }): React.ReactElement {
  const valid = validRatio(ratio);
  return (
    <div className="exec-kpi-margin">
      <span className="exec-kpi-caption">
        {valid ? `${percent(ratio)} of revenue` : "Margin share unavailable"}
      </span>
      {valid && (
        <span className="exec-kpi-progress" role="img" aria-label={`Margin share: ${percent(ratio)}`}>
          <span style={{ width: `${ratio * 100}%` }} />
        </span>
      )}
    </div>
  );
}

/** Cross-sectional bars, explicitly not a historical trend. Missing/negative totals are not invented. */
export function DepartmentBars({
  rows,
  measure,
}: {
  rows: readonly CaptureDepartment[];
  measure: "grossRevenue" | "missedRevenue";
}): React.ReactElement | null {
  if (
    rows.length === 0 ||
    rows.some((row) => row[measure] == null || !Number.isFinite(row[measure]) || row[measure]! < 0)
  ) {
    return null;
  }
  const max = Math.max(...rows.map((row) => row[measure]!));
  const label = measure === "grossRevenue" ? "Revenue" : "Missed opportunity revenue";
  const summary = rows.map((row) => `${row.department}: ${money(row[measure])}`).join("; ");
  const width = Math.max(64, rows.length * 20);
  return (
    <div className="exec-kpi-breakdown">
      <svg
        className="exec-kpi-bars"
        viewBox={`0 0 ${width} 42`}
        role="img"
        aria-label={`${label} by department, current totals, not a time trend. ${summary}`}
      >
        {rows.map((row, index) => {
          const value = row[measure]!;
          const height = max > 0 ? (value / max) * 36 : 0;
          return (
            <rect
              key={row.department}
              x={index * 20 + 3}
              y={40 - height}
              width="12"
              height={height}
              rx="3"
            >
              <title>{`${row.department}: ${money(value)}`}</title>
            </rect>
          );
        })}
        <path className="exec-kpi-bars__baseline" d={`M0 40 H${width}`} />
      </svg>
      <span className="exec-kpi-caption">By department</span>
    </div>
  );
}
