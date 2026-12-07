export interface PendingRevenueData {
  amount: number | null;
  asOf: string;
  today: string;
  timezone: string;
  incomplete: boolean;
  internal: number;
  external: number;
  review: number;
  blocked: number;
  missingAmounts: number;
  distinctTransactions: number;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid quality count");
  }
  return value;
}
export function parsePendingRevenue(json: string): PendingRevenueData {
  const root: unknown = JSON.parse(json);
  if (
    !record(root) ||
    root.schema_version !== 1 ||
    root.metric !== "REVENUE_AWAITING_VALIDATION" ||
    root.currency !== "USD" ||
    root.scope !== "CALLER_VISIBLE" ||
    !record(root.quality)
  ) {
    throw new Error("Unexpected KPI response");
  }
  const amount = root.revenue_awaiting_validation;
  if (amount !== null && (typeof amount !== "number" || !Number.isFinite(amount))) {
    throw new Error("Invalid verified amount");
  }
  if (
    typeof root.as_of_utc !== "string" ||
    typeof root.today !== "string" ||
    typeof root.timezone !== "string" ||
    !["VERIFIED_ELIGIBLE_ITEMS", "INCOMPLETE_REVIEW_REQUIRED"].includes(String(root.coverage))
  ) {
    throw new Error("Missing KPI scope");
  }
  const q = root.quality;
  return {
    amount,
    asOf: root.as_of_utc,
    today: root.today,
    timezone: root.timezone,
    incomplete: root.coverage === "INCOMPLETE_REVIEW_REQUIRED",
    internal: count(q.awaiting_internal_work_items),
    external: count(q.awaiting_external_work_items),
    review: count(q.awaiting_needs_review_work_items),
    blocked: count(q.awaiting_blocked_work_items),
    missingAmounts: count(q.awaiting_missing_amount_transactions),
    distinctTransactions: count(q.awaiting_distinct_transactions),
  };
}
export function pendingRevenueDescription(data?: PendingRevenueData): string {
  if (!data) {
    return "Read-only verified pending internal revenue. Latest matching PAID fills through today only; no estimates.";
  }
  return `Verified payer-paid plus collected-copay amount as of ${data.asOf} (${data.timezone}, local date ${data.today}). Latest PAID INTERNAL fills only; transactions are counted once. ${data.blocked} blocked, ${data.review} needing review, ${data.external} external Work Item(s); ${data.missingAmounts} transaction(s) missing valid amounts. ${data.incomplete ? "Incomplete coverage: only the verified eligible portion is included; missing revenue is not estimated." : "All scanned queue contexts are accounted for."} This amount may already be included in Executive internal revenue; do not add the two cards as disjoint revenue.`;
}
