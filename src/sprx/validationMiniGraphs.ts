export interface DailyValidationPoint {
  date: string;
  count: number;
}
function localDay(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
export function recentValidationBounds(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
/** Complete, permission-filtered event rows only. Dedupe Work Items per local day. */
export function validationDailyTrend(
  now: Date,
  rows: readonly { workItemId?: string; eventTimestamp?: string }[],
): DailyValidationPoint[] {
  const buckets = new Map<string, Set<string>>();
  for (let i = -6; i <= 0; i += 1) {
    buckets.set(
      localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)),
      new Set(),
    );
  }
  for (const row of rows) {
    if (!row.workItemId?.trim() || !row.eventTimestamp) {
      throw new Error("Daily validation evidence is incomplete.");
    }
    const timestamp = new Date(row.eventTimestamp);
    if (!Number.isFinite(timestamp.getTime())) {
      throw new Error("Daily validation date is unavailable.");
    }
    buckets.get(localDay(timestamp))?.add(row.workItemId);
  }
  return [...buckets.entries()].map(([date, items]) => ({ date, count: items.size }));
}
