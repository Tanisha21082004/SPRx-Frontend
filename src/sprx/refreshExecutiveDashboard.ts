/** Manual Refresh data must calculate first, then reload; never label an old snapshot refreshed. */
export async function refreshExecutiveDashboard(
  recalculate: () => Promise<{ ok: boolean }>,
  reload: () => Promise<unknown>,
): Promise<boolean> {
  try {
    const result = await recalculate();
    if (!result.ok) {
      return false;
    }
    await reload();
    return true;
  } catch {
    return false;
  }
}
