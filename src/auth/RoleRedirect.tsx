import { Navigate } from "react-router-dom";
import AppLoading from "@/components/AppLoading";
import AuthError from "@/components/AuthError";
import { useAuth } from "./AuthContext";

export default function RoleRedirect(): React.ReactElement {
  const { appUser, error, isLoading, retry } = useAuth();

  if (isLoading) {
    return <AppLoading />;
  }

  if (error != null) {
    return <AuthError error={error} onRetry={retry} />;
  }

  if (appUser == null) {
    return <Navigate to="/unauthorized" replace />;
  }

  // Every approved role (including the SPRx Clinician) lands on the application launcher.
  return <Navigate to="/launcher" replace />;
}
