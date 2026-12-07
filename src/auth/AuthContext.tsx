import { createContext, useContext } from "react";

export type AppRole =
  | "340B_Sara_Compliance"
  | "340B_Mike_Operations"
  | "340B_Lisa_PayerReview"
  | "340B_CommandCenter_Owner"
  | "SPRx_Clinician";

export interface FoundryIdentity {
  id: string;
  username: string;
  email: string | null;
  givenName?: string;
  familyName?: string;
}

export interface AuthorizedAppUser {
  email: string;
  displayName: string;
  role: AppRole;
  dashboardPath: string;
  dashboardLabel: string;
  workshopRid?: string;
  workshopLabel?: string;
}

export interface AuthContextValue {
  foundryUser: FoundryIdentity | null;
  appUser: AuthorizedAppUser | null;
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (context == null) {
    throw new Error("useAuth must be used within FoundryUserProvider");
  }

  return context;
}
