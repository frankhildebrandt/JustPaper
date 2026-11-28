import {
  DEFAULT_MARKDOWN_FEATURES,
  type MarkdownFeatures,
} from "./features";
import type { InlineSpan } from "./parse";
import { parseInlineMarkdown } from "./parse";
import { nativeCaretFromPoint } from "./caretPoint";
import { glyphRanges } from "./glyphRanges";

/**
 * Maps a displayed-character index inside a rendered cell to a source offset
 * within that cell's markdown text (marks like ** and ` are not displayed;
 * links, wiki links and images display only their label / alt text).
 * `features` must match the ones the cell was rendered with.
 */
export function displayOffsetToSource(
  cellSource: string,
  displayOffset: number,
  features: MarkdownFeatures = DEFAULT_MARKDOWN_FEATURES,
): number {
  const clamped = Math.max(0, displayOffset);
  const spans = parseInlineMarkdown(
    cellSource,
    0,
    cellSource.length,
    features,
  );
  let seen = 0;
  const walk = (nodes: InlineSpan[]): number | undefined => {
    for (const span of nodes) {
      if (span.kind === "text") {
        const len = span.to - span.from;
        // End boundary belongs to the next span (or document end), not this one.
        if (clamped < seen + len) {
          return span.from + (clamped - seen);
        }
        seen += len;
        continue;
      }
      if (span.kind === "code") {
        const len = span.markClose.from - span.markOpen.to;
        if (clamped < seen + len) {
          return span.markOpen.to + (clamped - seen);
        }
        seen += len;
        continue;
      }
      if (span.kind === "strong" || span.kind === "em") {
        const hit = walk(span.children);
        if (hit !== undefined) {
          return hit;
        }
        continue;
      }
      if (span.kind === "wiki" || span.kind === "link" || span.kind === "image") {
        const len = span.label.to - span.label.from;
        if (clamped < seen + len) {
          return span.label.from + (clamped - seen);
        }
        seen += len;
      }
    }
    return undefined;
  };
  return walk(spans) ?? cellSource.length;
}

/**
 * Counts displayed characters in `root` before (node, offset).
 * Returns undefined when `node` is not a text descendant of `root`.
 */
export function textOffsetInElement(
  root: Node,
  node: Node,
  offset: number,
): number | undefined {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let count = 0;
  let current = walker.nextNode();
  while (current) {
    if (current === node) {
      return count + offset;
    }
    count += (current.textContent ?? "").length;
    current = walker.nextNode();
  }
  return undefined;
}

/**
 * Resolves a mouse position inside a cell element to a display-text offset.
 * Prefers glyph geometry so stretched hit-targets still map to the letter under the cursor.
 */
export function displayOffsetFromPoint(
  cell: HTMLElement,
  clientX: number,
  _clientY: number,
): number {
  const edges = glyphLeftEdges(cell);
  if (edges.length > 0) {
    return offsetFromGlyphEdges(edges, (cell.textContent ?? "").length, clientX);
  }
  const caret = nativeCaretFromPoint(clientX, _clientY);
  if (caret && cell.contains(caret.node)) {
    return textOffsetInElement(cell, caret.node, caret.offset) ?? 0;
  }
  return 0;
}

/** Left edge of a visible glyph and its display offset in the cell text. */
type GlyphEdge = { left: number; offset: number };

/**
 * Display offset of the glyph whose left edge is nearest to `clientX`, or
 * the text end when the pointer is right of the last glyph.
 */
function offsetFromGlyphEdges(
  edges: GlyphEdge[],
  textLength: number,
  clientX: number,
): number {
  if (edges.length === 0) {
    return 0;
  }
  let best = edges[0];
  for (const edge of edges) {
    if (Math.abs(edge.left - clientX) < Math.abs(best.left - clientX)) {
      best = edge;
    }
  }
  if (clientX > edges[edges.length - 1].left + 1) {
    return textLength;
  }
  return best.offset;
}

/**
 * Visible glyph edges in display order; emoji count as one glyph.
 */
function glyphLeftEdges(cell: HTMLElement): GlyphEdge[] {
  const edges: GlyphEdge[] = [];
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let node = walker.nextNode();
  while (node) {
    const text = node.textContent ?? "";
    for (const glyph of glyphRanges(text)) {
      const range = document.createRange();
      range.setStart(node, glyph.from);
      range.setEnd(node, glyph.to);
      const rect = range.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        edges.push({ left: rect.left, offset: seen + glyph.from });
      }
    }
    seen += text.length;
    node = walker.nextNode();
  }
  return edges;
}

/**
 * Source document offset for a click inside a graphic table cell.
 */
export function sourcePosFromCellClick(
  cellSource: string,
  cellFrom: number,
  cell: HTMLElement,
  clientX: number,
  clientY: number,
  features: MarkdownFeatures,
): number {
  const displayOffset = displayOffsetFromPoint(cell, clientX, clientY);
  return (
    cellFrom + displayOffsetToSource(cellSource, displayOffset, features)
  );
}
