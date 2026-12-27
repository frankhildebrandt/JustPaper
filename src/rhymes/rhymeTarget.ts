import type { SourceRange } from "../highlightRange";
import type { TextChange } from "../markdown/editor";
import { wordsOf, type Word } from "../writing/words";

/** The word to rhyme with, and the range a picked rhyme goes to. */
export type RhymeTarget = SourceRange & { word: string };

/**
 * Finds the word to rhyme with: the selected one, else the one at the caret,
 * and a rhyme takes its place. Between words it is the last word of the line of
 * text above, and a rhyme goes to the caret. `headings` holds the starts of the
 * lines that are no verse.
 */
export function rhymeTarget(text: string, selection: SourceRange, headings: readonly number[]): RhymeTarget {
  const caret = selection.to;
  const word = selectedWord(text, selection) ?? wordAt(text, caret);
  return word
    ? { word: word.text, from: word.from, to: word.to }
    : { word: lastWordAbove(text, caret, headings) ?? "", from: caret, to: caret };
}

/** Puts `rhyme` at the target, with a space where it would touch the text in front. */
export function rhymeChange(text: string, { from, to }: SourceRange, rhyme: string): Required<TextChange> {
  const isGlued = from === to && /[\p{L}\p{N}.,;:!?…)–—]$/u.test(text.slice(0, from));
  return { from, to, insert: isGlued ? ` ${rhyme}` : rhyme };
}

function selectedWord(text: string, { from, to }: SourceRange): Word | undefined {
  const words = wordsOf(text.slice(from, to), from).filter(hasLetter);
  return words.length === 1 && text.slice(from, to).trim() === words[0].text ? words[0] : undefined;
}

function wordAt(text: string, caret: number): Word | undefined {
  const start = lineStart(text, caret);
  return wordsOf(lineAt(text, start), start).find((word) => hasLetter(word) && word.from <= caret && caret <= word.to);
}

function lastWordAbove(text: string, caret: number, headings: readonly number[]): string | undefined {
  for (let start = lineStart(text, caret); start > 0; ) {
    start = lineStart(text, start - 1);
    const word = headings.includes(start) ? undefined : wordsOf(lineAt(text, start)).filter(hasLetter).at(-1);
    if (word) {
      return word.text;
    }
  }
  return undefined;
}

function lineStart(text: string, offset: number): number {
  return offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
}

function lineAt(text: string, start: number): string {
  const end = text.indexOf("\n", start);
  return text.slice(start, end < 0 ? undefined : end);
}

function hasLetter({ text }: Word): boolean {
  return /\p{L}/u.test(text);
}
