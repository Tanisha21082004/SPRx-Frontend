import { useCallback, useEffect, useMemo, useState } from "react";
import { useOsdkAggregation, useOsdkObjects } from "@osdk/react";
import {
  SprxCounselingSession,
  SprxFinancialTransaction,
  SprxOpportunity,
} from "@ac-healthcare-login-page/sdk";
import { departmentSessionMetrics } from "./departmentSessionMetrics";
import { summarizeCounselingYtd, summarizeFinancialYtd, ytdPeriod } from "./directYtdMetrics";

export const DIRECT_METRICS_REFRESH_MS = 15_000;

/** Hooks own initial fetching/caching. This timer only revalidates source reads (never write actions). */
function useMetricRevalidation(refetch: () => Promise<unknown>) {
  useEffect(() => {
    let pending = false;
    const refresh = async () => {
      if (document.visibilityState === "hidden" || pending) {
        return;
      }
      pending = true;
      try {
        await refetch();
      } catch {
        /* Source hooks expose read errors without replaying actions. */
      } finally {
        pending = false;
      }
    };
    const timer = window.setInterval(() => {
      void refresh();
    }, DIRECT_METRICS_REFRESH_MS);
    const onVisible = () => {
      void refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refetch]);
}

export function useFinancialYtd() {
  // The date is updated at UTC midnight even when the dashboard stays open overnight.
  const [period, setPeriod] = useState(ytdPeriod);
  const where = {
    $and: [{ transactionDate: { $gte: period.start } }, { transactionDate: { $lte: period.end } }],
  };
  const groups = useOsdkAggregation(SprxFinancialTransaction, {
    where,
    aggregate: {
      $groupBy: {
        department: { $exact: { $limit: 1000, $includeNullValue: true } },
        pharmacyType: { $exact: { $limit: 1000, $includeNullValue: true } },
      },
      $select: {
        $count: "unordered",
        "payerPaidAmount:sum": "unordered",
        "patientCopayCollected:sum": "unordered",
        "grossMargin:sum": "unordered",
        "wacMissedOpportunity:sum": "unordered",
      },
    },
    dedupeIntervalMs: 0,
  });
  // Independently verify grouped coverage, so a group limit cannot understate headline totals.
  const count = useOsdkAggregation(SprxFinancialTransaction, {
    where,
    aggregate: { $select: { $count: "unordered" } },
    dedupeIntervalMs: 0,
  });
  const refetchGroups = groups.refetch;
  const refetch = useCallback(async () => {
    setPeriod(ytdPeriod());
    // Aggregation refetch invalidates all active reads of this object type, including count.
    await refetchGroups();
  }, [refetchGroups]);
  useMetricRevalidation(refetch);
  const parsed = useMemo(() => {
    if (groups.data === undefined || count.data === undefined) {
      return {};
    }
    try {
      return { data: summarizeFinancialYtd(groups.data, count.data.$count) };
    } catch {
      return {
        error: new Error("Financial totals could not be confirmed. Use Refresh data to retry."),
      };
    }
  }, [groups.data, count.data]);
  return {
    data: parsed.data,
    period,
    isLoading: groups.isLoading || count.isLoading,
    error: groups.error ?? count.error ?? parsed.error,
    refetch,
  };
}

export function useCounselingYtd() {
  const [period, setPeriod] = useState(ytdPeriod);
  // All pages are needed to join distinct converted MRNs to financial transactions. No names,
  // conversations, or other patient details are requested or persisted by this metrics hook.
  const sessions = useOsdkObjects(SprxCounselingSession, {
    where: {
      $and: [{ counselingDate: { $gte: period.start } }, { counselingDate: { $lte: period.end } }],
    },
    $select: ["counselingId", "counselingDate", "outcome", "mrn"],
    orderBy: { counselingId: "asc" },
    pageSize: 1000,
    autoFetchMore: true,
    streamUpdates: true,
    dedupeIntervalMs: 0,
  });
  const complete = sessions.data !== undefined && !sessions.hasMore && !sessions.error;
  const summary = useMemo(
    () => summarizeCounselingYtd(sessions.data ?? [], period),
    [sessions.data, period],
  );
  const revenue = useOsdkAggregation(SprxFinancialTransaction, {
    where: {
      $and: [
        { transactionDate: { $gte: period.start } },
        { transactionDate: { $lte: period.end } },
        { mrn: { $in: summary.convertedMrns.length ? summary.convertedMrns : [0] } },
      ],
    },
    aggregate: {
      $select: { "payerPaidAmount:sum": "unordered", "patientCopayCollected:sum": "unordered" },
    },
    enabled: complete && summary.convertedMrns.length > 0,
    dedupeIntervalMs: 0,
  });
  const refetchSessions = sessions.refetch;
  const refetchRevenue = revenue.refetch;
  const refetch = useCallback(async () => {
    setPeriod(ytdPeriod());
    await Promise.all([refetchSessions(), refetchRevenue()]);
  }, [refetchSessions, refetchRevenue]);
  useMetricRevalidation(refetch);
  const noConvertedMrns = summary.convertedMrns.length === 0;
  const convertedRevenue = noConvertedMrns
    ? 0
    : revenue.data === undefined
      ? null
      : (revenue.data.payerPaidAmount.sum ?? 0) + (revenue.data.patientCopayCollected.sum ?? 0);
  const data =
    complete && convertedRevenue !== null
      ? {
          period,
          converted: summary.converted,
          declined: summary.declined,
          notConverted: summary.notConverted,
          totalSessions: summary.totalSessions,
          convertedRevenue,
          margin: Math.round(convertedRevenue * 0.261 * 100) / 100,
        }
      : undefined;
  return {
    data,
    period,
    isLoading: sessions.isLoading || !!sessions.hasMore || (!noConvertedMrns && revenue.isLoading),
    error: sessions.error ?? (noConvertedMrns ? undefined : revenue.error),
    refetch,
  };
}

/** Direct YTD session aggregation; current open-opportunity values are a separate source. */
export function useDepartmentPerformanceYtd() {
  const [period, setPeriod] = useState(ytdPeriod);
  const where = {
    $and: [{ counselingDate: { $gte: period.start } }, { counselingDate: { $lte: period.end } }],
  };
  const groups = useOsdkAggregation(SprxCounselingSession, {
    where,
    aggregate: {
      $groupBy: {
        department: { $exact: { $limit: 1000, $includeNullValue: true } },
        outcome: { $exact: { $limit: 1000, $includeNullValue: true } },
      },
      $select: { $count: "unordered" },
    },
    dedupeIntervalMs: 0,
  });
  const count = useOsdkAggregation(SprxCounselingSession, {
    where,
    aggregate: { $select: { $count: "unordered" } },
    dedupeIntervalMs: 0,
  });
  const opportunities = useOsdkObjects(SprxOpportunity, {
    where: { conversionStatus: { $eq: "OPEN" } },
    $select: ["opportunityId", "department", "conversionStatus", "prescriptionJson"],
    orderBy: { opportunityId: "asc" },
    pageSize: 1000,
    autoFetchMore: true,
    streamUpdates: true,
    dedupeIntervalMs: 0,
  });
  const refetchGroups = groups.refetch;
  const refetchOpportunities = opportunities.refetch;
  const refetch = useCallback(async () => {
    setPeriod(ytdPeriod());
    await Promise.all([refetchGroups(), refetchOpportunities()]);
  }, [refetchGroups, refetchOpportunities]);
  useMetricRevalidation(refetch);
  const completeOpportunities =
    opportunities.data !== undefined && !opportunities.hasMore && !opportunities.error;
  const parsed = useMemo(() => {
    if (groups.data === undefined || count.data === undefined) {
      return {};
    }
    try {
      return {
        data: departmentSessionMetrics(
          groups.data,
          count.data.$count,
          completeOpportunities ? opportunities.data : undefined,
        ),
      };
    } catch {
      return { error: new Error("Department counseling outcomes could not be confirmed.") };
    }
  }, [groups.data, count.data, completeOpportunities, opportunities.data]);
  return {
    data: parsed.data,
    period,
    refetch,
    isLoading:
      groups.isLoading || count.isLoading || opportunities.isLoading || !!opportunities.hasMore,
    error: groups.error ?? count.error ?? opportunities.error ?? parsed.error,
  };
}
