import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sessionBackground, workspaceBackground } from "@/assets/backgrounds";
import SessionBackground from "./SessionBackground";
import WorkspaceBackground from "./WorkspaceBackground";

describe("bundled background images", () => {
  it.each([
    {
      Component: WorkspaceBackground,
      source: workspaceBackground,
      className: "launcher-background-photo",
    },
    {
      Component: SessionBackground,
      source: sessionBackground,
      className: "session-background-photo",
    },
  ])("renders $className without auth or query providers", ({ Component, source, className }) => {
    const html = renderToStaticMarkup(<Component />);
    expect(html).toContain(`class="${className}"`);
    expect(html).toContain(`src="${source}"`);
    expect(html).toContain('loading="eager"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("Reauthorize");
    expect(html).not.toContain("Bearer");
  });
  it("keeps the workspace photograph and session pattern as different assets", () => {
    expect(workspaceBackground).toContain("workspace-background");
    expect(sessionBackground).toContain("session-background");
    expect(workspaceBackground).not.toBe(sessionBackground);
  });
  it("does not gate either image behind a media request, lazy chunk or identity state", () => {
    for (const path of ["./WorkspaceBackground.tsx", "./SessionBackground.tsx"]) {
      const source = readFileSync(new URL(path, import.meta.url), "utf8");
      expect(source).not.toContain("useQuery");
      expect(source).not.toContain("AuthContext");
      expect(source).not.toContain("MediaSets");
      expect(source).not.toContain("lazy(");
    }
  });
});
