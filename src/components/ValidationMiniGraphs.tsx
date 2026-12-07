import type { DailyValidationPoint } from "@/sprx/validationMiniGraphs";

/** Distinct orange donut design; actual segments show daily shares, never goal progress. */
export function ValidatedTodayGraphic({
  points,
}: {
  points?: readonly DailyValidationPoint[];
}): React.ReactElement {
  const valid = Boolean(
    points?.length &&
    points.every((point) => Number.isSafeInteger(point.count) && point.count >= 0),
  );
  const total = valid ? points!.reduce((sum, point) => sum + point.count, 0) : 0;
  const actual = total > 0 && Number.isSafeInteger(total);
  const circumference = 2 * Math.PI * 26;
  let offset = 0;
  const segments = actual
    ? points!.map((point, index) => {
        const length = (point.count / total) * circumference;
        const segment = { ...point, length, offset, opacity: 0.35 + index * 0.09 };
        offset += length;
        return segment;
      })
    : [];
  return (
    <svg
      className="vd-chart vd-chart--donut"
      viewBox="0 0 150 84"
      role="img"
      data-illustrative={actual ? undefined : "true"}
      aria-label={
        actual
          ? "Validated Work Items by day, last 7 local days"
          : "Records validated today: illustrative donut image, not a progress percentage"
      }
    >
      <desc>
        {actual
          ? `Daily validation distribution, not a target. ${points!.map((point) => `${point.date}: ${point.count}`).join("; ")}`
          : "Illustrative completion ring only. Read the KPI number for the real count; this artwork does not represent observations or a completion percentage."}
      </desc>
      <circle
        cx="75"
        cy="38"
        r="26"
        fill="none"
        stroke="currentColor"
        strokeWidth="12"
        opacity={actual ? "0.12" : "0.28"}
      />
      {actual ? (
        <>
          {segments
            .filter((segment) => segment.count > 0)
            .map((segment) => (
              <circle
                key={segment.date}
                cx="75"
                cy="38"
                r="26"
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                strokeDashoffset={-segment.offset}
                transform="rotate(-90 75 38)"
                opacity={segment.opacity}
              >
                <desc>{`${segment.date}: ${segment.count}`}</desc>
              </circle>
            ))}
          <text
            x="75"
            y="42"
            textAnchor="middle"
            fill="currentColor"
            fontSize="12"
            fontWeight="600"
          >
            7d
          </text>
        </>
      ) : (
        <>
          <circle cx="75" cy="38" r="17" fill="currentColor" opacity="0.07" />
          <path
            d="M64 38 L72 46 L87 30"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.75"
          />
          <text x="75" y="83" textAnchor="middle" fill="#687d72" fontSize="8">
            Illustrative
          </text>
        </>
      )}
    </svg>
  );
}

/** Restored teal gauge outline. A revenue target was not provided, so no progress percentage is invented. */
export function InternalRevenueGauge({
  available,
  ytd,
}: {
  available: boolean;
  ytd: boolean;
}): React.ReactElement {
  return (
    <svg
      className="vd-chart vd-chart--gauge"
      viewBox="0 0 150 84"
      role="img"
      aria-label="Internal revenue gauge outline — no financial target percentage is defined"
    >
      <desc>
        The actual Executive revenue value is shown beside this gauge. The outline is not a target
        or percentage.
      </desc>
      <path
        d="M15 67 A60 60 0 0 1 135 67"
        fill="none"
        stroke="#dfe5e3"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <text x="75" y="66" textAnchor="middle" fill="currentColor" fontSize="13">
        {available ? (ytd ? "YTD" : "Current") : "—"}
      </text>
    </svg>
  );
}
