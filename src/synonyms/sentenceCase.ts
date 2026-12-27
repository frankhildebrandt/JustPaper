import type { SourceRange } from "../highlightRange";
import { listMarker } from "../markdown/listContinuation";
import { lineAt, lineStart } from "../wordHelp/phrase";

/** Nothing but quotes and the like since the start of the line or the end of a sentence. */
const SENTENCE_START = /(?:^|[.!?…:])[^\p{L}\p{N}]*$/u;

/**
 * Gives a word at the start of a sentence a capital, unless the writer began in
 * lower case there. `prose` is `text` with blanks for its markup.
 */
export function sentenceCase(word: string, text: string, prose: string, { from, to }: SourceRange): string {
  const start = lineStart(text, from);
  const before = prose.slice(start + listMarker(lineAt(text, start)).length, from);
  const replaced = prose.slice(from, to);
  const isCapital = SENTENCE_START.test(before) && !/^\p{Ll}/u.test(replaced);
  return isCapital ? word[0].toUpperCase() + word.slice(1) : word;
}
