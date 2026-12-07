import { Navigate, createBrowserRouter } from "react-router-dom";
import App from "@/App";
import AuthCallback from "@/AuthCallback";
import ProtectedRoute from "@/auth/ProtectedRoute";
import RoleRedirect from "@/auth/RoleRedirect";
import {
  MIKE_340B_ROLES,
  SARAH_340B_ROLES,
  SPRX_CLINICIAN_ROLES,
  SPRX_EXECUTIVE_ROLES,
  SPRX_VALIDATION_ROLES,
} from "@/config/dashboardAccess";
import ApplicationLauncher from "@/pages/ApplicationLauncher";
import UnauthorizedPage from "@/pages/UnauthorizedPage";
import {
  loadClinicianDashboard,
  loadExecutiveDashboard,
  loadMikeTorresDashboard,
  loadSarahChenDashboard,
  loadValidationDashboard,
} from "@/routes/lazyPages";

export const router = createBrowserRouter(
  [
    {
      path: "/auth/callback",
      element: <AuthCallback />,
    },
    {
      element: <App />,
      children: [
        {
          index: true,
          element: <RoleRedirect />,
        },
        {
          path: "launcher",
          element: (
            <ProtectedRoute>
              <ApplicationLauncher />
            </ProtectedRoute>
          ),
        },
        {
          // Lazy-loaded so the Ontology client is only created for users who open this dashboard.
          // Access is limited to the Owner and SPRx Clinician roles (see SPRX_CLINICIAN_ROLES).
          path: "sprx/clinician",
          lazy: async () => {
            const { default: ClinicianDashboard } = await loadClinicianDashboard();
            return {
              element: (
                <ProtectedRoute allowedRoles={SPRX_CLINICIAN_ROLES}>
                  <ClinicianDashboard />
                </ProtectedRoute>
              ),
            };
          },
        },
        {
          path: "sprx/validation",
          lazy: async () => {
            const { default: ValidationDashboard } = await loadValidationDashboard();
            return {
              element: (
                <ProtectedRoute allowedRoles={SPRX_VALIDATION_ROLES}>
                  <ValidationDashboard />
                </ProtectedRoute>
              ),
            };
          },
        },
        {
          path: "sprx/executive",
          lazy: async () => {
            const { default: SprxExecutiveDashboard } = await loadExecutiveDashboard();
            return {
              element: (
                <ProtectedRoute allowedRoles={SPRX_EXECUTIVE_ROLES}>
                  <SprxExecutiveDashboard />
                </ProtectedRoute>
              ),
            };
          },
        },
        {
          path: "dashboard/sarah-chen",
          lazy: async () => {
            const { default: SarahChenDashboard } = await loadSarahChenDashboard();
            return {
              element: (
                <ProtectedRoute allowedRoles={SARAH_340B_ROLES}>
                  <SarahChenDashboard />
                </ProtectedRoute>
              ),
            };
          },
        },
        {
          path: "dashboard/mike-torres",
          lazy: async () => {
            const { default: MikeTorresDashboard } = await loadMikeTorresDashboard();
            return {
              element: (
                <ProtectedRoute allowedRoles={MIKE_340B_ROLES}>
                  <MikeTorresDashboard />
                </ProtectedRoute>
              ),
            };
          },
        },
        {
          path: "owner",
          element: <Navigate to="/launcher" replace />,
        },
        {
          path: "dashboard/*",
          element: <Navigate to="/launcher" replace />,
        },
        {
          path: "unauthorized",
          element: <UnauthorizedPage />,
        },
        {
          path: "*",
          element: <Navigate to="/" replace />,
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
);
