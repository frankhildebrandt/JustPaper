import { describe, expect, it } from "vitest";
import { DEFAULT_MARKDOWN_FEATURES } from "./features";
import { CodeWidget, TableWidget } from "./graphicWidgets";
import type { CellNode } from "./tableCells";

const cell = (text: string): CellNode[] => [{ kind: "text", text }];

function tableAt(from: number, text = "a"): TableWidget {
  return new TableWidget(
    [cell(text)],
    [[cell("1")]],
    [[{ from: from + 2, to: from + 3 }], [{ from: from + 10, to: from + 11 }]],
    from,
    true,
    DEFAULT_MARKDOWN_FEATURES,
  );
}

describe("TableWidget.eq", () => {
  it("treats the same table at another position as unchanged", () => {
    expect(tableAt(0).eq(tableAt(500))).toBe(true);
    expect(tableAt(500).cellOffsets).toEqual([
      [{ from: 2, to: 3 }],
      [{ from: 10, to: 11 }],
    ]);
  });

  it("notices changed cell content", () => {
    expect(tableAt(0).eq(tableAt(0, "b"))).toBe(false);
  });
});

describe("CodeWidget.eq", () => {
  it("treats the same block at another position as unchanged", () => {
    const at = (from: number) => new CodeWidget("ts", "x", true, from + 6, from);
    expect(at(0).eq(at(42))).toBe(true);
    expect(at(0).eq(new CodeWidget("ts", "y", true, 6, 0))).toBe(false);
  });
});
