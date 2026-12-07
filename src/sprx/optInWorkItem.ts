import type { Client } from "@osdk/client";
import { SprxWorkItem } from "@ac-healthcare-login-page/sdk";
import type { DecisionRequest } from "./counselingDecision";

/** Resolve the saved primary key; never present the UUID request token as the Work Item ID. */
export async function loadOptInWorkItemId(
  client: Client,
  request: Pick<DecisionRequest, "counselingId" | "opportunityId" | "workItemId">,
  wait: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 1500)),
): Promise<string> {
  if (!request.workItemId) {
    throw new Error("Missing Work Item request id.");
  }
  for (let attempt = 0; attempt < 9; attempt += 1) {
    if (attempt > 0) {
      await wait();
    }
    let page;
    try {
      page = await client(SprxWorkItem)
        .where({
          $or: [
            { opportunityId: request.opportunityId, counselingId: request.counselingId },
            { uniqueId: request.workItemId },
          ],
        })
        .fetchPage({ $pageSize: 2, $select: ["uniqueId", "opportunityId", "counselingId"] });
    } catch {
      continue;
    }
    if (page.nextPageToken || page.data.length > 1) {
      throw new Error("Multiple Work Items match this decision. Contact support before retrying.");
    }
    const item = page.data[0];
    if (!item) {
      continue;
    }
    const legacyRequest = item.uniqueId === request.workItemId;
    if (
      item.opportunityId !== request.opportunityId ||
      (item.counselingId !== request.counselingId && !(legacyRequest && !item.counselingId))
    ) {
      throw new Error(
        "The saved Work Item does not match this counseling session and opportunity.",
      );
    }
    return item.uniqueId;
  }
  throw new Error(
    "Opt-in was saved, but its Work Item is not readable yet. Use Retry to load it without applying Opt-in again.",
  );
}
