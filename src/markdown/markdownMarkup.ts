import type { Text } from "@codemirror/state";
import type { SyntaxNodeRef } from "@lezer/common";
import { touches, type SourceRange } from "../highlightRange";
import { markdownBlocksAt, markdownParse } from "./parsedDoc";

const MARKUP = new Set([
  "InlineCode",
  "URL",
  "Autolink",
  "HTMLTag",
  "Comment",
  "ProcessingInstruction",
  "Entity",
]);

const NON_PROSE = new Set(["FencedCode", "Table"]);

/** Frontmatter, code blocks, and tables around `range`, also those in quotes and lists. */
export function markdownNonProse(doc: Text, range: SourceRange): SourceRange[] {
  const { tree, frontmatterEnd } = markdownParse(doc);
  const blocks = frontmatterEnd === undefined ? [] : [{ from: 0, to: frontmatterEnd }];
  tree.iterate({
    ...range,
    enter({ name, from, to }) {
      if (NON_PROSE.has(name)) {
        blocks.push({ from, to });
      }
    },
  });
  return blocks;
}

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
function calloutTypes(doc: Text, range: SourceRange): SourceRange[] {
  return markdownBlocksAt(doc, range).flatMap((block) =>
    block.kind === "blockquote" && block.callout && touches(block, range)
      ? [block.callout.marker]
      : [],
  );
}
