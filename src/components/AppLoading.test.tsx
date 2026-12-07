import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import AppLoading from "./AppLoading";

const pending: AuthContextValue = {
  foundryUser: null,
  appUser: null,
  isLoading: true,
  error: null,
  retry: () => undefined,
};
const css = readFileSync(new URL("./AppLoading.css", import.meta.url), "utf8");

describe("session confirmation healthcare theme", () => {
  it("renders safely on the OAuth callback without an auth/query provider", () => {
    const html = renderToStaticMarkup(<AppLoading />);
    expect(html).toContain('class="status-page session-confirmation"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Confirming your secure Foundry session");
    expect(html).toContain("340B Revenue Recovery Command Center");
    expect(html).toContain('class="session-background-photo"');
    expect(html).toContain('loading="eager"');
    expect(html).not.toContain("Reauthorize");
  });
  it("renders the approved image while identity confirmation is still pending", () => {
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={pending}>
        <AppLoading />
      </AuthContext.Provider>,
    );
    // Design assets need neither a query provider nor a token; application access remains protected.
    expect(html).toContain('class="session-background-photo"');
    expect(html).not.toContain("Retry photo");
    expect(html).toContain("status-progress");
  });
  it("retains custom authentication messages", () => {
    expect(
      renderToStaticMarkup(<AppLoading message="Completing Foundry authentication…" />),
    ).toContain("Completing Foundry authentication");
  });
  it("keeps background, frosted card, contrast and reduced-motion styling scoped to this page", () => {
    expect(css).toContain(".status-page.session-confirmation");
    expect(css).toContain("object-fit: cover");
    expect(css).toContain("background: rgba(246, 252, 255, 0.8)");
    expect(css).toContain("backdrop-filter: blur(16px)");
    expect(css).toContain("color: #173e53");
    expect(css).toContain("stroke: #287b94");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).not.toContain("launcher-shell");
  });
});
