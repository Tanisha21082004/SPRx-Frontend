import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SPRX_CLINICIAN_ROLES, SPRX_EXECUTIVE_ROLES } from "@/config/dashboardAccess";
import { type AppRole, AuthContext, type AuthContextValue } from "./AuthContext";
import ProtectedRoute from "./ProtectedRoute";
import { getAuthorizedUser } from "./roleMapping";

function renderProtected(email: string, allowedRoles?: readonly AppRole[]): string {
  const value: AuthContextValue = {
    foundryUser: { id: "u", username: email, email },
    appUser: getAuthorizedUser(email),
    isLoading: false,
    error: null,
    retry: () => undefined,
  };
  return renderToString(
    <AuthContext.Provider value={value}>
      <MemoryRouter>
        <ProtectedRoute allowedRoles={allowedRoles}>
          <p>protected-content</p>
        </ProtectedRoute>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("SPRx clinician route access", () => {
  it("allows Dhruv Patel (clinician) on /sprx/clinician", () => {
    expect(renderProtected("dcpatel3007@outlook.com", SPRX_CLINICIAN_ROLES)).toContain(
      "protected-content",
    );
  });

  it("allows Dhruv Patel (clinician) on /launcher, his post-login landing page", () => {
    // /launcher is guarded by ProtectedRoute without role restrictions.
    expect(renderProtected("dcpatel3007@outlook.com")).toContain("protected-content");
  });

  it("blocks Dhruv Patel (clinician) from the executive dashboard", () => {
    expect(renderProtected("dcpatel3007@outlook.com", SPRX_EXECUTIVE_ROLES)).not.toContain(
      "protected-content",
    );
  });

  it("keeps Owner access to both clinician and executive dashboards", () => {
    expect(renderProtected("tanisha.prajapati21@outlook.com", SPRX_CLINICIAN_ROLES)).toContain(
      "protected-content",
    );
    expect(renderProtected("tanisha.prajapati21@outlook.com", SPRX_EXECUTIVE_ROLES)).toContain(
      "protected-content",
    );
  });

  it("does not grant other 340B roles the clinician dashboard", () => {
    expect(renderProtected("dhavalrathod523@outlook.com", SPRX_CLINICIAN_ROLES)).not.toContain(
      "protected-content",
    );
  });
});
