import type { AppRole, AuthorizedAppUser } from "./AuthContext";

const AUTHORIZED_USERS = {
  "sandhyatandel25@outlook.com": {
    email: "sandhyatandel25@outlook.com",
    displayName: "Sarah Chen",
    role: "340B_Sara_Compliance",
    dashboardPath: "/dashboard/sarah-chen",
    dashboardLabel: "Sarah Chen Dashboard",
    workshopRid: "ri.workshop.main.module.a9886d64-8c9c-40b7-bdab-81a107186647",
    workshopLabel: "Open Sarah Chen Workshop",
  },
  "dhavalrathod523@outlook.com": {
    email: "dhavalrathod523@outlook.com",
    displayName: "Mike Torres",
    role: "340B_Mike_Operations",
    dashboardPath: "/dashboard/mike-torres",
    dashboardLabel: "Mike Torres Dashboard",
    workshopRid: "ri.workshop.main.module.7dc1a76c-d7e3-4489-8059-eb90a24b70b5",
    workshopLabel: "Open Mike Torres Workshop",
  },
  "nilaypatel0944@outlook.com": {
    email: "nilaypatel0944@outlook.com",
    displayName: "Lisa Park",
    role: "340B_Lisa_PayerReview",
    dashboardPath: "/dashboard/lisa-park",
    dashboardLabel: "Lisa Park Dashboard",
    workshopRid: "ri.workshop.main.module.ce5a2144-6a72-4ff6-ad61-afd8398f8224",
    workshopLabel: "Open Lisa Park Workshop",
  },
  "tanisha.prajapati21@outlook.com": {
    email: "tanisha.prajapati21@outlook.com",
    displayName: "Command Center Owner",
    role: "340B_CommandCenter_Owner",
    dashboardPath: "/owner",
    dashboardLabel: "Owner Workspace",
  },
  "shivamvc@outlook.com": {
    email: "shivamvc@outlook.com",
    displayName: "Shivam Chhowala",
    role: "340B_CommandCenter_Owner",
    dashboardPath: "/owner",
    dashboardLabel: "Owner Workspace",
  },
  "dcpatel3007@outlook.com": {
    email: "dcpatel3007@outlook.com",
    displayName: "Dhruv Patel",
    role: "SPRx_Clinician",
    dashboardPath: "/sprx/clinician",
    dashboardLabel: "Clinician Dashboard",
  },
} as const satisfies Record<string, AuthorizedAppUser>;

export const ROLES = {
  SARAH: "340B_Sara_Compliance",
  MIKE: "340B_Mike_Operations",
  LISA: "340B_Lisa_PayerReview",
  OWNER: "340B_CommandCenter_Owner",
  CLINICIAN: "SPRx_Clinician",
} as const satisfies Record<string, AppRole>;

export function normalizeEmail(email: string): string {
  return email.trim().toLocaleLowerCase("en-US");
}

export function getAuthorizedUser(email: string | null | undefined): AuthorizedAppUser | null {
  if (email == null || email.trim() === "") {
    return null;
  }

  const normalizedEmail = normalizeEmail(email);
  return AUTHORIZED_USERS[normalizedEmail as keyof typeof AUTHORIZED_USERS] ?? null;
}
