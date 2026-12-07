import type { Client } from "@osdk/client";
import { SprxWorkItem, type sprxBulkConvertPatients } from "@ac-healthcare-login-page/sdk";
import type { ApprovalKind } from "./validationAgentModel";

export interface ApprovalCandidate {
  workItemId: string;
  opportunityId: string;
  mrn: string;
  drug: string;
  transactionId: string;
  fillDate: string;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function approvalCandidates(json: string, kind: ApprovalKind): ApprovalCandidate[] {
  const report: unknown = JSON.parse(json);
  if (!record(report) || !Array.isArray(report.work_items)) {
    throw new Error(
      "The validator returned an unreadable report. Reload the evidence before approving.",
    );
  }
  const classification = kind === "convert" ? "INTERNAL_FILL_CANDIDATE" : "EXTERNAL_FILL_CANDIDATE";
  const pharmacy = kind === "convert" ? "INTERNAL" : "EXTERNAL";
  const result: ApprovalCandidate[] = [];
  const ids = new Set<string>();
  for (const row of report.work_items) {
    if (!record(row) || row.classification !== classification || row.status !== "OPEN") {
      continue;
    }
    if (
      typeof row.work_item_id !== "string" ||
      !row.work_item_id ||
      typeof row.opportunity_id !== "string" ||
      !row.opportunity_id ||
      !record(row.latest_fill)
    ) {
      continue;
    }
    const fill = row.latest_fill;
    if (
      typeof fill.transaction_id !== "string" ||
      !fill.transaction_id ||
      typeof fill.pharmacy_type !== "string" ||
      fill.pharmacy_type.trim().toUpperCase() !== pharmacy
    ) {
      continue;
    }
    if (ids.has(row.work_item_id)) {
      throw new Error(
        "The validation report contains ambiguous Work Items. Reload before approving.",
      );
    }
    ids.add(row.work_item_id);
    result.push({
      workItemId: row.work_item_id,
      opportunityId: row.opportunity_id,
      mrn: typeof row.mrn === "number" || typeof row.mrn === "string" ? String(row.mrn) : "—",
      drug: typeof row.drug_counseled === "string" ? row.drug_counseled : "—",
      transactionId: fill.transaction_id,
      fillDate: typeof fill.fill_date === "string" ? fill.fill_date : "—",
    });
  }
  return result;
}
export function selectionError(candidates: ApprovalCandidate[], ids: string[]): string | null {
  if (ids.length < 1 || ids.length > 100 || new Set(ids).size !== ids.length) {
    return "Select 1–100 distinct Work Items.";
  }
  const selected = candidates.filter((row) => ids.includes(row.workItemId));
  if (selected.length !== ids.length) {
    return "The selection is stale. Reload the evidence and select again.";
  }
  if (new Set(selected.map((row) => row.opportunityId)).size !== selected.length) {
    return "Select only one Work Item per opportunity.";
  }
  return null;
}
/** Called only by the explicit confirmation button, never by chat text or a tool trace. */
export async function applyValidationApproval(
  client: Client,
  candidates: ApprovalCandidate[],
  ids: string[],
  confirmed: boolean,
  apply: (params: sprxBulkConvertPatients.Params) => Promise<unknown>,
): Promise<void> {
  if (!confirmed) {
    throw new Error("Explicit human confirmation is required.");
  }
  const error = selectionError(candidates, ids);
  if (error) {
    throw new Error(error);
  }
  const page = await client(SprxWorkItem)
    .where({ uniqueId: { $in: ids } })
    .fetchPage({ $pageSize: 100, $select: ["uniqueId"] });
  if (
    page.nextPageToken ||
    page.data.length !== ids.length ||
    new Set(page.data.map((item) => item.uniqueId)).size !== ids.length ||
    page.data.some((item) => !ids.includes(item.uniqueId))
  ) {
    throw new Error("A selected Work Item is missing or inaccessible. Reload the queue.");
  }
  await apply({ workItems: page.data, confirmed: true });
}
