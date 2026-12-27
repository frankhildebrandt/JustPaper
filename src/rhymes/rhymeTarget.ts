import type { SourceRange } from "../highlightRange";
import type { TextChange } from "../markdown/editor";
import { isFunctionWord } from "../writing/functionWords";
import { wordsOf, type Word } from "../writing/words";

/** What to rhyme with, the likeliest first, and the range a picked rhyme goes to. */
export type RhymeTarget = SourceRange & { queries: readonly string[] };

/** Longer phrases have no rhymes of their own. */
export const MAX_PHRASE = 4;
/** What may stand between the words of a phrase: no line end, and no markup. */
const PHRASE_GAP = /^[ \t,;:.!?…–—-]+$/;

/**
 * Finds what to rhyme with. Selected words or the word at the caret come first,
 * and a rhyme takes their place; else it is the last word of the line of text
 * above, and a rhyme goes to the caret. For rhymes inside of a line, its words
 * in front of the caret follow, the nearest first. `prose` is `text` with blanks
 * for its markup, and `headings` holds the starts of the lines that are no verse.
 */
export function rhymeTarget(
  text: string,
  prose: string,
  selection: SourceRange,
  headings: readonly number[],
): RhymeTarget {
  const caret = selection.to;
  const replaced = selectedPhrase(text, prose, selection) ?? wordAt(prose, caret);
  const from = replaced[0]?.from ?? caret;
  const above = lastWordAbove(prose, from, headings);
  const before = wordsBefore(prose, from);
  const phrase = replaced.map((word) => word.text).join(" ");
  const queries = phrase === "" ? [above, ...before] : [phrase, ...before, above];
  return {
    from,
    to: replaced.at(-1)?.to ?? caret,
    queries: [...new Set(queries.flatMap((query) => query?.normalize() ?? []))],
  };
}

/** Puts `rhyme` at the target, apart from the words next to it; `caret` is right behind the rhyme. */
export function rhymeChange(
  text: string,
  { from, to }: SourceRange,
  rhyme: string,
): { change: Required<TextChange>; caret: number } {
  const isInsertion = from === to;
  const front = isInsertion && touchesWordInFront(text.slice(0, from)) ? " " : "";
  const back = isInsertion && touchesWordBehind(text.slice(to)) ? " " : "";
  return { change: { from, to, insert: front + rhyme + back }, caret: from + front.length + rhyme.length };
}

/** Whether a word ends right there, closing quotes and markup included. */
function touchesWordInFront(text: string): boolean {
  return /[\p{L}\p{N}]\S*$/u.test(text) && !/[([{„‚«‹]$/.test(text);
}

/** Whether a word starts right there, opening quotes and markup included. */
function touchesWordBehind(text: string): boolean {
  return /^\S*[\p{L}\p{N}]/u.test(text) && !/^[)\]}“”’»›.,;:!?…]/.test(text);
}

/** The selected words, if they are few enough for one phrase and `text` has no markup between them. */
function selectedPhrase(text: string, prose: string, { from, to }: SourceRange): Word[] | undefined {
  const words = verseWords(prose.slice(from, to), from);
  const isPhrase = words.slice(1).every((word, index) => PHRASE_GAP.test(text.slice(words[index].to, word.from)));
  return words.length > 0 && words.length <= MAX_PHRASE && isPhrase ? words : undefined;
}

/** The word at `caret` as a list, which is empty between words. */
function wordAt(prose: string, caret: number): Word[] {
  const start = lineStart(prose, caret);
  return verseWords(lineAt(prose, start), start)
    .filter((word) => word.from <= caret && caret <= word.to)
    .slice(0, 1);
}

/** The words of the line in front of `caret` that can carry a rhyme, backwards. */
function wordsBefore(prose: string, caret: number): string[] {
  return verseWords(prose.slice(lineStart(prose, caret), caret))
    .map(({ text }) => text)
    .filter((word) => !isFunctionWord(word))
    .reverse();
}

function lastWordAbove(prose: string, caret: number, headings: readonly number[]): string | undefined {
  for (let start = lineStart(prose, caret); start > 0; ) {
    start = lineStart(prose, start - 1);
    const word = headings.includes(start) ? undefined : verseWords(lineAt(prose, start)).at(-1);
    if (word) {
      return word.text;
    }
  }
  return undefined;
}

function verseWords(prose: string, offset = 0): Word[] {
  return wordsOf(prose, offset).filter(({ text }) => /\p{L}/u.test(text));
}

function lineStart(text: string, offset: number): number {
  return offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
}

function lineAt(text: string, start: number): string {
  const end = text.indexOf("\n", start);
  return text.slice(start, end < 0 ? undefined : end);
}
