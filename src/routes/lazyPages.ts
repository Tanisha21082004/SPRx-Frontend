/**
 * Lazily loaded dashboard pages.
 *
 * The router uses these loaders for its `lazy` routes, and the launcher calls `preloadRoute`
 * as soon as a dashboard card is shown. The page code is then already downloaded when the user
 * clicks "Open Dashboard", so a single click opens the dashboard straight away instead of
 * appearing to do nothing while the code downloads.
 */

export const loadClinicianDashboard = () => import("@/pages/ClinicianDashboard");
export const loadExecutiveDashboard = () => import("@/pages/SprxExecutiveDashboard");
export const loadValidationDashboard = () => import("@/pages/ValidationDashboard");
export const loadSarahChenDashboard = () => import("@/pages/SarahChenDashboard");
export const loadMikeTorresDashboard = () => import("@/pages/MikeTorresDashboard");

const LOADERS: Record<string, () => Promise<unknown>> = {
  "/sprx/clinician": loadClinicianDashboard,
  "/sprx/executive": loadExecutiveDashboard,
  "/sprx/validation": loadValidationDashboard,
  "/dashboard/sarah-chen": loadSarahChenDashboard,
  "/dashboard/mike-torres": loadMikeTorresDashboard,
};

/** Starts downloading the page for an in-app path. Safe to call repeatedly; never throws. */
export function preloadRoute(path: string | null | undefined): void {
  const load = path == null ? undefined : LOADERS[path];
  if (load == null) {
    return;
  }
  // A failed preload is harmless: the router loads the page again when it is opened.
  load().catch(() => undefined);
}
