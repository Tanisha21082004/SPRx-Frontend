import type { Client } from "@osdk/client";
import {
  SprxAppointment,
  SprxCounselingSession,
  SprxOpportunity,
  sprxRefreshExecutiveKpis,
} from "@ac-healthcare-login-page/sdk";
import { fetchExecutiveKpi } from "./useExecutiveData";

export interface SavedDecision {
  opportunityId: string;
  counselingId: string;
  status: string;
}

export const KPI_SYNC_MESSAGE =
  "The latest KPI update could not be confirmed. Previously calculated figures may still be shown. Use Refresh data to retry; do not repeat the patient conversion.";

const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, 1500));

/** Bounded read retries only. Neither a conversion nor the refresh action is replayed. */
export async function waitForIndexedValue(
  check: () => Promise<boolean>,
  wait: () => Promise<void> = sleep,
  attempts = 12,
): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      await wait();
    }
    if (await check()) {
      return;
    }
  }
  throw new Error(KPI_SYNC_MESSAGE);
}

/** Only the clinician path reads these selected records; executives read aggregate KPIs only. */
export async function waitForSavedDecision(
  client: Client,
  decision: SavedDecision,
  wait: () => Promise<void> = sleep,
): Promise<void> {
  await waitForIndexedValue(async () => {
    const [opportunity, session] = await Promise.all([
      client(SprxOpportunity).fetchOne(decision.opportunityId, {
        $select: ["conversionStatus", "appointmentId"],
      }),
      client(SprxCounselingSession).fetchOne(decision.counselingId, { $select: ["outcome"] }),
    ]);
    if (opportunity.conversionStatus !== decision.status || session.outcome !== decision.status) {
      return false;
    }
    // Provisional Opt-in leaves the Appointment untouched; only wait for the two edited records.
    // This changes refresh coordination, not any KPI calculation or conversion-counting rule.
    if (decision.status === "LIKELY CONVERTED") {
      return true;
    }
    if (opportunity.appointmentId) {
      const page = await client(SprxAppointment)
        .where({ appointmentId: { $eq: opportunity.appointmentId } })
        .fetchPage({ $select: ["conversionStatus"], $pageSize: 1 });
      // The decision action updates the matching appointment when one exists.
      return page.data.length === 0 || page.data[0].conversionStatus === decision.status;
    }
    return true;
  }, wait);
}

/** Calculate once, then wait until the new snapshot is readable before updating the UI. */
export async function recalculateExecutiveKpis(
  client: Client,
  wait: () => Promise<void> = sleep,
) {
  const before = await fetchExecutiveKpi(client);
  await client(sprxRefreshExecutiveKpis).applyAction({});
  let latest = before;
  await waitForIndexedValue(async () => {
    latest = await fetchExecutiveKpi(client);
    return latest != null && latest.refreshStatus === "SUCCESS" && (
      (latest.calculationVersion ?? 0) > (before?.calculationVersion ?? 0) ||
      (latest.calculatedAt != null && latest.calculatedAt !== before?.calculatedAt)
    );
  }, wait);
  return latest;
}
