import { useMemo } from "react";
import type { Client } from "@osdk/client";
import { useOsdkClient, useOsdkObjects } from "@osdk/react";
import {
  SprxDepartmentPerformance,
  SprxExecutiveKpi,
  SprxWeeklyKpi,
} from "@ac-healthcare-login-page/sdk";
import { useQuery } from "@tanstack/react-query";
import {
  type CaptureDepartment,
  EXECUTIVE_KPI_ID,
  EXECUTIVE_KPI_KEY,
  type ExecutiveKpiSnapshot,
  type PerformanceDepartment,
  numeric,
  toExecutiveKpi,
} from "./executiveModel";

/** Reads the single CURRENT executive KPI record; resolves null when it has not been calculated yet. */
export async function fetchExecutiveKpi(client: Client): Promise<ExecutiveKpiSnapshot | null> {
  const page = await client(SprxExecutiveKpi)
    .where({ kpiId: { $eq: EXECUTIVE_KPI_ID } })
    .fetchPage({
      $select: [
        "kpiId",
        "totalOpportunities",
        "openOpportunities",
        "convertedOpportunities",
        "declinedOpportunities",
        "conversionRatePct",
        "conversionStatusLabel",
        "highLikelihoodOpportunities",
        "averageLikelihoodScore",
        "totalEstimatedRevenue",
        "convertedRevenue",
        "grossMargin",
        "marginPct",
        "counselingSessionsCompleted",
        "calculatedAt",
        "calculationVersion",
        "refreshStatus",
        "grossRevenueInternal",
        "grossMarginInternal",
        "captureRatePct",
        "missedOpportunityRevenue",
        "prescriptionsWritten",
        "prescriptionsFilledInternal",
        "prescriptionsFilledExternal",
        "departmentMetricsJson",
        "programTotalsJson",
      ],
      $pageSize: 1,
    });
  const row = page.data[0];
  return row == null ? null : toExecutiveKpi(row as unknown as Record<string, unknown>);
}

/** React Query options for the live KPI record: always refetched on mount and on window focus. */
export const EXECUTIVE_KPI_QUERY_OPTIONS = {
  refetchOnWindowFocus: "always",
  refetchOnMount: "always",
  // Read the aggregate snapshot only; never run write actions on an interval.
  refetchInterval: 5000,
  refetchIntervalInBackground: false,
} as const;

/**
 * Live KPIs (headline cards, department metrics and program totals) are server-calculated;
 * refetched whenever the dashboard mounts, on window focus and after KPI refreshes.
 */
export function useExecutiveKpi() {
  const client = useOsdkClient();
  return useQuery({
    queryKey: EXECUTIVE_KPI_KEY,
    queryFn: () => fetchExecutiveKpi(client),
    ...EXECUTIVE_KPI_QUERY_OPTIONS,
  });
}

/** Department-level summaries only: no patient identifiers or individual patient records are requested. */
export function useExecutiveData() {
  const kpi = useExecutiveKpi();
  const capture = useOsdkObjects(SprxWeeklyKpi, {
    $select: [
      "department",
      "grossRevenueInternal",
      "grossMarginInternal",
      "captureRatePct",
      "missedOpportunityRevenue",
      "prescriptionsWritten",
      "prescriptionFilledInternal",
      "prescriptionFilledExternal",
    ],
    orderBy: { department: "asc" },
    pageSize: 100,
    autoFetchMore: true,
    dedupeIntervalMs: 30_000,
  });
  const performance = useOsdkObjects(SprxDepartmentPerformance, {
    $select: [
      "department",
      "conversionRate",
      "openOpportunity",
      "estimatedPotentialRevenue",
      "totalConvertedCount",
      "totalConversionCount",
      "notConvertedOpportunity",
      "declinedOpportunity",
      "revenueFromConverted",
      "grossMargin",
      "status",
    ],
    orderBy: { department: "asc" },
    pageSize: 100,
    autoFetchMore: true,
    dedupeIntervalMs: 30_000,
  });

  const captureRows = useMemo<CaptureDepartment[]>(
    () =>
      (capture.data ?? []).map((row) => ({
        department: row.department,
        grossRevenue: numeric(row.grossRevenueInternal),
        grossMargin: numeric(row.grossMarginInternal),
        captureRate: numeric(row.captureRatePct),
        missedRevenue: numeric(row.missedOpportunityRevenue),
        written: numeric(row.prescriptionsWritten),
        internal: numeric(row.prescriptionFilledInternal),
        external: numeric(row.prescriptionFilledExternal),
      })),
    [capture.data],
  );

  const performanceRows = useMemo<PerformanceDepartment[]>(
    () =>
      (performance.data ?? []).map((row) => ({
        department: row.department,
        conversionRate: numeric(row.conversionRate),
        open: numeric(row.openOpportunity),
        potentialRevenue: numeric(row.estimatedPotentialRevenue),
        converted: numeric(row.totalConvertedCount),
        total: numeric(row.totalConversionCount),
        notConverted: numeric(row.notConvertedOpportunity),
        declined: numeric(row.declinedOpportunity),
        convertedRevenue: numeric(row.revenueFromConverted),
        grossMargin: numeric(row.grossMargin),
        status: row.status ?? null,
      })),
    [performance.data],
  );

  return { kpi, capture, performance, captureRows, performanceRows };
}
