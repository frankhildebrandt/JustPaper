import type { Block, InlineSpan, LinkSpan, WikiSpan } from "./parse";

/**
 * Returns the http(s) link whose range contains `offset`. Links only exist
 * where the parser saw them, so code spans and fences never match.
 */
export function externalLinkAt(
  blocks: readonly Block[],
  offset: number,
): LinkSpan | undefined {
  const span = spanAt(blocks, offset, (entry) => entry.kind === "link");
  return span?.kind === "link" ? span : undefined;
}

/**
 * Returns the wiki link whose range contains `offset`.
 */
export function wikiLinkSpanAt(
  blocks: readonly Block[],
  offset: number,
): WikiSpan | undefined {
  const span = spanAt(blocks, offset, (entry) => entry.kind === "wiki");
  return span?.kind === "wiki" ? span : undefined;
}

/** The first span accepted by `wanted` that contains `offset`, in any block. */
function spanAt(
  blocks: readonly Block[],
  offset: number,
  wanted: (span: InlineSpan) => boolean,
): InlineSpan | undefined {
  for (const block of blocks) {
    if (offset < block.from || offset > block.to) {
      continue;
    }
    const hit = findSpan(inlineRootsOf(block), offset, wanted);
    if (hit) {
      return hit;
    }
  }
  return undefined;
}

/**
 * Every inline span list a block holds (lines, cells, or its children).
 */
function inlineRootsOf(block: Block): InlineSpan[] {
  switch (block.kind) {
    case "blockquote":
      return block.lines.flatMap((line) => line.children);
    case "table":
      return block.cells.flat(2);
    case "paragraph":
    case "heading":
    case "todo":
      return block.children;
    default:
      return [];
  }
}

/** Depth-first search through `spans` and their emphasis children. */
function findSpan(
  spans: readonly InlineSpan[],
  offset: number,
  wanted: (span: InlineSpan) => boolean,
): InlineSpan | undefined {
  for (const span of spans) {
    if (offset < span.from || offset > span.to) {
      continue;
    }
    if (wanted(span)) {
      return span;
    }
    if (span.kind === "strong" || span.kind === "em") {
      const inner = findSpan(span.children, offset, wanted);
      if (inner) {
        return inner;
      }
    }
  }
  return undefined;
}
