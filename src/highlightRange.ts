import type { HighlightMode } from "./highlightMode";
import { parseMarkdown, type Block } from "./markdown/parse";
import { lineEndAt, lineStartAt } from "./markdown/syntax/lineBounds";
import type { Block as TypstBlock } from "./typst/parse";

export type SourceRange = {
  from: number;
  to: number;
};

/** Whether two ranges overlap or meet. */
export function touches(a: SourceRange, b: SourceRange): boolean {
  return a.from <= b.to && b.from <= a.to;
}

export type SectionHeading = {
  level: number;
  from: number;
};

/** Supplies the document's headings; only called in headline mode. */
type HeadingProvider = () => readonly SectionHeading[];

/**
 * Returns the in-focus source range for the caret, or undefined when
 * nothing should be dimmed.
 */
export function focusRange(
  source: string,
  caret: number,
  mode: HighlightMode,
  headings?: HeadingProvider,
): SourceRange | undefined {
  if (mode === "none") return undefined;
  if (mode === "headline") {
    const outline = headings ? headings() : sectionHeadings(parseMarkdown(source));
    return headlineRange(source, caret, outline);
  }
  if (mode === "line") {
    return { from: lineStartAt(source, caret), to: lineEndAt(source, caret) };
  }
  const paragraph = rangeAtCaret(paragraphRanges(source), caret);
  return mode === "paragraph"
    ? paragraph
    : rangeAtCaret(sentenceRanges(source, paragraph), caret);
}

/**
 * Returns the ranges that should be muted for the caret and mode.
 */
export function dimRanges(
  source: string,
  caret: number,
  mode: HighlightMode,
  headings?: HeadingProvider,
): SourceRange[] {
  const focus = focusRange(source, caret, mode, headings);
  if (!focus || (focus.from <= 0 && focus.to >= source.length)) {
    return [];
  }
  const ranges: SourceRange[] = [];
  if (focus.from > 0) {
    ranges.push({ from: 0, to: focus.from });
  }
  if (focus.to < source.length) {
    ranges.push({ from: focus.to, to: source.length });
  }
  return ranges;
}

/**
 * Splits source into blank-line paragraphs. A line of spaces or tabs is
 * blank, too. Trailing separators belong to the preceding paragraph.
 */
export function paragraphRanges(source: string): SourceRange[] {
  if (source.length === 0) {
    return [{ from: 0, to: 0 }];
  }

  const ranges: SourceRange[] = [];
  let start = 0;
  const separators = /\n(?:[^\S\n]*\n)+/g;
  let match = separators.exec(source);
  while (match) {
    ranges.push({ from: start, to: match.index + match[0].length });
    start = match.index + match[0].length;
    match = separators.exec(source);
  }
  if (start < source.length || ranges.length === 0) {
    ranges.push({ from: start, to: source.length });
  }
  return ranges;
}

const SENTENCE_END = /[.?!\u2026]/;
const NOT_SENTENCE_END =
  /(^|[^\p{L}])(z\. ?b\.|d\. ?h\.|u\. ?a\.|bzw\.|ca\.|usw\.|dr\.|nr\.|s\.)/giu;

/**
 * Splits a paragraph into sentences. A sentence ends at `.`, `?`, `!` or `…`
 * followed by whitespace, or at a terminator whose remainder to the paragraph
 * end is only whitespace. Periods of common German abbreviations never end
 * a sentence.
 */
export function sentenceRanges(source: string, paragraph: SourceRange): SourceRange[] {
  const ranges: SourceRange[] = [];
  const protectedEnds = abbreviationPeriods(source, paragraph);
  let start = paragraph.from;
  for (let index = paragraph.from; index < paragraph.to; index += 1) {
    if (!SENTENCE_END.test(source[index]) || protectedEnds.has(index)) {
      continue;
    }
    const after = index + 1;
    if (source.slice(after, paragraph.to).trim() === "") {
      ranges.push({ from: start, to: paragraph.to });
      start = paragraph.to;
      break;
    }
    if (/\s/.test(source[after])) {
      ranges.push({ from: start, to: after + 1 });
      start = after + 1;
    }
  }
  if (start < paragraph.to) {
    ranges.push({ from: start, to: paragraph.to });
  }
  if (ranges.length === 0) {
    return [paragraph];
  }
  return ranges;
}

/**
 * Returns offsets of periods that belong to abbreviations like "z. B.".
 */
function abbreviationPeriods(source: string, paragraph: SourceRange): Set<number> {
  const text = source.slice(paragraph.from, paragraph.to);
  const periods = new Set<number>();
  for (const match of text.matchAll(NOT_SENTENCE_END)) {
    const [, lead, abbreviation] = match;
    const from = paragraph.from + (match.index ?? 0) + lead.length;
    for (let offset = 0; offset < abbreviation.length; offset += 1) {
      if (abbreviation[offset] === ".") {
        periods.add(from + offset);
      }
    }
  }
  return periods;
}

/**
 * Returns the section that contains the caret, plus following
 * content until the next heading of the same or higher level.
 */
function headlineRange(
  source: string,
  caret: number,
  headings: readonly SectionHeading[],
): SourceRange | undefined {
  const pos = Math.min(Math.max(caret, 0), source.length);
  let current: SectionHeading | undefined;
  for (const heading of headings) {
    if (heading.from <= pos) {
      current = heading;
    } else if (!current) {
      return undefined;
    } else if (heading.level <= current.level) {
      return { from: current.from, to: heading.from };
    }
  }
  return current && { from: current.from, to: source.length };
}

/**
 * Picks the headings out of parsed markdown or Typst blocks.
 */
export function sectionHeadings(blocks: readonly (Block | TypstBlock)[]): SectionHeading[] {
  const headings: SectionHeading[] = [];
  for (const block of blocks) {
    if (block.kind === "heading") {
      headings.push({ level: block.level, from: block.from });
    }
  }
  return headings;
}

function rangeAtCaret(ranges: SourceRange[], caret: number): SourceRange {
  return ranges[indexAtCaret(ranges, caret)];
}

/** First range ending after the caret. EOF belongs to the final range. */
export function indexAtCaret(ranges: readonly SourceRange[], caret: number): number {
  let first = 0;
  let last = ranges.length - 1;
  while (first < last) {
    const mid = Math.floor((first + last) / 2);
    if (ranges[mid].to <= caret) first = mid + 1;
    else last = mid;
  }
  return first;
}
