import type { MarkdownConfig } from "@lezer/markdown";
import { parseWikiLink } from "../../wikiLink";

const OPEN_BRACKET = 91;

/**
 * Inline `[[target]]` / `[[target|alias]]` wiki links as `WikiLink` nodes.
 */
export const wikiLinkSyntax: MarkdownConfig = {
  defineNodes: ["WikiLink"],
  parseInline: [
    {
      name: "WikiLink",
      parse(cx, next, pos) {
        if (next !== OPEN_BRACKET || cx.char(pos + 1) !== OPEN_BRACKET) {
          return -1;
        }
        const link = parseWikiLink(cx.text, pos - cx.offset);
        if (!link) {
          return -1;
        }
        return cx.addElement(cx.elt("WikiLink", pos, link.to + cx.offset));
      },
    },
  ],
};
