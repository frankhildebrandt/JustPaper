import { expect, it } from "vitest";
import { DEFAULT_MARKDOWN_FEATURES } from "./features";
import { parseMarkdown } from "./parse";

it("interrupts a paragraph for a table and leaves the next non-table line alone", () => {
  const source = "lead\n| a | b |\n| :- | -: |\n| [[Note|alias]] | `a|b` |\nafter";
  const blocks = parseMarkdown(source);
  expect(blocks.map((b) => [b.kind, source.slice(b.from, b.to)])).toEqual([
    ["paragraph", "lead"],
    ["table", source.slice(5, source.lastIndexOf("\n"))],
    ["paragraph", "after"],
  ]);
  const table = blocks[1];
  if (table.kind !== "table") throw new Error("Missing table");
  expect(table.cells[1].map((cell) => source.slice(cell.from, cell.to))).toEqual([
    "[[Note|alias]]",
    "`a|b`",
  ]);
  expect(table.cells[1][0].children).toMatchObject([{ kind: "wiki", target: "Note" }]);
  expect(parseMarkdown("|a|\n| text |")[0].kind).toBe("paragraph");
});

it("allows a lazy continuation after a quoted line without hiding its first character", () => {
  const source = "> one\ntwo";
  const [quote] = parseMarkdown(source);
  if (quote.kind !== "blockquote") throw new Error("Missing quote");
  expect(quote.lines.map((line) => source.slice(line.mark.to, line.to))).toEqual([
    "one",
    "two",
  ]);
});

it("recognizes ordered and nested tasks without treating ordinary bullets as tasks", () => {
  const blocks = parseMarkdown("- [x] done\n  - [ ] sub\n1. [X] first\n- milk");
  expect(blocks.map((block) => (block.kind === "todo" ? block.checked : block.kind))).toEqual([
    true,
    false,
    true,
    "paragraph",
  ]);
  expect(parseMarkdown("- [ ]")[0]).toMatchObject({
    kind: "todo",
    contentFrom: 5,
    children: [],
  });
});

it("keeps heading syntax inside frontmatter and unclosed code out of the outline", () => {
  const source = "---\n# metadata\n---\n# Title\n~~~js\n# code\n\nmore";
  const blocks = parseMarkdown(source);
  expect(blocks.map((b) => b.kind)).toEqual(["frontmatter", "heading", "codeblock"]);
  expect(blocks.at(-1)).toMatchObject({ language: "js", to: source.length, close: undefined });
  expect(parseMarkdown("---\n# Title").map((b) => b.kind)).toEqual(["hr", "heading"]);
});

it("leaves disabled syntax as text without swallowing enabled nested constructs", () => {
  const features = {
    ...DEFAULT_MARKDOWN_FEATURES,
    heading: false,
    wiki: false,
    table: false,
    todo: false,
  };
  const blocks = parseMarkdown("# [[Title]] **ok**\n\n| x |\n| - |\n\n- [x] item", features);
  expect(blocks.map((block) => block.kind)).toEqual(["paragraph", "paragraph", "paragraph"]);
  expect(blocks[0]).toMatchObject({ children: [{ kind: "text" }, { kind: "strong" }] });
});
