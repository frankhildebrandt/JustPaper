import { lineEndAfter, lineEndAt } from "../markdown/syntax/lineBounds";
import type { CodeblockBlock, HeadingLevel, MarkRange, TextSpan } from "../markdown/ast";
import { parseFence } from "../markdown/parseFence";

type MarkedSpan = {
  kind: "strong" | "em" | "code" | "math";
  from: number;
  to: number;
  markOpen: MarkRange;
  markClose: MarkRange;
  children: InlineSpan[];
};

type CommentSpan = {
  kind: "comment";
  from: number;
  to: number;
};

type LinkSpan = {
  kind: "link";
  from: number;
  to: number;
  href: string;
};

type LabelSpan = {
  kind: "label";
  from: number;
  to: number;
  markOpen: MarkRange;
  markClose: MarkRange;
};

type RefSpan = {
  kind: "ref";
  from: number;
  to: number;
};

type LinebreakSpan = {
  kind: "linebreak";
  from: number;
  to: number;
};

type SmartQuoteSpan = {
  kind: "smartquote";
  from: number;
  to: number;
  glyph: string;
};

type SymbolSpan = {
  kind: "symbol";
  from: number;
  to: number;
  glyph: string;
};

export type TypstTableCell = {
  from: number;
  to: number;
  children: InlineSpan[];
};

export type TypstTableGrid = {
  header: TypstTableCell[];
  rows: TypstTableCell[][];
};

type HashSpan = {
  kind: "hash";
  from: number;
  to: number;
  name: string;
  includePath: string | undefined;
  imageSrc: string | undefined;
  textStyle: "strong" | "em" | undefined;
  table: TypstTableGrid | undefined;
  code: MarkRange;
  contentOpen: MarkRange | undefined;
  contentClose: MarkRange | undefined;
  children: InlineSpan[];
};

export type InlineSpan =
  | TextSpan
  | MarkedSpan
  | CommentSpan
  | LinkSpan
  | LabelSpan
  | RefSpan
  | LinebreakSpan
  | SmartQuoteSpan
  | SymbolSpan
  | HashSpan;

type ParagraphBlock = {
  kind: "paragraph";
  from: number;
  to: number;
  children: InlineSpan[];
};

type HeadingBlock = {
  kind: "heading";
  level: HeadingLevel;
  from: number;
  to: number;
  atxFrom: number;
  atxTo: number;
  children: InlineSpan[];
};

type ListBlock = {
  kind: "list";
  from: number;
  to: number;
  mark: MarkRange;
  children: InlineSpan[];
};

export type Block = ParagraphBlock | HeadingBlock | CodeblockBlock | ListBlock;

const HEADING = /^(={1,6}) /;
const LIST_MARK = /^[ \t]*[-+/] /;
const STATEMENT_KEYWORDS = new Set(["let", "set", "show", "import", "include"]);

const CONTROL_KEYWORDS = new Set(["if", "for", "while"]);
const ELSE = /\s*else(?![\w-])/y;

