import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "./AuthContext";
import FoundryUserProvider from "./FoundryUserProvider";

const mocks = vi.hoisted(() => ({ signIn: vi.fn(), useQuery: vi.fn() }));
vi.mock("@/client", () => ({
  auth: { signIn: mocks.signIn },
  foundryUrl: "https://foundry.example.com",
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: mocks.useQuery }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.useQuery.mockReturnValue({
    data: undefined,
    isPending: true,
    error: null,
    refetch: vi.fn(),
  });
});
afterEach(() => vi.unstubAllGlobals());

function queryFn(): () => Promise<unknown> {
  renderToStaticMarkup(
    <FoundryUserProvider>
      <p>content</p>
    </FoundryUserProvider>,
  );
  return mocks.useQuery.mock.calls[0][0].queryFn;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("identity confirmation remains independent of background images", () => {
  it("still waits for the existing one sign-in before requesting identity", async () => {
    const token = deferred<{ access_token: string }>();
    const response = deferred<unknown>();
    const fetchMock = vi.fn().mockReturnValue(response.promise);
    vi.stubGlobal("fetch", fetchMock);
    mocks.signIn.mockReturnValue(token.promise);
    const pending = queryFn()();
    expect(fetchMock).not.toHaveBeenCalled();
    token.resolve({ access_token: "synthetic-token" });
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    response.resolve({
      ok: true,
      json: async () => ({ id: "u1", email: "synthetic@example.com", username: "synthetic" }),
    });
    await pending;
    expect(mocks.signIn).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://foundry.example.com/multipass/api/me");
    expect(mocks.useQuery.mock.calls[0][0]).toMatchObject({
      retry: false,
      refetchOnWindowFocus: false,
    });
  });
  it("preserves identity errors without additional media or sign-in requests", async () => {
    mocks.signIn.mockResolvedValue({ access_token: "synthetic-token" });
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    vi.stubGlobal("fetch", fetchMock);
    await expect(queryFn()()).rejects.toThrow("identity request failed (401)");
    expect(mocks.signIn).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("does not fetch identity when sign-in fails", async () => {
    mocks.signIn.mockRejectedValue(new Error("Denied"));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(queryFn()()).rejects.toThrow("Denied");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not grant a role or complete identity loading just to show a background", () => {
    function Consumer() {
      const value = useAuth();
      return (
        <span>
          {String(value.isLoading)}|{String(value.appUser === null)}
        </span>
      );
    }
    const html = renderToStaticMarkup(
      <FoundryUserProvider>
        <Consumer />
      </FoundryUserProvider>,
    );
    expect(html).toContain("true|true");
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
});
