import { Button, Icon } from "@blueprintjs/core";
import { greetingText } from "@/sprx/clinicianPresentation";
import "./ClinicianHeader.css";
import { SprxAuditTrailButton } from "./SprxAuditTrail";
import { UHealthBrand } from "./UHealthBrand";
import { DashboardIdentityText } from "@/components/DashboardIdentityText";

export interface ClinicianHeaderProps {
  name: string;
  now: Date;
  refreshing: boolean;
  onRefresh: () => void;
}

/** Executive-style chrome only. Clinical queries/actions remain in the dashboard. */
export function ClinicianHeader({
  name,
  now,
  refreshing,
  onRefresh,
}: ClinicianHeaderProps): React.ReactElement {
  const initials = name
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className="cd-header">
      <header className="cd-topbar">
        <UHealthBrand />
        <div className="cd-topbar__tools">
          <time
            className="cd-topbar__date"
            dateTime={`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`}
          >
            <Icon icon="calendar" size={16} />
            {now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </time>
          <div className="cd-topbar__identity">
            <span className="cd-topbar__avatar" aria-hidden="true">
              {initials}
            </span>
            <DashboardIdentityText name={name} roleLabel="SPRx Clinician" />
          </div>
        </div>
      </header>
      <section className="cd-greeting" aria-labelledby="cd-greeting-title">
        <div className="cd-greeting__copy">
          <h1 id="cd-greeting-title">
            {greetingText(now)}, {name} <span aria-hidden="true">👋</span>
          </h1>
          <p>Here’s what’s happening with your SPRx clinical workflow today.</p>
        </div>
        <div className="cd-greeting__actions">
          <Button
            outlined
            icon="refresh"
            loading={refreshing}
            disabled={refreshing}
            onClick={onRefresh}
          >
            Refresh data
          </Button>
          <SprxAuditTrailButton hideContext />
        </div>
      </section>
    </div>
  );
}
