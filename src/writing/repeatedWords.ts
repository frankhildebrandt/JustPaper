import type { SourceRange } from "../highlightRange";
import { isFunctionWord } from "./functionWords";
import type { Word } from "./words";

/** How many words later a repetition still stands out. */
const WINDOW = 30;
const MIN_LETTERS = 4;

/**
 * Finds words that return within a few words, both the first and the later
 * one. Only the exact form counts; short and function words are ignored.
 */
export function repeatedRanges(words: readonly Word[]): SourceRange[] {
  const lastIndex = new Map<string, number>();
  const repeated = new Set<number>();
  words.forEach(({ text }, index) => {
    const key = text.toLowerCase();
    if (text.length < MIN_LETTERS || isFunctionWord(key)) {
      return;
    }
    const previous = lastIndex.get(key);
    if (previous !== undefined && index - previous <= WINDOW) {
      repeated.add(previous).add(index);
    }
    lastIndex.set(key, index);
  });
  return [...repeated].map((index) => ({ from: words[index].from, to: words[index].to }));
}
