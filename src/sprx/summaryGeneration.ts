export interface SummaryGenerationResult {
  opportunityId: string;
  summary: string | null;
  refreshed: boolean;
}

/** Apply once, then read only that opportunity. A read failure must never retry the AI action. */
export async function generateAndReadSummary(
  opportunityId: string,
  previousSummary: string | null,
  apply: (id: string) => Promise<unknown>,
  read: (id: string) => Promise<string | null>,
  wait: () => Promise<void>,
): Promise<SummaryGenerationResult> {
  if (!opportunityId.trim()) {
    throw new Error("Select a patient opportunity first.");
  }
  await apply(opportunityId);

  let latest: string | null = null;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    if (attempt > 0) {
      await wait();
    }
    try {
      latest = await read(opportunityId);
      if (latest?.trim() && latest !== previousSummary) {
        return { opportunityId, summary: latest, refreshed: true };
      }
    } catch {
      // The action succeeded. Retry the read, never the write.
    }
  }
  // A regeneration can legitimately produce identical text.
  return { opportunityId, summary: latest, refreshed: Boolean(latest?.trim()) };
}