const MARKUP_ESCAPE = /[\\\[\]{}()*_`$#<>@\/"'~\-.=+?]/;

/**
 * Splits Typst markup into blocks with source offsets.
 */
export function parseTypst(source: string): Block[] {
  const blocks: Block[] = [];
  let lineStart = 0;
  while (lineStart < source.length) {
    const fence = parseFence(source, lineStart);
    if (fence) {
      blocks.push({ kind: "codeblock", ...fence });
      lineStart = fence.to;
      continue;
    }

    const lineEnd = lineEndAt(source, lineStart);
    const block = parseLine(source, lineStart, lineEnd);
    if (block) blocks.push(block);
    // A multiline hash call can consume more than the starting line.
    lineStart = block && block.to > lineEnd ? lineEndAfter(source, block.to) : lineEnd + 1;
  }
  return blocks;
}

function parseLine(
  source: string,
  from: number,
  to: number,
): Block | undefined {
  if (from === to) {
    return undefined;
  }
  const marked = parseHeadingLine(source, from, to) ?? parseListLine(source, from, to);
  if (marked) {
    return marked;
  }
  const children = parseInline(source, from, to);
  const end = spanEnd(children, to);
  return {
    kind: "paragraph",
    from,
    to: end,
    children,
  };
}

function parseHeadingLine(
  source: string,
  from: number,
  to: number,
): HeadingBlock | undefined {
  const line = source.slice(from, to);
  const match = HEADING.exec(line);
  if (!match) {
    return undefined;
  }
  const marks = match[1];
  const level = marks.length as HeadingLevel;
  const atxTo = from + marks.length;
  const contentFrom = atxTo + 1;
  const children = parseInline(source, contentFrom, to);
  return {
    kind: "heading",
    level,
    from,
    to: spanEnd(children, to),
    atxFrom: from,
    atxTo,
    children,
  };
}

function parseListLine(
  source: string,
  from: number,
  to: number,
): ListBlock | undefined {
  const marker = LIST_MARK.exec(source.slice(from, to));
  if (!marker) return undefined;
  const markTo = from + marker[0].length;
  const children = parseInline(source, markTo, to);
  return {
    kind: "list",
    from,
    to: spanEnd(children, to),
    mark: { from: markTo - 2, to: markTo },
    children,
  };
}

function spanEnd(children: InlineSpan[], fallback: number): number {
  let end = fallback;
  for (const child of children) {
    if (child.to > end) {
      end = child.to;
    }
  }
  return end;
}

function parseInline(
  source: string,
  from: number,
  to: number,
): InlineSpan[] {
  if (from >= to) {
    return [];
  }
  const children: InlineSpan[] = [];
  let cursor = from;
  let textFrom = from;
  let limit = to;
  while (cursor < limit) {
    const escaped = escapeLength(source, cursor);
    if (escaped > 0) {
      cursor += escaped;
      continue;
    }
    const wrapped = matchInline(source, cursor, limit);
    if (!wrapped || wrapped.from !== cursor) {
      cursor += 1;
      continue;
    }
    if (wrapped.from > textFrom) {
      children.push({ kind: "text", from: textFrom, to: wrapped.from });
    }
    children.push(wrapped);
    cursor = wrapped.to;
    textFrom = cursor;
    if (wrapped.to > limit) {
      const lineEnd = lineEndAt(source, wrapped.to);
      if (lineEnd > limit) {
        limit = lineEnd;
      }
    }
  }
  if (textFrom < limit) {
    children.push({ kind: "text", from: textFrom, to: limit });
  }
  return children;
}

function matchInline(
  source: string,
  from: number,
  limit: number,
): InlineSpan | undefined {
  return (
    matchComment(source, from) ??
    matchRaw(source, from) ??
    matchMath(source, from) ??
    matchHash(source, from) ??
    matchElse(source, from) ??
    matchLinebreak(source, from) ??
    (source[from] === "h" ? matchLink(source, from, limit) : undefined) ??
    matchLabel(source, from) ??
    matchRef(source, from) ??
    matchSymbol(source, from) ??
    matchMarked(source, from, "*", "strong") ??
    matchMarked(source, from, "_", "em") ??
    matchSmartQuote(source, from)
  );
}

function matchLinebreak(source: string, from: number): LinebreakSpan | undefined {
  if (source[from] !== "\\") {
    return undefined;
  }
  if (escapeLength(source, from) > 0) {
    return undefined;
  }
  const next = source[from + 1];
  if (next === " ") {
    return { kind: "linebreak", from, to: from + 2 };
  }
  return { kind: "linebreak", from, to: from + 1 };
}

function matchSymbol(source: string, from: number): SymbolSpan | undefined {
  if (source.startsWith("---", from)) {
    return { kind: "symbol", from, to: from + 3, glyph: "\u2014" };
  }
  if (source.startsWith("--", from)) {
    return { kind: "symbol", from, to: from + 2, glyph: "\u2013" };
  }
  if (source.startsWith("...", from)) {
    return { kind: "symbol", from, to: from + 3, glyph: "\u2026" };
  }
  if (source.startsWith("-?", from)) {
    return { kind: "symbol", from, to: from + 2, glyph: "\u00AD" };
  }
  if (source[from] === "~") {
    return { kind: "symbol", from, to: from + 1, glyph: "\u00A0" };
  }
  return undefined;
}

function matchSmartQuote(source: string, from: number): SmartQuoteSpan | undefined {
  const char = source[from];
  if (char !== "'" && char !== '"') {
    return undefined;
  }
  const opening = from === 0 || isQuoteOpening(source[from - 1]);
  const glyph = char === '"' ? (opening ? "\u201C" : "\u201D") : opening ? "\u2018" : "\u2019";
  return { kind: "smartquote", from, to: from + 1, glyph };
}

function isQuoteOpening(previous: string | undefined): boolean {
  if (previous === undefined) {
    return true;
  }
  return /\s/.test(previous) || /[(\[{]/.test(previous);
}

function matchComment(source: string, from: number): CommentSpan | undefined {
  // The structure scan also calls this before parsing the contents of
  // #text[...]. A URL scheme must not hide the closing bracket as a comment.
  if (source.startsWith("//", from)) {
    if (source.endsWith("https:", from) || source.endsWith("http:", from)) return undefined;
    const end = lineEndAt(source, from);
    return { kind: "comment", from, to: end };
  }
  if (!source.startsWith("/*", from)) {
    return undefined;
  }
  const close = source.indexOf("*/", from + 2);
  return {
    kind: "comment",
    from,
    to: close === -1 ? source.length : close + 2,
  };
}

function matchRaw(source: string, from: number): MarkedSpan | undefined {
  if (source[from] !== "`") {
    return undefined;
  }
  let ticks = 0;
  while (source[from + ticks] === "`") {
    ticks += 1;
  }
  const openTo = from + ticks;
  const close = source.indexOf("`".repeat(ticks), openTo);
  if (close === -1 || close === openTo) {
    return undefined;
  }
  return {
    kind: "code",
    from,
    to: close + ticks,
    markOpen: { from, to: openTo },
    markClose: { from: close, to: close + ticks },
    children: [],
  };
}

