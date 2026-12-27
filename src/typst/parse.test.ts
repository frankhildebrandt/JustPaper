import { expect, it } from "vitest";
import { DEFAULT_TYPST_FEATURES } from "./features";
import { parseTypst } from "./parse";

function inline(source: string, features = DEFAULT_TYPST_FEATURES) {
  const block = parseTypst(source, features)[0];
  if (!block || block.kind === "codeblock") throw new Error("Expected inline content");
  return block.children;
}

it("keeps raw, math, escaped hashes and function arguments out of typographic substitutions", () => {
  const source = '`a---b` $a---b$ \\#ad #rect("---") "a---b"';
  const spans = inline(source);
  const substitutions = spans.filter((s) => s.kind === "symbol" || s.kind === "smartquote");
  expect(substitutions.map((s) => s.glyph)).toEqual(["“", "—", "”"]);
  expect(spans.filter((s) => s.kind === "hash").map((s) => s.name)).toEqual(["rect"]);
  expect(
    inline(source, { ...DEFAULT_TYPST_FEATURES, smartquote: false, symbols: false }).some(
      (s) => s.kind === "symbol" || s.kind === "smartquote",
    ),
  ).toBe(false);
});

it("resumes parsing after a multiline content block with nested calls and quoted brackets", () => {
  const source = [
    "#align(center)[",
    '  #text(size: 34pt, weight: "bold")[Title]',
    '  #image("../art/a].png", width: 6.8cm)',
    '  #line(stroke: rgb("6e7d86"))',
    "]",
    "#pagebreak()",
  ].join("\n");
  const [align, next] = parseTypst(source);
  if (align.kind !== "paragraph" || align.children[0].kind !== "hash") {
    throw new Error("Expected the outer align call");
  }
  expect(align.children[0].children.filter((s) => s.kind === "hash")).toMatchObject([
    { name: "text", textStyle: "strong" },
    { name: "image", imageSrc: "../art/a].png" },
    { name: "line" },
  ]);
  expect(next).toMatchObject({ children: [{ kind: "hash", name: "pagebreak" }] });
});

it("groups table cells by column count even with commas and formatting in their contents", () => {
  const [table] = inline(`#book-table(columns: (1fr, 2fr),
    table.header([*Grade*], [*Evidence*]),
    [High], [one, two], [Low], [three])`);
  if (table.kind !== "hash" || !table.table) throw new Error("Expected a table");
  expect(table.table.header[0].children[0].kind).toBe("strong");
  expect(table.table.rows.map((row) => row.length)).toEqual([2, 2]);
});

it("preserves indentation when hiding nested list markers", () => {
  const source = "+ parent\n\t+ nested\n  - child\n/ Term: description";
  const blocks = parseTypst(source);
  expect(blocks.map((b) => b.kind === "list" && source.slice(b.mark.from, b.mark.to))).toEqual(
    ["+ ", "+ ", "- ", "/ "],
  );
});

it("reaches the innermost content of deeply nested calls even while they are being typed", () => {
  for (const suffix of ["]".repeat(40), ""]) {
    const source = "#a[".repeat(40) + "leaf" + suffix;
    let [span] = inline(source);
    while (span.kind === "hash" && span.children.length > 0) span = span.children[0];
    expect(source.slice(span.from, span.to)).toBe("leaf");
  }
});
