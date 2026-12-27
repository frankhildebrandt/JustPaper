import type {
  Block as TypstBlock,
  InlineSpan as TypstSpan,
} from "../typst/parse";
import type { Block, InlineSpan, MarkRange } from "./ast";
import type { LinkTarget } from "./languageBackend";

/** Resolve links from the editor's existing parse, including formatted labels. */
export function linkAt(
  blocks: readonly (Block | TypstBlock)[],
  offset: number,
): LinkTarget | undefined {
  const contains = (range: MarkRange) =>
    range.from <= offset && offset <= range.to;
  for (const block of blocks) {
    if (!contains(block)) continue;
    if ("children" in block) return linkInSpans(block.children, offset);
    if (block.kind === "blockquote") {
      const line = block.lines.find(contains);
      return line && linkInSpans(line.children, offset);
    }
    if (block.kind === "table") {
      for (const row of block.cells) {
        const cell = row.find(contains);
        if (cell) return linkInSpans(cell.children, offset);
      }
      return undefined;
    }
  }
  return undefined;
}

function linkInSpans(
  spans: readonly (InlineSpan | TypstSpan)[],
  offset: number,
): LinkTarget | undefined {
  for (const span of spans) {
    if (offset < span.from || offset > span.to) continue;
    if (span.kind === "wiki") return { kind: "wiki", target: span.target };
    if (span.kind === "link") return { kind: "external", href: span.href };
    if (span.kind === "strong" || span.kind === "em" || span.kind === "hash") {
      const target = linkInSpans(span.children, offset);
      if (target) return target;
      if (span.kind === "hash" && span.includePath !== undefined) {
        return { kind: "include", path: span.includePath };
      }
    }
  }
  return undefined;
}