function matchMath(source: string, from: number): MarkedSpan | undefined {
  if (source[from] !== "$") {
    return undefined;
  }
  let cursor = from + 1;
  while (cursor < source.length) {
    const escaped = escapeLength(source, cursor);
    if (escaped > 0) {
      cursor += escaped;
      continue;
    }
    if (source[cursor] === "$") {
      if (cursor === from + 1) {
        return undefined;
      }
      return {
        kind: "math",
        from,
        to: cursor + 1,
        markOpen: { from, to: from + 1 },
        markClose: { from: cursor, to: cursor + 1 },
        children: [],
      };
    }
    cursor += 1;
  }
  return undefined;
}

function matchHash(
  source: string,
  from: number,
): HashSpan | undefined {
  if (source[from] !== "#") {
    return undefined;
  }
  const after = from + 1;
  if (after >= source.length) {
    return undefined;
  }
  const opener = source[after];
  if (opener === "(" || opener === "[" || opener === "{") {
    return hashWithOpener(source, from, after, opener);
  }
  const ident = readIdent(source, after);
  if (!ident) {
    return undefined;
  }
  let cursor = ident.to;
  while (source[cursor] === ".") {
    const field = readIdent(source, cursor + 1);
    if (!field) {
      break;
    }
    cursor = field.to;
  }
  if (STATEMENT_KEYWORDS.has(ident.name)) {
    return hashStatement(source, from, cursor);
  }
  const controlTo = CONTROL_KEYWORDS.has(ident.name) ? controlEnd(source, cursor) : undefined;
  if (controlTo !== undefined) {
    return codeOnlyHash(source, from, controlTo);
  }
  let paren: { from: number; to: number } | undefined;
  if (source[cursor] === "(") {
    const open = cursor;
    cursor = consumeCodeBalanced(source, cursor) ?? source.length;
    paren = { from: open, to: cursor };
  }
  if (source[cursor] === "[") {
    return hashWithContent(source, from, cursor);
  }
  if (source[cursor] === "{") {
    cursor = consumeCodeBalanced(source, cursor) ?? source.length;
  }
  return finishHash(
    source,
    {
      kind: "hash",
      from,
      to: cursor,
      code: { from, to: cursor },
      contentOpen: undefined,
      contentClose: undefined,
      children: [],
    },
    paren,
  );
}

