import type { Block as TypstBlock } from "../typst/parse";
import type { Block, CodeblockBlock, HeadingBlock, MarkRange } from "./ast";
import type { DecorationSpec } from "./decorationSpecs";

/** Both languages keep the heading mark and its trailing space atomic. */
export function headingPrefixRanges(blocks: readonly (Block | TypstBlock)[]): MarkRange[] {
  const ranges: MarkRange[] = [];
  for (const block of blocks) {
    if (block.kind === "heading") {
      ranges.push({ from: block.atxFrom, to: block.atxTo + 1 });
    }
  }
  return ranges;
}

export function headingSpecs(
  block: Omit<HeadingBlock, "children">,
  show: boolean,
): DecorationSpec[] {
  return [
    { kind: `line-h${block.level}`, from: block.from, to: block.to },
    { kind: show ? "atx" : "hide", from: block.atxFrom, to: block.atxTo + 1 },
  ];
}

export function codeBlockSpecs(block: CodeblockBlock, show: boolean): DecorationSpec[] {
  const kind = show ? "fence" : "hide";
  const specs: DecorationSpec[] = [{ kind, ...block.open }];
  const to = block.close?.from ?? block.to;
  if (to > block.open.to) {
    specs.push({ kind: "codeblock", from: block.open.to, to });
  }
  if (block.close) {
    specs.push({ kind, ...block.close });
  }
  return specs;
}
