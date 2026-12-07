import { useMemo } from "react";
import { useOsdkAggregation, useOsdkObjects } from "@osdk/react";
import {
  SprxAuditLog,
  SprxDepartmentPerformance,
  SprxWorkItem,
} from "@ac-healthcare-login-page/sdk";
import { recentValidationBounds, validationDailyTrend } from "./validationMiniGraphs";
import { VALIDATION_ACTIVE_STATUSES } from "./validationWorkQueue";
import { summarizeValidationWorkload, validationDayBounds } from "./validationWorkload";

export function useValidationStatusSummary() {
  const query = useOsdkAggregation(SprxWorkItem, {
    where: { status: { $in: VALIDATION_ACTIVE_STATUSES } },
    aggregate: {
      $select: { $count: "unordered" },
      $groupBy: { department: "exact", status: "exact" },
    },
    dedupeIntervalMs: 15_000,
  });
  const catalogue = useOsdkObjects(SprxDepartmentPerformance, {
    $select: ["department"],
    orderBy: { department: "asc" },
    pageSize: 100,
    autoFetchMore: true,
    dedupeIntervalMs: 30_000,
  });
  const parsed = useMemo(() => {
    if (query.data === undefined) {
      return { summary: undefined, error: undefined };
    }
    try {
      const names = (catalogue.data ?? [])
        .map((row) => row.department)
        .filter((name): name is string => typeof name === "string" && Boolean(name.trim()));
      return { summary: summarizeValidationWorkload(query.data, names), error: undefined };
    } catch {
      return { summary: undefined, error: new Error("Work Item counts could not be read.") };
    }
  }, [query.data, catalogue.data]);
  return {
    summary: parsed.summary,
    isLoading: query.isLoading,
    error: query.error ?? parsed.error,
    departmentsLoading: catalogue.isLoading || Boolean(catalogue.hasMore),
    departmentsError: catalogue.error,
    refetch: async () => {
      await Promise.allSettled([query.refetch(), catalogue.refetch()]);
    },
  };
}

/** Existing completion-count definition is unchanged; the extra read supplies only the orange mini-bars. */
export function useValidatedToday(now: Date) {
  const bounds = validationDayBounds(now);
  const recent = recentValidationBounds(now);
  const base = [
    { auditAction: "VALIDATION_COMPLETED" },
    { entityType: "SprxWorkItem" },
    { newStatus: "CLOSED" },
    { actionName: { $in: ["sprx-bulk-convert-patients", "sprx-bulk-close-external-fills"] } },
    { workItemId: { $isNull: false } },
    { workItemId: { $ne: "" } },
  ] as const;
  const query = useOsdkAggregation(SprxAuditLog, {
    where: {
      $and: [
        ...base,
        { eventTimestamp: { $gte: bounds.start } },
        { eventTimestamp: { $lt: bounds.end } },
      ],
    },
    aggregate: { $select: { "workItemId:exactDistinct": "unordered" } },
    dedupeIntervalMs: 15_000,
  });
  const history = useOsdkObjects(SprxAuditLog, {
    $select: ["workItemId", "eventTimestamp"],
    where: {
      $and: [
        ...base,
        { eventTimestamp: { $gte: recent.start } },
        { eventTimestamp: { $lt: recent.end } },
      ],
    },
    orderBy: { eventTimestamp: "asc", logId: "asc" },
    pageSize: 100,
    autoFetchMore: true,
    dedupeIntervalMs: 30_000,
  });
  const daily = useMemo(() => {
    if (history.data === undefined || history.isLoading || history.hasMore || history.error) {
      return undefined;
    }
    try {
      return validationDailyTrend(now, history.data);
    } catch {
      return undefined;
    }
  }, [now, history.data, history.isLoading, history.hasMore, history.error]);
  const value = query.data?.workItemId?.exactDistinct;
  const valid = typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  return {
    count: valid ? value : undefined,
    isLoading: query.isLoading,
    error:
      query.error ??
      (query.data !== undefined && !valid
        ? new Error("Today's validation count is unavailable.")
        : undefined),
    refetch: async () => {
      await Promise.allSettled([query.refetch(), history.refetch()]);
    },
    bounds,
    daily,
    dailyLoading: history.isLoading || Boolean(history.hasMore),
  };
}
