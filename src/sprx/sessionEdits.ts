/** Pure helpers for locating a counseling session after (or before) the create action runs. */

interface SessionLike {
  counselingId: string;
  sessionStartTimestamp?: string | null;
}

/**
 * Finds the counseling session created or modified by an apply-action response. The edit may be reported
 * as an add or a modify depending on how the action rule resolved, so both are accepted, and the object
 * type is matched loosely (API name or id).
 */
export function extractSessionIdFromEdits(edits: unknown): string | null {
  if (typeof edits !== "object" || edits == null) {
    return null;
  }
  const list = (edits as { edits?: unknown }).edits;
  if (!Array.isArray(list)) {
    return null;
  }
  for (const edit of list) {
    if (typeof edit !== "object" || edit == null) {
      continue;
    }
    const { type, objectType, primaryKey } = edit as {
      type?: unknown;
      objectType?: unknown;
      primaryKey?: unknown;
    };
    if (
      (type === "addObject" || type === "modifyObject") &&
      primaryKey != null &&
      /counseling.?session/i.test(String(objectType ?? ""))
    ) {
      return String(primaryKey);
    }
  }
  return null;
}

/** The most recently started session, so an in-progress counseling session can be resumed. */
export function pickLatestSession<T extends SessionLike>(sessions: readonly T[]): T | null {
  if (sessions.length === 0) {
    return null;
  }
  return [...sessions].sort((a, b) =>
    (b.sessionStartTimestamp ?? "").localeCompare(a.sessionStartTimestamp ?? ""),
  )[0];
}
