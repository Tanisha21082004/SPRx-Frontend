import { describe, expect, it, vi } from "vitest";
import { generateAndReadSummary } from "./summaryGeneration";

const wait = async () => {};

describe("generate and save selected patient summary", () => {
  it("applies only to the selected opportunity and reads its saved summary", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const read = vi.fn().mockResolvedValue("• Generated summary");
    const result = await generateAndReadSummary("selected-id", null, apply, read, wait);
    expect(apply).toHaveBeenCalledExactlyOnceWith("selected-id");
    expect(read).toHaveBeenCalledExactlyOnceWith("selected-id");
    expect(result).toEqual({
      opportunityId: "selected-id",
      summary: "• Generated summary",
      refreshed: true,
    });
  });

  it("polls stale reads without generating again", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const read = vi
      .fn()
      .mockResolvedValueOnce("old")
      .mockResolvedValueOnce("old")
      .mockResolvedValue("new");
    const result = await generateAndReadSummary("A", "old", apply, read, wait);
    expect(result.summary).toBe("new");
    expect(read).toHaveBeenCalledTimes(3);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("keeps a legitimately identical summary after a successful action", async () => {
    const result = await generateAndReadSummary(
      "A",
      "same",
      async () => {},
      async () => "same",
      wait,
    );
    expect(result).toEqual({ opportunityId: "A", summary: "same", refreshed: true });
  });

  it("does not treat a failed action as a saved summary", async () => {
    const read = vi.fn();
    await expect(
      generateAndReadSummary(
        "A",
        null,
        async () => {
          throw new Error("Permission denied");
        },
        read,
        wait,
      ),
    ).rejects.toThrow("Permission denied");
    expect(read).not.toHaveBeenCalled();
  });

  it("reports refresh delay separately and never retries a successful write", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const read = vi.fn().mockRejectedValue(new Error("not indexed yet"));
    expect(await generateAndReadSummary("A", null, apply, read, wait)).toEqual({
      opportunityId: "A",
      summary: null,
      refreshed: false,
    });
    expect(apply).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(7);
  });

  it("requires a selected opportunity", async () => {
    const apply = vi.fn();
    await expect(generateAndReadSummary("", null, apply, vi.fn(), wait)).rejects.toThrow(
      "Select a patient",
    );
    expect(apply).not.toHaveBeenCalled();
  });
});
