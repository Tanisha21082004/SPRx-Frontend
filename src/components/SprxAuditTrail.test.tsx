import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SprxAuditEntry } from "@/sprx/useSprxAuditTrail";
import { AuditEntryCard, SprxAuditDrawer, SprxAuditTrailButton } from "./SprxAuditTrail";

const mocks = vi.hoisted(() => ({
  open: false,
  setOpen: vi.fn(),
  queryHook: vi.fn(),
  refetch: vi.fn(),
  fetchNextPage: vi.fn(),
  buttons: [] as Array<{ children?: ReactNode; onClick?: () => void; disabled?: boolean }>,
  drawer: {} as {
    onClose?: () => void;
    className?: string;
    portalClassName?: string;
    isOpen?: boolean;
  },
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: () => [mocks.open, mocks.setOpen],
}));
vi.mock("@/sprx/useSprxAuditTrail", async (original) => ({
  ...(await original<typeof import("@/sprx/useSprxAuditTrail")>()),
  useSprxAuditTrail: () => mocks.queryHook(),
}));
vi.mock("@blueprintjs/core", () => ({
  Button: (props: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    "aria-label"?: string;
  }) => {
    mocks.buttons.push(props);
    return <button aria-label={props["aria-label"]}>{props.children}</button>;
  },
  Drawer: (props: { children?: ReactNode; onClose?: () => void }) => {
    mocks.drawer = props;
    return <aside>{props.children}</aside>;
  },
  Icon: ({ icon }: { icon: string }) => <span data-icon={icon} />,
  Spinner: () => <span>Loading spinner</span>,
  NonIdealState: ({ title, description }: { title: string; description?: string }) => (
    <section>
      <h3>{title}</h3>
      <p>{description}</p>
    </section>
  ),
  Callout: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  ),
}));

const entry: SprxAuditEntry = {
  logId: "test-log",
  auditAction: "OPTED_IN",
  eventTimestamp: "2026-11-26T12:00:00Z",
  actorName: "Test Clinician",
  actorType: "CLINICIAN",
  opportunityId: "test-opportunity",
  priorStatus: "OPEN",
  newStatus: "CONVERTED",
};
let query: {
  data?: { pages: { entries: SprxAuditEntry[] }[] };
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  isFetchNextPageError: boolean;
  refetch: typeof mocks.refetch;
  fetchNextPage: typeof mocks.fetchNextPage;
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.open = false;
  mocks.buttons = [];
  mocks.drawer = {};
  mocks.setOpen.mockImplementation((value: boolean) => {
    mocks.open = value;
  });
  query = {
    isPending: false,
    isError: false,
    isFetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    isFetchNextPageError: false,
    data: { pages: [] },
    refetch: mocks.refetch,
    fetchNextPage: mocks.fetchNextPage,
  };
  mocks.queryHook.mockImplementation(() => query);
});

function click(label: string) {
  const button = mocks.buttons.find((button) => button.children === label);
  expect(button).toBeDefined();
  button?.onClick?.();
}

