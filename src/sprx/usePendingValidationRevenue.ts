import { useMemo } from "react";
import { useOsdkFunction } from "@osdk/react";
import {
  SprxCounselingSession,
  SprxFinancialTransaction,
  SprxOpportunity,
  SprxWorkItem,
  validationCenterKpis,
} from "@ac-healthcare-login-page/sdk";
import { parsePendingRevenue } from "./validationPendingRevenue";

export function validationTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
/** Scoped to this one card; does not replace Open/Today/Executive-YTD sources. */
export function usePendingValidationRevenue() {
  const timezone = validationTimezone();
  const query = useOsdkFunction(validationCenterKpis, {
    params: { timezone },
    dependsOn: [SprxWorkItem, SprxOpportunity, SprxCounselingSession, SprxFinancialTransaction],
    dedupeIntervalMs: 30_000,
  });
  const parsed = useMemo(() => {
    if (query.data === undefined) {
      return { data: undefined, error: undefined };
    }
    try {
      return { data: parsePendingRevenue(query.data), error: undefined };
    } catch {
      return { data: undefined, error: new Error("Pending revenue could not be verified.") };
    }
  }, [query.data]);
  return {
    data: parsed.data,
    isLoading: query.isLoading,
    error: query.error ?? parsed.error,
    refetch: query.refetch,
  };
}
