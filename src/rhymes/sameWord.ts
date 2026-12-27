import type { RhymePoint } from "./sound";

type Spoken = { word: string; sound: RhymePoint };

/**
 * Whether two words are too much alike to rhyme: other forms or spellings of
 * the same word, and compounds of it, as in "Haus", "Hause", "Rathaus", and
 * "Krankenhaus".
 */
export function isSameWord(a: Spoken, b: Spoken): boolean {
  const [short, long] = [spelling(a.word), spelling(b.word)].sort((one, other) => one.length - other.length);
  return short === long || isFormOf(short, long) || isCompoundOf(short, long) || endsAlike(a, b, short, long);
}

/** Writes "Spaß" as "spass", "colour" as "color", "theatre" as "theater", and "realise" as "realize". */
function spelling(word: string): string {
  return word
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/our/, "or")
    .replace(/(?<=[bt])re(?=s?$)/, "er")
    .replace(/is(?=e[ds]?$|ing$)/, "iz");
}

/** Whether `long` is `short` with an ending: "Nacht", "nachts". */
function isFormOf(short: string, long: string): boolean {
  return short.length > 2 && long.length - short.length <= 2 && long.startsWith(short);
}

/**
 * Whether `long` puts a syllable in front of `short`: "room", "bedroom". Words
 * that start with a vowel are left out, as "heart" is no compound of "art".
 */
function isCompoundOf(short: string, long: string): boolean {
  const front = long.slice(0, -short.length);
  return short.length > 2 && long.endsWith(short) && /^[^aeiouäöü]/.test(short) && /[aeiouyäöü]/.test(front);
}

/** Whether both end in the same letters and sounds, from the consonant in front of the rhyme on. */
function endsAlike(a: Spoken, b: Spoken, short: string, long: string): boolean {
  const { onset, tail } = a.sound;
  return (
    onset === b.sound.onset &&
    tail === b.sound.tail &&
    commonEnding(short, long) >= Math.min(short.length, onset.length + tail.length)
  );
}

function commonEnding(a: string, b: string): number {
  let length = 0;
  while (length < a.length && a.at(-1 - length) === b.at(-1 - length)) {
    length++;
  }
  return length;
}
