import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadClinicianDashboard,
  loadExecutiveDashboard,
  loadMikeTorresDashboard,
  loadSarahChenDashboard,
  loadValidationDashboard,
  preloadRoute,
} from "./lazyPages";

const loads = vi.hoisted(() => ({
  clinician: vi.fn(),
  executive: vi.fn(),
  sarah: vi.fn(),
  mike: vi.fn(),
  validation: vi.fn(),
}));
vi.mock("@/pages/ClinicianDashboard", () => {
  loads.clinician();
  return { default: () => null };
});
vi.mock("@/pages/SprxExecutiveDashboard", () => {
  loads.executive();
  return { default: () => null };
});
vi.mock("@/pages/SarahChenDashboard", () => {
  loads.sarah();
  return { default: () => null };
});
vi.mock("@/pages/MikeTorresDashboard", () => {
  loads.mike();
  return { default: () => null };
});

vi.mock("@/pages/ValidationDashboard", () => {
  loads.validation();
  return { default: () => null };
});

beforeEach(() => vi.clearAllMocks());

describe("dashboard preloading", () => {
  it("starts loading a page for each in-app dashboard path", async () => {
    const cases = [
      ["/sprx/executive", loads.executive, loadExecutiveDashboard],
      ["/sprx/clinician", loads.clinician, loadClinicianDashboard],
      ["/sprx/validation", loads.validation, loadValidationDashboard],
      ["/dashboard/sarah-chen", loads.sarah, loadSarahChenDashboard],
      ["/dashboard/mike-torres", loads.mike, loadMikeTorresDashboard],
    ] as const;
    for (const [path, mockedLoad, loader] of cases) {
      preloadRoute(path);
      await vi.waitFor(() => expect(mockedLoad).toHaveBeenCalled());
      if (loader) {
        expect((await loader()).default).toBeTypeOf("function");
      }
      vi.clearAllMocks();
    }
  });

  it("ignores Workshop destinations and unknown paths", () => {
    expect(() => preloadRoute(undefined)).not.toThrow();
    expect(() => preloadRoute(null)).not.toThrow();
    expect(() => preloadRoute("/not-a-dashboard")).not.toThrow();
  });

  it("uses the same lazy loaders for the router and keeps the legacy catch-all", () => {
    const router = readFileSync(new URL("../router.tsx", import.meta.url), "utf8");
    expect(router).toContain("await loadClinicianDashboard()");
    expect(router).toContain("await loadExecutiveDashboard()");
    expect(router).toContain("await loadSarahChenDashboard()");
    expect(router).toContain("await loadMikeTorresDashboard()");
    expect(router).toContain('path: "dashboard/*"');
    expect(router).not.toContain('import("@/pages/');
  });
});
