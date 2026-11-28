import type {
  BlockContext,
  Element,
  LeafBlock,
  LeafBlockParser,
  Line,
  MarkdownConfig,
} from "@lezer/markdown";
import { isDelimiterRow, rowCellRanges } from "../parseTable";

/**
 * Watches a paragraph that starts with a pipe row and turns it into a table
 * once the second line is a delimiter row. Cell splitting ignores pipes in
 * wiki links and code, so `[[note|alias]]` stays one cell.
 */
class PipeTableParser implements LeafBlockParser {
  private rows: Element[] | null | false = null;

  /** True once the delimiter row confirmed this paragraph as a table. */
  get isTable(): boolean {
    return Array.isArray(this.rows);
  }

  /** Collects the delimiter row and body rows; never ends the block itself. */
  nextLine(cx: BlockContext, line: Line, leaf: LeafBlock): boolean {
    const text = line.text.slice(line.pos);
    const from = cx.lineStart + line.pos;
    if (this.rows === null) {
      this.rows = isDelimiterRow(text)
        ? [
            rowElement(cx, "TableHeader", leaf.start, leaf.content),
            cx.elt("TableDelimiter", from, from + text.length),
          ]
        : false;
    } else if (this.rows) {
      this.rows.push(rowElement(cx, "TableRow", from, text));
    }
    return false;
  }

  /** Emits the table when the delimiter row was seen. */
  finish(cx: BlockContext, leaf: LeafBlock): boolean {
    if (!Array.isArray(this.rows)) {
      return false;
    }
    cx.addLeafElement(
      leaf,
      cx.elt("Table", leaf.start, leaf.start + leaf.content.length, this.rows),
    );
    return true;
  }
}

/**
 * A row element whose cells carry their parsed inline content.
 */
function rowElement(
  cx: BlockContext,
  type: string,
  from: number,
  text: string,
): Element {
  const cells = rowCellRanges(text).map((cell) =>
    cx.elt(
      "TableCell",
      from + cell.from,
      from + cell.to,
      cx.parser.parseInline(text.slice(cell.from, cell.to), from + cell.from),
    ),
  );
  return cx.elt(type, from, from + text.length, cells);
}

/** The table parser observing `leaf`, if any. */
function tableParserOf(leaf: LeafBlock): PipeTableParser | undefined {
  return leaf.parsers.find(
    (parser): parser is PipeTableParser => parser instanceof PipeTableParser,
  );
}

/**
 * GFM pipe tables. A table may interrupt a paragraph and ends at the first
 * line without a pipe, matching the editor's line-oriented table model.
 */
export const pipeTableSyntax: MarkdownConfig = {
  defineNodes: [
    { name: "Table", block: true },
    "TableHeader",
    "TableDelimiter",
    "TableRow",
    "TableCell",
  ],
  parseBlock: [
    {
      name: "PipeTable",
      leaf(_cx, leaf) {
        return leaf.content.includes("|") ? new PipeTableParser() : null;
      },
      endLeaf(cx, line, leaf) {
        const text = line.text.slice(line.pos);
        if (tableParserOf(leaf)?.isTable) {
          return !text.includes("|");
        }
        return text.includes("|") && isDelimiterRow(cx.peekLine());
      },
    },
  ],
};
