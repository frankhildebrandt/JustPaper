import type { SourceRange } from "../highlightRange";
import type { Block, InlineSpan } from "./parse";

/** Code, math, comments, addresses, labels, and commands of the blocks that touch `range`. */
export function typstMarkup(blocks: readonly Block[], range: SourceRange): SourceRange[] {
  return blocks
    .filter((block) => block.from <= range.to && block.to >= range.from)
    .flatMap((block) => ("children" in block ? block.children.flatMap(spanMarkup) : []));
}

/** What `span` holds besides prose; only the `[content]` of a command is prose. */
function spanMarkup(span: InlineSpan): SourceRange[] {
  switch (span.kind) {
    case "text":
    case "smartquote":
    case "symbol":
    case "linebreak":
      return [];
    case "strong":
    case "em":
      return span.children.flatMap(spanMarkup);
    case "hash":
      return [
        { from: span.from, to: span.contentOpen?.to ?? span.to },
        ...span.children.flatMap(spanMarkup),
        ...(span.contentClose ? [{ from: span.contentClose.from, to: span.to }] : []),
      ];
    default:
      return [{ from: span.from, to: span.to }];
  }
}