function hashWithOpener(
  source: string,
  from: number,
  openerAt: number,
  opener: string,
): HashSpan {
  if (opener === "[") {
    return hashWithContent(source, from, openerAt);
  }
  return codeOnlyHash(source, from, consumeCodeBalanced(source, openerAt) ?? source.length);
}

/** A hash expression without content of its own. */
function codeOnlyHash(source: string, from: number, to: number): HashSpan {
  return finishHash(source, {
    kind: "hash",
    from,
    to,
    code: { from, to },
    contentOpen: undefined,
    contentClose: undefined,
    children: [],
  });
}

/** The `else` behind the `[content]` of an `#if`, up to its own body. */
function matchElse(source: string, from: number): HashSpan | undefined {
  if (!source.startsWith("else", from) || !followsContent(source, from)) {
    return undefined;
  }
  const keywordTo = elseEnd(source, from);
  const to = keywordTo === undefined ? undefined : controlEnd(source, keywordTo);
  return to === undefined ? undefined : codeOnlyHash(source, from, to);
}

/** Whether only blanks stand between `from` and a closing `]`. */
function followsContent(source: string, from: number): boolean {
  let cursor = from - 1;
  while (/\s/.test(source[cursor] ?? "")) {
    cursor -= 1;
  }
  return source[cursor] === "]";
}

/** Returns the end of the `else` that follows `from`, if one does. */
function elseEnd(source: string, from: number): number | undefined {
  ELSE.lastIndex = from;
  return ELSE.test(source) ? ELSE.lastIndex : undefined;
}

/**
 * Returns where the code of an `#if`, `#for`, or `#while` ends whose keyword
 * ends at `from`: behind a `{code}` body and its `else`, or before a
 * `[content]` body, which is markup again. Undefined without a body.
 */
function controlEnd(source: string, from: number): number | undefined {
  let cursor = from;
  while (cursor < source.length && source[cursor] !== "\n") {
    if (source[cursor] === "[") {
      return cursor;
    }
    if (source[cursor] === "{") {
      const bodyTo = consumeCodeBalanced(source, cursor) ?? source.length;
      const elseTo = elseEnd(source, bodyTo);
      return (elseTo === undefined ? undefined : controlEnd(source, elseTo)) ?? bodyTo;
    }
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
    } else if (source[cursor] === "(") {
      cursor = consumeCodeBalanced(source, cursor) ?? source.length;
    } else {
      cursor += 1;
    }
  }
  return undefined;
}

function hashWithContent(
  source: string,
  from: number,
  openAt: number,
): HashSpan {
  const closeAt = findContentClose(source, openAt + 1);
  const innerTo = closeAt === undefined ? source.length : closeAt;
  const closed = closeAt !== undefined;
  return finishHash(source, {
    kind: "hash",
    from,
    to: closed ? closeAt + 1 : source.length,
    code: { from, to: openAt },
    contentOpen: { from: openAt, to: openAt + 1 },
    contentClose: closed ? { from: closeAt, to: closeAt + 1 } : undefined,
    children: parseInline(source, openAt + 1, innerTo),
  });
}

function hashStatement(
  source: string,
  from: number,
  afterIdent: number,
): HashSpan {
  let cursor = afterIdent;
  let contentOpen: MarkRange | undefined;
  let contentClose: MarkRange | undefined;
  let children: InlineSpan[] = [];
  while (cursor < source.length) {
    if (source[cursor] === "\n") {
      break;
    }
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
      continue;
    }
    if (source[cursor] === "(" || source[cursor] === "{") {
      cursor = consumeCodeBalanced(source, cursor) ?? source.length;
      continue;
    }
    if (source[cursor] === "[") {
      const hash = hashWithContent(source, from, cursor);
      contentOpen = hash.contentOpen;
      contentClose = hash.contentClose;
      children = hash.children;
      cursor = hash.to;
      continue;
    }
    cursor += 1;
  }
  return finishHash(source, {
    kind: "hash",
    from,
    to: cursor,
    code: {
      from,
      to: contentOpen?.from ?? cursor,
    },
    contentOpen,
    contentClose,
    children,
  });
}

