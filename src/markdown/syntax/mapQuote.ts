import type { SyntaxNode } from "@lezer/common";
import type { BlockquoteBlock, MarkRange, QuoteLine } from "../ast";
import { parseCalloutHead } from "../parseCallout";
import { lineEndAt } from "./lineBounds";
import { inlineSpans, STRUCTURED_INLINE, type MapContext } from "./mapInline";

type Callout = NonNullable<BlockquoteBlock["callout"]>;

/**
 * Maps a blockquote to its per-line model: each source line keeps its `>`
 * mark (empty for lazy continuation lines) and its inline content. An
 * Obsidian callout head on the first line becomes `callout`.
 */
export function quoteBlock(node: SyntaxNode, cx: MapContext): BlockquoteBlock {
  const inline = inlineNodesIn(node);
  const lines: QuoteLine[] = [];
  let callout: Callout | undefined;
  for (let start = node.from; start <= node.to; ) {
    const to = Math.min(lineEndAt(cx.source, start), node.to);
    const mark = quoteMark(cx, start, to);
    if (start === node.from) {
      callout = calloutOf(cx, mark.to, to);
    }
    const content =
      start === node.from && callout ? callout.titleRange : { from: mark.to, to };
    lines.push({
      from: start,
      to,
      mark,
      children: content ? inlineSpans(inline, content.from, content.to, cx) : [],
    });
    start = to + 1;
  }
  return { kind: "blockquote", from: node.from, to: node.to, lines, callout };
}

/**
 * The `>` mark (plus one following space) at the start of a quote line.
 */
function quoteMark(cx: MapContext, from: number, to: number): MarkRange {
  const text = cx.source.slice(from, to);
  const gt = text.search(/\S/);
  if (gt === -1 || text[gt] !== ">") {
    return { from, to: from };
  }
  const markFrom = from + gt;
  return { from: markFrom, to: markFrom + (text[gt + 1] === " " ? 2 : 1) };
}

/** The Obsidian callout head in the first line content `[from, to)`, if any. */
function calloutOf(cx: MapContext, from: number, to: number): Callout | undefined {
  const head = parseCalloutHead(cx.source.slice(from, to));
  if (!head) {
    return undefined;
  }
  const markerTo = from + head.markerTo;
  const titleFrom =
    cx.source.slice(markerTo, markerTo + 1) === " " ? markerTo + 1 : markerTo;
  return {
    type: head.type,
    title: head.title,
    marker: { from, to: markerTo },
    titleRange: head.title === undefined ? undefined : { from: titleFrom, to },
  };
}

/**
 * Structured inline nodes anywhere below `node`, in document order.
 */
function inlineNodesIn(node: SyntaxNode): SyntaxNode[] {
  const nodes: SyntaxNode[] = [];
  const cursor = node.cursor();
  const visit = (): void => {
    if (STRUCTURED_INLINE.has(cursor.name)) {
      nodes.push(cursor.node);
      return;
    }
    if (cursor.firstChild()) {
      do {
        visit();
      } while (cursor.nextSibling());
      cursor.parent();
    }
  };
  visit();
  return nodes;
}
