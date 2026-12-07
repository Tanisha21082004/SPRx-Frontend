import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { summarizeValidationWorkload } from "@/sprx/validationWorkload";
import { OpenWorkloadGraphic, ValidationWorkloadChart } from "./ValidationWorkloadChart";

describe("OPEN-only department graph", () => {
  it("keeps a full illustrative purple bar image for zero, missing and single-department counts", () => {
    for (const data of [
      undefined,
      summarizeValidationWorkload([], ["Test A"]),
      summarizeValidationWorkload([
        { $group: { department: "Test A", status: "OPEN" }, $count: 1 },
      ]),
    ]) {
      const html = renderToStaticMarkup(<OpenWorkloadGraphic data={data} />);
      expect(html).toContain('data-illustrative="true"');
      expect(html.match(/<rect /g)).toHaveLength(7);
      expect(html).toContain("Illustrative");
    }
  });
  it("shows every catalogue department with zero where needed, and never displays In Progress or Closed series", () => {
    const data = summarizeValidationWorkload(
      [
        { $group: { department: "Test A", status: "OPEN" }, $count: 3 },
        { $group: { department: "Test A", status: "IN_PROGRESS" }, $count: 2 },
        { $group: { department: "Test B", status: "CLOSED" }, $count: 99 },
      ],
      ["Test A", "Test B", "Test C"],
    );
    const html = renderToStaticMarkup(
      <ValidationWorkloadChart data={data} isLoading={false} onRefresh={vi.fn()} />,
    );
    expect(html).toContain("Open · 3");
    for (const name of ["Test A", "Test B", "Test C"]) {
      expect(html).toContain(name);
    }
    expect(html).not.toContain("In Progress");
    expect(html).not.toContain("Closed");
    expect(html).not.toContain("99");
    expect(html).toContain("OPEN Work Items only");
    expect(html.match(/<strong>0<\/strong>/g)).toHaveLength(2);
    const graphic = renderToStaticMarkup(<OpenWorkloadGraphic data={data} />);
    expect(graphic).toContain("Test A: 3 open");
  });
  it("still shows all named zero departments when there are no OPEN items, even if In Progress exists", () => {
    const data = summarizeValidationWorkload(
      [{ $group: { department: "Test A", status: "IN_PROGRESS" }, $count: 7 }],
      ["Test A", "Test B"],
    );
    const html = renderToStaticMarkup(
      <ValidationWorkloadChart data={data} isLoading={false} onRefresh={vi.fn()} />,
    );
    expect(html).toContain("Open · 0");
    expect(html).toContain("Test B");
    expect(html).not.toContain("In Progress");
    expect(html.match(/<strong>0<\/strong>/g)).toHaveLength(2);
  });
  it("distinguishes loading, absent catalogue and errors without inventing department names", () => {
    expect(
      renderToStaticMarkup(
        <ValidationWorkloadChart
          data={summarizeValidationWorkload([])}
          isLoading={false}
          onRefresh={vi.fn()}
        />,
      ),
    ).toContain("No department records are available");
    expect(
      renderToStaticMarkup(<ValidationWorkloadChart isLoading onRefresh={vi.fn()} />),
    ).toContain("Loading open Work Item counts");
    const failed = renderToStaticMarkup(
      <ValidationWorkloadChart
        isLoading={false}
        error={new Error("private error")}
        onRefresh={vi.fn()}
      />,
    );
    expect(failed).toContain('role="alert"');
    expect(failed).not.toContain("private error");
  });
});
