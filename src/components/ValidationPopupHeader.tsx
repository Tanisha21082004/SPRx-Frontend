import { Icon, type IconName } from "@blueprintjs/core";

/** Mike/Sarah popup header design, scoped to SPRx Validation and no shared backend dependency. */
export function ValidationPopupHeader({
  icon,
  title,
  subtitle,
  titleId,
  onClose,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  titleId: string;
  onClose?: () => void;
}): React.ReactElement {
  return (
    <header className="vd-pop__header">
      <span className="vd-pop__icon" aria-hidden="true">
        <Icon icon={icon} size={22} />
      </span>
      <div className="vd-pop__heading">
        <h2 className="vd-pop__title" id={titleId}>
          {title}
        </h2>
        {subtitle && <p className="vd-pop__subtitle">{subtitle}</p>}
      </div>
      {onClose && (
        <button type="button" className="vd-pop__close" aria-label="Close" onClick={onClose}>
          <Icon icon="cross" size={16} />
        </button>
      )}
    </header>
  );
}