function finishHash(
  source: string,
  span: Omit<HashSpan, "name" | "includePath" | "imageSrc" | "textStyle" | "table">,
  paren?: { from: number; to: number },
): HashSpan {
  const name = hashIdentName(source, span.from);
  const table =
    paren !== undefined && isTableName(name)
      ? parseTypstTable(source, paren.from + 1, paren.to - 1)
      : undefined;
  return {
    ...span,
    name,
    includePath:
      name === "include"
        ? /^#include\s*(?:\(\s*)?"([^"]+)"/.exec(
            source.slice(span.code.from, span.code.to),
          )?.[1]
        : undefined,
    imageSrc:
      name === "image" ? firstStringLiteral(source, span.from, span.code.to) : undefined,
    textStyle:
      name === "text" ? textStyleFromCode(source, span.code.from, span.code.to) : undefined,
    table,
  };
}

function isTableName(name: string): boolean {
  return name === "table" || name.endsWith("-table");
}

function parseTypstTable(
  source: string,
  from: number,
  to: number,
): TypstTableGrid | undefined {
  let columns: number | undefined;
  let header: TypstTableCell[] | undefined;
  const cells: TypstTableCell[] = [];
  let cursor = from;
  while (cursor < to) {
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
      continue;
    }
    const namedColumns = readColumnsArg(source, cursor, to);
    if (namedColumns) {
      columns = namedColumns.count;
      cursor = namedColumns.to;
      continue;
    }
    const headerCall = readTableHeader(source, cursor, to);
    if (headerCall) {
      header = headerCall.cells;
      cursor = headerCall.to;
      continue;
    }
    const named = skipNamedArg(source, cursor, to);
    if (named !== undefined) {
      cursor = named;
      continue;
    }
    if (source[cursor] === "[") {
      const cell = readContentCell(source, cursor);
      cells.push(cell);
      cursor = cell.to;
      continue;
    }
    if (source[cursor] === "(" || source[cursor] === "{") {
      cursor = consumeCodeBalanced(source, cursor) ?? to;
      continue;
    }
    cursor += 1;
  }
  const colCount = columns ?? header?.length;
  if (colCount === undefined || colCount < 1) {
    return undefined;
  }
  const headerRow = header ?? cells.splice(0, colCount);
  if (headerRow.length === 0) {
    return undefined;
  }
  const rows: TypstTableCell[][] = [];
  for (let index = 0; index < cells.length; index += colCount) {
    rows.push(cells.slice(index, index + colCount));
  }
  return { header: headerRow, rows };
}

function readColumnsArg(
  source: string,
  from: number,
  to: number,
): { count: number; to: number } | undefined {
  const ident = readIdent(source, from);
  if (ident?.name !== "columns") {
    return undefined;
  }
  let cursor = skipSpaces(source, ident.to, to);
  if (source[cursor] !== ":") {
    return undefined;
  }
  cursor = skipSpaces(source, cursor + 1, to);
  if (source[cursor] === "(") {
    const end = consumeCodeBalanced(source, cursor) ?? to;
    return {
      count: Math.max(1, countCommaItems(source, cursor + 1, end - 1)),
      to: end,
    };
  }
  const digits = /^\d+/.exec(source.slice(cursor, to));
  if (!digits) {
    return undefined;
  }
  return { count: Number(digits[0]), to: cursor + digits[0].length };
}

function readTableHeader(
  source: string,
  from: number,
  to: number,
): { cells: TypstTableCell[]; to: number } | undefined {
  const ident = readIdent(source, from);
  if (ident?.name !== "table") {
    return undefined;
  }
  let cursor = skipSpaces(source, ident.to, to);
  if (source[cursor] !== ".") {
    return undefined;
  }
  cursor = skipSpaces(source, cursor + 1, to);
  const field = readIdent(source, cursor);
  if (field?.name !== "header") {
    return undefined;
  }
  cursor = skipSpaces(source, field.to, to);
  if (source[cursor] !== "(") {
    return undefined;
  }
  const end = consumeCodeBalanced(source, cursor) ?? to;
  return {
    cells: collectContentCells(source, cursor + 1, end - 1),
    to: end,
  };
}

