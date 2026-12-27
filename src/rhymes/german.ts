import { countSyllables } from "../writing/syllables";
import { spokenWord } from "./germanExceptions";
import { capitalized, germanSounds, shapeOf } from "./germanSound";
import type { Lexicon } from "./sound";
import { readWordList } from "./wordList";

/** Sounds that German verse rhymes with each other: ü and i, ö and e, eu and ei, soft and hard. */
const ROUGH: Record<string, string> = {
  ü: "i", Ü: "i", ö: "e", Ö: "e", "3": "1", A: "a", E: "e", I: "i", O: "o", U: "u",
  b: "p", d: "t", g: "k", z: "s", w: "f",
};

/** Reads the German list, one word per line; how a word sounds follows from its spelling. */
export function germanLexicon(list: string): Lexicon {
  const { entries: words, isCrude } = readWordList(list);
  const listed = new Set(words);
  const forms = new Set(words.map((word) => word.toLowerCase()));
  const isListed = (word: string): boolean => listed.has(word);
  const isForm = (word: string): boolean => forms.has(word);
  return {
    words,
    isCrude,
    has: (word) => forms.has(word.toLowerCase()),
    pronounce: (word) => germanSounds(asListed(lettersOf(word), isListed), isListed, isForm),
    roughTail: (tail) => tail.replace(/./g, (sound) => ROUGH[sound] ?? sound),
    shape: shapeOf,
    syllables: (word) => countSyllables(word, "de"),
  };
}

/** "Geht's" sounds like "gehts", and digits have no sound here. */
function lettersOf(word: string): string {
  return word.replace(/[^\p{L}]/gu, "");
}

/** Finds "Straße" for a typed "straße" and "gegangen" for one at the start of a line. */
function asListed(word: string, isListed: (word: string) => boolean): string {
  const lower = word.toLowerCase();
  return [word, lower, capitalized(lower)].find((form) => isListed(form) || spokenWord(form)) ?? word;
}
