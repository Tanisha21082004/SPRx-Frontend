import { Icon } from "@blueprintjs/core";
import { useAuth } from "@/auth/AuthContext";

export default function UnauthorizedPage(): React.ReactElement {
  const { foundryUser } = useAuth();
  const accountIdentifier = foundryUser?.email ?? foundryUser?.username;

  return (
    <main className="access-denied-page">
      <section className="access-denied-card" role="alert">
        <div className="access-denied-card__brand">
          <div className="brand-mark brand-mark--small" aria-hidden="true">
            340B
          </div>
          <span>Revenue Recovery Command Center</span>
        </div>

        <div className="access-denied-card__icon" aria-hidden="true">
          <Icon icon="lock" size={28} />
        </div>
        <p className="eyebrow">Authorization required</p>
        <h1>Access Denied</h1>
        <p>You are not authorized to access the 340B Revenue Recovery Command Center.</p>
        {accountIdentifier != null && (
          <div className="access-denied-card__identity">
            <span>Authenticated Foundry account</span>
            <strong>{accountIdentifier}</strong>
          </div>
        )}
        <div className="access-denied-card__notice">
          <Icon icon="shield" size={15} />
          Access is limited to approved 340B command center roles. Contact your Foundry
          administrator if you believe this is an error.
        </div>
      </section>
    </main>
  );
}
