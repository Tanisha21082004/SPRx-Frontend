import { type ReactNode, useId } from "react";
import "./DescribedKpi.css";

/** A description for the whole tile, available on hover and keyboard focus. */
export function DescribedKpi({
  label,
  value,
  description,
  className = "",
  definition = false,
  valueTitle,
}: {
  label: string;
  value: ReactNode;
  description: string;
  className?: string;
  definition?: boolean;
  valueTitle?: string;
}): React.ReactElement {
  const id = useId();
  const tip = (
    <span id={id} role="tooltip" className="exec-detail-kpi__tip">
      {description}
    </span>
  );
  return (
    <div
      className={`exec-detail-kpi ${className}`.trim()}
      // Focus reveals the same explanation as hovering, without changing a KPI's value.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      role="group"
      aria-label={label}
      aria-describedby={id}
    >
      {definition ? (
        <>
          <dd>{value}</dd>
          <dt>
            {label}
            {tip}
          </dt>
        </>
      ) : (
        <>
          <span>{label}</span>
          <strong title={valueTitle}>{value}</strong>
          {tip}
        </>
      )}
    </div>
  );
}
