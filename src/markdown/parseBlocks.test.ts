import { describe, expect, it } from "vitest";
import { parseMarkdown, type Block } from "./parse";

function only<K extends Block["kind"]>(
  source: string,
  kind: K,
): Extract<Block, { kind: K }> {
  const block = parseMarkdown(source).find((entry) => entry.kind === kind);
  expect(block).toBeDefined();
  return block as Extract<Block, { kind: K }>;
}

describe("tables", () => {
  it("parses header, delimiter, rows, pipes and header cells", () => {
    expect(only("|a|\n|-|\n|b|", "table")).toEqual({
      kind: "table",
      from: 0,
      to: 11,
      header: { from: 0, to: 3 },
      delimiter: { from: 4, to: 7 },
      rows: [{ from: 8, to: 11 }],
      pipes: [
        { from: 0, to: 1 },
        { from: 2, to: 3 },
        { from: 4, to: 5 },
        { from: 6, to: 7 },
        { from: 8, to: 9 },
        { from: 10, to: 11 },
      ],
      headerCells: [{ from: 1, to: 2 }],
      cells: [
        [[{ kind: "text", from: 1, to: 2 }]],
        [[{ kind: "text", from: 9, to: 10 }]],
      ],
    });
  });

  it("needs a delimiter row and a pipe in the header", () => {
    expect(parseMarkdown("|a|\nplain").map((block) => block.kind)).toEqual([
      "paragraph",
    ]);
    expect(parseMarkdown("plain").map((block) => block.kind)).toEqual([
      "paragraph",
    ]);
  });

  it("interrupts a paragraph and ends at the first line without a pipe", () => {
    const blocks = parseMarkdown("lead\n|a|\n|-|\n|b|\nafter");
    expect(blocks.map((block) => [block.kind, block.from, block.to])).toEqual([
      ["paragraph", 0, 4],
      ["table", 5, 16],
      ["paragraph", 17, 22],
    ]);
  });

  it("keeps a wiki alias pipe inside its cell", () => {
    const source =
      "| Vendor |\n| --- |\n| [[Hersteller/Arista Networks|Arista Networks]] |";
    const table = only(source, "table");
    const aliasPipe = source.indexOf("|Arista");
    expect(table.pipes.some((pipe) => pipe.from === aliasPipe)).toBe(false);
    expect(table.cells[1][0][0]).toMatchObject({
      kind: "wiki",
      target: "Hersteller/Arista Networks",
      alias: "Arista Networks",
    });
  });
});

describe("blockquotes", () => {
  it("keeps one line per source line with its quote mark", () => {
    expect(only("> one\n>two\n\nplain", "blockquote")).toEqual({
      kind: "blockquote",
      from: 0,
      to: 10,
      callout: undefined,
      lines: [
        {
          from: 0,
          to: 5,
          mark: { from: 0, to: 2 },
          children: [{ kind: "text", from: 2, to: 5 }],
        },
        {
          from: 6,
          to: 10,
          mark: { from: 6, to: 7 },
          children: [{ kind: "text", from: 7, to: 10 }],
        },
      ],
    });
  });

  it("detects an Obsidian callout on the first quote line", () => {
    const source = "> [!info] Quelle\n> Repo-SSOT: `docs/adr.md`\n> more";
    const quote = only(source, "blockquote");
    expect(quote.callout).toEqual({
      type: "info",
      title: "Quelle",
      marker: { from: 2, to: 9 },
      titleRange: { from: 10, to: 16 },
    });
    expect(quote.lines[0].children).toEqual([
      { kind: "text", from: 10, to: 16 },
    ]);
    expect(quote.lines[1].children[1]).toMatchObject({ kind: "code" });
  });

  it("includes lazy continuation lines with an empty mark (CommonMark)", () => {
    const quote = only("> one\ntwo", "blockquote");
    expect(quote.to).toBe(9);
    expect(quote.lines[1]).toEqual({
      from: 6,
      to: 9,
      mark: { from: 6, to: 6 },
      children: [{ kind: "text", from: 6, to: 9 }],
    });
  });
});

describe("thematic breaks", () => {
  it("parses hyphen, star and spaced rules", () => {
    for (const rule of ["---", "----", "***", "- - -"]) {
      expect(parseMarkdown(rule)).toEqual([
        { kind: "hr", from: 0, to: rule.length },
      ]);
    }
  });

  it("does not treat table delimiters or short dashes as rules", () => {
    expect(parseMarkdown("--")[0]?.kind).toBe("paragraph");
    expect(parseMarkdown("a\n|---|")[0]?.kind).toBe("paragraph");
  });
});

describe("todos", () => {
  it("renders an empty box at the end of the line", () => {
    expect(only("- [ ]", "todo")).toMatchObject({
      box: { from: 2, to: 5 },
      contentFrom: 5,
      children: [],
    });
  });

  it("accepts any bullet, either check mark, and needs a box", () => {
    expect(only("* [X] a", "todo").checked).toBe(true);
    expect(only("+ [ ] a", "todo")).toMatchObject({
      listMark: { from: 0, to: 2 },
      box: { from: 2, to: 5 },
      checked: false,
      contentFrom: 6,
    });
    expect(parseMarkdown("- milk")[0]?.kind).toBe("paragraph");
    expect(parseMarkdown("[ ] milk")[0]?.kind).toBe("paragraph");
  });

  it("parses checked, nested and ordered task items", () => {
    const blocks = parseMarkdown("- [x] done\n  - [ ] sub\n1. [X] first");
    expect(
      blocks.map((block) =>
        block.kind === "todo" ? [block.listMark, block.checked] : block.kind,
      ),
    ).toEqual([
      [{ from: 0, to: 2 }, true],
      [{ from: 13, to: 15 }, false],
      [{ from: 23, to: 26 }, true],
    ]);
  });
});

describe("fenced code", () => {
  it("runs an unclosed fence to the end of the document", () => {
    expect(only("```js\nlet a\n\nmore", "codeblock")).toEqual({
      kind: "codeblock",
      from: 0,
      to: 17,
      open: { from: 0, to: 6 },
      close: undefined,
      language: "js",
    });
  });

  it("accepts tilde fences and longer closing runs", () => {
    expect(only("~~~\nx\n~~~", "codeblock").close).toEqual({
      from: 6,
      to: 9,
    });
    expect(only("```\nx\n`````\n", "codeblock").to).toBe(12);
  });
});

describe("frontmatter", () => {
  it("hides block syntax inside the frontmatter", () => {
    expect(parseMarkdown("---\n# not a heading\n---\ntext")).toEqual([
      { kind: "frontmatter", from: 0, to: 24 },
      {
        kind: "paragraph",
        from: 24,
        to: 28,
        children: [{ kind: "text", from: 24, to: 28 }],
      },
    ]);
  });
});
