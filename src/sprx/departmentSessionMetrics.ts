import { parseOpportunityValue30Day } from "./clinicianModel";
import type { PerformanceDepartment } from "./executiveModel";

export interface SessionOutcomeGroup {
  readonly $group: { readonly department?: string | null; readonly outcome?: string | null };
  readonly $count: number;
}
export interface OpenDepartmentOpportunity {
  readonly opportunityId: string;
  readonly department?: string | null;
  readonly conversionStatus?: string | null;
  readonly prescriptionJson?: string | null;
}
const normal = (value: string | null | undefined) => value?.trim().toUpperCase() ?? "";
const department = (value: string | null | undefined) => value?.trim() || "Unknown";

/** Session outcomes alone determine converted, declined and all-session conversion rate. */
export function departmentSessionMetrics(
  groups: readonly SessionOutcomeGroup[],
  expectedCount: number,
  opportunities: readonly OpenDepartmentOpportunity[] | undefined,
): PerformanceDepartment[] {
  if (groups.reduce((n, group) => n + group.$count, 0) !== expectedCount) {
    throw new Error("Department counseling aggregation is incomplete.");
  }
  const rows = new Map<string, PerformanceDepartment>();
  const values = new Map<string, number[]>();
  const get = (name: string) => {
    let row = rows.get(name);
    if (!row) {
      row = {
        department: name,
        converted: 0,
        declined: 0,
        total: 0,
        notConverted: 0,
        conversionRate: null,
        open: opportunities ? 0 : null,
        potentialRevenue: opportunities ? 0 : null,
        convertedRevenue: null,
        grossMargin: null,
        status: null,
        metricSource: "Opportunity (open, potential revenue) + Counseling Session (outcomes)",
        convertedLabel: "0/0",
      };
      rows.set(name, row);
    }
    return row;
  };
  for (const group of groups) {
    const row = get(department(group.$group.department));
    // Every YTD session contributes to the denominator, including provisional and blank outcomes.
    row.total = (row.total ?? 0) + group.$count;
    const outcome = normal(group.$group.outcome);
    if (outcome === "CONVERTED") {
      row.converted = (row.converted ?? 0) + group.$count;
    }
    if (outcome === "DECLINED") {
      row.declined = (row.declined ?? 0) + group.$count;
    }
  }
  const seen = new Set<string>();
  for (const opportunity of opportunities ?? []) {
    if (seen.has(opportunity.opportunityId) || normal(opportunity.conversionStatus) !== "OPEN") {
      continue;
    }
    seen.add(opportunity.opportunityId);
    const row = get(department(opportunity.department));
    row.open = (row.open ?? 0) + 1;
    const parsed = parseOpportunityValue30Day(opportunity.prescriptionJson);
    if (parsed !== null && Number.isFinite(parsed)) {
      values.set(row.department, [...(values.get(row.department) ?? []), parsed]);
    }
  }
  for (const row of rows.values()) {
    row.notConverted = (row.total ?? 0) - (row.converted ?? 0);
    row.conversionRate = row.total ? (row.converted ?? 0) / row.total : null;
    row.convertedLabel = `${row.converted}/${row.total}`;
    row.potentialRevenue =
      opportunities === undefined
        ? null
        : row.open === 0
          ? 0
          : values.has(row.department)
            ? values.get(row.department)!.reduce((sum, value) => sum + value, 0)
            : null;
  }
  return [...rows.values()].sort((a, b) => a.department.localeCompare(b.department));
}
