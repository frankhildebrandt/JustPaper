import { describe, expect, it } from "vitest";
import { parseMarkdown, type InlineSpan, type TableBlock } from "./parse";
import { cellNodesFromSpans } from "./tableCells";

function inline(source: string): InlineSpan[] {
  const block = parseMarkdown(source)[0];
  return block && "children" in block ? block.children : [];
}

/** Compact `kind:text` outline of a span tree for readable expectations. */
function outline(source: string, spans: InlineSpan[]): string[] {
  return spans.map((span) => {
    const text = `${span.kind}:${source.slice(span.from, span.to)}`;
    if (span.kind === "strong" || span.kind === "em") {
      return `${text} [${outline(source, span.children).join(", ")}]`;
    }
    return text;
  });
}

describe("CommonMark emphasis", () => {
  it("nests strong inside em for a triple delimiter run", () => {
    const source = "***both***";
    expect(outline(source, inline(source))).toEqual([
      "em:***both*** [strong:**both** [text:both]]",
    ]);
  });

  it("keeps an inner strong span inside the outer em", () => {
    const source = "*a **b** c*";
    expect(outline(source, inline(source))).toEqual([
      "em:*a **b** c* [text:a , strong:**b** [text:b], text: c]",
    ]);
  });

  it("treats backslash-escaped stars as literal text without the backslash", () => {
    expect(inline("\\*x\\*")).toEqual([
      { kind: "text", from: 1, to: 3 },
      { kind: "text", from: 4, to: 5 },
    ]);
  });

  it("spans emphasis across lines of one paragraph", () => {
    const source = "**a\nb**";
    expect(outline(source, inline(source))).toEqual([
      "strong:**a\nb** [text:a\nb]",
    ]);
  });

  it("accepts underscore emphasis but not inside words", () => {
    const source = "_em_ snake_case_word";
    expect(outline(source, inline(source))).toEqual([
      "em:_em_ [text:em]",
      "text: snake_case_word",
    ]);
  });
});

describe("CommonMark code spans", () => {
  it("closes a multi-backtick span only on a run of equal length", () => {
    expect(inline("``a ` b``")).toEqual([
      {
        kind: "code",
        from: 0,
        to: 9,
        markOpen: { from: 0, to: 2 },
        markClose: { from: 7, to: 9 },
        children: [],
      },
    ]);
  });
});

describe("CommonMark links", () => {
  it("keeps balanced parentheses in the destination", () => {
    expect(inline("[l](https://x/a_(b))")[0]).toMatchObject({
      kind: "link",
      from: 0,
      to: 20,
      href: "https://x/a_(b)",
      dest: { from: 4, to: 19 },
      markClose: { from: 2, to: 20 },
    });
  });

  it("allows balanced brackets inside the link label", () => {
    expect(inline("[a [b] c](https://x)")[0]).toMatchObject({
      kind: "link",
      from: 0,
      to: 20,
      label: { from: 1, to: 8 },
      alt: "a [b] c",
    });
  });

  it("does not let a label that contains a link become a link", () => {
    const source = "[broken [docs](https://example.com)";
    expect(outline(source, inline(source))).toEqual([
      "text:[broken ",
      "link:[docs](https://example.com)",
    ]);
  });

  it("accepts titles and angle-bracket destinations", () => {
    expect(inline('![a](<my pic.png> "Title")')[0]).toMatchObject({
      kind: "image",
      href: "my pic.png",
      dest: { from: 5, to: 17 },
    });
  });

  it("keeps bare spaces in image paths, as JustPaper always allowed", () => {
    expect(inline("![a](my pic.png) after")[0]).toMatchObject({
      kind: "image",
      href: "my pic.png",
      dest: { from: 5, to: 15 },
      to: 16,
    });
    expect(inline('![a](my pic.png "Title")')[0]).toMatchObject({
      kind: "image",
      href: "my pic.png",
    });
    expect(inline("![a](folder (1)/my pic.png)")[0]).toMatchObject({
      kind: "image",
      href: "folder (1)/my pic.png",
    });
  });

  it("does not stretch a spaced image path across lines", () => {
    expect(inline("![a](my\npic.png)")[0]?.kind).toBe("text");
  });

  it("keeps links strict: a bare space still ends a link destination", () => {
    expect(inline("[a](https://x.org/my page)")[0]?.kind).toBe("text");
  });

  it("leaves non-http links and bare labels as text", () => {
    expect(inline("[a](notes.md) [b]")).toEqual([
      { kind: "text", from: 0, to: 17 },
    ]);
  });
});

describe("GFM table escapes", () => {
  it("renders an escaped pipe in a cell without its backslash", () => {
    const source = "| h |\n|---|\n| a \\| b |";
    const table = parseMarkdown(source)[0] as TableBlock;
    expect(table.pipes.map((pipe) => pipe.from)).toEqual([0, 4, 6, 10, 12, 21]);
    expect(cellNodesFromSpans(source, table.cells[1][0])).toEqual([
      { kind: "text", text: "a " },
      { kind: "text", text: "| b" },
    ]);
  });
});
