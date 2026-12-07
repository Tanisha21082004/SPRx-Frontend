import type { Client } from "@osdk/client";
import {
  SprxCounselingSession,
  SprxOpportunity,
  SprxWorkItem,
} from "@ac-healthcare-login-page/sdk";
import { recalculateExecutiveKpis, waitForIndexedValue } from "./executiveKpiRefresh";
import type { ApprovalKind } from "./validationAgentModel";

/** Read-after-write coordination only. An approved conversion is NEVER resubmitted here. */
export async function refreshAfterValidation(
  client: Client,
  ids: readonly string[],
  kind: ApprovalKind,
  wait?: () => Promise<void>,
) {
  if (!ids.length || ids.length > 100 || new Set(ids).size !== ids.length) {
    throw new Error("Select 1–100 distinct saved Work Items to confirm.");
  }
  await waitForIndexedValue(async () => {
    const work = await client(SprxWorkItem)
      .where({ uniqueId: { $in: [...ids] } })
      .fetchPage({
        $pageSize: 100,
        $select: ["uniqueId", "status", "opportunityId", "counselingId"],
      });
    if (
      work.nextPageToken ||
      work.data.length !== ids.length ||
      new Set(work.data.map((item) => item.uniqueId)).size !== ids.length ||
      work.data.some(
        (item) => !ids.includes(item.uniqueId) || item.status !== "CLOSED" || !item.opportunityId,
      )
    ) {
      return false;
    }
    const opportunityIds = [...new Set(work.data.map((item) => item.opportunityId!))];
    const opportunities = await client(SprxOpportunity)
      .where({ opportunityId: { $in: opportunityIds } })
      .fetchPage({
        $pageSize: 100,
        $select: ["opportunityId", "conversionStatus"],
      });
    const target = kind === "convert" ? "CONVERTED" : "LOST_TO_EXTERNAL";
    if (
      opportunities.nextPageToken ||
      opportunities.data.length !== opportunityIds.length ||
      opportunities.data.some(
        (item) => !opportunityIds.includes(item.opportunityId) || item.conversionStatus !== target,
      )
    ) {
      return false;
    }
    if (kind !== "convert") {
      return true;
    }
    if (work.data.some((item) => !item.counselingId)) {
      return false;
    }
    const sessionIds = [...new Set(work.data.map((item) => item.counselingId!))];
    const sessions = await client(SprxCounselingSession)
      .where({ counselingId: { $in: sessionIds } })
      .fetchPage({
        $pageSize: 100,
        $select: ["counselingId", "outcome", "opportunityId"],
      });
    if (sessions.nextPageToken || sessions.data.length !== sessionIds.length) {
      return false;
    }
    const byId = new Map(sessions.data.map((session) => [session.counselingId, session]));
    return work.data.every((item) => {
      const session = byId.get(item.counselingId!);
      return session?.outcome === "CONVERTED" && session.opportunityId === item.opportunityId;
    });
  }, wait);
  return recalculateExecutiveKpis(client, wait);
}
