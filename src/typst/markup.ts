import type { Text } from "@codemirror/state";
import type { SourceRange } from "../highlightRange";
import type { Block, InlineSpan } from "./parse";

const CODE_KEYWORDS = new Set([
  "if",
  "for",
  "while",
  "else",
  "let",
  "set",
  "show",
  "import",
  "include",
]);

/** Code, math, comments, addresses, labels, and commands within `blocks` of `doc`. */
export function typstMarkup(doc: Text, blocks: readonly Block[]): SourceRange[] {
  return blocks.flatMap((block) =>
    "children" in block ? block.children.flatMap((span) => spanMarkup(doc, span)) : [],
  );
}

/**
 * What `span` holds besides prose. Only the `[content]` of a command is prose.
 * The parser does not follow control flow and statements to their end, so the
 * rest of their line counts as code: better a mark too few than a wrong one.
 */
function spanMarkup(doc: Text, span: InlineSpan): SourceRange[] {
  switch (span.kind) {
    case "text":
    case "smartquote":
    case "symbol":
    case "linebreak":
      return [];
    case "strong":
    case "em":
      return span.children.flatMap((child) => spanMarkup(doc, child));
    case "hash":
      return [
        { from: span.from, to: span.contentOpen?.to ?? span.to },
        ...span.children.flatMap((child) => spanMarkup(doc, child)),
        ...(span.contentClose ? [{ from: span.contentClose.from, to: span.to }] : []),
        ...(CODE_KEYWORDS.has(span.name)
          ? [{ from: span.from, to: doc.lineAt(span.from).to }]
          : []),
      ];
    default:
      return [{ from: span.from, to: span.to }];
  }
}
