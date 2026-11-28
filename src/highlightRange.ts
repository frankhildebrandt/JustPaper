import type { HighlightMode } from "./highlightMode";
import { parseMarkdown } from "./markdown/parse";
import { parseTypst } from "./typst/parse";

export type HeadlineLanguage = "markdown" | "typst";

export type SourceRange = {
  from: number;
  to: number;
};

export type SectionHeading = {
  level: number;
  from: number;
};

/** Supplies the document's headings; only called in headline mode. */
export type HeadingProvider = () => readonly SectionHeading[];

/**
 * Returns the in-focus source range for the caret, or undefined when
 * nothing should be dimmed.
 */
export function focusRange(
  source: string,
  caret: number,
  mode: HighlightMode,
  headings: HeadingProvider = () => headingsOf(source),
): SourceRange | undefined {
  if (mode === "none") {
    return undefined;
  }
  if (mode === "paragraph") {
    return rangeAtCaret(paragraphRanges(source), caret);
  }
  if (mode === "sentence") {
    const paragraph = rangeAtCaret(paragraphRanges(source), caret);
    return rangeAtCaret(sentenceRanges(source, paragraph), caret);
  }
  if (mode === "headline") {
    return headlineRange(source, caret, headings());
  }
  return undefined;
}

/**
 * Returns the ranges that should be muted for the caret and mode.
 */
export function dimRanges(
  source: string,
  caret: number,
  mode: HighlightMode,
  headings: HeadingProvider = () => headingsOf(source),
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
 * Splits source into blank-line paragraphs. Trailing separators belong
 * to the preceding paragraph.
 */
export function paragraphRanges(source: string): SourceRange[] {
  if (source.length === 0) {
    return [{ from: 0, to: 0 }];
  }

  const ranges: SourceRange[] = [];
  let start = 0;
  const separators = /\n\n+/g;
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
function sentenceRanges(source: string, paragraph: SourceRange): SourceRange[] {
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
function abbreviationPeriods(
  source: string,
  paragraph: SourceRange,
): Set<number> {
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
 * Returns the ATX heading that contains the caret, plus following
 * content until the next heading of the same or higher level.
 */
function headlineRange(
  source: string,
  caret: number,
  headings: readonly SectionHeading[],
): SourceRange | undefined {
  if (headings.length === 0) {
    return undefined;
  }

  const pos = Math.min(Math.max(caret, 0), source.length);
  let current: SectionHeading | undefined;
  for (const heading of headings) {
    if (heading.from <= pos) {
      current = heading;
    }
  }
  if (!current) {
    return undefined;
  }

  let sectionEnd = source.length;
  for (const heading of headings) {
    if (heading.from > current.from && heading.level <= current.level) {
      sectionEnd = heading.from;
      break;
    }
  }
  return { from: current.from, to: sectionEnd };
}

/**
 * Parses `source` and returns its headings. Editors pass their cached
 * parse instead; this serves one-off callers such as the textarea.
 */
export function headingsOf(
  source: string,
  language: HeadlineLanguage = "markdown",
): SectionHeading[] {
  const blocks =
    language === "typst" ? parseTypst(source) : parseMarkdown(source);
  return sectionHeadings(blocks);
}

/**
 * Picks the headings out of parsed markdown or Typst blocks.
 */
export function sectionHeadings(
  blocks: ReadonlyArray<{ kind: string; from: number; level?: number }>,
): SectionHeading[] {
  const headings: SectionHeading[] = [];
  for (const block of blocks) {
    if (block.kind === "heading" && block.level !== undefined) {
      headings.push({ level: block.level, from: block.from });
    }
  }
  return headings;
}

/**
 * Returns the index of the blank-line paragraph that contains the caret.
 */
export function activeParagraphIndex(source: string, caret: number): number {
  return indexAtCaret(paragraphRanges(source), caret);
}

function rangeAtCaret(ranges: SourceRange[], caret: number): SourceRange {
  return ranges[indexAtCaret(ranges, caret)];
}

function indexAtCaret(ranges: SourceRange[], caret: number): number {
  const pos = Math.min(Math.max(caret, 0), ranges[ranges.length - 1].to);
  for (let index = 0; index < ranges.length; index += 1) {
    if (pos < ranges[index].to) {
      return index;
    }
  }
  return ranges.length - 1;
}