function skipNamedArg(source: string, from: number, to: number): number | undefined {
  const ident = readIdent(source, from);
  if (!ident) {
    return undefined;
  }
  let cursor = skipSpaces(source, ident.to, to);
  if (source[cursor] !== ":") {
    return undefined;
  }
  cursor = skipSpaces(source, cursor + 1, to);
  if (source[cursor] === "[") {
    return contentEnd(source, cursor);
  }
  if (source[cursor] === "(" || source[cursor] === "{") {
    return consumeCodeBalanced(source, cursor) ?? to;
  }
  const skipped = skipCodeAtom(source, cursor);
  if (skipped > cursor) {
    return skipped;
  }
  while (cursor < to && /[\w.\-]/.test(source[cursor] ?? "")) {
    cursor += 1;
  }
  return cursor === ident.to ? undefined : cursor;
}

function collectContentCells(
  source: string,
  from: number,
  to: number,
): TypstTableCell[] {
  const cells: TypstTableCell[] = [];
  let cursor = from;
  while (cursor < to) {
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
      continue;
    }
    if (source[cursor] === "[") {
      const cell = readContentCell(source, cursor);
      cells.push(cell);
      cursor = cell.to;
      continue;
    }
    if (source[cursor] === "(" || source[cursor] === "{") {
      cursor = consumeCodeBalanced(source, cursor) ?? to;
      continue;
    }
    cursor += 1;
  }
  return cells;
}

function readContentCell(
  source: string,
  openAt: number,
): TypstTableCell {
  const closeAt = findContentClose(source, openAt + 1);
  const innerTo = closeAt === undefined ? source.length : closeAt;
  return {
    from: openAt,
    to: closeAt === undefined ? source.length : closeAt + 1,
    children: parseInline(source, openAt + 1, innerTo),
  };
}

function countCommaItems(source: string, from: number, to: number): number {
  let count = 0;
  let depth = 0;
  let seen = false;
  let cursor = from;
  while (cursor < to) {
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      seen = true;
      cursor = skipped;
      continue;
    }
    const char = source[cursor];
    if (char === "(" || char === "[" || char === "{") {
      depth += 1;
      seen = true;
    } else if (char === ")" || char === "]" || char === "}") {
      depth = Math.max(0, depth - 1);
    } else if (char === "," && depth === 0) {
      if (seen) {
        count += 1;
      }
      seen = false;
    } else if (char !== undefined && !/\s/.test(char)) {
      seen = true;
    }
    cursor += 1;
  }
  if (seen) {
    count += 1;
  }
  return count;
}

function skipSpaces(source: string, from: number, to: number): number {
  let cursor = from;
  while (cursor < to && /\s/.test(source[cursor] ?? "")) {
    cursor += 1;
  }
  return cursor;
}

function hashIdentName(source: string, from: number): string {
  if (source[from] !== "#") {
    return "";
  }
  return readIdent(source, from + 1)?.name ?? "";
}

function firstStringLiteral(source: string, from: number, to: number): string | undefined {
  let cursor = from;
  while (cursor < to) {
    if (source[cursor] === '"') {
      const end = skipString(source, cursor);
      if (end > cursor + 1) {
        return source.slice(cursor + 1, end - 1);
      }
      return undefined;
    }
    cursor += 1;
  }
  return undefined;
}

function textStyleFromCode(
  source: string,
  from: number,
  to: number,
): "strong" | "em" | undefined {
  const code = source.slice(from, to);
  if (/weight:\s*(?:"bold"|'bold'|"black"|'black'|[7-9]00)/.test(code)) {
    return "strong";
  }
  if (/style:\s*(?:"italic"|'italic')/.test(code)) {
    return "em";
  }
  return undefined;
}

function matchLink(source: string, from: number, limit: number): LinkSpan | undefined {
  const scheme = source.startsWith("https://", from) ? "https://" : "http://";
  if (!source.startsWith(scheme, from)) return undefined;

  const start = from + scheme.length;
  let end = start;
  while (end < limit && !/[\s<>]/.test(source[end])) end++;
  while (end > start && /[.,;:!?)]/.test(source[end - 1])) end--;
  return end > start
    ? { kind: "link", from, to: end, href: source.slice(from, end) }
    : undefined;
}

