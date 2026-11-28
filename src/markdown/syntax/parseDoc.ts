import { Text, type ChangeSet } from "@codemirror/state";
import { TreeFragment, type ChangedRange, type Tree } from "@lezer/common";
import type { Block, InlineSpan } from "../ast";
import type { MarkdownFeatures } from "../features";
import { frontmatterEndOf } from "../parseFrontmatter";
import { DocInput } from "./docInput";
import {
  regionsFromTree,
  type BlockRegion,
  type RegionReuse,
} from "./mapBlocks";
import { childNodes, inlineSpans } from "./mapInline";
import { inlineParserFor, markdownParserFor } from "./markdownParser";
import { shiftBlocks } from "./shiftBlocks";

export type MarkdownParse = {
  /** Lezer tree of the whole document (frontmatter blanked). */
  tree: Tree;
  frontmatterEnd: number | undefined;
  /** Blocks per top-level node, kept so the next parse can reuse them. */
  regions: BlockRegion[];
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
 * and the blocks of untouched top-level nodes are reused, so only edited
 * regions are re-parsed and re-mapped. `source` is `doc` as a string.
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
  const regions = regionsFromTree(
    tree,
    { source, features },
    previous && regionReuse(previous),
  );
  const blocks = regions.flatMap((region) => region.blocks);
  if (frontmatterEnd !== undefined) {
    blocks.unshift({ kind: "frontmatter", from: 0, to: frontmatterEnd });
  }
  return { tree, frontmatterEnd, regions, blocks };
}

/**
 * Reuses the blocks of a top-level node whose text and surroundings the
 * edits did not touch and that spans the same text as before.
 */
function regionReuse({ parse, changes }: PreviousParse): RegionReuse {
  const byFrom = new Map(parse.regions.map((region) => [region.from, region]));
  const changed = changedRanges(changes);
  return (node) => {
    if (changed.some((range) => nearRange(range, node.from, node.to))) {
      return undefined;
    }
    const from = changes.invertedDesc.mapPos(node.from);
    const region = byFrom.get(from);
    const same =
      region?.name === node.name && region.to - region.from === node.to - node.from;
    return same ? shiftBlocks(region.blocks, node.from - from) : undefined;
  };
}

/** Context a node's mapping reads around it: its line indent and next char. */
const LOOK_BEHIND = 4;
const LOOK_AHEAD = 1;

function nearRange(range: ChangedRange, from: number, to: number): boolean {
  return range.fromB <= to + LOOK_AHEAD && range.toB >= from - LOOK_BEHIND;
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
