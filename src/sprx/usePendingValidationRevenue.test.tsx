import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePendingValidationRevenue } from "./usePendingValidationRevenue";

const state = vi.hoisted(() => ({
  data: undefined as string | undefined,
  error: undefined as Error | undefined,
  calls: [] as {
    apiName: string;
    options: { params: { timezone: string }; dependsOn: { apiName: string }[] };
  }[],
}));
vi.mock("@osdk/react", () => ({
  useOsdkFunction: (
    definition: { apiName: string },
    options: { params: { timezone: string }; dependsOn: { apiName: string }[] },
  ) => {
    state.calls.push({ apiName: definition.apiName, options });
    return {
      data: state.data,
      error: state.error,
      isLoading: false,
      refetch: vi.fn().mockResolvedValue(undefined),
    };
  },
}));
function run() {
  let value: ReturnType<typeof usePendingValidationRevenue> | undefined;
  function Probe() {
    value = usePendingValidationRevenue();
    return null;
  }
  renderToStaticMarkup(<Probe />);
  if (!value) {
    throw new Error("Hook not rendered");
  }
  return value;
}
beforeEach(() => {
  state.data = undefined;
  state.error = undefined;
  state.calls.length = 0;
});
describe("Revenue awaiting validation card-only hook", () => {
  it("calls the imported read-only function with an explicit timezone and relevant dependencies", () => {
    run();
    expect(state.calls[0].apiName).toBe("validationCenterKpis");
    expect(state.calls[0].options.params.timezone).toEqual(expect.any(String));
    expect(state.calls[0].options.dependsOn.map((type) => type.apiName)).toEqual([
      "SprxWorkItem",
      "SprxOpportunity",
      "SprxCounselingSession",
      "SprxFinancialTransaction",
    ]);
  });
  it("fails closed on malformed reports and retains request failures instead of defaulting to zero", () => {
    state.data = "{}";
    expect(run().data).toBeUndefined();
    expect(run().error).toBeDefined();
    const error = new Error("Access denied");
    state.error = error;
    state.data = undefined;
    expect(run().error).toBe(error);
  });
});
