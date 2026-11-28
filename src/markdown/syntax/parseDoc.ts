import { Text } from "@codemirror/state";
import type { Tree, TreeFragment } from "@lezer/common";
import type { Block, InlineSpan } from "../ast";
import type { MarkdownFeatures } from "../features";
import { frontmatterEndOf } from "../parseFrontmatter";
import { DocInput } from "./docInput";
import { blocksFromTree } from "./mapBlocks";
import { childNodes, inlineSpans } from "./mapInline";
import { inlineParserFor, markdownParserFor } from "./markdownParser";

export type MarkdownParse = {
  /** Lezer tree of everything after the frontmatter; reusable as fragments. */
  tree: Tree;
  blocks: Block[];
};

/**
 * Parses `doc` into the editor's block model. Frontmatter is detected up
 * front and blanked for Lezer; `fragments` from an earlier tree make the
 * parse incremental. `source` is `doc` as a string, used to map the tree.
 */
export function parseMarkdownDoc(
  doc: Text,
  features: MarkdownFeatures,
  fragments: readonly TreeFragment[] = [],
  source: string = doc.toString(),
): MarkdownParse {
  const frontmatterEnd = features.frontmatter
    ? frontmatterEndOf(doc)
    : undefined;
  const tree = markdownParserFor(features).parse(
    new DocInput(doc, frontmatterEnd),
    fragments,
  );
  const blocks = blocksFromTree(tree, { source, features });
  if (frontmatterEnd !== undefined) {
    blocks.unshift({ kind: "frontmatter", from: 0, to: frontmatterEnd });
  }
  return { tree, blocks };
}

/**
 * Parses `[from, to)` of `source` as inline markdown only; text before
 * `from` is blanked so positions stay absolute.
 */
export function parseInlineRange(
  source: string,
  from: number,
  to: number,
  features: MarkdownFeatures,
): InlineSpan[] {
  if (from >= to) {
    return [];
  }
  const doc = Text.of(source.slice(0, to).split("\n"));
  const tree = inlineParserFor(features).parse(new DocInput(doc, from));
  const root = tree.topNode.getChild("InlineRoot");
  return inlineSpans(root ? childNodes(root) : [], from, to, {
    source,
    features,
  });
}
