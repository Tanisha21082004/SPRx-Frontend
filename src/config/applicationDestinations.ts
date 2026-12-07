import { foundryUrl } from "@/client";

export interface ApplicationDestination {
  label: string;
  description: string;
  workshopRid: string | null;
  /** In-app route used instead of an external or Workshop destination. */
  internalPath?: string;
  /** Approved React application URL outside this launcher repository. */
  externalUrl?: string;
}

/** A destination is available if it opens a Workshop module or an in-app route. */
export function isDestinationAvailable(destination: ApplicationDestination): boolean {
  return (
    destination.workshopRid != null ||
    destination.internalPath != null ||
    destination.externalUrl != null
  );
}

export const DESTINATIONS = {
  sprxExecutive: {
    label: "Executive Dashboard",
    description:
      "Specialty pharmacy revenue, capture rates, and department counseling performance.",
    workshopRid: null,
    internalPath: "/sprx/executive",
  },
  sprxClinician: {
    label: "Clinician Dashboard",
    description: "SPRx clinical operations and clinician-focused workflow access.",
    workshopRid: null,
    internalPath: "/sprx/clinician",
  },
  sprxValidation: {
    label: "Conversion Validation Center",
    description: "Review conversion work items, validation outcomes, and recent audit activity.",
    workshopRid: null,
    internalPath: "/sprx/validation",
  },
  sarah340B: {
    label: "Program Director Dashboard",
    description: "340B executive oversight, compliance metrics, savings, and system alerts.",
    workshopRid: null,
    externalUrl:
      "https://340b-dashboards-dytgurmo3xwze3pz.apps.usw-22.palantirfoundry.com/sarah-chen",
  },
  mike340B: {
    label: "Analyst Dashboard",
    description: "340B operations, NDC mapping, batch processing, and AI remediation.",
    workshopRid: null,
    externalUrl:
      "https://340b-dashboards-dytgurmo3xwze3pz.apps.usw-22.palantirfoundry.com/mike-torres",
  },
  lisa340B: {
    label: "Compliance Dashboard",
    description: "340B Medicaid, compliance, payer, and audit review workflows.",
    workshopRid: null,
    externalUrl:
      "https://340b-dashboards-dytgurmo3xwze3pz.apps.usw-22.palantirfoundry.com/lisa-park",
  },
} as const satisfies Record<string, ApplicationDestination>;

export function openDestination(destination: ApplicationDestination): void {
  if (destination.externalUrl != null) {
    const target = new URL(destination.externalUrl);
    if (target.protocol !== "https:") {
      return;
    }
    // These hosted React apps send frame-ancestors restrictions; open top-level in a new tab
    // instead of navigating the embedded launcher preview iframe.
    // Escape any embedded Developer Console/preview frame and navigate the same browser tab.
    // The destination is a fixed, HTTPS Foundry app URL and the call is user-click initiated.
    const topWindow = window.top;
    if (topWindow != null) {
      topWindow.location.assign(target.toString());
    } else {
      window.location.assign(target.toString());
    }
    return;
  }
  if (destination.workshopRid == null) {
    return;
  }

  const baseUrl = foundryUrl.endsWith("/") ? foundryUrl : `${foundryUrl}/`;
  const destinationUrl = new URL(
    `workspace/module/view/latest/${encodeURIComponent(destination.workshopRid)}`,
    baseUrl,
  );
  window.location.assign(destinationUrl);
}
