import { describe, expect, it, vi } from "vitest";
import { refreshExecutiveDashboard } from "./refreshExecutiveDashboard";

describe("executive Refresh data", () => {
  it("recalculates and confirms the snapshot before reloading display data", async () => {
    const order: string[] = [];
    let indexed!: () => void;
    const ready = new Promise<void>((resolve) => { indexed = resolve; });
    const recalculate = vi.fn(async () => { order.push("calculate"); await ready; order.push("indexed"); return { ok: true }; });
    const reload = vi.fn(async () => { order.push("reload"); });
    const result = refreshExecutiveDashboard(recalculate, reload);
    expect(reload).not.toHaveBeenCalled();
    indexed();
    await expect(result).resolves.toBe(true);
    expect(order).toEqual(["calculate", "indexed", "reload"]);
  });
  it("does not claim success by reloading an old snapshot when calculation fails", async () => {
    const reload = vi.fn();
    await expect(refreshExecutiveDashboard(async () => ({ ok: false }), reload)).resolves.toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
  it("reports query failures and permits a later manual retry", async () => {
    const recalculate = vi.fn().mockResolvedValue({ ok: true });
    const reload = vi.fn().mockRejectedValueOnce(new Error("read failed")).mockResolvedValue(undefined);
    await expect(refreshExecutiveDashboard(recalculate, reload)).resolves.toBe(false);
    await expect(refreshExecutiveDashboard(recalculate, reload)).resolves.toBe(true);
    expect(recalculate).toHaveBeenCalledTimes(2);
  });
});