function matchLabel(source: string, from: number): LabelSpan | undefined {
  if (source[from] !== "<") {
    return undefined;
  }
  const ident = readIdent(source, from + 1);
  if (!ident || source[ident.to] !== ">") {
    return undefined;
  }
  return {
    kind: "label",
    from,
    to: ident.to + 1,
    markOpen: { from, to: from + 1 },
    markClose: { from: ident.to, to: ident.to + 1 },
  };
}

function matchRef(source: string, from: number): RefSpan | undefined {
  if (source[from] !== "@") {
    return undefined;
  }
  const ident = readIdent(source, from + 1);
  if (!ident) {
    return undefined;
  }
  return { kind: "ref", from, to: ident.to };
}

function matchMarked(
  source: string,
  from: number,
  mark: string,
  kind: "strong" | "em",
): MarkedSpan | undefined {
  if (source[from] !== mark) {
    return undefined;
  }
  const afterOpen = from + 1;
  const close = findUnescaped(source, mark, afterOpen);
  if (close === undefined || close === afterOpen) {
    return undefined;
  }
  if (source.indexOf("\n", afterOpen) !== -1 && source.indexOf("\n", afterOpen) < close) {
    return undefined;
  }
  return {
    kind,
    from,
    to: close + 1,
    markOpen: { from, to: afterOpen },
    markClose: { from: close, to: close + 1 },
    children: parseInline(source, afterOpen, close),
  };
}

function findUnescaped(source: string, char: string, from: number): number | undefined {
  let cursor = from;
  while (cursor < source.length) {
    const escaped = escapeLength(source, cursor);
    if (escaped > 0) {
      cursor += escaped;
      continue;
    }
    if (source[cursor] === char) {
      return cursor;
    }
    if (source[cursor] === "\n") {
      return undefined;
    }
    cursor += 1;
  }
  return undefined;
}

/**
 * Returns the offset of the `]` closing a content block whose body starts at
 * `from`, or undefined when it never closes. Nested hashes are skipped
 * structurally (see `hashEnd`) instead of being parsed, which keeps deep
 * nesting linear per level rather than exponential.
 */
function findContentClose(source: string, from: number): number | undefined {
  let cursor = from;
  while (cursor < source.length) {
    const skipped = skipMarkupAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
      continue;
    }
    if (source[cursor] === "]") {
      return cursor;
    }
    cursor += 1;
  }
  return undefined;
}

/**
 * Returns the end of the escape, comment, raw, math, or hash starting at
 * `from`, or `from` itself when none starts there.
 */
function skipMarkupAtom(source: string, from: number): number {
  const escaped = escapeLength(source, from);
  if (escaped > 0) {
    return from + escaped;
  }
  const atom = matchComment(source, from) ?? matchRaw(source, from) ?? matchMath(source, from);
  if (atom) {
    return atom.to;
  }
  return hashEnd(source, from) ?? from;
}

/**
 * Returns the end offset of the hash expression at `from` without building
 * spans, mirroring the structure `matchHash` recognises.
 */
function hashEnd(source: string, from: number): number | undefined {
  if (source[from] !== "#" || from + 1 >= source.length) {
    return undefined;
  }
  const opener = source[from + 1];
  if (opener === "[") {
    return contentEnd(source, from + 1);
  }
  if (opener === "(" || opener === "{") {
    return consumeCodeBalanced(source, from + 1);
  }
  const ident = readIdent(source, from + 1);
  if (!ident) {
    return undefined;
  }
  let cursor = ident.to;
  while (source[cursor] === ".") {
    const field = readIdent(source, cursor + 1);
    if (!field) {
      break;
    }
    cursor = field.to;
  }
  if (STATEMENT_KEYWORDS.has(ident.name)) {
    return statementEnd(source, cursor);
  }
  const controlTo = CONTROL_KEYWORDS.has(ident.name) ? controlEnd(source, cursor) : undefined;
  if (controlTo !== undefined) {
    return controlTo;
  }
  if (source[cursor] === "(") {
    cursor = consumeCodeBalanced(source, cursor) ?? source.length;
  }
  if (source[cursor] === "[") {
    return contentEnd(source, cursor);
  }
  if (source[cursor] === "{") {
    return consumeCodeBalanced(source, cursor);
  }
  return cursor;
}

