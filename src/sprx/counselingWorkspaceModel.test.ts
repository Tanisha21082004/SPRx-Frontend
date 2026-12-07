import { describe, expect, it } from "vitest";
import {
  EMPTY_RESPONSE_DRAFT,
  RESPONSE_DRAFT_LIMIT,
  hasResponseDraft,
  responseDraftReducer,
} from "./counselingWorkspaceModel";

describe("UI-only counseling response draft", () => {
  it("starts empty without mutating the shared initial state", () => {
    const edited = responseDraftReducer(EMPTY_RESPONSE_DRAFT, {
      type: "edit",
      value: "A test response",
    });
    expect(edited).toEqual({ response: "A test response", confirmClose: false });
    expect(EMPTY_RESPONSE_DRAFT).toEqual({ response: "", confirmClose: false });
  });
  it("limits draft length to the textarea limit", () => {
    const edited = responseDraftReducer(EMPTY_RESPONSE_DRAFT, {
      type: "edit",
      value: "a".repeat(RESPONSE_DRAFT_LIMIT + 1),
    });
    expect(edited.response).toHaveLength(RESPONSE_DRAFT_LIMIT);
  });
  it("asks before closing a nonempty draft and preserves the text", () => {
    expect(
      responseDraftReducer(
        { response: "Unsaved words", confirmClose: false },
        { type: "confirm-close" },
      ),
    ).toEqual({ response: "Unsaved words", confirmClose: true });
  });
  it("does not ask to discard empty or whitespace-only drafts", () => {
    for (const response of ["", " ", "\n\t"]) {
      expect(hasResponseDraft(response)).toBe(false);
      expect(
        responseDraftReducer({ response, confirmClose: false }, { type: "confirm-close" })
          .confirmClose,
      ).toBe(false);
    }
  });
  it("keeps the response when returning to editing", () => {
    expect(
      responseDraftReducer({ response: "Keep this", confirmClose: true }, { type: "keep-editing" }),
    ).toEqual({ response: "Keep this", confirmClose: false });
  });
  it("clears only the local draft", () => {
    expect(
      responseDraftReducer({ response: "Draft", confirmClose: true }, { type: "clear" }),
    ).toEqual(EMPTY_RESPONSE_DRAFT);
  });
  it("isolates one patient's draft from the next component instance", () => {
    const first = responseDraftReducer(EMPTY_RESPONSE_DRAFT, {
      type: "edit",
      value: "First patient's draft",
    });
    const second = responseDraftReducer(EMPTY_RESPONSE_DRAFT, {
      type: "edit",
      value: "Second patient's draft",
    });
    expect(first.response).toBe("First patient's draft");
    expect(second.response).toBe("Second patient's draft");
    expect(EMPTY_RESPONSE_DRAFT.response).toBe("");
  });
});
