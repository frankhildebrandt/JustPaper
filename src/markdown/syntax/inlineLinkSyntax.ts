import type { Element, InlineContext, MarkdownConfig } from "@lezer/markdown";
import { bracketPairs } from "./bracketPairs";
import { parseLinkTail, parseSpacedImageTail, type LinkTail } from "./linkTail";

export type InlineLinkKinds = { links: boolean; images: boolean };

const OPEN_BRACKET = 91;
const BANG = 33;

const pairsByContext = new WeakMap<InlineContext, Map<number, number>>();

/**
 * Replaces Lezer's delimiter-based links with eager inline links
 * `[label](dest "title")` and images `![alt](src)`. Labels may hold balanced
 * brackets; a label that contains another link is not a link (CommonMark).
 * Reference links are not supported, so a bare `[label]` stays text. Images
 * also accept bare spaces in their path (see `parseSpacedImageTail`).
 */
export function inlineLinkSyntax(kinds: InlineLinkKinds): MarkdownConfig {
  return {
    remove: ["Link", "Image", "LinkEnd"],
    parseInline: [
      {
        name: "InlineLink",
        parse(cx, next, pos) {
          const image = next === BANG && cx.char(pos + 1) === OPEN_BRACKET;
          if (image) {
            return kinds.images ? parseLinkAt(cx, pos, "Image") : -1;
          }
          if (next !== OPEN_BRACKET || !kinds.links) {
            return -1;
          }
          return parseLinkAt(cx, pos, "Link");
        },
      },
    ],
  };
}

/**
 * Adds a link or image element starting at `start` and returns its end, or -1.
 */
function parseLinkAt(
  cx: InlineContext,
  start: number,
  type: "Link" | "Image",
): number {
  const bracket = type === "Image" ? start + 1 : start;
  const pairs = pairsFor(cx);
  const open = bracket - cx.offset;
  const close = pairs.get(open);
  if (close === undefined) {
    return -1;
  }
  const tail =
    parseLinkTail(cx.text, close + 1) ??
    (type === "Image" ? parseSpacedImageTail(cx.text, close + 1) : undefined);
  if (!tail) {
    return -1;
  }
  if (type === "Link" && labelHoldsLink(cx.text, pairs, open, close)) {
    return -1;
  }
  const children = linkChildren(cx, start, bracket + 1, close + cx.offset, tail);
  return cx.addElement(cx.elt(type, start, tail.to + cx.offset, children));
}

/**
 * Child elements: `[` mark, label inline content, `](` marks, URL, title, `)`.
 */
function linkChildren(
  cx: InlineContext,
  start: number,
  labelFrom: number,
  labelTo: number,
  tail: LinkTail,
): Element[] {
  const offset = cx.offset;
  const children = [
    cx.elt("LinkMark", start, labelFrom),
    ...cx.parser.parseInline(cx.slice(labelFrom, labelTo), labelFrom),
    cx.elt("LinkMark", labelTo, labelTo + 1),
    cx.elt("LinkMark", labelTo + 1, labelTo + 2),
  ];
  if (tail.url.to > tail.url.from) {
    children.push(cx.elt("URL", tail.url.from + offset, tail.url.to + offset));
  }
  if (tail.title) {
    children.push(
      cx.elt("LinkTitle", tail.title.from + offset, tail.title.to + offset),
    );
  }
  children.push(cx.elt("LinkMark", tail.to - 1 + offset, tail.to + offset));
  return children;
}

/**
 * True when the label `(open, close)` contains a complete inline link.
 */
function labelHoldsLink(
  text: string,
  pairs: Map<number, number>,
  open: number,
  close: number,
): boolean {
  let pos = text.indexOf("[", open + 1);
  while (pos !== -1 && pos < close) {
    const inner = pairs.get(pos);
    const isLink = inner !== undefined && text[pos - 1] !== "!";
    if (isLink && parseLinkTail(text, inner + 1)) {
      return true;
    }
    pos = text.indexOf("[", pos + 1);
  }
  return false;
}

/** Bracket pairs of the inline section, computed once per context. */
function pairsFor(cx: InlineContext): Map<number, number> {
  let pairs = pairsByContext.get(cx);
  if (!pairs) {
    pairs = bracketPairs(cx.text);
    pairsByContext.set(cx, pairs);
  }
  return pairs;
}
