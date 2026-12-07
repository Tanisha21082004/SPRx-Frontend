import type { ReactNode } from "react";
import { AnchorButton, Card, Divider, Icon, Tag } from "@blueprintjs/core";
import type { IconName } from "@blueprintjs/icons";
import { useAuth } from "@/auth/AuthContext";
import { foundryUrl } from "@/client";

export interface CommandCard {
  title: string;
  description: string;
  eyebrow: string;
  icon: IconName;
  tone: "primary" | "success" | "warning" | "critical";
}

interface DashboardLayoutProps {
  sectionLabel: string;
  heading: string;
  description: string;
  cards: readonly CommandCard[];
  spotlight: {
    label: string;
    title: string;
    description: string;
    icon: IconName;
  };
  secondaryPanel: {
    label: string;
    title: string;
    items: readonly string[];
  };
  children?: ReactNode;
}

function createWorkshopUrl(workshopRid: string): string {
  const baseUrl = foundryUrl.endsWith("/") ? foundryUrl : `${foundryUrl}/`;
  return new URL(
    `workspace/module/view/latest/${encodeURIComponent(workshopRid)}`,
    baseUrl,
  ).toString();
}

function initials(displayName: string): string {
  return displayName
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function DashboardLayout({
  sectionLabel,
  heading,
  description,
  cards,
  spotlight,
  secondaryPanel,
  children,
}: DashboardLayoutProps): React.ReactElement {
  const { appUser } = useAuth();

  if (appUser == null) {
    throw new Error("DashboardLayout requires an authorized application user");
  }

  const workshopUrl =
    appUser.workshopRid != null && appUser.workshopLabel != null
      ? createWorkshopUrl(appUser.workshopRid)
      : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__brand">
          <div className="brand-mark brand-mark--small" aria-hidden="true">
            340B
          </div>
          <div>
            <p>Revenue Recovery</p>
            <span>Command Center</span>
          </div>
        </div>

        <div className="topbar__session" aria-label="Foundry session details">
          <Tag minimal intent="success" icon="shield">
            Foundry authenticated
          </Tag>
          <Divider />
          <div className="user-copy">
            <strong>{appUser.displayName}</strong>
            <span>{appUser.role}</span>
          </div>
          <span className="avatar" aria-hidden="true">
            {initials(appUser.displayName)}
          </span>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="hero-panel">
          <div className="hero-panel__content">
            <div className="hero-panel__meta">
              <span className="live-indicator">
                <i aria-hidden="true" /> Secure operational workspace
              </span>
              <span>{sectionLabel}</span>
            </div>
            <p className="eyebrow">340B Revenue Recovery Command Center</p>
            <h1>{heading}</h1>
            <p className="hero-panel__description">{description}</p>
            <p className="hero-panel__promise">
              Recover Savings. <span>Reduce Compliance Risk.</span> Resolve Exceptions Faster.
            </p>
            <div className="hero-panel__actions">
              {workshopUrl != null && appUser.workshopLabel != null && (
                <AnchorButton
                  large
                  intent="primary"
                  icon="applications"
                  rightIcon="arrow-right"
                  href={workshopUrl}
                >
                  {appUser.workshopLabel}
                </AnchorButton>
              )}
              <span className="role-verified">
                <Icon icon="shield" size={16} /> Role verified
              </span>
            </div>
          </div>

          <aside className="identity-card" aria-label="Authenticated role">
            <div className="identity-card__icon" aria-hidden="true">
              <Icon icon="endorsed" size={24} />
            </div>
            <span>Signed in as</span>
            <strong>{appUser.displayName}</strong>
            <code>{appUser.role}</code>
            <div className="identity-card__footer">
              <Icon icon="lock" size={13} /> Dashboard access is role protected
            </div>
          </aside>
        </section>

        <section className="workspace-section" aria-labelledby="workspace-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Role-based workspace</p>
              <h2 id="workspace-title">Your command center</h2>
            </div>
            <span>
              {workshopUrl != null
                ? "Operational details open in Foundry Workshop"
                : "React dashboard overview"}
            </span>
          </div>

          <div className="command-grid">
            {cards.map((card) => (
              <Card
                key={card.title}
                className={`command-card command-card--${card.tone}`}
                elevation={0}
              >
                <div className="command-card__topline">
                  <span className="command-card__icon" aria-hidden="true">
                    <Icon icon={card.icon} size={20} />
                  </span>
                  <Tag minimal round>
                    {card.eyebrow}
                  </Tag>
                </div>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
                <div className="command-card__footer">
                  <span>
                    <i aria-hidden="true" /> Connected
                  </span>
                  <Icon icon="chevron-right" aria-hidden="true" />
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section className="insight-grid">
          <Card className="spotlight-card" elevation={0}>
            <div className="spotlight-card__icon" aria-hidden="true">
              <Icon icon={spotlight.icon} size={24} />
            </div>
            <div>
              <p className="eyebrow">{spotlight.label}</p>
              <h2>{spotlight.title}</h2>
              <p>{spotlight.description}</p>
            </div>
            {workshopUrl != null ? (
              <AnchorButton minimal intent="primary" rightIcon="arrow-right" href={workshopUrl}>
                Continue in Workshop
              </AnchorButton>
            ) : (
              <span className="role-verified">React dashboard overview</span>
            )}
          </Card>

          <Card className="review-card" elevation={0}>
            <div className="section-heading section-heading--compact">
              <div>
                <p className="eyebrow">{secondaryPanel.label}</p>
                <h2>{secondaryPanel.title}</h2>
              </div>
              <span className="review-card__secure">
                <Icon icon="lock" size={12} /> Secured
              </span>
            </div>
            <ul>
              {secondaryPanel.items.map((item) => (
                <li key={item}>
                  <span aria-hidden="true">
                    <Icon icon="tick" size={12} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {children}
      </main>

      <footer className="app-footer">
        <span>
          <Icon icon="shield" size={13} /> Protected by Foundry authentication
        </span>
        <span>340B Revenue Recovery Command Center</span>
      </footer>
    </div>
  );
}
