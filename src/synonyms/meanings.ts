import { groupBy } from "../groupBy";

/** A word of a meaning; `note` tells where it fits or what it needs around it, as in "geh." and "sich …". */
export type Term = { text: string; note: string; isCrude: boolean };

export type Meaning = { terms: readonly Term[] };

/** The meanings of one spelling, the likeliest first. */
export type Entry = { word: string; meanings: readonly Meaning[] };

export type MeaningList = {
  /** Every spelling of `word`, as in "Morgen" and "morgen"; `kind` is a part of speech of the English list. */
  entries: (word: string, kind?: string) => Entry[];
};

type ListedTerm = Term & { rank: number; isSimilar: boolean };

const WORD_TO_FIND = /(?:^(?:[a-z]:)?|;)!?([^;|^~!]+)/g;
const TERM = /^(!?)(~?)([^|^]+)(?:\^(\d+))?(?:\|(.*))?$/;

/** Reads a list of scripts/synonyms.mjs, which describes its lines. Only the words asked for are taken apart. */
export function readMeanings(list: string): MeaningList {
  const lines = list.trimEnd().split("\n");
  const linesOf = indexed(lines);

  return {
    entries: (word, kind = "") => {
      const key = foldWord(word);
      const found = (linesOf.get(key) ?? [])
        .map((number) => lines[number])
        .filter((line) => line.startsWith(kind))
        .map(termsOf)
        .flatMap((terms) => {
          const own = terms.find((term) => !term.isSimilar && foldWord(term.text) === key);
          return own ? [{ own, terms }] : [];
        });
      return [...groupBy(found, ({ own }) => own.text)].map(([spelling, meanings]) => ({
        word: spelling,
        meanings: meanings.sort((a, b) => a.own.rank - b.own.rank),
      }));
    },
  };
}

/** Writes a word the way the index does, without the difference between "ß" and "ss". */
export function foldWord(word: string): string {
  return withoutSharpS(word.normalize().trim().toLowerCase()).replaceAll("’", "'").replace(/\s+/g, " ");
}

/** Whether two words are spelled the same, apart from "ß" and "ss"; capitals count. */
export function isSameSpelling(a: string, b: string): boolean {
  return withoutSharpS(a) === withoutSharpS(b);
}

function withoutSharpS(word: string): string {
  return word.replaceAll("ß", "ss");
}

/** The numbers of the lines each word stands in; similar words are not to be found. */
function indexed(lines: readonly string[]): Map<string, number[]> {
  const index = new Map<string, number[]>();
  lines.forEach((line, number) => {
    for (const [, word] of withoutSharpS(line.toLowerCase()).matchAll(WORD_TO_FIND)) {
      const numbers = index.get(word);
      if (numbers) {
        numbers.push(number);
      } else {
        index.set(word, [number]);
      }
    }
  });
  return index;
}

function termsOf(line: string): ListedTerm[] {
  return line
    .replace(/^[a-z]:/, "")
    .split(";")
    .map((term) => {
      const [, crude, similar, text, rank = "1", note = ""] = TERM.exec(term)!;
      return { text, note, isCrude: crude !== "", isSimilar: similar !== "", rank: Number(rank) };
    });
}
