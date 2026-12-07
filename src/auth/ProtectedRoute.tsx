import type { PropsWithChildren } from "react";
import { Navigate, useLocation } from "react-router-dom";
import AppLoading from "@/components/AppLoading";
import AuthError from "@/components/AuthError";
import { type AppRole, useAuth } from "./AuthContext";

interface ProtectedRouteProps extends PropsWithChildren {
  allowedRoles?: readonly AppRole[];
}

export default function ProtectedRoute({
  allowedRoles,
  children,
}: ProtectedRouteProps): React.ReactElement {
  const { appUser, error, isLoading, retry } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AppLoading />;
  }

  if (error != null) {
    return <AuthError error={error} onRetry={retry} />;
  }

  const roleAllowed =
    appUser != null && (allowedRoles == null || allowedRoles.includes(appUser.role));

  if (!roleAllowed) {
    return <Navigate to="/unauthorized" replace state={{ attemptedPath: location.pathname }} />;
  }

  return <>{children}</>;
}
