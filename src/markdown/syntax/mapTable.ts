import type { SyntaxNode } from "@lezer/common";
import type { InlineSpan, MarkRange, TableBlock } from "../ast";
import {
  rowCellRanges,
  structuralPipeIndices,
  untrimmedCellRanges,
} from "../parseTable";
import { lineAlignedStart } from "./lineBounds";
import { childNodes, inlineSpans, type MapContext } from "./mapInline";

/**
 * Maps a pipe table: row ranges, structural pipes, untrimmed header cells,
 * and the parsed inline content of every trimmed cell.
 */
export function tableBlock(node: SyntaxNode, cx: MapContext): TableBlock {
  const header = range(node.getChild("TableHeader")!);
  const delimiter = range(node.getChild("TableDelimiter")!);
  const rowNodes = node.getChildren("TableRow");
  const rows = rowNodes.map(range);
  const lines = [header, delimiter, ...rows];
  return {
    kind: "table",
    from: lineAlignedStart(cx.source, node.from),
    to: lines[lines.length - 1].to,
    header,
    delimiter,
    rows,
    pipes: lines.flatMap((line) => linePipes(cx, line)),
    headerCells: shifted(header.from, untrimmedCellRanges(text(cx, header))),
    cells: [node.getChild("TableHeader")!, ...rowNodes].map((row) =>
      rowCells(row, cx),
    ),
  };
}

/**
 * Inline spans per trimmed cell; empty cells have no parsed node.
 */
function rowCells(row: SyntaxNode, cx: MapContext): InlineSpan[][] {
  const parsed = new Map(
    row.getChildren("TableCell").map((cell) => [cell.from, cell]),
  );
  return shifted(row.from, rowCellRanges(text(cx, row))).map((cell) => {
    const node = parsed.get(cell.from);
    const children = node ? childNodes(node) : [];
    return inlineSpans(children, cell.from, cell.to, cx);
  });
}

/** Structural pipes of one table line. */
function linePipes(cx: MapContext, line: MarkRange): MarkRange[] {
  return structuralPipeIndices(text(cx, line)).map((index) => ({
    from: line.from + index,
    to: line.from + index + 1,
  }));
}

/** `ranges` moved from line-relative to absolute offsets. */
function shifted(offset: number, ranges: MarkRange[]): MarkRange[] {
  return ranges.map((cell) => ({
    from: offset + cell.from,
    to: offset + cell.to,
  }));
}

/** The source text of `line`. */
function text(cx: MapContext, line: MarkRange): string {
  return cx.source.slice(line.from, line.to);
}

/** The range of `node`. */
function range(node: SyntaxNode): MarkRange {
  return { from: node.from, to: node.to };
}
