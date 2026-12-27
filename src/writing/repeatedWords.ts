import type { SourceRange } from "../highlightRange";
import type { Word } from "./words";

/** How many words later a repetition still stands out. */
const WINDOW = 30;
const MIN_LETTERS = 4;

/** Function words that repeat in every good text. */
const COMMON = new Set(
  (
    "aber alle allem allen aller alles auch beim damit dann dass deine deinen deiner denn dein diese " +
    "diesem diesen dieser dieses doch durch eine einem einen einer eines euch euer eure gegen habe " +
    "haben hatte hatten hier ihre ihrem ihren ihrer immer jede jedem jeden jeder jedes kann kein keine " +
    "keinen können mehr mein meine meinem meinen meiner mich muss müssen nach nicht nichts noch oder " +
    "ohne schon sein seine seinem seinen seiner sich sind soll sollen sondern über unser unsere unter " +
    "viel vom wenn werde werden wieder will wird wurde wurden zwischen " +
    "about after again been before being could does each every from have here into just like more most " +
    "much must only other over shall should some such than that their them then there these they this " +
    "those very want were what when where which while will with would your yours"
  ).split(" "),
);

/**
 * Finds words that return within a few words, both the first and the later
 * one. Only the exact form counts; short and function words are ignored.
 */
export function repeatedRanges(words: readonly Word[]): SourceRange[] {
  const lastIndex = new Map<string, number>();
  const repeated = new Set<number>();
  words.forEach(({ text }, index) => {
    const key = text.toLowerCase();
    if (text.length < MIN_LETTERS || COMMON.has(key)) {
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
