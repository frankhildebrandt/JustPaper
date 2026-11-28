import { Text, type ChangeSet } from "@codemirror/state";
import { TreeFragment, type ChangedRange, type Tree } from "@lezer/common";
import type { Block, InlineSpan } from "../ast";
import type { MarkdownFeatures } from "../features";
import { frontmatterEndOf } from "../parseFrontmatter";
import { DocInput } from "./docInput";
import { blocksFromTree } from "./mapBlocks";
import { childNodes, inlineSpans } from "./mapInline";
import { inlineParserFor, markdownParserFor } from "./markdownParser";

export type MarkdownParse = {
  /** Lezer tree of the whole document (frontmatter blanked). */
  tree: Tree;
  frontmatterEnd: number | undefined;
  blocks: Block[];
};

/** An earlier parse with the same features and the edits since then. */
export type PreviousParse = {
  parse: MarkdownParse;
  changes: ChangeSet;
};

/**
 * Parses `doc` into the editor's block model. Frontmatter is detected up
 * front and blanked for Lezer. With `previous`, unchanged parts of its tree
 * are reused, so only edited regions are re-parsed. `source` is `doc` as a
 * string, used to map the tree.
 */
export function parseMarkdownDoc(
  doc: Text,
  features: MarkdownFeatures,
  previous?: PreviousParse,
  source: string = doc.toString(),
): MarkdownParse {
  const frontmatterEnd = features.frontmatter
    ? frontmatterEndOf(doc)
    : undefined;
  const tree = markdownParserFor(features).parse(
    new DocInput(doc, frontmatterEnd),
    reusableFragments(previous, frontmatterEnd),
  );
  const blocks = blocksFromTree(tree, { source, features });
  if (frontmatterEnd !== undefined) {
    blocks.unshift({ kind: "frontmatter", from: 0, to: frontmatterEnd });
  }
  return { tree, frontmatterEnd, blocks };
}

/**
 * Fragments of the previous tree that survive the edits. A frontmatter that
 * appeared, vanished or moved other than by the edits blanks a different
 * region, so nothing is reused then.
 */
function reusableFragments(
  previous: PreviousParse | undefined,
  frontmatterEnd: number | undefined,
): readonly TreeFragment[] {
  if (!previous) {
    return [];
  }
  const { parse, changes } = previous;
  const mappedEnd =
    parse.frontmatterEnd === undefined
      ? undefined
      : changes.mapPos(parse.frontmatterEnd);
  if (mappedEnd !== frontmatterEnd) {
    return [];
  }
  return TreeFragment.applyChanges(
    TreeFragment.addTree(parse.tree),
    changedRanges(changes),
  );
}

function changedRanges(changes: ChangeSet): ChangedRange[] {
  const ranges: ChangedRange[] = [];
  changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    ranges.push({ fromA, toA, fromB, toB });
  });
  return ranges;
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
