import { useState } from "react";
import { useOsdkClient } from "@osdk/react";
import { useQuery } from "@tanstack/react-query";
import { WORK_ITEMS_KEY } from "./useClinicianData";
import { useValidationStatusSummary } from "./useValidationMetrics";
import { VALIDATION_PAGE_SIZE, loadValidationWorkPage } from "./validationWorkQueue";

export function useValidationWorkQueue() {
  const client = useOsdkClient();
  const [selection, setSelection] = useState({
    department: "",
    tokens: [undefined] as (string | undefined)[],
  });
  const [version, setVersion] = useState(0);
  const currentToken = selection.tokens[selection.tokens.length - 1];
  const page = useQuery({
    queryKey: [...WORK_ITEMS_KEY, "validation", selection.department, currentToken, version],
    queryFn: () => loadValidationWorkPage(client, selection.department, currentToken),
    staleTime: 15_000,
  });
  const counts = useValidationStatusSummary();
  const totalCount = counts.summary
    ? selection.department
      ? (counts.summary.departmentCounts.get(selection.department) ?? 0)
      : counts.summary.totalCount
    : undefined;
  return {
    rows: page.data?.rows ?? [],
    department: selection.department,
    departments: counts.summary?.filterDepartments ?? [],
    departmentsError: Boolean(counts.error || counts.departmentsError),
    catalogueLoading: counts.departmentsLoading,
    catalogueError: counts.departmentsError,
    workload: counts.summary,
    summaryLoading: counts.isLoading,
    summaryError: counts.error,
    totalPages:
      totalCount === undefined || counts.error
        ? null
        : Math.ceil(totalCount / VALIDATION_PAGE_SIZE),
    isLoading: page.isPending,
    isFetching: page.isFetching,
    isError: page.isError,
    pageNumber: selection.tokens.length,
    hasPrevious: selection.tokens.length > 1,
    hasNext: Boolean(page.data?.nextPageToken),
    setDepartment: (department: string) => setSelection({ department, tokens: [undefined] }),
    previous: () =>
      setSelection((current) => ({
        ...current,
        tokens: current.tokens.length > 1 ? current.tokens.slice(0, -1) : current.tokens,
      })),
    next: () => {
      const token = page.data?.nextPageToken;
      if (token && !page.isFetching) {
        setSelection((current) =>
          current.tokens[current.tokens.length - 1] === token
            ? current
            : { ...current, tokens: [...current.tokens, token] },
        );
      }
    },
    refresh: () => {
      setSelection((current) => ({ ...current, tokens: [undefined] }));
      setVersion((current) => current + 1);
      void counts.refetch();
    },
  };
}
export type ValidationQueue = ReturnType<typeof useValidationWorkQueue>;
