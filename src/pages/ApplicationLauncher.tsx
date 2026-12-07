import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Button, Card, Icon, Tag } from "@blueprintjs/core";
import type { IconName } from "@blueprintjs/icons";
import { useAuth } from "@/auth/AuthContext";
import { ROLES } from "@/auth/roleMapping";
import WorkspaceBackground from "@/components/WorkspaceBackground";
import {
  type ApplicationDestination,
  DESTINATIONS,
  isDestinationAvailable,
  openDestination,
} from "@/config/applicationDestinations";
import { preloadRoute } from "@/routes/lazyPages";
import "./ApplicationLauncher.css";

type ApplicationKey = "sprx" | "340b";

/** Gradient colour of a card's icon tile (styled in ApplicationLauncher.css). */
type CardTone = "blue" | "violet" | "orange" | "amber" | "red" | "indigo";

interface DashboardOption {
  destination: ApplicationDestination;
  icon: IconName;
  tone: CardTone;
}

const ADMIN_340B_OPTIONS: readonly DashboardOption[] = [
  { destination: DESTINATIONS.sarah340B, icon: "endorsed", tone: "orange" },
  { destination: DESTINATIONS.mike340B, icon: "flows", tone: "amber" },
  { destination: DESTINATIONS.lisa340B, icon: "search-template", tone: "red" },
];

const ADMIN_SPRX_OPTIONS: readonly DashboardOption[] = [
  { destination: DESTINATIONS.sprxExecutive, icon: "dashboard", tone: "blue" },
  { destination: DESTINATIONS.sprxClinician, icon: "people", tone: "indigo" },
  { destination: DESTINATIONS.sprxValidation, icon: "endorsed", tone: "violet" },
];

function ApplicationCard({
  title,
  subtitle,
  icon,
  tone = "blue",
  selected,
  disabled = false,
  onClick,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  tone?: CardTone;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      className={`application-choice${selected ? " application-choice--selected" : ""}`}
      data-tone={tone}
      aria-pressed={selected}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="application-choice__icon" aria-hidden="true">
        <Icon icon={icon} size={28} />
      </span>
      <span className="application-choice__copy">
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </span>
      {disabled ? (
        <Tag minimal round className="launcher-status-pill">
          Workshop pending
        </Tag>
      ) : (
        <Icon icon="arrow-right" aria-hidden="true" />
      )}
    </button>
  );
}

export function DashboardCard({ destination, icon, tone }: DashboardOption): React.ReactElement {
  const navigate = useNavigate();
  const isPending = !isDestinationAvailable(destination);
  const [opening, setOpening] = useState(false);

  // Download the dashboard's code while the card is on screen, so one click opens it at once.
  useEffect(() => preloadRoute(destination.internalPath), [destination.internalPath]);

  const open = (): void => {
    if (isPending || opening) {
      return;
    }
    // External apps navigate the top-level tab synchronously. Do not leave a spinner behind
    // in this launcher while the browser is loading the new page.
    if (destination.externalUrl != null) {
      openDestination(destination);
      return;
    }
    // In-app routes and Workshop navigation use the existing loading feedback.
    setOpening(true);
    if (destination.internalPath != null) {
      navigate(destination.internalPath);
      return;
    }
    openDestination(destination);
  };

  return (
    <Card
      className={`launcher-dashboard-card launcher-dashboard-card--${tone}${
        isPending ? "" : " launcher-dashboard-card--clickable"
      }`}
      elevation={0}
      // Clicking anywhere on the card opens the dashboard (the button stays for keyboard users).
      onClick={open}
    >
      <div className="launcher-dashboard-card__topline">
        <span className="launcher-dashboard-card__icon" aria-hidden="true">
          <Icon icon={icon} size={22} />
        </span>
        {isPending && (
          <Tag minimal round intent="warning" className="launcher-status-pill">
            Workshop pending
          </Tag>
        )}
      </div>
      <h3>{destination.label}</h3>
      <p>{destination.description}</p>
      <Button
        large
        fill
        className="launcher-glass-button"
        rightIcon={isPending ? undefined : "arrow-right"}
        disabled={isPending}
        loading={opening}
        onClick={(event) => {
          event.stopPropagation();
          open();
        }}
      >
        {isPending ? "Attach Workshop to enable" : "Open Dashboard"}
      </Button>
    </Card>
  );
}

