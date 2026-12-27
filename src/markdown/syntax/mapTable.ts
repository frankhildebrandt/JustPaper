import type { SyntaxNode } from "@lezer/common";
import type { MarkRange, TableBlock } from "../ast";
import { structuralPipeIndices, untrimmedCellRanges } from "../parseTable";
import { lineAlignedStart } from "./lineBounds";
import { childNodes, inlineSpans, type MapContext } from "./mapInline";

/**
 * Maps a pipe table: row ranges, structural pipes, untrimmed header cells,
 * and the parsed inline content of every trimmed cell.
 */
export function tableBlock(node: SyntaxNode, cx: MapContext): TableBlock {
  const header = node.getChild("TableHeader")!;
  const delimiter = node.getChild("TableDelimiter")!;
  const rowNodes = node.getChildren("TableRow");
  const lines = [header, delimiter, ...rowNodes];
  return {
    kind: "table",
    from: lineAlignedStart(cx.source, node.from),
    to: lines[lines.length - 1].to,
    pipes: lines.flatMap((line) => linePipes(cx, line)),
    headerCells: shifted(header.from, untrimmedCellRanges(text(cx, header))),
    cells: [header, ...rowNodes].map((row) => rowCells(row, cx)),
  };
}

/**
 * The table parser already established the trimmed boundaries of each cell.
 */
function rowCells(
  row: SyntaxNode,
  cx: MapContext,
): TableBlock["cells"][number] {
  return row.getChildren("TableCell").map((cell) => ({
    from: cell.from,
    to: cell.to,
    children: inlineSpans(childNodes(cell), cell.from, cell.to, cx),
  }));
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
