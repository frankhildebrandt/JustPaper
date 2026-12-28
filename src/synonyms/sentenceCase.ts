import type { SourceRange } from "../highlightRange";
import { listMarker } from "../markdown/listContinuation";
import { lineAt, lineStartAt } from "../markdown/syntax/lineBounds";

/** Nothing but quotes and the like since the start of the line or the end of a sentence. */
const SENTENCE_START = /(?:^|[.!?…:])[^\p{L}\p{N}]*$/u;

/**
 * Gives a word at the start of a sentence a capital, unless the writer began in
 * lower case there. `prose` is `text` with blanks for its markup.
 */
export function sentenceCase(word: string, text: string, prose: string, { from, to }: SourceRange): string {
  const isCapital = startsSentence(text, prose, from) && !/^\p{Ll}/u.test(prose.slice(from, to));
  return isCapital ? word[0].toUpperCase() + word.slice(1) : word;
}

/** Whether a word at `from` is the first of a sentence, a line, or a list item. */
export function startsSentence(text: string, prose: string, from: number): boolean {
  const start = lineStartAt(text, from);
  return SENTENCE_START.test(prose.slice(start + listMarker(lineAt(text, start)).length, from));
}
