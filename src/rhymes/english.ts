import type { Lexicon, Pronunciation, RhymePoint } from "./sound";
import { readWordList } from "./wordList";

const LAST_VOWEL = /[A-Z](?=[^A-Z]*$)/;
const OPEN_O = /[A-Z][^A-Z]*,X$/;
/** Vowels that lose their sound without a stress, as in "the", "her", and "its". */
const WEAK = /(?<![',])[URJ]/g;
/** The consonants that can start a syllable together. */
const ONSET = /(?:s[ptk][rlwy]?|s[mnlwf]|a[rl]|[pbkgf][rly]|[tdo][rw]|[kgh]w|[hmnv]y|[^A-Z])?$/;

/** Sounds that singers rhyme with each other: stops, hissing sounds, and nasals. */
const FAMILIES: Record<string, string> = {
  p: "t", k: "t", c: "t", b: "t", d: "t", g: "t", j: "t",
  f: "s", o: "s", a: "s", v: "s", x: "s", z: "s", e: "s",
  m: "n", q: "n",
};

/**
 * Reads the English list, one word per line with its sounds as
 * scripts/rhyme-words.mjs encodes them: "tonight tUn'It".
 */
export function englishLexicon(list: string): Lexicon {
  const { entries: lines, isCrude } = readWordList(list);
  const entries = lines.map((line) => line.split(" "));
  const sounds = new Map(entries.map(([word, ...spoken]) => [word.toLowerCase(), spoken]));
  const soundsOf = (word: string): readonly string[] => sounds.get(word.toLowerCase().replace("’", "'")) ?? [];
  return {
    words: entries.map(([word]) => word),
    isCrude,
    has: (word) => soundsOf(word).length > 0,
    pronounce: (word) => stressedOnes(soundsOf(word)).map(pronunciationOf),
    roughTail: (tail) =>
      tail
        .replace(/^O(?!r)/, "A")
        .replace(/r(?=[A-Z])/g, "l")
        .replace(/[a-z]/g, (sound) => FAMILIES[sound] ?? sound),
    shape: (tail) => tail.replace(/[^A-Z]/g, "-").replace(/(?<=.)[URJ]/g, "@"),
    syllables: (word) => soundsOf(word)[0]?.match(/[A-Z]/g)?.length ?? 0,
  };
}

/** Leaves out the swallowed "um" for "I'm", as long as there is a stressed way to say it. */
function stressedOnes(spoken: readonly string[]): readonly string[] {
  const stressed = spoken.filter((sounds) => sounds.includes("'"));
  return stressed.length > 0 ? stressed : spoken;
}

/** The main stress and a later side stress; the o of "tomorrow" is none. */
function pronunciationOf(sounds: string): Pronunciation {
  const main = sounds.indexOf("'") + 1 || sounds.search(LAST_VOWEL);
  const side = sounds.lastIndexOf(",") + 1;
  const points = [pointAt(sounds, main)];
  return side > main && !OPEN_O.test(sounds) ? [...points, pointAt(sounds, side)] : points;
}

function pointAt(sounds: string, at: number): RhymePoint {
  const plain = (part: string): string => part.replace(/[',]/g, "");
  return {
    before: sounds.slice(0, at).replace(WEAK, "@").replace(/[^A-Z@]/g, ""),
    onset: ONSET.exec(plain(sounds.slice(0, at)))![0],
    tail: sounds[at] + plain(sounds.slice(at + 1)).replace(/J(?!q)/g, "U"),
  };
}
