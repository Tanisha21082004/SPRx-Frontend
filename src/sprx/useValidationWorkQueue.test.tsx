import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useValidationWorkQueue } from "./useValidationWorkQueue";

const state = vi.hoisted(() => ({
  values: [] as unknown[],
  index: 0,
  fetching: false,
  calls: [] as { queryKey: readonly unknown[] }[],
  countsRefetch: vi.fn(),
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (initial: unknown) => {
    const index = state.index++;
    if (!(index in state.values)) {
      state.values[index] = initial;
    }
    return [
      state.values[index],
      (update: unknown) => {
        state.values[index] = typeof update === "function" ? update(state.values[index]) : update;
      },
    ];
  },
}));
vi.mock("@osdk/react", () => ({ useOsdkClient: () => ({}) }));
vi.mock("./useClinicianData", () => ({ WORK_ITEMS_KEY: ["sprx", "work-items"] }));
vi.mock("./useValidationMetrics", () => ({
  useValidationStatusSummary: () => ({
    summary: {
      filterDepartments: ["Oncology"],
      departmentCounts: new Map([["Oncology", 21]]),
      openCount: 31,
      inProgressCount: 10,
      totalCount: 41,
      departments: [],
    },
    isLoading: false,
    error: undefined,
    refetch: state.countsRefetch,
  }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: { queryKey: readonly unknown[] }) => {
    state.calls.push(options);
    return {
      data:
        options.queryKey[2] === "validation"
          ? { rows: [], nextPageToken: options.queryKey[4] ? undefined : "cursor-next" }
          : ["Oncology"],
      isPending: false,
      isFetching: state.fetching,
      isError: false,
    };
  },
}));
function controls() {
  state.index = 0;
  state.calls.length = 0;
  let value: ReturnType<typeof useValidationWorkQueue> | undefined;
  function Harness() {
    value = useValidationWorkQueue();
    return null;
  }
  renderToStaticMarkup(<Harness />);
  if (!value) {
    throw new Error("Hook not rendered");
  }
  return value;
}
beforeEach(() => {
  vi.clearAllMocks();
  state.values.length = 0;
  state.fetching = false;
});
describe("Validation queue navigation and refresh", () => {
  it("uses cursor pages, guards rapid duplicate Next, and resets the cursor when department changes", () => {
    let q = controls();
    expect(q.pageNumber).toBe(1);
    expect(q.hasNext).toBe(true);
    q.next();
    q.next();
    q = controls();
    expect(q.pageNumber).toBe(2);
    expect(q.hasPrevious).toBe(true);
    expect(q.hasNext).toBe(false);
    expect(state.calls[0].queryKey).toEqual([
      "sprx",
      "work-items",
      "validation",
      "",
      "cursor-next",
      0,
    ]);
    q.setDepartment("Oncology");
    q = controls();
    expect(q.pageNumber).toBe(1);
    expect(q.department).toBe("Oncology");
    expect(state.calls[0].queryKey).toEqual([
      "sprx",
      "work-items",
      "validation",
      "Oncology",
      undefined,
      0,
    ]);
  });
  it("refreshes both query keys from page one while retaining the selected department", () => {
    let q = controls();
    q.setDepartment("Oncology");
    q = controls();
    q.next();
    q = controls();
    q.refresh();
    q = controls();
    expect(q.pageNumber).toBe(1);
    expect(q.department).toBe("Oncology");
    expect(state.calls[0].queryKey).toEqual([
      "sprx",
      "work-items",
      "validation",
      "Oncology",
      undefined,
      1,
    ]);
    expect(state.countsRefetch).toHaveBeenCalledOnce();
    expect(q.totalPages).toBe(2);
  });
  it("does not advance during a fetch and never navigates before page one", () => {
    state.fetching = true;
    let q = controls();
    q.next();
    q.previous();
    q = controls();
    expect(q.pageNumber).toBe(1);
    expect(q.hasPrevious).toBe(false);
  });
});
