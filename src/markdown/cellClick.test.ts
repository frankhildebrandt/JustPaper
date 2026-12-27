import { expect, it } from "vitest";
import { typstDecorationSpecs } from "../typst/decorationSpecs";
import { parseTypst } from "../typst/parse";
import { displayOffsetToSource } from "./cellClick";
import { DEFAULT_MARKDOWN_FEATURES } from "./features";
import { CodeWidget, TableWidget } from "./graphicWidgets";
import { parseMarkdown } from "./parse";
import { RevealTrace } from "./syntaxReveal";
import { tableRows, type TableCell } from "./tableCells";

function markdownTable(
  row: string,
  prefix = "",
  features = DEFAULT_MARKDOWN_FEATURES,
) {
  const source = `${prefix}| Header |\n| --- |\n| ${row} |`;
  const table = parseMarkdown(source, features).find(
    (block) => block.kind === "table",
  );
  if (!table) throw new Error("Missing table");
  const rows = tableRows(source, table);
  return { source, rows, base: table.from, cell: rows[1][0] };
}

function positions(cell: TableCell, base: number, label: string) {
  return Array.from(
    { length: label.length },
    (_, i) => base + displayOffsetToSource(cell, i),
  );
}

it("maps every visible character in a formatted cell back through the source delimiters", () => {
  const pieces = [
    ["😀", "😀"],
    ["**bold**", "bold"],
    ["*italic*", "italic"],
    ["**`id`**", "id"],
    ["[[Note|alias]]", "alias"],
    ["[site](https://example.org)", "site"],
    ["![alt](pic.png)", "alt"],
    ["\\|", "|"],
    ["`a|b`", "a|b"],
    ["``c|d`e``", "c|d`e"],
  ];
  const row = pieces.map(([text]) => text).join(" ");
  const { source, cell, base } = markdownTable(row, "before\n\n");
  let displayed = 0;
  let start = source.indexOf(row);
  for (const [markup, label] of pieces) {
    const first = start + markup.indexOf(label);
    for (let i = 0; i < label.length; i++) {
      expect(base + displayOffsetToSource(cell, displayed + i), markup).toBe(
        first + i,
      );
    }
    displayed += label.length + 1;
    start += markup.length + 1;
  }
  expect(base + displayOffsetToSource(cell, displayed + 5)).toBe(
    source.indexOf(row) + row.length,
  );
});

it("keeps literal delimiters clickable when styling is disabled and handles empty cells", () => {
  const { source, cell, base } = markdownTable("**ab**", "", {
    ...DEFAULT_MARKDOWN_FEATURES,
    strong: false,
  });
  const first = source.indexOf("**");
  expect(positions(cell, base, "**ab**")).toEqual(
    [0, 1, 2, 3, 4, 5].map((n) => first + n),
  );
  const { rows, source: sparse } = markdownTable("a||b| ");
  expect(rows[1].map((cell) => displayOffsetToSource(cell, 0))).toEqual([
    sparse.lastIndexOf("a"),
    sparse.indexOf("||") + 1,
    sparse.lastIndexOf("b"),
    sparse.lastIndexOf("|"),
  ]);
});

it("uses Typst offsets after emphasis, a three-character dash and a code span", () => {
  const source =
    "Lead\n#table(columns: 2, table.header([A], [B]), [#text(weight: 700)[Hi]], [a---b `c`])";
  const table = typstDecorationSpecs(parseTypst(source), {
    source,
    showMarks: true,
    caret: 0,
    trace: new RevealTrace(),
  }).find((spec) => spec.kind === "table-widget");
  if (!table) throw new Error("Missing Typst table widget");
  const [left, right] = table.rows[1];
  expect(left.nodes).toMatchObject([
    { kind: "strong", children: [{ text: "Hi" }] },
  ]);
  expect(positions(left, table.from, "Hi")).toEqual([
    source.indexOf("Hi"),
    source.indexOf("Hi") + 1,
  ]);
  const start = source.indexOf("a---");
  expect(positions(right, table.from, "a—b c")).toEqual(
    [0, 1, 4, 5, 7].map((offset) => start + offset),
  );
});

it("reuses shifted widgets but invalidates their click map when hidden markup changes", () => {
  const widget = (row: string, prefix = "") =>
    new TableWidget(markdownTable(row, prefix).rows, true);
  const original = widget("[[X|title]]");
  expect(original.eq(widget("[[X|title]]", "above\n\n"))).toBe(true);
  expect(original.eq(widget("[[longer|title]]"))).toBe(false);
  const code = new CodeWidget("ts", "x", true, 6, 0);
  expect(code.eq(new CodeWidget("ts", "x", true, 48, 42))).toBe(true);
  expect(code.eq(new CodeWidget("ts", "x", true, 49, 42))).toBe(false);
});
