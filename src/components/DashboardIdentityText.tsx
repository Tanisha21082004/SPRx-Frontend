import "./DashboardIdentityText.css";

interface DashboardIdentityTextProps {
  name: string;
  roleLabel: string;
}

/** Display-only caption: keeps existing names and does not grant or determine authorization. */
export function DashboardIdentityText({ name, roleLabel }: DashboardIdentityTextProps): React.ReactElement {
  return (
    <span className="dashboard-identity-text">
      <strong className="dashboard-identity-text__name">{name}</strong>
      <small className="dashboard-identity-text__role">{roleLabel}</small>
    </span>
  );
}
