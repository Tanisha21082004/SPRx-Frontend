import { describe, expect, it } from "vitest";
import { extractSessionIdFromEdits, pickLatestSession } from "./sessionEdits";

describe("extractSessionIdFromEdits", () => {
  it("reads the id of an added counseling session", () => {
    expect(
      extractSessionIdFromEdits({
        type: "edits",
        edits: [{ type: "addObject", objectType: "SprxCounselingSession", primaryKey: "abc-1" }],
      }),
    ).toBe("abc-1");
  });

  it("also accepts a modify edit, since create-or-modify may report either", () => {
    expect(
      extractSessionIdFromEdits({
        edits: [{ type: "modifyObject", objectType: "SprxCounselingSession", primaryKey: 42 }],
      }),
    ).toBe("42");
  });

  it("ignores edits to other object types and malformed responses", () => {
    expect(
      extractSessionIdFromEdits({
        edits: [{ type: "addObject", objectType: "SprxOpportunity", primaryKey: "x" }],
      }),
    ).toBeNull();
    expect(extractSessionIdFromEdits(undefined)).toBeNull();
    expect(extractSessionIdFromEdits({ edits: "nope" })).toBeNull();
  });
});

describe("pickLatestSession", () => {
  it("picks the newest session and handles an empty list", () => {
    const latest = pickLatestSession([
      { counselingId: "old", sessionStartTimestamp: "2026-10-27T10:00:00Z" },
      { counselingId: "new", sessionStartTimestamp: "2026-10-28T10:00:00Z" },
    ]);
    expect(latest?.counselingId).toBe("new");
    expect(pickLatestSession([])).toBeNull();
  });
});
