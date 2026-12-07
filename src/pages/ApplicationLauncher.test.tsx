import { type ReactElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import { getAuthorizedUser } from "@/auth/roleMapping";
import { DESTINATIONS } from "@/config/applicationDestinations";
import ApplicationLauncher, {
  AdminWorkspaceContent,
  ClinicianExperience,
  DashboardCard,
} from "./ApplicationLauncher";

// Vitest stubs CSS imports (even `?raw`), so read the stylesheet source from disk.
const launcherCss = readFileSync(new URL("./ApplicationLauncher.css", import.meta.url), "utf8");

const navigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => navigate };
});
vi.mock("@/client", () => ({ foundryUrl: "https://foundry.example.com" }));
vi.mock("@/components/WorkspaceBackground", () => ({
  default: () => <div data-testid="workspace-background" />,
}));

function renderLauncher(email: string): string {
  const value: AuthContextValue = {
    foundryUser: { id: "u", username: email, email },
    appUser: getAuthorizedUser(email),
    isLoading: false,
    error: null,
    retry: () => undefined,
  };
  return renderToStaticMarkup(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={["/launcher"]}>
        <ApplicationLauncher />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function countCards(html: string): number {
  return (html.match(/class="application-choice(?: application-choice--selected)?"/g) ?? []).length;
}

beforeEach(() => {
  navigate.mockReset();
});

describe("Clinician application launcher", () => {
  it("shows the standard launcher page with only the SPRx workspace card", () => {
    const html = renderLauncher("dcpatel3007@outlook.com");

    expect(html).toContain("Select an approved healthcare workspace to continue.");
    expect(html).toContain("Dhruv Patel");
    expect(html).toContain("<strong>SPRx</strong>");
    expect(html).toContain("Specialty pharmacy executive and clinical operations");
    expect(countCards(html)).toBe(1);
    expect(html).not.toContain("<strong>340B</strong>");
    expect(html).not.toContain("Sarah Chen");
    expect(html).not.toContain("Your Dashboards");
  });

  it("uses the scoped healthcare launcher theme and workspace heading", () => {
    const html = renderLauncher("dcpatel3007@outlook.com");

    expect(html).toContain('class="launcher-shell launcher-glass"');
    expect(html).toContain("<h1>Your Health, Our Priority</h1>");
    expect(html).not.toContain("Choose Application");
    expect(html).toContain('data-tone="blue"');
  });

  it("opens the Clinician Dashboard directly when the SPRx card is clicked", () => {
    // ClinicianExperience only uses the (mocked) navigate hook, so it can be invoked directly.
    const section = ClinicianExperience();
    const card = section.props.children as ReactElement<{ onClick: () => void; title: string }>;

    expect(isValidElement(card)).toBe(true);
    expect(card.props.title).toBe("SPRx");
    card.props.onClick();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/sprx/clinician");
  });
});

describe("Launcher healthcare theme", () => {
  /** Returns the declaration block of the first rule whose selector list is exactly `selector`. */
  function ruleBody(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = launcherCss.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
    return match?.[1] ?? "";
  }

  it("keeps the scoped launcher wrapper for all authorized roles", () => {
    for (const email of [
      "tanisha.prajapati21@outlook.com",
      "sandhyatandel25@outlook.com",
      "dcpatel3007@outlook.com",
      "dhavalrathod523@outlook.com",
      "nilaypatel0944@outlook.com",
    ]) {
      const html = renderLauncher(email);
      expect(html.startsWith('<div class="launcher-shell launcher-glass">')).toBe(true);
    }
  });

  it("sets a soft blue canvas and high-contrast dark blue text on the root", () => {
    // Compound selector out-ranks index.css `.launcher-shell` (which loads later).
    const root = ruleBody(".launcher-shell.launcher-glass");

    expect(root).toContain("min-height: 100vh");
    expect(root).toContain("color: var(--glass-text)");
    expect(root).toContain("--glass-text: #173e53");
    expect(root).toContain("--glass-base: #eaf6fa");
    expect(root).toContain("background-color: var(--glass-base)");
    expect(root).toContain("background-image:");
    expect(launcherCss).not.toMatch(/(?:^|\n)\.launcher-glass\s*\{/);
  });

  it("includes the supplied photo layer without changing workspace cards or routes", () => {
    const html = renderLauncher("tanisha.prajapati21@outlook.com");
    expect(html).toContain('data-testid="workspace-background"');
    expect(countCards(html)).toBe(2);
    const photo = ruleBody(".launcher-glass .launcher-background-photo");
    expect(photo).toContain("object-fit: cover");
    expect(photo).toContain("z-index: -2");
    expect(ruleBody(".launcher-glass .launcher-hero::before")).toContain("pointer-events: none");
  });

  it.each(["sprx", "340b"] as const)(
    "reveals %s dashboards below the photo rather than inside its crop",
    (selectedApplication) => {
      const layout = AdminWorkspaceContent({ selectedApplication, onSelect: vi.fn() });
      const [hero, panel] = layout.props.children as ReactElement[];
      expect(isValidElement(hero)).toBe(true);
      expect(isValidElement(panel)).toBe(true);
      expect(panel.props.className).toBe("launcher-destinations");
      const heroHtml = renderToStaticMarkup(hero);
      expect(heroHtml).toContain('class="launcher-hero"');
      expect(heroHtml).not.toContain("Your Dashboards");
      expect(countCards(heroHtml)).toBe(2);
      const html = renderToStaticMarkup(<MemoryRouter>{layout}</MemoryRouter>);
      expect(html).toContain("Your Dashboards");
      expect(html).toContain('class="launcher-destinations__content"');
      expect(html).toContain(
        selectedApplication === "sprx"
          ? DESTINATIONS.sprxClinician.label
          : DESTINATIONS.mike340B.label,
      );
      const heroCss = ruleBody(".launcher-glass .launcher-hero");
      expect(heroCss).toContain("position: relative");
      expect(heroCss).toContain("isolation: isolate");
      expect(heroCss).toContain("min-height: calc(100svh - 76px)");
      expect(ruleBody(".launcher-glass .launcher-destinations")).toContain("#ffffff");
      expect(ruleBody(".launcher-glass .launcher-destinations")).not.toContain(
        "launcher-background-photo",
      );
    },
  );

  it("gives only the violet dashboard icon a distinct purple gradient", () => {
    const violet = ruleBody(
      ".launcher-glass .launcher-dashboard-card--violet .launcher-dashboard-card__icon",
    );
    expect(violet).toContain("linear-gradient(145deg, #9270d7, #62429c)");
    expect(violet).not.toContain("#339e9d");
    expect(launcherCss).toContain("linear-gradient(145deg, #339e9d, #216b70)");
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AdminWorkspaceContent selectedApplication="sprx" onSelect={vi.fn()} />
      </MemoryRouter>,
    );
    expect(html).toMatch(/launcher-dashboard-card--violet[\s\S]*Conversion Validation Center/);
  });

  it("keeps SPRx and 340B cards transparent even when selected", () => {
    const card = ruleBody(".launcher-glass .application-choice");
    expect(card).toContain("rgba(255, 255, 255, 0.22)");
    expect(card).toContain("rgba(255, 255, 255, 0.08)");
    expect(card).toContain("backdrop-filter: blur(16px) saturate(120%)");
    const selected = ruleBody(
      ".launcher-glass .application-choice--selected,\n.launcher-glass .application-choice--selected:hover:not(:disabled)",
    );
    expect(selected).toContain("rgba(255, 255, 255, 0.26)");
    expect(selected).toContain("rgba(255, 255, 255, 0.1)");
    expect(selected).toContain("border-color: #287591");
    expect(selected).not.toContain("rgba(203, 241, 249");
  });

  it("styles actions as crystal-water glass with dark text and rounded rims", () => {
    const button = ruleBody(".launcher-glass .launcher-glass-button.bp6-button");
    expect(button).toContain("color: #173e53");
    expect(button).toContain("border-radius: 999px");
    expect(button).toContain("radial-gradient(ellipse at 20% 0%");
    expect(button).toContain("backdrop-filter: blur(18px) saturate(150%)");
    expect(button).toContain("inset 0 2px 1px");
    expect(button).toContain("min-height: 46px");
    expect(ruleBody(".launcher-glass .launcher-glass-button.bp6-button .bp6-icon")).toContain(
      "color: #23647d",
    );
  });

  it("uses calm blue/teal surfaces, readable cards and reduced-motion handling", () => {
    expect(launcherCss).toContain("--glass-muted: #466578");
    expect(launcherCss).toContain("--glass-eyebrow: #236d8d");
    expect(launcherCss).toContain("background: rgba(255, 255, 255, 0.94)");
    expect(launcherCss).toContain("linear-gradient(145deg, #339e9d, #216b70)");
    expect(launcherCss).toContain("outline: 3px solid #1d6a86");
    expect(launcherCss).toContain("prefers-reduced-motion: reduce");
    expect(launcherCss).toContain("transition: none");
    expect(launcherCss).not.toContain("launcher-aurora-drift");
    expect(launcherCss).not.toContain("#070b1a");
    expect(launcherCss).not.toMatch(/url\(["']?https?:/);
  });
});

describe("Dashboard card status pill", () => {
  function renderCard(option: Parameters<typeof DashboardCard>[0]): string {
    return renderToStaticMarkup(
      <MemoryRouter>
        <DashboardCard {...option} />
      </MemoryRouter>,
    );
  }

  it("does not render a 'Ready' pill on any available dashboard card", () => {
    for (const destination of Object.values(DESTINATIONS)) {
      const html = renderCard({ destination, icon: "dashboard", tone: "blue" });

      expect(html).toContain("Open Dashboard");
      expect(html).not.toContain("Ready");
      expect(html).not.toContain("launcher-status-pill");
      expect(html).not.toContain("Workshop pending");
    }
  });

  it("keeps the 'Workshop pending' pill on unavailable dashboard cards", () => {
    const html = renderCard({
      destination: {
        label: "Pending Dashboard",
        description: "Not attached yet.",
        workshopRid: null,
      },
      icon: "dashboard",
      tone: "orange",
    });

    expect(html).toContain("launcher-status-pill");
    expect(html).toContain("Workshop pending");
    expect(html).toContain("Attach Workshop to enable");
    expect(html).not.toContain("Ready");
  });

  it("makes an available dashboard card clickable and keeps the button for keyboard users", () => {
    const html = renderCard({
      destination: DESTINATIONS.sprxExecutive,
      icon: "dashboard",
      tone: "blue",
    });
    expect(html).toContain("launcher-dashboard-card--clickable");
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>[\s\S]*Open Dashboard/);
    expect(launcherCss).toContain(".launcher-glass .launcher-dashboard-card--clickable");
  });

  it("does not make a pending dashboard card clickable", () => {
    const html = renderCard({
      destination: { label: "Pending", description: "Not attached yet.", workshopRid: null },
      icon: "dashboard",
      tone: "orange",
    });
    expect(html).not.toContain("launcher-dashboard-card--clickable");
  });

  it("does not move the Open Dashboard button under the pointer on hover or press", () => {
    const hover = launcherCss.match(
      /\.launcher-glass \.launcher-glass-button\.bp6-button:hover:not\(:disabled\):not\(\.bp6-disabled\) \{[^}]*\}/,
    )?.[0];
    const active = launcherCss.match(
      /\.launcher-glass \.launcher-glass-button\.bp6-button:active:not\(:disabled\):not\(\.bp6-disabled\) \{[^}]*\}/,
    )?.[0];
    expect(hover).toBeDefined();
    expect(active).toBeDefined();
    expect(hover).not.toContain("transform");
    expect(active).not.toContain("transform");
  });

  it("drops the unused ready pill styles but keeps the pending pill styles", () => {
    expect(launcherCss).not.toContain("launcher-status-pill--ready");
    expect(launcherCss).toContain(".launcher-glass .launcher-status-pill::before");
  });
});

describe("Other launcher experiences are unchanged", () => {
  it("keeps the Owner SPRx and 340B application cards", () => {
    const html = renderLauncher("tanisha.prajapati21@outlook.com");

    expect(html).toContain("<strong>SPRx</strong>");
    expect(html).toContain("<strong>340B</strong>");
    expect(countCards(html)).toBe(2);
    expect(html).toContain("<h1>Your Health, Our Priority</h1>");
    expect(html).toContain('data-tone="violet"');
    // The dashboard step only appears after an application is selected.
    expect(html).not.toContain("Your Dashboards");
  });

  it("adds Validation as the third Owner SPRx dashboard, not a 340B dashboard", () => {
    const renderOptions = (selectedApplication: "sprx" | "340b") =>
      renderToStaticMarkup(
        <MemoryRouter>
          <AdminWorkspaceContent selectedApplication={selectedApplication} onSelect={vi.fn()} />
        </MemoryRouter>,
      );
    const sprx = renderOptions("sprx");
    expect(sprx.match(/<h3>/g) ?? []).toHaveLength(3);
    expect(sprx.indexOf("Executive Dashboard")).toBeLessThan(sprx.indexOf("Clinician Dashboard"));
    expect(sprx.indexOf("Clinician Dashboard")).toBeLessThan(sprx.indexOf("Conversion Validation Center"));
    expect(renderOptions("340b")).not.toContain("Conversion Validation Center");
    for (const email of [
      "sandhyatandel25@outlook.com",
      "dhavalrathod523@outlook.com",
      "nilaypatel0944@outlook.com",
      "dcpatel3007@outlook.com",
    ]) {
      expect(renderLauncher(email)).not.toContain("Conversion Validation Center");
    }
    expect(DESTINATIONS.sprxValidation.internalPath).toBe("/sprx/validation");
  });

  it("keeps Sarah's director SPRx and 340B cards", () => {
    const html = renderLauncher("sandhyatandel25@outlook.com");

    expect(html).toContain("Open SPRx Executive Dashboard");
    expect(html).toContain("Open Program Director Dashboard");
  });

  it("keeps the single-access views for Mike and Lisa", () => {
    expect(renderLauncher("dhavalrathod523@outlook.com")).toContain("340B Analyst Access");
    expect(renderLauncher("nilaypatel0944@outlook.com")).toContain("340B Compliance Access");
  });
});


describe("shared Owner header caption (UI only)", () => {
  it.each(["tanisha.prajapati21@outlook.com", "shivamvc@outlook.com"])(
    "shows Tanisha Prajapati with 340B Admin for Owner %s", (email) => {
      const header = renderLauncher(email).match(/<header[^>]*class="launcher-topbar"[\s\S]*?<\/header>/)?.[0] ?? "";
      expect(header).toContain("<strong>Tanisha Prajapati</strong>");
      expect(header).toContain("<small>340B Admin</small>");
      expect(header).not.toContain("Command Center Owner");
    },
  );

  it("does not replace non-Owner display names", () => {
    const email = "sandhyatandel25@outlook.com";
    const name = getAuthorizedUser(email)?.displayName;
    const header = renderLauncher(email).match(/<header[^>]*class="launcher-topbar"[\s\S]*?<\/header>/)?.[0] ?? "";
    expect(header).toContain(`<strong>${name}</strong>`);
    expect(header).not.toContain("Tanisha Prajapati");
  });

  it("does not mutate Owner identity, roles, or routing while rendering the shared caption", () => {
    for (const email of ["tanisha.prajapati21@outlook.com", "shivamvc@outlook.com"]) {
      const before = { ...getAuthorizedUser(email) };
      renderLauncher(email);
      expect(getAuthorizedUser(email)).toEqual(before);
    }
  });
});
