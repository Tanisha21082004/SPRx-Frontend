import type { Client } from "@osdk/client";
import { useOsdkClient } from "@osdk/react";
import { SprxAuditLog } from "@ac-healthcare-login-page/sdk";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";

export interface SprxAuditEntry {
  logId: string;
  auditAction: string | null;
  eventTimestamp: string | null;
  actorName: string | null;
  actorType: string | null;
  opportunityId: string | null;
  priorStatus: string | null;
  newStatus: string | null;
  actorUserId?: string | null;
  workItemId?: string | null;
}

export const VALIDATION_AUDIT_ACTIONS = [
  "CONVERSION_VALIDATED",
  "LOST_TO_EXTERNAL",
  "VALIDATION_COMPLETED",
];

/** Bounded, read-only query. OSDK enforces the signed-in user's existing object permissions. */
export async function fetchSprxAuditPage(
  client: Client,
  nextPageToken?: string,
  validationOnly = false,
) {
  const base = client(SprxAuditLog);
  const scoped = validationOnly
    ? base.where({ auditAction: { $in: VALIDATION_AUDIT_ACTIONS } })
    : base;
  const page = await scoped.fetchPage({
    $select: [
      "logId",
      "auditAction",
      "eventTimestamp",
      "actorName",
      "actorType",
      "opportunityId",
      "priorStatus",
      "newStatus",
      ...(validationOnly ? ["actorUserId" as const, "workItemId" as const] : []),
    ],
    $orderBy: { eventTimestamp: "desc", logId: "desc" },
    $pageSize: 50,
    ...(nextPageToken ? { $nextPageToken: nextPageToken } : {}),
  });
  const entries: SprxAuditEntry[] = page.data.map((entry) => ({
    logId: entry.logId ?? entry.$primaryKey,
    auditAction: entry.auditAction ?? null,
    eventTimestamp: entry.eventTimestamp ?? null,
    actorName: entry.actorName ?? null,
    actorType: entry.actorType ?? null,
    opportunityId: entry.opportunityId ?? null,
    priorStatus: entry.priorStatus ?? null,
    newStatus: entry.newStatus ?? null,
    ...(validationOnly
      ? { actorUserId: entry.actorUserId ?? null, workItemId: entry.workItemId ?? null }
      : {}),
  }));
  return { entries, nextPageToken: page.nextPageToken ?? undefined };
}

/** Mounted only while the drawer is open. No background polling or persistent audit cache. */
export function useSprxAuditTrail(validationOnly = false) {
  const client = useOsdkClient();
  const { foundryUser } = useAuth();
  return useInfiniteQuery({
    queryKey: [
      "sprx",
      "audit-trail",
      foundryUser?.id ?? "unknown",
      ...(validationOnly ? ["validation"] : []),
    ],
    queryFn: ({ pageParam }) => fetchSprxAuditPage(client, pageParam, validationOnly),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextPageToken,
    enabled: foundryUser != null,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function auditLabel(value: string | null): string {
  if (!value?.trim()) {
    return "Not recorded";
  }
  return value
    .trim()
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function auditDate(value: string | null): string {
  if (!value || !Number.isFinite(new Date(value).getTime())) {
    return "Timestamp unavailable";
  }
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Pagination can overlap while new records arrive; display each immutable log ID only once. */
export function uniqueAuditEntries(pages: readonly { entries: readonly SprxAuditEntry[] }[]) {
  return Array.from(
    new Map(pages.flatMap((page) => page.entries.map((entry) => [entry.logId, entry]))).values(),
  );
}
