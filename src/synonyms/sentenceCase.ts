import type { SourceRange } from "../highlightRange";
import { lineStart } from "../wordHelp/phrase";

/** Nothing but quotes and the like since the start of the line or the end of a sentence. */
const SENTENCE_START = /(?:^|[.!?…:])[^\p{L}\p{N}]*$/u;

/**
 * Gives a word at the start of a sentence a capital, unless the writer began in
 * lower case there. `prose` is the text with blanks for its markup.
 */
export function sentenceCase(word: string, prose: string, { from, to }: SourceRange): string {
  const before = prose.slice(lineStart(prose, from), from);
  const replaced = prose.slice(from, to);
  const isCapital = SENTENCE_START.test(before) && !/^\p{Ll}/u.test(replaced);
  return isCapital ? word[0].toUpperCase() + word.slice(1) : word;
}
