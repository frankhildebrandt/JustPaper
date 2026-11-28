import { Text } from "@codemirror/state";
import type { Block, InlineSpan } from "./ast";
import {
  DEFAULT_MARKDOWN_FEATURES,
  type MarkdownFeatures,
} from "./features";
import { parseInlineRange, parseMarkdownDoc } from "./syntax/parseDoc";

export type * from "./ast";

/**
 * Splits a markdown source string into blocks with source offsets.
 * Disabled features are left as ordinary paragraph text.
 */
export function parseMarkdown(
  source: string,
  features: MarkdownFeatures = DEFAULT_MARKDOWN_FEATURES,
): Block[] {
  return parseMarkdownDoc(Text.of(source.split("\n")), features).blocks;
}

/**
 * Parses inline markdown in `[from, to)` of `source` (used by table cells).
 */
export function parseInlineMarkdown(
  source: string,
  from: number,
  to: number,
  features: MarkdownFeatures = DEFAULT_MARKDOWN_FEATURES,
): InlineSpan[] {
  return parseInlineRange(source, from, to, features);
}