/**
 * Returns the offset just past the content block opened at `openAt`.
 */
function contentEnd(source: string, openAt: number): number {
  const closeAt = findContentClose(source, openAt + 1);
  return closeAt === undefined ? source.length : closeAt + 1;
}

/**
 * Returns where a `#let`/`#set`/... statement ends: the line end, skipping
 * balanced code and content blocks that may span lines.
 */
function statementEnd(source: string, from: number): number {
  let cursor = from;
  while (cursor < source.length && source[cursor] !== "\n") {
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
    } else if (source[cursor] === "(" || source[cursor] === "{") {
      cursor = consumeCodeBalanced(source, cursor) ?? source.length;
    } else if (source[cursor] === "[") {
      cursor = contentEnd(source, cursor);
    } else {
      cursor += 1;
    }
  }
  return cursor;
}

function consumeCodeBalanced(source: string, from: number): number | undefined {
  const open = source[from];
  const close = open === "(" ? ")" : open === "{" ? "}" : open === "[" ? "]" : undefined;
  if (!close) {
    return undefined;
  }
  let depth = 1;
  let cursor = from + 1;
  while (cursor < source.length) {
    const skipped = skipCodeAtom(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
      continue;
    }
    const char = source[cursor];
    if (char === open) {
      depth += 1;
    } else if (char === close) {
      depth -= 1;
      if (depth === 0) {
        return cursor + 1;
      }
    }
    cursor += 1;
  }
  return source.length;
}

function skipCodeAtom(source: string, from: number): number {
  const escaped = escapeLength(source, from);
  if (escaped > 0) {
    return from + escaped;
  }
  if (source[from] === '"') {
    return skipString(source, from);
  }
  if (source.startsWith("//", from)) {
    return lineEndAt(source, from);
  }
  if (source.startsWith("/*", from)) {
    const close = source.indexOf("*/", from + 2);
    return close === -1 ? source.length : close + 2;
  }
  if (source[from] === "`") {
    const raw = matchRaw(source, from);
    if (raw) {
      return raw.to;
    }
  }
  return from;
}

function skipString(source: string, from: number): number {
  let cursor = from + 1;
  while (cursor < source.length) {
    if (source[cursor] === "\\") {
      cursor += 2;
      continue;
    }
    if (source[cursor] === '"') {
      return cursor + 1;
    }
    cursor += 1;
  }
  return source.length;
}

function readIdent(source: string, from: number): { name: string; to: number } | undefined {
  if (from >= source.length || !isIdentStart(source, from)) {
    return undefined;
  }
  let cursor = from + identCharLength(source, from);
  while (cursor < source.length && isIdentContinue(source, cursor)) {
    cursor += identCharLength(source, cursor);
  }
  return { name: source.slice(from, cursor), to: cursor };
}

function isIdentStart(source: string, index: number): boolean {
  const char = source[index];
  if (char === "_") {
    return true;
  }
  return /\p{L}/u.test(char ?? "");
}

function isIdentContinue(source: string, index: number): boolean {
  const char = source[index];
  if (char === "_" || char === "-") {
    return true;
  }
  return /[\p{L}\p{N}]/u.test(char ?? "");
}

function identCharLength(source: string, index: number): number {
  const code = source.codePointAt(index);
  if (code === undefined) {
    return 1;
  }
  return code > 0xffff ? 2 : 1;
}

function escapeLength(source: string, from: number): number {
  if (source[from] !== "\\") {
    return 0;
  }
  if (source.startsWith("\\u{", from)) {
    const close = source.indexOf("}", from + 3);
    if (close !== -1) {
      return close + 1 - from;
    }
  }
  const next = source[from + 1];
  if (next !== undefined && MARKUP_ESCAPE.test(next)) {
    return 2;
  }
  return 0;
}
