import { useMemo } from "react";
import { useOsdkObjects } from "@osdk/react";
import { SprxWeeklyKpi } from "@ac-healthcare-login-page/sdk";
import {
  type CaptureDepartment,
  numeric,
  resolveCaptureRows,
  resolveTopKpis,
} from "./executiveModel";
import { useExecutiveKpi } from "./useExecutiveData";

/** Exact Executive Total Revenue resolver and sources; no separate financial calculation or write. */
export function useValidationRevenue() {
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
  const pipelineRows = useMemo<CaptureDepartment[]>(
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
  const snapshot = kpi.data ?? null;
  const top = resolveTopKpis(snapshot, pipelineRows);
  return {
    revenue: top.revenue,
    period: top.source === "kpi" ? (snapshot?.headlinePeriod ?? null) : null,
    source: top.source,
    departments: resolveCaptureRows(snapshot, pipelineRows).rows,
    isLoading: top.source === "none" && (kpi.isPending || capture.isLoading),
    error: kpi.error ?? capture.error,
    calculatedAt: snapshot?.calculatedAt ?? null,
    refetch: () => {
      void kpi.refetch();
      void capture.refetch();
    },
  };
}
