import { describe, expect, it } from "vitest";
import { ROLES, getAuthorizedUser } from "./roleMapping";

describe("Foundry email role mapping", () => {
  it.each([
    ["sandhyatandel25@outlook.com", ROLES.SARAH, "/dashboard/sarah-chen"],
    ["dhavalrathod523@outlook.com", ROLES.MIKE, "/dashboard/mike-torres"],
    ["nilaypatel0944@outlook.com", ROLES.LISA, "/dashboard/lisa-park"],
    ["tanisha.prajapati21@outlook.com", ROLES.OWNER, "/owner"],
    ["shivamvc@outlook.com", ROLES.OWNER, "/owner"],
    ["dcpatel3007@outlook.com", ROLES.CLINICIAN, "/sprx/clinician"],
  ])("maps %s to only its approved role and route", (email, role, path) => {
    const user = getAuthorizedUser(email);

    expect(user?.role).toBe(role);
    expect(user?.dashboardPath).toBe(path);
  });

  it("normalizes email casing and surrounding whitespace", () => {
    const user = getAuthorizedUser("  SANDHYATANDEL25@OUTLOOK.COM  ");

    expect(user?.role).toBe(ROLES.SARAH);
  });

  it("maps Dhruv Patel to the SPRx Clinician role case-insensitively", () => {
    const user = getAuthorizedUser("  DCPatel3007@Outlook.COM ");

    expect(user).toEqual({
      email: "dcpatel3007@outlook.com",
      displayName: "Dhruv Patel",
      role: "SPRx_Clinician",
      dashboardPath: "/sprx/clinician",
      dashboardLabel: "Clinician Dashboard",
    });
    expect(ROLES.CLINICIAN).toBe("SPRx_Clinician");
  });

  it("gives the two approved Owners the same role without replacing the original Owner", () => {
    const original = getAuthorizedUser("tanisha.prajapati21@outlook.com");
    const mentor = getAuthorizedUser("  SHIVAMVC@OUTLOOK.COM  ");
    expect(original?.role).toBe(ROLES.OWNER);
    expect(mentor).toEqual({
      email: "shivamvc@outlook.com", displayName: "Shivam Chhowala",
      role: ROLES.OWNER, dashboardPath: "/owner", dashboardLabel: "Owner Workspace",
    });
    expect(mentor?.role).toBe(original?.role);
    expect(mentor?.dashboardPath).toBe(original?.dashboardPath);
  });

  it.each(["shivamvc@example.com", "shivamvc+owner@outlook.com", "notshivamvc@outlook.com"]) (
    "does not grant Owner to a similar but unapproved identity (%s)",
    (email) => expect(getAuthorizedUser(email)).toBeNull(),
  );

  it.each([undefined, null, "", "other.user@example.com"])(
    "rejects an unapproved identity (%s)",
    (email) => {
      expect(getAuthorizedUser(email)).toBeNull();
    },
  );
});
