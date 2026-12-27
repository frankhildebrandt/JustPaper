/** Marks belong to the letter in front of them, as in "a" with its dots written apart. */
const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;

export type Word = { text: string; from: number; to: number };

/** The words of `text` with their positions; `offset` is added to each. */
export function wordsOf(text: string, offset = 0): Word[] {
  return Array.from(text.matchAll(WORD), (match) => ({
    text: match[0],
    from: offset + match.index,
    to: offset + match.index + match[0].length,
  }));
}

export function countWords(text: string): number {
  return text.match(WORD)?.length ?? 0;
}
