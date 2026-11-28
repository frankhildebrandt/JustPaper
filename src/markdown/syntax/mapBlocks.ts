import type { SyntaxNode, Tree } from "@lezer/common";
import type {
  Block,
  CodeblockBlock,
  HeadingBlock,
  HeadingLevel,
  ParagraphBlock,
  TodoBlock,
} from "../ast";
import { BlockRegion, type RegionSpan } from "./blockRegion";
import { lineAlignedStart, lineEndAfter, lineStartAt } from "./lineBounds";
import { childNodes, inlineSpans, type MapContext } from "./mapInline";
import { quoteBlock } from "./mapQuote";
import { tableBlock } from "./mapTable";

/** Returns the earlier region of an unchanged top-level node, if known. */
export type RegionReuse = (span: RegionSpan) => BlockRegion | undefined;

/**
 * Flattens the Lezer tree into the editor's block list, one region per
 * top-level node. Lists only group their items; every paragraph, heading,
 * task and leaf block inside them is emitted in document order. `reuse`
 * may supply the blocks of top-level nodes an edit did not touch.
 */
export function regionsFromTree(
  tree: Tree,
  cx: MapContext,
  reuse?: RegionReuse,
): BlockRegion[] {
  const regions: BlockRegion[] = [];
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    regions.push(reuse?.(node) ?? freshRegion(node, cx));
  }
  return regions;
}

/** Maps a top-level node into a new region. */
function freshRegion(node: SyntaxNode, cx: MapContext): BlockRegion {
  const blocks = topLevelBlocks(node, cx);
  return new BlockRegion(node.name, node.from, node.to, true, blocks);
}

/** Blocks of a top-level node: the node itself or the items of a list. */
function topLevelBlocks(node: SyntaxNode, cx: MapContext): Block[] {
  const block = blockOf(node, cx);
  if (block) {
    return [block];
  }
  const blocks: Block[] = [];
  if (isContainer(node.name)) {
    collectBlocks(node, cx, blocks);
  }
  return blocks;
}

/** Appends the blocks below `parent` to `out`, descending into lists. */
function collectBlocks(parent: SyntaxNode, cx: MapContext, out: Block[]): void {
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    const block = blockOf(node, cx);
    if (block) {
      out.push(block);
    } else if (isContainer(node.name)) {
      collectBlocks(node, cx, out);
    }
  }
}

/** Lists and list items only group blocks. */
function isContainer(name: string): boolean {
  return name === "BulletList" || name === "OrderedList" || name === "ListItem";
}

/** The block for a leaf node, or undefined for containers and markup. */
function blockOf(node: SyntaxNode, cx: MapContext): Block | undefined {
  switch (node.name) {
    case "Paragraph":
      return paragraph(node, cx);
    case "FencedCode":
      return codeblock(node, cx);
    case "Table":
      return tableBlock(node, cx);
    case "Blockquote":
      return quoteBlock(node, cx);
    case "HorizontalRule":
      return {
        kind: "hr",
        from: lineAlignedStart(cx.source, node.from),
        to: node.to,
      };
    case "Task":
      return todo(node, cx);
    default:
      return node.name.startsWith("ATXHeading")
        ? heading(node, cx)
        : undefined;
  }
}

/** A paragraph with its inline content. */
function paragraph(node: SyntaxNode, cx: MapContext): ParagraphBlock {
  return {
    kind: "paragraph",
    from: node.from,
    to: node.to,
    children: inlineSpans(childNodes(node), node.from, node.to, cx),
  };
}

/**
 * ATX heading; like before, the hashes must be followed by a space or tab,
 * otherwise the line stays a paragraph (a lone `#` is not a heading yet).
 */
function heading(node: SyntaxNode, cx: MapContext): Block {
  const mark = node.firstChild!;
  const after = cx.source.slice(mark.to, mark.to + 1);
  if (after !== " " && after !== "\t") {
    return paragraph(node, cx);
  }
  const block: HeadingBlock = {
    kind: "heading",
    level: Number(node.name.slice(-1)) as HeadingLevel,
    from: node.from,
    to: node.to,
    atxFrom: mark.from,
    atxTo: mark.to,
    children: inlineSpans(childNodes(node).slice(1), mark.to + 1, node.to, cx),
  };
  return block;
}

/**
 * Fenced code with whole-line fence ranges; `to` includes the newline after
 * the closing fence. An unclosed fence runs to the end of its container.
 */
function codeblock(node: SyntaxNode, cx: MapContext): CodeblockBlock {
  const marks = node.getChildren("CodeMark");
  const from = lineAlignedStart(cx.source, node.from);
  const open = { from, to: lineEndAfter(cx.source, node.from) };
  const closing = marks.length > 1 ? marks[marks.length - 1] : undefined;
  const close = closing && {
    from: lineStartAt(cx.source, closing.from),
    to: lineEndAfter(cx.source, closing.from),
  };
  const info = node.getChild("CodeInfo");
  return {
    kind: "codeblock",
    from,
    to: close?.to ?? node.to,
    open,
    close,
    language: info ? cx.source.slice(info.from, info.to).trim() : "",
  };
}

/**
 * Task item; its list mark comes from the enclosing list item.
 */
function todo(node: SyntaxNode, cx: MapContext): TodoBlock {
  const listMark = node.parent?.getChild("ListMark") ?? node;
  const box = node.firstChild!;
  const contentFrom =
    box.to < node.to && cx.source.slice(box.to, box.to + 1) === " "
      ? box.to + 1
      : box.to;
  return {
    kind: "todo",
    from: listMark.from,
    to: node.to,
    listMark: { from: listMark.from, to: box.from },
    box: { from: box.from, to: box.to },
    checked: /[xX]/.test(cx.source.slice(box.from + 1, box.from + 2)),
    contentFrom,
    children: inlineSpans(childNodes(node).slice(1), contentFrom, node.to, cx),
  };
}
