import type { ReactElement } from "react";
import { Navigate } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import RoleRedirect from "./RoleRedirect";
import { getAuthorizedUser } from "./roleMapping";

const authState = vi.hoisted(() => ({ email: "" }));
vi.mock("./AuthContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./AuthContext")>();
  const { getAuthorizedUser: lookup } = await import("./roleMapping");
  return {
    ...actual,
    useAuth: () => ({
      foundryUser: null,
      appUser: lookup(authState.email),
      isLoading: false,
      error: null,
      retry: () => undefined,
    }),
  };
});

function redirectTarget(email: string): unknown {
  authState.email = email;
  // RoleRedirect only uses the (mocked) useAuth hook, so it can be invoked directly.
  const element = RoleRedirect() as ReactElement<{ to: string }>;
  expect(element.type).toBe(Navigate);
  return element.props.to;
}

describe("Post-login landing route", () => {
  it("sends the SPRx Clinician (Dhruv Patel) to the launcher, not straight to the dashboard", () => {
    expect(getAuthorizedUser("dcpatel3007@outlook.com")?.dashboardPath).toBe("/sprx/clinician");
    expect(redirectTarget("dcpatel3007@outlook.com")).toBe("/launcher");
  });

  it.each([
    "tanisha.prajapati21@outlook.com",
    "sandhyatandel25@outlook.com",
    "dhavalrathod523@outlook.com",
    "nilaypatel0944@outlook.com",
  ])("keeps %s landing on the launcher", (email) => {
    expect(redirectTarget(email)).toBe("/launcher");
  });

  it("sends unapproved identities to /unauthorized", () => {
    expect(redirectTarget("other.user@example.com")).toBe("/unauthorized");
  });
});
