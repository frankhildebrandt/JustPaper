import type { InlineSpan, TableBlock } from "./parse";

export type CellNode =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em" | "code"; children: CellNode[] }
  | { kind: "wiki" | "link"; text: string; href?: string };

export type RichTableGrid = {
  header: CellNode[][];
  rows: CellNode[][][];
};

/**
 * Builds a DOM-ready grid from the parsed inline content of a table's cells.
 */
export function richTableGrid(
  source: string,
  table: Pick<TableBlock, "cells">,
): RichTableGrid {
  const [header = [], ...rows] = table.cells.map((row) =>
    row.map((spans) => cellNodesFromSpans(source, spans)),
  );
  return { header, rows };
}

/**
 * Converts absolute-offset inline spans into a DOM-ready cell tree.
 */
export function cellNodesFromSpans(
  source: string,
  spans: InlineSpan[],
): CellNode[] {
  const nodes: CellNode[] = [];
  for (const span of spans) {
    if (span.kind === "text") {
      nodes.push({ kind: "text", text: source.slice(span.from, span.to) });
      continue;
    }
    if (span.kind === "code") {
      nodes.push({
        kind: "code",
        children: [
          {
            kind: "text",
            text: source.slice(span.markOpen.to, span.markClose.from),
          },
        ],
      });
      continue;
    }
    if (span.kind === "strong" || span.kind === "em") {
      nodes.push({
        kind: span.kind,
        children: cellNodesFromSpans(source, span.children),
      });
      continue;
    }
    if (span.kind === "wiki") {
      nodes.push({
        kind: "wiki",
        text: source.slice(span.label.from, span.label.to),
      });
      continue;
    }
    if (span.kind === "link") {
      nodes.push({
        kind: "link",
        text: source.slice(span.label.from, span.label.to),
        href: span.href,
      });
      continue;
    }
    if (span.kind === "image") {
      nodes.push({ kind: "text", text: span.alt });
    }
  }
  return nodes;
}
