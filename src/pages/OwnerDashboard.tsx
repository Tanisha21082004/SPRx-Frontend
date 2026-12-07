import { AnchorButton, Card, Icon, Tag } from "@blueprintjs/core";
import type { IconName } from "@blueprintjs/icons";
import { useAuth } from "@/auth/AuthContext";
import { foundryUrl } from "@/client";

interface OwnerWorkshop {
  name: string;
  description: string;
  role: string;
  rid: string;
  icon: IconName;
  tone: "blue" | "green" | "amber";
}

const OWNER_WORKSHOPS: readonly OwnerWorkshop[] = [
  {
    name: "Sarah Chen",
    description: "Executive oversight, compliance metrics, savings analytics, and system alerts.",
    role: "340B_Sara_Compliance",
    rid: "ri.workshop.main.module.a9886d64-8c9c-40b7-bdab-81a107186647",
    icon: "endorsed",
    tone: "blue",
  },
  {
    name: "Mike Torres",
    description: "Operations work items, NDC mapping, batch processing, and AI remediation.",
    role: "340B_Mike_Operations",
    rid: "ri.workshop.main.module.7dc1a76c-d7e3-4489-8059-eb90a24b70b5",
    icon: "flows",
    tone: "green",
  },
  {
    name: "Lisa Park",
    description: "Medicaid, compliance, and audit review queues for payer-focused resolution.",
    role: "340B_Lisa_PayerReview",
    rid: "ri.workshop.main.module.ce5a2144-6a72-4ff6-ad61-afd8398f8224",
    icon: "search-template",
    tone: "amber",
  },
];

function createWorkshopUrl(workshopRid: string): string {
  const baseUrl = foundryUrl.endsWith("/") ? foundryUrl : `${foundryUrl}/`;
  return new URL(
    `workspace/module/view/latest/${encodeURIComponent(workshopRid)}`,
    baseUrl,
  ).toString();
}

export default function OwnerDashboard(): React.ReactElement {
  const { appUser } = useAuth();

  return (
    <div className="owner-shell">
      <header className="owner-topbar">
        <div className="topbar__brand">
          <div className="brand-mark brand-mark--small" aria-hidden="true">
            340B
          </div>
          <div>
            <p>Revenue Recovery</p>
            <span>Owner Workspace</span>
          </div>
        </div>
        <Tag minimal intent="success" icon="shield">
          Foundry authenticated
        </Tag>
      </header>

      <main className="owner-main">
        <section className="owner-hero">
          <div>
            <p className="eyebrow">Command center owner</p>
            <h1>Choose a role workspace</h1>
            <p>Open any approved 340B operational workspace using your owner access.</p>
          </div>
          <div className="owner-identity">
            <Icon icon="endorsed" size={18} />
            <span>
              Signed in as <strong>{appUser?.displayName ?? "Command Center Owner"}</strong>
            </span>
          </div>
        </section>

        <section className="owner-workshop-grid" aria-label="Available role workspaces">
          {OWNER_WORKSHOPS.map((workshop) => (
            <Card
              key={workshop.rid}
              className={`owner-workshop-card owner-workshop-card--${workshop.tone}`}
              elevation={0}
            >
              <span className="owner-workshop-card__icon" aria-hidden="true">
                <Icon icon={workshop.icon} size={22} />
              </span>
              <p className="owner-workshop-card__role">{workshop.role}</p>
              <h2>{workshop.name}</h2>
              <p>{workshop.description}</p>
              <AnchorButton
                large
                fill
                intent="primary"
                rightIcon="arrow-right"
                href={createWorkshopUrl(workshop.rid)}
              >
                {workshop.name}
              </AnchorButton>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
}
