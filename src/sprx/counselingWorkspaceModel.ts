export const RESPONSE_DRAFT_LIMIT = 4000;

export interface ResponseDraftState {
  response: string;
  confirmClose: boolean;
}

export type ResponseDraftAction =
  | { type: "edit"; value: string }
  | { type: "clear" }
  | { type: "confirm-close" }
  | { type: "keep-editing" };

/** Component-memory only. No storage, API calls, or saved-session edits. */
export const EMPTY_RESPONSE_DRAFT: ResponseDraftState = { response: "", confirmClose: false };

export function hasResponseDraft(response: string): boolean {
  return response.trim().length > 0;
}

export function responseDraftReducer(
  state: ResponseDraftState,
  action: ResponseDraftAction,
): ResponseDraftState {
  switch (action.type) {
    case "edit":
      return { response: action.value.slice(0, RESPONSE_DRAFT_LIMIT), confirmClose: false };
    case "clear":
      return { response: "", confirmClose: false };
    case "confirm-close":
      return { ...state, confirmClose: hasResponseDraft(state.response) };
    case "keep-editing":
      return { ...state, confirmClose: false };
  }
}
