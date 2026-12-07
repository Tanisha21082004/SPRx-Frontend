/** Requested always-visible KPI artwork. Heights are decorative, never metric values. */
export function KpiBarIllustration({
  label,
  description,
}: {
  label: string;
  description?: string;
}): React.ReactElement {
  const heights = [20, 38, 28, 48, 34, 58, 44];
  return (
    <svg
      className="vd-chart vd-chart--bars"
      viewBox="0 0 150 84"
      role="img"
      data-illustrative="true"
      aria-label={`${label}: illustrative bar-chart image, not a time trend`}
    >
      <desc>{`${label}: illustrative artwork only. Bar heights do not represent actual counts or a trend.${description ? ` Actual data: ${description}` : " Read the KPI number for its actual value."}`}</desc>
      {heights.map((height, index) => (
        <rect
          key={index}
          x={index * 22}
          y={70 - height}
          width="16"
          height={height}
          rx="4"
          fill="currentColor"
          opacity="0.65"
        />
      ))}
      <text x="75" y="83" textAnchor="middle" fill="#687d72" fontSize="8">
        Illustrative
      </text>
    </svg>
  );
}