describe("SPRx audit drawer", () => {
  it("keeps the audit portal in the light green theme with accessible focus and reduced-motion support", () => {
    const css = readFileSync(new URL("./SprxAuditTrail.css", import.meta.url), "utf8");
    expect(css).toContain(".exec-audit-portal .bp6-overlay-backdrop");
    expect(css).toContain("backdrop-filter: blur(5px)");
    expect(css).toContain("color-scheme: light");
    expect(css).toContain("linear-gradient(120deg, #0e6a50 0%, #17a07a 100%)");
    expect(css).toContain("outline: 2px solid #0f7b5f");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
  it("omits the pictured context strips in Clinician mode while preserving entries, paging and close", () => {
    mocks.open = true;
    query.data = { pages: [{ entries: [entry] }] };
    query.hasNextPage = true;
    const html = renderToStaticMarkup(<SprxAuditTrailButton hideContext />);
    expect(html).not.toContain("Read-only · SPRx Audit Log");
    expect(html).not.toContain("Refresh audit");
    expect(html).not.toContain("Only records permitted by your Foundry access are shown.");
    expect(html).not.toContain('class="exec-audit-toolbar"');
    expect(html).not.toContain('class="exec-audit-footer"');
    expect(html).toContain("SPRx Audit Trail");
    expect(html).toContain("Test Clinician");
    expect(html).toContain('aria-label="Close audit trail"');
    click("Load more");
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();
    mocks.drawer.onClose?.();
    expect(mocks.setOpen).toHaveBeenCalledWith(false);
    const header = readFileSync(new URL("./ClinicianHeader.tsx", import.meta.url), "utf8");
    expect(header).toContain("<SprxAuditTrailButton hideContext />");
  });

  it("keeps error recovery available when the context strips are omitted", () => {
    query.isError = true;
    const html = renderToStaticMarkup(
      <SprxAuditDrawer titleId="compact-audit" onClose={vi.fn()} hideContext />,
    );
    expect(html).toContain("Could not load the audit trail");
    expect(html).not.toContain("Refresh audit");
    click("Retry audit");
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });

  it("does not mount or query audit records until the View Audit Trail button is opened", () => {
    renderToStaticMarkup(<SprxAuditTrailButton />);
    expect(mocks.queryHook).not.toHaveBeenCalled();
    click("View Audit Trail");
    expect(mocks.setOpen).toHaveBeenCalledWith(true);
    renderToStaticMarkup(<SprxAuditTrailButton />);
    expect(mocks.queryHook).toHaveBeenCalledOnce();
    expect(mocks.drawer).toMatchObject({
      isOpen: true,
      className: "exec-audit-drawer",
      portalClassName: "exec-audit-portal",
    });
    mocks.drawer.onClose?.();
    expect(mocks.setOpen).toHaveBeenLastCalledWith(false);
  });

  it("closes through its accessible custom close button", () => {
    const close = vi.fn();
    renderToStaticMarkup(<SprxAuditDrawer onClose={close} titleId="test-title" />);
    mocks.buttons
      .find((button) => (button as { "aria-label"?: string })["aria-label"] === "Close audit trail")
      ?.onClick?.();
    expect(close).toHaveBeenCalledOnce();
  });

  it("shows loading without a misleading empty state", () => {
    query.isPending = true;
    query.data = undefined;
    const html = renderToStaticMarkup(<SprxAuditDrawer onClose={() => {}} titleId="test-title" />);
    expect(html).toContain("Loading audit entries");
    expect(html).not.toContain("No audit entries yet");
  });

  it("shows an honest empty state", () => {
    const html = renderToStaticMarkup(<SprxAuditDrawer onClose={() => {}} titleId="test-title" />);
    expect(html).toContain("No audit entries yet");
    expect(html).toContain("Read-only");
  });

  it("shows failures with retry rather than a false empty state", () => {
    query.isError = true;
    const html = renderToStaticMarkup(<SprxAuditDrawer onClose={() => {}} titleId="test-title" />);
    expect(html).toContain("Could not load the audit trail");
    expect(html).not.toContain("No audit entries yet");
    click("Retry audit");
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });

  it("keeps loaded rows after a pagination failure and retries the failed next page", () => {
    query.isError = true;
    query.isFetchNextPageError = true;
    query.hasNextPage = true;
    query.data = { pages: [{ entries: [entry] }] };
    const html = renderToStaticMarkup(<SprxAuditDrawer onClose={() => {}} titleId="test-title" />);
    expect(html).toContain("test-opportunity");
    click("Retry audit");
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();
    expect(mocks.refetch).not.toHaveBeenCalled();
  });

  it("provides refresh and manual pagination without displaying duplicate entries", () => {
    query.hasNextPage = true;
    query.data = { pages: [{ entries: [entry] }, { entries: [entry] }] };
    const html = renderToStaticMarkup(<SprxAuditDrawer onClose={() => {}} titleId="test-title" />);
    expect((html.match(/Log ID: test-log/g) ?? []).length).toBe(1);
    click("Refresh audit");
    click("Load more");
    expect(mocks.refetch).toHaveBeenCalledOnce();
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();
  });

  it("shows all recorded fields with a status transition", () => {
    const html = renderToStaticMarkup(<AuditEntryCard entry={entry} />);
    for (const text of [
      "Opted In",
      "Test Clinician",
      "Clinician",
      "test-opportunity",
      "Open",
      "Converted",
      "2026",
      "test-log",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("exec-audit-status--success");
  });

  it("handles absent optional data without inventing actors, times or outcomes", () => {
    const html = renderToStaticMarkup(
      <AuditEntryCard
        entry={{
          logId: "missing-values",
          auditAction: null,
          eventTimestamp: null,
          actorName: null,
          actorType: null,
          opportunityId: null,
          priorStatus: null,
          newStatus: null,
        }}
      />,
    );
    expect(html).toContain("Not recorded");
    expect(html).toContain("Actor not recorded");
    expect(html).toContain("Timestamp unavailable");
    expect(html).not.toContain("exec-audit-status--success");
  });

  it("escapes recorded strings rather than rendering them as HTML", () => {
    const html = renderToStaticMarkup(
      <AuditEntryCard entry={{ ...entry, actorName: "<script>test</script>" }} />,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
