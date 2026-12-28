/** A word a form may come from; `kind` is the part of speech the rule is about. */
export type Base = { word: string; kind?: string };

/** An ending, and what the base has in its place. */
export type EndingRule = readonly [ending: string, replacement: string];

const SHORTEST_STEM = 2;

/** Applies each rule that fits the end of `word`. */
export function withEndings(word: string, rules: readonly EndingRule[]): string[] {
  return rules
    .filter(([ending]) => word.endsWith(ending) && word.length - ending.length >= SHORTEST_STEM)
    .map(([ending, replacement]) => word.slice(0, word.length - ending.length) + replacement);
}
