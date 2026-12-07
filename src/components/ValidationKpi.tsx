import { type ReactNode, useId } from "react";
import { Tooltip } from "@blueprintjs/core";

/** Validation-only tile tooltip. The portal escapes the dashboard's scroll-locked shell. */
export function ValidationKpi({
  children,
  className,
  description,
  label,
}: {
  children: ReactNode;
  className: string;
  description: string;
  label: string;
}): React.ReactElement {
  const descriptionId = useId();
  return (
    <Tooltip
      content={description}
      popoverClassName="vd-kpi-tooltip"
      placement="bottom"
      interactionKind="hover"
      hoverOpenDelay={150}
      hoverCloseDelay={150}
      openOnTargetFocus
      usePortal
      renderTarget={({ isOpen: _isOpen, ...targetProps }) => (
        <article
          {...targetProps}
          className={className}
          aria-label={label}
          aria-describedby={descriptionId}
        >
          {children}
          <span id={descriptionId} className="vd-sr-only">{description}</span>
        </article>
      )}
    />
  );
}
