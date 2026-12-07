import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import { getAuthorizedUser } from "@/auth/roleMapping";
import { type AuditEvent, auditActorFor, useAuditLog } from "./auditLog";

const mocks = vi.hoisted(() => ({ applyAction: vi.fn() }));
vi.mock("@osdk/react", () => ({ useOsdkAction: () => ({ applyAction: mocks.applyAction }) }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.applyAction.mockResolvedValue(undefined);
});

function recorderFor(email: string | null): (event: AuditEvent) => void {
  let record: ((event: AuditEvent) => void) | undefined;
  function Probe() {
    record = useAuditLog();
    return null;
  }
  const value: AuthContextValue = {
    foundryUser: email ? { id: "u", username: email, email } : null,
    appUser: email ? getAuthorizedUser(email) : null,
    isLoading: false,
    error: null,
    retry: () => undefined,
  };
  renderToStaticMarkup(
    email === null ? (
      <Probe />
    ) : (
      <AuthContext.Provider value={value}>
        <Probe />
      </AuthContext.Provider>
    ),
  );
  if (!record) {
    throw new Error("recorder not rendered");
  }
  return record;
}

describe("audit actor", () => {
  it("records Dhruv's clinician account as CLINICIAN / James Wright", () => {
    expect(auditActorFor(getAuthorizedUser("dcpatel3007@outlook.com"))).toEqual({
      actorType: "CLINICIAN",
      actorName: "James Wright",
    });
  });
  it("records other users as ADMIN with their display name", () => {
    expect(auditActorFor(getAuthorizedUser("tanisha.prajapati21@outlook.com"))).toEqual({
      actorType: "ADMIN",
      actorName: "Command Center Owner",
    });
  });
  it("records nothing without a signed-in user", () => {
    expect(auditActorFor(null)).toBeNull();
  });
});

describe("audit recorder", () => {
  it("sends the selected opportunity, action, actor and status change", () => {
    recorderFor("dcpatel3007@outlook.com")({
      opportunityId: "opp-0058",
      auditAction: "OPTED_IN",
      priorStatus: "OPEN",
      newStatus: "CONVERTED",
    });
    expect(mocks.applyAction).toHaveBeenCalledWith({
      opportunityId: "opp-0058",
      auditAction: "OPTED_IN",
      actorType: "CLINICIAN",
      actorName: "James Wright",
      priorStatus: "OPEN",
      newStatus: "CONVERTED",
    });
  });
  it("sends null status when the action does not change status", () => {
    recorderFor("tanisha.prajapati21@outlook.com")({
      opportunityId: "opp-0058",
      auditAction: "PROFILE_SUMMARY_GENERATED",
    });
    expect(mocks.applyAction).toHaveBeenCalledWith(
      expect.objectContaining({ actorType: "ADMIN", priorStatus: null, newStatus: null }),
    );
  });
  it("never throws when logging fails", async () => {
    mocks.applyAction.mockRejectedValue(new Error("denied"));
    const record = recorderFor("dcpatel3007@outlook.com");
    expect(() =>
      record({ opportunityId: "opp-1", auditAction: "COUNSELING_STARTED" }),
    ).not.toThrow();
    await Promise.resolve();
  });
  it("skips logging without a signed-in user or opportunity", () => {
    recorderFor(null)({ opportunityId: "opp-1", auditAction: "COUNSELING_STARTED" });
    recorderFor("dcpatel3007@outlook.com")({
      opportunityId: "",
      auditAction: "COUNSELING_STARTED",
    });
    expect(mocks.applyAction).not.toHaveBeenCalled();
  });
});
