import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const files = ["./workspace-background.webp", "./session-background.webp"];
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("preloaded public background assets", () => {
  it.each(files)("ships a real optimized WebP file: %s", (file) => {
    const bytes = readFileSync(new URL(file, import.meta.url));
    expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
    expect(bytes.length).toBeGreaterThan(10_000);
  });
  it("requests both images directly from the initial HTML, with session image priority", () => {
    const preloads = html.match(/<link\b[^>]*rel="preload"[^>]*>/g) ?? [];
    const images = preloads.filter((link) => link.includes('as="image"'));
    expect(images).toHaveLength(2);
    expect(images.find((link) => link.includes("session-background.webp"))).toContain(
      'fetchpriority="high"',
    );
    expect(images.find((link) => link.includes("workspace-background.webp"))).toContain(
      'fetchpriority="low"',
    );
    expect(images.every((link) => link.includes('type="image/webp"'))).toBe(true);
    expect(images.every((link) => !link.includes("https://") && !link.includes("mediasets"))).toBe(
      true,
    );
  });
  it("keeps the combined early image download under 100 KB", () => {
    const total = files.reduce(
      (sum, file) => sum + readFileSync(new URL(file, import.meta.url)).length,
      0,
    );
    expect(total).toBeLessThan(100_000);
  });
  it("does not request media-read OAuth permissions just for public design assets", () => {
    const client = readFileSync(new URL("../client.ts", import.meta.url), "utf8");
    expect(client).not.toContain("api:mediasets-read");
    expect(client).toContain("api:use-ontologies-read");
    expect(client).toContain("api:use-ontologies-write");
  });
});
