import type { Client } from "@osdk/client";
import { describe, expect, it, vi } from "vitest";
import { applyValidationApproval, approvalCandidates, selectionError } from "./validationApprovals";

const row = {
  work_item_id: "WI-test-1",
  opportunity_id: "opp-test-1",
  status: "OPEN",
  classification: "INTERNAL_FILL_CANDIDATE",
  mrn: 101,
  drug_counseled: "Test drug",
  latest_fill: { transaction_id: "tx-test", pharmacy_type: "INTERNAL", fill_date: "2026-01-01" },
};
const candidates = () => approvalCandidates(JSON.stringify({ work_items: [row] }), "convert");
function setup(data = [{ uniqueId: "WI-test-1" }], nextPageToken?: string) {
  const fetchPage = vi.fn().mockResolvedValue({ data, nextPageToken });
  const where = vi.fn(() => ({ fetchPage }));
  const raw = vi.fn(() => ({ where }));
  return {
    client: raw as unknown as Client,
    raw,
    fetchPage,
    where,
    apply: vi.fn().mockResolvedValue(undefined),
  };
}
describe("explicit Validation approval boundary", () => {
  it("offers only the corresponding OPEN classified candidates with matching fill evidence", () => {
    expect(candidates()).toHaveLength(1);
    expect(approvalCandidates(JSON.stringify({ work_items: [row] }), "external")).toEqual([]);
    for (const changed of [
      { status: "CLOSED" },
      { classification: "NEEDS_REVIEW" },
      { latest_fill: { transaction_id: "tx-test", pharmacy_type: "UNKNOWN" } },
    ]) {
      expect(
        approvalCandidates(JSON.stringify({ work_items: [{ ...row, ...changed }] }), "convert"),
      ).toEqual([]);
    }
  });
  it("rejects malformed or ambiguous reports instead of inventing approvable rows", () => {
    expect(() => approvalCandidates("{}", "convert")).toThrow();
    expect(() => approvalCandidates(JSON.stringify({ work_items: [row, row] }), "convert")).toThrow(
      "ambiguous",
    );
  });
  it("requires an explicit selection and human confirmation before even loading references", async () => {
    const m = setup();
    await expect(
      applyValidationApproval(m.client, candidates(), ["WI-test-1"], false, m.apply),
    ).rejects.toThrow("confirmation");
    await expect(
      applyValidationApproval(m.client, candidates(), [], true, m.apply),
    ).rejects.toThrow("Select 1");
    expect(m.raw).not.toHaveBeenCalled();
    expect(m.apply).not.toHaveBeenCalled();
  });
  it("rejects duplicate opportunities, duplicate IDs, stale selections and oversized batches", () => {
    const base = candidates()[0];
    expect(
      selectionError([base, { ...base, workItemId: "WI-test-2" }], ["WI-test-1", "WI-test-2"]),
    ).toContain("one Work Item per opportunity");
    expect(selectionError([base], ["WI-test-1", "WI-test-1"])).toContain("distinct");
    expect(selectionError([base], ["unknown"])).toContain("stale");
    expect(
      selectionError(
        [base],
        Array.from({ length: 101 }, (_, i) => `WI-${i}`),
      ),
    ).toContain("1–100");
  });
  it("loads exactly the selected object references and invokes one confirmed Action without an actor override", async () => {
    const m = setup();
    await applyValidationApproval(m.client, candidates(), ["WI-test-1"], true, m.apply);
    expect(m.where).toHaveBeenCalledWith({ uniqueId: { $in: ["WI-test-1"] } });
    expect(m.fetchPage).toHaveBeenCalledWith({ $pageSize: 100, $select: ["uniqueId"] });
    expect(m.apply).toHaveBeenCalledExactlyOnceWith({
      workItems: [{ uniqueId: "WI-test-1" }],
      confirmed: true,
    });
  });
  it("does not apply if selected references are inaccessible or truncated", async () => {
    for (const m of [setup([]), setup([{ uniqueId: "WI-test-1" }], "unexpected-next")]) {
      await expect(
        applyValidationApproval(m.client, candidates(), ["WI-test-1"], true, m.apply),
      ).rejects.toThrow("missing or inaccessible");
      expect(m.apply).not.toHaveBeenCalled();
    }
  });
});
