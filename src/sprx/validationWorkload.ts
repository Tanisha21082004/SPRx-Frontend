import { validationStatus } from "./validationWorkQueue";

export interface WorkloadGroup {
  $group: { department?: string | null; status?: string | null };
  $count?: number;
}
export interface WorkloadDepartment {
  department: string;
  label: string;
  open: number;
  inProgress: number;
}
export interface ValidationWorkload {
  departments: WorkloadDepartment[];
  filterDepartments: string[];
  departmentCounts: Map<string, number>;
  openCount: number;
  inProgressCount: number;
  totalCount: number;
}
/** Active statuses only. Closed/unknown buckets are excluded defensively, even in malformed responses. */
export function summarizeValidationWorkload(
  groups: readonly WorkloadGroup[],
  catalogue: readonly string[] = [],
): ValidationWorkload {
  const byDepartment = new Map<string, WorkloadDepartment>();
  let openCount = 0;
  let inProgressCount = 0;
  for (const group of groups) {
    const status = validationStatus(group.$group.status ?? undefined);
    if (!status) {
      continue;
    }
    const count = group.$count;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error("Invalid aggregate count");
    }
    const raw = group.$group.department;
    const department = typeof raw === "string" && raw.trim() ? raw : "";
    const row = byDepartment.get(department) ?? {
      department,
      label: department.trim() || "Unassigned",
      open: 0,
      inProgress: 0,
    };
    if (status === "Open") {
      row.open += count;
      openCount += count;
    } else {
      row.inProgress += count;
      inProgressCount += count;
    }
    byDepartment.set(department, row);
  }
  for (const department of catalogue) {
    if (department.trim() && !byDepartment.has(department)) {
      byDepartment.set(department, {
        department,
        label: department.trim(),
        open: 0,
        inProgress: 0,
      });
    }
  }
  const departments = [...byDepartment.values()].sort((a, b) => a.label.localeCompare(b.label));
  return {
    departments,
    filterDepartments: departments.filter((row) => row.department).map((row) => row.department),
    departmentCounts: new Map(
      departments.map((row) => [row.department, row.open + row.inProgress]),
    ),
    openCount,
    inProgressCount,
    totalCount: openCount + inProgressCount,
  };
}

/** Day boundaries match the user's displayed local dashboard date and correctly cross DST changes. */
export function validationDayBounds(now: Date): { start: string; end: string } {
  return {
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
    end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(),
  };
}
