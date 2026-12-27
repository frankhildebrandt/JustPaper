import type { InlineSpan, TableBlock } from "./parse";

/** Offsets are relative to the widget, so an edit above it leaves the DOM reusable. */
export type CellNode =
  | { kind: "text"; text: string; offset: number }
  | { kind: "wiki"; text: string; offset: number }
  | { kind: "link"; text: string; href: string; offset: number }
  | { kind: "strong" | "em" | "code"; children: CellNode[] };

export type TableCell = {
  nodes: CellNode[];
  /** A click past the last glyph lands after any closing markup. */
  end: number;
};

export function tableRows(source: string, block: TableBlock): TableCell[][] {
  return block.cells.map((row) =>
    row.map((cell) => ({
      nodes: cellNodesFromSpans(source, cell.children, block.from),
      end: cell.to - block.from,
    })),
  );
}

/** Turn parsed spans into visible text and the position of its first character. */
export function cellNodesFromSpans(
  source: string,
  spans: InlineSpan[],
  base: number,
): CellNode[] {
  return spans.map((span): CellNode => {
    switch (span.kind) {
      case "text":
        return {
          kind: "text",
          text: source.slice(span.from, span.to),
          offset: span.from - base,
        };
      case "code":
        return {
          kind: "code",
          children: [
            {
              kind: "text",
              text: source.slice(span.markOpen.to, span.markClose.from),
              offset: span.markOpen.to - base,
            },
          ],
        };
      case "strong":
      case "em":
        return {
          kind: span.kind,
          children: cellNodesFromSpans(source, span.children, base),
        };
      case "wiki":
        return {
          kind: "wiki",
          text: source.slice(span.label.from, span.label.to),
          offset: span.label.from - base,
        };
      case "link":
        return {
          kind: "link",
          text: span.alt,
          href: span.href,
          offset: span.label.from - base,
        };
      case "image":
        return { kind: "text", text: span.alt, offset: span.label.from - base };
    }
  });
}
