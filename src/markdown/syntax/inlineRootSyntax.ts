import type { MarkdownConfig } from "@lezer/markdown";

/**
 * Block parser that reads the whole input as one `InlineRoot` of inline
 * content, so callers can parse a table cell or label without block syntax.
 * Must be combined with a parser whose other block parsers are removed.
 */
export const inlineRootSyntax: MarkdownConfig = {
  defineNodes: [{ name: "InlineRoot", block: true }],
  parseBlock: [
    {
      name: "InlineRoot",
      before: "LinkReference",
      parse(cx, line) {
        const from = cx.lineStart;
        const lines = [line.text];
        while (cx.nextLine()) {
          lines.push(line.text);
        }
        const text = lines.join("\n");
        cx.addElement(
          cx.elt(
            "InlineRoot",
            from,
            from + text.length,
            cx.parser.parseInline(text, from),
          ),
        );
        return true;
      },
    },
  ],
};
