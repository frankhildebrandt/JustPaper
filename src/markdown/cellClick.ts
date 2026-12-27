import type { CellNode, TableCell } from "./tableCells";

/** Each rendered cell owns its source map for as long as its element lives. */
export const renderedCells = new WeakMap<HTMLElement, TableCell>();

/** Maps the displayed UTF-16 offset back through hidden delimiters and labels. */
export function displayOffsetToSource(cell: TableCell, displayOffset: number): number {
  let remaining = Math.max(0, displayOffset);
  function visit(nodes: CellNode[]): number | undefined {
    for (const node of nodes) {
      if ("children" in node) {
        const offset = visit(node.children);
        if (offset !== undefined) return offset;
      } else {
        if (remaining < node.text.length) return node.offset + remaining;
        remaining -= node.text.length;
      }
    }
    return undefined;
  }
  return visit(cell.nodes) ?? cell.end;
}
