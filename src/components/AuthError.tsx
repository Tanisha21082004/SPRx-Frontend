import { Button, Icon } from "@blueprintjs/core";

interface AuthErrorProps {
  error: Error;
  onRetry: () => void;
}

export default function AuthError({ error, onRetry }: AuthErrorProps): React.ReactElement {
  return (
    <main className="status-page">
      <section className="status-card status-card--error" role="alert">
        <span className="status-icon status-icon--critical" aria-hidden="true">
          <Icon icon="error" size={22} />
        </span>
        <p className="eyebrow">Secure session unavailable</p>
        <h1>We could not verify your Foundry identity.</h1>
        <p>
          Refresh the secure session and try again. If the issue continues, contact your Foundry
          administrator.
        </p>
        <p className="technical-message">{error.message}</p>
        <Button intent="primary" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      </section>
    </main>
  );
}
