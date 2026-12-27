/** A list with one entry per line; the entry starts with its word. */
export type WordList = { entries: readonly string[]; isCrude: (word: string) => boolean };

/** Takes off the "!" that scripts/rhyme-words.mjs puts in front of crude words. */
export function readWordList(list: string): WordList {
  const lines = list.trimEnd().split("\n");
  const crude = new Set(lines.filter(isMarked).map((line) => line.slice(1).split(" ", 1)[0]));
  return {
    entries: lines.map((line) => (isMarked(line) ? line.slice(1) : line)),
    isCrude: (word) => crude.has(word),
  };
}

function isMarked(line: string): boolean {
  return line.startsWith("!");
}
