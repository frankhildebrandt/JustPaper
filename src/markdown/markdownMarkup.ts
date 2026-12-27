import type { Text } from "@codemirror/state";
import type { SyntaxNodeRef } from "@lezer/common";
import type { SourceRange } from "../highlightRange";
import { markdownBlocks, markdownParse } from "./parsedDoc";

const MARKUP = new Set([
  "InlineCode",
  "URL",
  "Autolink",
  "HTMLTag",
  "Comment",
  "ProcessingInstruction",
  "Entity",
]);

/**
 * Code, addresses, HTML, wiki targets, and callout types that start or end
 * within `range`. Link texts and wiki aliases are prose and stay out.
 */
export function markdownMarkup(doc: Text, range: SourceRange): SourceRange[] {
  const markup = calloutTypes(doc, range);
  markdownParse(doc).tree.iterate({
    ...range,
    enter(node) {
      if (MARKUP.has(node.name)) {
        markup.push({ from: node.from, to: node.to });
      } else if (node.name === "WikiLink") {
        markup.push(wikiTarget(doc, node));
      }
    },
  });
  return markup;
}

/** The hidden `target|` of an aliased wiki link, or all of a plain one. */
function wikiTarget(doc: Text, { from, to }: SyntaxNodeRef): SourceRange {
  const pipe = doc.sliceString(from, to).indexOf("|");
  return { from, to: pipe === -1 ? to : from + pipe };
}

/** The `[!note]` marks of callouts, whose types are English words. */
function calloutTypes(doc: Text, { from, to }: SourceRange): SourceRange[] {
  return markdownBlocks(doc).flatMap((block) =>
    block.kind === "blockquote" && block.callout && block.from <= to && block.to >= from
      ? [block.callout.marker]
      : [],
  );
}
