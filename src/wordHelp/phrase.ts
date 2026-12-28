import type { SourceRange } from "../highlightRange";
import { lineAt, lineStartAt } from "../markdown/syntax/lineBounds";
import { wordsOf, type Word } from "../writing/words";

/** Longer phrases have no rhymes or synonyms of their own. */
export const MAX_PHRASE = 4;
/** What may stand between the words of a phrase: no line end, and no markup. */
const PHRASE_GAP = /^[ \t,;:.!?…–—-]+$/;

/**
 * The words a pick replaces: the selected ones, else the one at the caret; none
 * between words. `prose` is `text` with blanks for its markup.
 */
export function phraseAt(text: string, prose: string, selection: SourceRange): Word[] {
  return selectedPhrase(text, prose, selection) ?? wordAt(prose, selection.to);
}

/** The words of `prose` with a letter in them; `offset` is added to each position. */
export function spelledWords(prose: string, offset = 0): Word[] {
  return wordsOf(prose, offset).filter(({ text }) => /\p{L}/u.test(text));
}

/** The selected words, if they are few enough for one phrase and `text` has no markup between them. */
function selectedPhrase(text: string, prose: string, { from, to }: SourceRange): Word[] | undefined {
  const words = spelledWords(prose.slice(from, to), from);
  const isPhrase = words.slice(1).every((word, index) => PHRASE_GAP.test(text.slice(words[index].to, word.from)));
  return words.length > 0 && words.length <= MAX_PHRASE && isPhrase ? words : undefined;
}

/** The word at `caret` as a list, which is empty between words. */
function wordAt(prose: string, caret: number): Word[] {
  const start = lineStartAt(prose, caret);
  return spelledWords(lineAt(prose, start), start)
    .filter((word) => word.from <= caret && caret <= word.to)
    .slice(0, 1);
}
