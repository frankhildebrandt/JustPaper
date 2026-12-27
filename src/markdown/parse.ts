import { Text } from "@codemirror/state";
import type { Block } from "./ast";
import { parseMarkdownDoc } from "./syntax/parseDoc";

export type * from "./ast";

/**
 * Splits a markdown source string into blocks with source offsets.
 */
export function parseMarkdown(source: string): Block[] {
  return parseMarkdownDoc(Text.of(source.split("\n"))).blocks;
}
