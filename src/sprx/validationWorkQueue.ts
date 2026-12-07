import type { Client } from "@osdk/client";
import { SprxWorkItem } from "@ac-healthcare-login-page/sdk";

export const VALIDATION_PAGE_SIZE = 20;
// Canonical stored statuses plus common legacy capitalization/separator variants.
export const VALIDATION_ACTIVE_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "IN PROGRESS",
  "Open",
  "In Progress",
  "open",
  "in_progress",
  "in progress",
];
export interface ValidationWorkItem {
  uniqueId: string;
  mrn?: number;
  department?: string;
  status?: string;
  createdAt?: string;
  dateCreated?: string;
}
export function validationStatus(status?: string): "Open" | "In Progress" | null {
  const normalized = status?.trim().replace(/_/g, " ").toUpperCase();
  return normalized === "OPEN" ? "Open" : normalized === "IN PROGRESS" ? "In Progress" : null;
}
export function validationCreatedLabel(
  item: Pick<ValidationWorkItem, "createdAt" | "dateCreated">,
): string {
  for (const value of [item.createdAt, item.dateCreated]) {
    if (!value) {
      continue;
    }
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    }
  }
  return "—";
}
export async function loadValidationWorkPage(
  client: Client,
  department: string,
  pageToken?: string,
): Promise<{ rows: ValidationWorkItem[]; nextPageToken?: string }> {
  const set = client(SprxWorkItem).where({ status: { $in: VALIDATION_ACTIVE_STATUSES } });
  const filtered = department ? set.where({ department }) : set;
  const page = await filtered.fetchPage({
    $select: ["uniqueId", "mrn", "department", "status", "createdAt", "dateCreated"],
    $orderBy: { createdAt: "desc", uniqueId: "asc" },
    $pageSize: VALIDATION_PAGE_SIZE,
    ...(pageToken ? { $nextPageToken: pageToken } : {}),
  });
  // Defense in depth: never render a closed/unknown status even if a response is stale or malformed.
  return {
    rows: page.data.filter((item) => validationStatus(item.status) !== null),
    nextPageToken: page.nextPageToken,
  };
}
export async function loadValidationDepartments(client: Client): Promise<string[]> {
  const groups = await client(SprxWorkItem)
    .where({ status: { $in: VALIDATION_ACTIVE_STATUSES } })
    .aggregate({ $select: { $count: "unordered" }, $groupBy: { department: "exact" } });
  return [
    ...new Set(
      groups
        .map((group) => group.$group.department)
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0),
    ),
  ].sort((a, b) => a.localeCompare(b));
}