function LauncherHeader({
  roleLabel,
  displayName,
}: {
  roleLabel: string;
  displayName: string;
}): React.ReactElement {
  return (
    <>
      <header className="launcher-topbar">
        <div className="topbar__brand">
          <div className="brand-mark brand-mark--small" aria-hidden="true">
            340B
          </div>
          <div>
            <p>Healthcare Application Launcher</p>
            <span>Foundry operations</span>
          </div>
        </div>
        <div className="launcher-topbar__identity">
          <Tag minimal intent="success" icon="shield">
            Foundry authenticated
          </Tag>
          <span>
            <strong>{displayName}</strong>
            <small>{roleLabel}</small>
          </span>
        </div>
      </header>
    </>
  );
}

function LauncherHero({ children }: { children: ReactNode }): React.ReactElement {
  return (
    <section className="launcher-hero" aria-label="Workspace selection">
      <WorkspaceBackground />
      <section className="launcher-heading">
        <p className="eyebrow">Role-based access</p>
        <h1>Your Health, Our Priority</h1>
        <p>Select an approved healthcare workspace to continue.</p>
      </section>
      <div className="launcher-main">{children}</div>
    </section>
  );
}

/** Photo hero and destination panel are siblings: choosing a workspace cannot resize the photo. */
export function AdminWorkspaceContent({
  selectedApplication,
  onSelect,
  destinationsRef,
}: {
  selectedApplication: ApplicationKey | null;
  onSelect: (application: ApplicationKey | null) => void;
  destinationsRef?: Ref<HTMLElement>;
}): React.ReactElement {
  const options = selectedApplication === "sprx" ? ADMIN_SPRX_OPTIONS : ADMIN_340B_OPTIONS;

  return (
    <>
      <LauncherHero>
        <section className="application-choice-grid" aria-label="Available applications">
          <ApplicationCard
            title="SPRx"
            subtitle="Specialty pharmacy executive and clinical operations"
            icon="pulse"
            selected={selectedApplication === "sprx"}
            onClick={() => onSelect("sprx")}
          />
          <ApplicationCard
            title="340B"
            subtitle="Revenue recovery, operations, compliance, and payer review"
            icon="bank-account"
            tone="violet"
            selected={selectedApplication === "340b"}
            onClick={() => onSelect("340b")}
          />
        </section>
      </LauncherHero>

      {selectedApplication != null && (
        <section
          className="launcher-destinations"
          ref={destinationsRef}
          aria-live="polite"
          aria-label={`${selectedApplication === "sprx" ? "SPRx" : "340B"} dashboards`}
        >
          <div className="launcher-destinations__content">
            <div className="launcher-section-heading">
              <div>
                <p className="eyebrow">{selectedApplication === "sprx" ? "SPRx" : "340B"}</p>
                <h2 tabIndex={-1}>Your Dashboards</h2>
              </div>
              <Button
                minimal
                className="launcher-back-link"
                icon="arrow-left"
                onClick={() => onSelect(null)}
              >
                Back to applications
              </Button>
            </div>
            <div className="launcher-dashboard-grid">
              {options.map((option) => (
                <DashboardCard key={option.destination.label} {...option} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function AdminExperience(): React.ReactElement {
  const [selectedApplication, setSelectedApplication] = useState<ApplicationKey | null>(null);
  const destinationsRef = useRef<HTMLElement | null>(null);
  // UI navigation only: reveal/focus the new section after the selection commits.
  useEffect(() => {
    const panel = destinationsRef.current;
    if (selectedApplication == null || panel == null) {
      return;
    }
    panel.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    panel.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  }, [selectedApplication]);
  return (
    <AdminWorkspaceContent
      selectedApplication={selectedApplication}
      onSelect={setSelectedApplication}
      destinationsRef={destinationsRef}
    />
  );
}

function DirectorExperience(): React.ReactElement {
  const navigate = useNavigate();
  const sprxReady = isDestinationAvailable(DESTINATIONS.sprxExecutive);

  return (
    <section className="application-choice-grid" aria-label="Available applications">
      <ApplicationCard
        title="SPRx"
        subtitle={sprxReady ? "Open SPRx Executive Dashboard" : "Executive Workshop pending"}
        icon="pulse"
        disabled={!sprxReady}
        onClick={() => navigate(DESTINATIONS.sprxExecutive.internalPath)}
      />
      <ApplicationCard
        title="340B"
        subtitle="Open Program Director Dashboard"
        icon="bank-account"
        tone="violet"
        onClick={() => openDestination(DESTINATIONS.sarah340B)}
      />
    </section>
  );
}

/**
 * SPRx Clinician launcher: shows only the SPRx workspace card (same card as the Owner view).
 * The whole card, including its arrow, opens the Clinician Dashboard directly.
 */
export function ClinicianExperience(): React.ReactElement {
  const navigate = useNavigate();

  return (
    <section className="application-choice-grid" aria-label="Available applications">
      <ApplicationCard
        title="SPRx"
        subtitle="Specialty pharmacy executive and clinical operations"
        icon="pulse"
        onClick={() => navigate(DESTINATIONS.sprxClinician.internalPath)}
      />
    </section>
  );
}

function SingleAccessExperience({
  title,
  description,
  destination,
  icon,
}: {
  title: string;
  description: string;
  destination: ApplicationDestination;
  icon: IconName;
}): React.ReactElement {
  return (
    <section className="single-access-card">
      <span className="single-access-card__icon" aria-hidden="true">
        <Icon icon={icon} size={30} />
      </span>
      <p className="eyebrow">Authorized workspace</p>
      <h2>{title}</h2>
      <p>{description}</p>
      <Button
        large
        className="launcher-glass-button"
        rightIcon="arrow-right"
        onClick={() => openDestination(destination)}
      >
        Enter Dashboard
      </Button>
    </section>
  );
}

export default function ApplicationLauncher(): React.ReactElement {
  const { appUser } = useAuth();
  const role = appUser?.role;

  // Download the in-app dashboards this user can open, so one click opens them straight away.
  useEffect(() => {
    if (role === ROLES.SARAH) {
      preloadRoute(DESTINATIONS.sprxExecutive.internalPath);
    } else if (role === ROLES.CLINICIAN) {
      preloadRoute(DESTINATIONS.sprxClinician.internalPath);
    }
  }, [role]);

  if (appUser == null) {
    return <Navigate to="/unauthorized" replace />;
  }

  const roleLabel =
    appUser.role === ROLES.OWNER
      ? "340B Admin"
      : appUser.role === ROLES.SARAH
        ? "Program Director"
        : appUser.role === ROLES.MIKE
          ? "Analyst"
          : appUser.role === ROLES.CLINICIAN
            ? "SPRx Clinician"
            : "Compliance Reviewer";

  // Shared Owner UI caption only; authenticated identities and audit actors remain unchanged.
  const headerDisplayName = appUser.role === ROLES.OWNER ? "Tanisha Prajapati" : appUser.displayName;

  return (
    <div className="launcher-shell launcher-glass">
      <LauncherHeader roleLabel={roleLabel} displayName={headerDisplayName} />
      <main className="launcher-page-main">
        {appUser.role === ROLES.OWNER && <AdminExperience />}
        {appUser.role !== ROLES.OWNER && (
          <LauncherHero>
            {appUser.role === ROLES.SARAH && <DirectorExperience />}
            {appUser.role === ROLES.CLINICIAN && <ClinicianExperience />}
            {appUser.role === ROLES.MIKE && (
              <SingleAccessExperience
                title="340B Analyst Access"
                description="Continue to your approved operations workspace for work items, NDC mapping, batch processing, and remediation."
                destination={DESTINATIONS.mike340B}
                icon="flows"
              />
            )}
            {appUser.role === ROLES.LISA && (
              <SingleAccessExperience
                title="340B Compliance Access"
                description="Continue to your approved Medicaid, compliance, payer, and audit review workspace."
                destination={DESTINATIONS.lisa340B}
                icon="endorsed"
              />
            )}
          </LauncherHero>
        )}
      </main>
    </div>
  );
}
