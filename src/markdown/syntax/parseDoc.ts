import { Text, type ChangeSet } from "@codemirror/state";
import { TreeFragment, type ChangedRange, type Tree } from "@lezer/common";
import type { Block, InlineSpan } from "../ast";
import type { MarkdownFeatures } from "../features";
import { frontmatterEndOf } from "../parseFrontmatter";
import { DocInput } from "./docInput";
import { lineStartAt } from "./lineBounds";
import { BlockRegion, type RegionSpan } from "./blockRegion";
import { regionsFromTree, type RegionReuse } from "./mapBlocks";
import { childNodes, inlineSpans } from "./mapInline";
import { inlineParserFor, markdownParserFor } from "./markdownParser";

/**
 * One parsed document version: the Lezer tree (frontmatter blanked), the
 * blocks per top-level region, and the flat block list built on demand.
 */
export class MarkdownParse {
  private flat: Block[] | undefined;

  constructor(
    readonly tree: Tree,
    readonly frontmatterEnd: number | undefined,
    readonly regions: readonly BlockRegion[],
  ) {}

  /** All blocks in document order. */
  get blocks(): Block[] {
    this.flat ??= this.regions.flatMap((region) => region.blocks);
    return this.flat;
  }
}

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
  const reuse = previous && regionReuse(previous, source);
  const regions = regionsFromTree(tree, { source, features }, reuse);
  if (frontmatterEnd !== undefined) {
    regions.unshift(frontmatterRegion(source, frontmatterEnd, reuse));
  }
  return new MarkdownParse(tree, frontmatterEnd, regions);
}

/**
 * The frontmatter as a region that, like syntax nodes, ends before its
 * newline; its block still includes the newline.
 */
function frontmatterRegion(
  source: string,
  end: number,
  reuse: RegionReuse | undefined,
): BlockRegion {
  const to = source[end - 1] === "\n" ? end - 1 : end;
  const span = { name: "Frontmatter", from: 0, to };
  const block = { kind: "frontmatter" as const, from: 0, to: end };
  return reuse?.(span) ?? new BlockRegion(span.name, 0, to, true, [block]);
}

/**
 * Reuses the blocks of a top-level node whose lines and following newline
 * the edits did not touch and that spans the same text as before.
 */
function regionReuse(
  { parse, changes }: PreviousParse,
  source: string,
): RegionReuse {
  const byFrom = new Map(parse.regions.map((region) => [region.from, region]));
  const changed = changedRanges(changes);
  const backwards = changes.invertedDesc;
  return (span: RegionSpan) => {
    const lineFrom = lineStartAt(source, span.from);
    if (changed.some((range) => touches(range, lineFrom, span.to + 1))) {
      return undefined;
    }
    const region = byFrom.get(backwards.mapPos(span.from));
    const same =
      region?.name === span.name &&
      region.to - region.from === span.to - span.from;
    return same ? region.movedTo(span.from, span.to) : undefined;
  };
}

/** Whether an edit range touches `[from, to]` in the new document. */
function touches(range: ChangedRange, from: number, to: number): boolean {
  return range.fromB <= to && range.toB >= from;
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

/** The edited ranges of `changes`, in the form Lezer expects. */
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
