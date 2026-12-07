import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import { getAuthorizedUser } from "@/auth/roleMapping";
import DashboardLayout from "./DashboardLayout";

vi.mock("@/client", () => ({ foundryUrl: "https://foundry.example.com" }));

function renderFor(email: string): string {
  const appUser = getAuthorizedUser(email);
  const value: AuthContextValue = {
    foundryUser: { id: "u", username: email, email },
    appUser,
    isLoading: false,
    error: null,
    retry: () => undefined,
  };
  return renderToStaticMarkup(
    <AuthContext.Provider value={value}>
      <DashboardLayout
        sectionLabel="Synthetic section"
        heading="Synthetic React dashboard"
        description="Synthetic description"
        cards={[]}
        spotlight={{
          label: "Synthetic",
          title: "Synthetic title",
          description: "Synthetic detail",
          icon: "chart",
        }}
        secondaryPanel={{ label: "Synthetic", title: "Synthetic panel", items: [] }}
      />
    </AuthContext.Provider>,
  );
}

describe("React dashboards without a role-specific Workshop destination", () => {
  it("renders Sarah's in-repo React dashboard and keeps her Workshop button", () => {
    const html = renderFor("sandhyatandel25@outlook.com");
    expect(html).toContain("Synthetic React dashboard");
    expect(html).toContain("Open Sarah Chen Workshop");
  });
  it("renders the owner's in-repo React dashboard without throwing or showing a broken Workshop link", () => {
    const html = renderFor("tanisha.prajapati21@outlook.com");
    expect(html).toContain("Synthetic React dashboard");
    expect(html).toContain("React dashboard overview");
    expect(html).not.toContain("Continue in Workshop");
    expect(html).not.toContain('href="https://');
  });
});
