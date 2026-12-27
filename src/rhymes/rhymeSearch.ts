import type { Lexicon, Pronunciation, RhymePoint } from "./sound";

export type Rhyme = { word: string; syllables: number; isPure: boolean };

const MAX_RHYMES = 100;

/** Prices in steps of the ranking; one step weighs as much as being half as frequent. */
const SYLLABLE_PRICE = 1.5;
const SIDE_STRESS_PRICE = 3;
const SAME_SYLLABLE_PRICE = 3;
/** Among the first few hundred words, being a little more frequent means nothing. */
const COMMON_RANK = 1000;

enum Quality {
  Pure,
  Rough,
  /** Sounds the same from the consonant on, as in "Rat" and "Rad". */
  Identical,
}

type Entry = { word: string; rank: number; point: RhymePoint; isSide: boolean };
type Match = Entry & { quality: Quality; price: number };

/** Finds rhymes for `word`, the best ones first. */
export type RhymeSearch = (word: string, withCrude: boolean) => Rhyme[];

/** Prepares the search in one language, for all words, crude ones too. */
export function createRhymeSearch(lexicon: Lexicon): RhymeSearch {
  const entries = entriesByRoughTail(lexicon);
  return (word, withCrude) => {
    const syllables = lexicon.syllables(word);
    const matches = lexicon
      .pronounce(word)
      .flatMap(pointsOf)
      .flatMap(({ point, isSide }) =>
        (entries.get(lexicon.roughTail(point.tail)) ?? [])
          .filter((entry) => (withCrude || !lexicon.isCrude(entry.word)) && roughSounds(entry.point, point) <= 1 && !isSameWord(word, point, entry))
          .map((entry) => match(entry, point, isSide, Math.abs(lexicon.syllables(entry.word) - syllables))),
      );
    return withoutRepeats(spreadOut(matches))
      .slice(0, MAX_RHYMES)
      .map((found) => ({
        word: found.word,
        syllables: lexicon.syllables(found.word),
        isPure: found.quality !== Quality.Rough,
      }));
  };
}

function entriesByRoughTail({ words, pronounce, roughTail }: Lexicon): Map<string, Entry[]> {
  const entries = new Map<string, Entry[]>();
  words.forEach((word, rank) => {
    for (const place of pronounce(word).flatMap(pointsOf)) {
      const key = roughTail(place.point.tail);
      const group = entries.get(key);
      const entry = { word, rank, ...place };
      if (group) {
        group.push(entry);
      } else {
        entries.set(key, [entry]);
      }
    }
  });
  return entries;
}

function pointsOf(pronunciation: Pronunciation): { point: RhymePoint; isSide: boolean }[] {
  return pronunciation.map((point, index) => ({ point, isSide: index > 0 }));
}

function match(entry: Entry, point: RhymePoint, isSide: boolean, syllableGap: number): Match {
  return {
    ...entry,
    quality: qualityOf(entry.point, point),
    price:
      Math.log2(COMMON_RANK + entry.rank) +
      SYLLABLE_PRICE * syllableGap +
      SIDE_STRESS_PRICE * (Number(isSide) + Number(entry.isSide)),
  };
}

function qualityOf(a: RhymePoint, b: RhymePoint): Quality {
  if (a.tail !== b.tail) {
    return Quality.Rough;
  }
  return a.onset === b.onset ? Quality.Identical : Quality.Pure;
}

/** How many sounds differ between two tails that are roughly alike. */
function roughSounds(a: RhymePoint, b: RhymePoint): number {
  return Array.from(a.tail).filter((sound, index) => sound !== b.tail[index]).length;
}

/**
 * Whether `entry` ends in the very word that is looked for, or in the same
 * part of a compound: "Haus", "Rathaus", and "Krankenhaus" do not rhyme.
 */
function isSameWord(word: string, point: RhymePoint, entry: Entry): boolean {
  const { onset, tail } = point;
  const shared = commonEnding(word.toLowerCase(), entry.word.toLowerCase());
  return (
    qualityOf(entry.point, point) === Quality.Identical &&
    shared >= Math.min(word.length, entry.word.length, onset.length + tail.length)
  );
}

function commonEnding(a: string, b: string): number {
  let length = 0;
  while (length < Math.min(a.length, b.length) && a.at(-1 - length) === b.at(-1 - length)) {
    length++;
  }
  return length;
}

/** Sorts by quality and price; "angefangen" makes room once "gefangen" is there. */
function spreadOut(matches: readonly Match[]): Match[] {
  const seen = new Map<string, number>();
  return [...matches]
    .sort(byQuality)
    .map((found) => {
      const syllable = `${found.point.onset} ${found.point.tail}`;
      const repeats = seen.get(syllable) ?? 0;
      seen.set(syllable, repeats + 1);
      return { ...found, price: found.price + SAME_SYLLABLE_PRICE * repeats };
    })
    .sort(byQuality);
}

function byQuality(a: Match, b: Match): number {
  return a.quality - b.quality || a.price - b.price;
}

/** Lists "Liebe" and "liebe", or a word with two pronunciations, once. */
function withoutRepeats(matches: readonly Match[]): Match[] {
  const seen = new Set<string>();
  return matches.filter(({ word }) => {
    const key = word.toLowerCase();
    return !seen.has(key) && seen.add(key);
  });
}
