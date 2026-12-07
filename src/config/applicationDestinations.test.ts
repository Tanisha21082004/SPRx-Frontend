import { afterEach, describe, expect, it, vi } from "vitest";
import { ROLES } from "@/auth/roleMapping";
import { DESTINATIONS, isDestinationAvailable, openDestination } from "./applicationDestinations";
import { SPRX_CLINICIAN_ROLES, SPRX_EXECUTIVE_ROLES } from "./dashboardAccess";

vi.mock("@/client", () => ({ foundryUrl: "https://example.invalid" }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SPRx executive launcher destination", () => {
  it("enables Sarah Chen's SPRx card as an internal dashboard with no Workshop dependency", () => {
    expect(DESTINATIONS.sprxExecutive.internalPath).toBe("/sprx/executive");
    expect(DESTINATIONS.sprxExecutive.workshopRid).toBeNull();
    expect(isDestinationAvailable(DESTINATIONS.sprxExecutive)).toBe(true);
  });
  it("opens Sarah, Mike and Lisa's React dashboards at their supplied application URLs", () => {
    expect(DESTINATIONS.sarah340B.externalUrl).toBe(
      "https://340b-dashboards-dytgurmo3xwze3pz.apps.usw-22.palantirfoundry.com/sarah-chen",
    );
    expect(DESTINATIONS.mike340B.externalUrl).toBe(
      "https://340b-dashboards-dytgurmo3xwze3pz.apps.usw-22.palantirfoundry.com/mike-torres",
    );
    expect(DESTINATIONS.sarah340B.workshopRid).toBeNull();
    expect(DESTINATIONS.mike340B.workshopRid).toBeNull();
    expect(DESTINATIONS.lisa340B.externalUrl).toBe(
      "https://340b-dashboards-dytgurmo3xwze3pz.apps.usw-22.palantirfoundry.com/lisa-park",
    );
    expect(DESTINATIONS.lisa340B.workshopRid).toBeNull();
    expect(isDestinationAvailable(DESTINATIONS.sarah340B)).toBe(true);
    expect(isDestinationAvailable(DESTINATIONS.mike340B)).toBe(true);
    expect(isDestinationAvailable(DESTINATIONS.lisa340B)).toBe(true);
  });
  it("limits direct executive route access to the existing Owner and Sarah roles", () => {
    expect([...SPRX_EXECUTIVE_ROLES]).toEqual([ROLES.OWNER, ROLES.SARAH]);
    expect(SPRX_EXECUTIVE_ROLES as readonly string[]).not.toContain(ROLES.MIKE);
    expect(SPRX_EXECUTIVE_ROLES as readonly string[]).not.toContain(ROLES.LISA);
    expect(SPRX_EXECUTIVE_ROLES as readonly string[]).not.toContain(ROLES.CLINICIAN);
  });
  it("allows the Owner and SPRx Clinician roles (only) on the clinician route", () => {
    expect([...SPRX_CLINICIAN_ROLES]).toEqual([ROLES.OWNER, ROLES.CLINICIAN]);
    expect(SPRX_CLINICIAN_ROLES as readonly string[]).not.toContain(ROLES.SARAH);
    expect(SPRX_CLINICIAN_ROLES as readonly string[]).not.toContain(ROLES.MIKE);
    expect(SPRX_CLINICIAN_ROLES as readonly string[]).not.toContain(ROLES.LISA);
  });
  it("still treats an unconfigured destination as unavailable", () => {
    expect(isDestinationAvailable({ label: "Pending", description: "", workshopRid: null })).toBe(
      false,
    );
  });
  it.each([DESTINATIONS.sarah340B, DESTINATIONS.mike340B, DESTINATIONS.lisa340B])(
    "opens $label in the same top-level tab rather than inside the blocked preview frame",
    (destination) => {
      const assign = vi.fn();
      vi.stubGlobal("window", { top: { location: { assign } }, location: { assign: vi.fn() } });
      openDestination(destination);
      expect(assign).toHaveBeenCalledWith(destination.externalUrl);
    },
  );
  it("does not navigate to a non-HTTPS external destination", () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { top: { location: { assign } }, location: { assign } });
    openDestination({
      label: "Unsafe",
      description: "",
      workshopRid: null,
      externalUrl: "javascript:alert(1)",
    });
    expect(assign).not.toHaveBeenCalled();
  });
  it("treats an approved HTTPS app destination as available", () => {
    expect(
      isDestinationAvailable({
        label: "External React App",
        description: "",
        workshopRid: null,
        externalUrl: "https://example.invalid/dashboard",
      }),
    ).toBe(true);
  });
});


describe("approved launcher dashboard titles", () => {
  it.each([
    ["sprxExecutive", "Executive Dashboard"],
    ["sprxClinician", "Clinician Dashboard"],
    ["sprxValidation", "Conversion Validation Center"],
    ["sarah340B", "Program Director Dashboard"],
    ["mike340B", "Analyst Dashboard"],
    ["lisa340B", "Compliance Dashboard"],
  ] as const)("labels %s as %s", (key, label) => {
    expect(DESTINATIONS[key].label).toBe(label);
  });
});
