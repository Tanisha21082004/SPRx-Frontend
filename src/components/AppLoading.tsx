import { Spinner } from "@blueprintjs/core";
import "./AppLoading.css";
import SessionBackground from "./SessionBackground";

interface AppLoadingProps {
  message?: string;
}

export default function AppLoading({
  message = "Confirming your secure Foundry session…",
}: AppLoadingProps): React.ReactElement {
  return (
    <main className="status-page session-confirmation" aria-busy="true" aria-live="polite">
      <SessionBackground />
      <section className="status-card">
        <div className="brand-mark" aria-hidden="true">
          340B
        </div>
        <Spinner size={34} intent="primary" />
        <h1>340B Revenue Recovery Command Center</h1>
        <p>{message}</p>
        <div className="status-progress" aria-hidden="true">
          <span />
        </div>
      </section>
    </main>
  );
}
