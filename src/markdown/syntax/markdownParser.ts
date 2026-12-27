import { parser as commonMark, type MarkdownParser } from "@lezer/markdown";
import type { MarkdownFeatures } from "../features";
import { inlineLinkSyntax } from "./inlineLinkSyntax";
import { pipeTableSyntax } from "./pipeTableSyntax";
import { taskSyntax } from "./taskSyntax";
import { wikiLinkSyntax } from "./wikiLinkSyntax";

/**
 * CommonMark block parsers the editor does not model: setext underlines stay
 * paragraph + rule, indented lines stay prose, HTML stays text, and
 * reference definitions stay visible text.
 */
const UNSUPPORTED_BLOCKS = [
  "SetextHeading",
  "IndentedCode",
  "HTMLBlock",
  "LinkReference",
];

/** Feature flags that change the configured parser itself. */
const PARSER_FEATURES = [
  "heading",
  "blockquote",
  "codeblock",
  "table",
  "todo",
  "inlineCode",
  "wiki",
  "image",
  "externalLink",
] as const;

const documentParsers = new Map<string, MarkdownParser>();

/**
 * Returns the Lezer markdown parser for `features`, built once per flag set.
 * Emphasis toggles are applied when mapping the tree, not here.
 */
export function markdownParserFor(features: MarkdownFeatures): MarkdownParser {
  const key = PARSER_FEATURES.map((id) => (features[id] ? "1" : "0")).join("");
  let parser = documentParsers.get(key);
  if (!parser) {
    parser = commonMark.configure([
      { remove: [...UNSUPPORTED_BLOCKS, ...disabledParsers(features)] },
      features.table ? pipeTableSyntax : [],
      features.todo ? taskSyntax : [],
      features.wiki ? wikiLinkSyntax : [],
      inlineLinkSyntax({
        links: features.externalLink,
        images: features.image,
      }),
    ]);
    documentParsers.set(key, parser);
  }
  return parser;
}

/** Lezer parsers to remove for disabled features. */
function disabledParsers(features: MarkdownFeatures): string[] {
  const removed: string[] = [];
  if (!features.heading) {
    removed.push("ATXHeading");
  }
  if (!features.blockquote) {
    removed.push("Blockquote");
  }
  if (!features.codeblock) {
    removed.push("FencedCode");
  }
  if (!features.inlineCode) {
    removed.push("InlineCode");
  }
  return removed;
}
