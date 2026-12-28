import type { SourceRange } from "../highlightRange";
import { lineAt, lineStartAt } from "../markdown/syntax/lineBounds";
import { phraseAt, spelledWords } from "../wordHelp/phrase";
import type { WordTarget } from "../wordHelp/wordHelp";
import { isFunctionWord } from "../writing/functionWords";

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
): WordTarget {
  const caret = selection.to;
  const replaced = phraseAt(text, prose, selection);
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

/** The words of the line in front of `caret` that can carry a rhyme, backwards. */
function wordsBefore(prose: string, caret: number): string[] {
  return spelledWords(prose.slice(lineStartAt(prose, caret), caret))
    .map(({ text }) => text)
    .filter((word) => !isFunctionWord(word))
    .reverse();
}

function lastWordAbove(prose: string, caret: number, headings: readonly number[]): string | undefined {
  for (let start = lineStartAt(prose, caret); start > 0; ) {
    start = lineStartAt(prose, start - 1);
    const word = headings.includes(start) ? undefined : spelledWords(lineAt(prose, start)).at(-1);
    if (word) {
      return word.text;
    }
  }
  return undefined;
}
