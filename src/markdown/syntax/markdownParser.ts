import { parser as commonMark, type MarkdownParser } from "@lezer/markdown";
import type { MarkdownFeatures } from "../features";
import { inlineLinkSyntax } from "./inlineLinkSyntax";
import { inlineRootSyntax } from "./inlineRootSyntax";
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

const ALL_BLOCKS = [
  ...UNSUPPORTED_BLOCKS,
  "FencedCode",
  "Blockquote",
  "HorizontalRule",
  "BulletList",
  "OrderedList",
  "ATXHeading",
  "PipeTable",
  "TaskList",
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
const inlineParsers = new Map<string, MarkdownParser>();

/**
 * Returns the Lezer markdown parser for `features`, built once per flag set.
 * Emphasis toggles are applied when mapping the tree, not here.
 */
export function markdownParserFor(features: MarkdownFeatures): MarkdownParser {
  return memoized(documentParsers, features, () =>
    commonMark.configure([
      { remove: [...UNSUPPORTED_BLOCKS, ...disabledParsers(features)] },
      features.table ? pipeTableSyntax : [],
      features.todo ? taskSyntax : [],
      features.wiki ? wikiLinkSyntax : [],
      inlineLinkSyntax({
        links: features.externalLink,
        images: features.image,
      }),
    ]),
  );
}

/**
 * Returns a parser that reads its whole input as inline content.
 */
export function inlineParserFor(features: MarkdownFeatures): MarkdownParser {
  return memoized(inlineParsers, features, () =>
    markdownParserFor(features).configure([
      { remove: ALL_BLOCKS },
      inlineRootSyntax,
    ]),
  );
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

/** Returns the parser cached for the parser-relevant flags of `features`. */
function memoized(
  cache: Map<string, MarkdownParser>,
  features: MarkdownFeatures,
  build: () => MarkdownParser,
): MarkdownParser {
  const key = PARSER_FEATURES.map((id) => (features[id] ? "1" : "0")).join("");
  let parser = cache.get(key);
  if (!parser) {
    parser = build();
    cache.set(key, parser);
  }
  return parser;
}
