import { parser as commonMark } from "@lezer/markdown";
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

/** The Lezer parser for the editor's Markdown: tables, tasks, and wiki links. */
export const markdownParser = commonMark.configure([
  { remove: UNSUPPORTED_BLOCKS },
  pipeTableSyntax,
  taskSyntax,
  wikiLinkSyntax,
  inlineLinkSyntax,
]);
