import { sentenceRanges, type SourceRange } from "../highlightRange";
import { fillerRanges } from "./fillerWords";
import type { Language } from "./language";
import { repeatedRanges } from "./repeatedWords";
import { countWords, wordsOf } from "./words";

const LONG_SENTENCE_WORDS = 25;

export type StyleChecks = {
  fillerWords: boolean;
  repeatedWords: boolean;
  longSentences: boolean;
};

export type StyleMark = SourceRange & { check: keyof StyleChecks };

/**
 * Finds passages worth a second look in the given prose lines of `source`.
 * Every line stands alone, as a paragraph or a verse; only repeated words are
 * tracked across lines.
 */
export function styleMarks(
  source: string,
  lines: readonly SourceRange[],
  checks: StyleChecks,
  language: Language,
): StyleMark[] {
  const marked = (check: keyof StyleChecks, find: () => SourceRange[]): StyleMark[] =>
    checks[check] ? find().map((range) => ({ ...range, check })) : [];
  const sentences = lines.flatMap((line) => sentenceRanges(source, line));
  const text = ({ from, to }: SourceRange): string => source.slice(from, to);
  return [
    ...marked("fillerWords", () =>
      sentences.flatMap((sentence) => fillerRanges(text(sentence), sentence.from, language)),
    ),
    ...marked("repeatedWords", () =>
      repeatedRanges(lines.flatMap((line) => wordsOf(text(line), line.from))),
    ),
    ...marked("longSentences", () =>
      sentences
        .filter((sentence) => countWords(text(sentence)) > LONG_SENTENCE_WORDS)
        .map(({ from, to }) => ({ from, to: from + source.slice(from, to).trimEnd().length })),
    ),
  ];
}
