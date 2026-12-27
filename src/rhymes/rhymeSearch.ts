import { isFunctionWord } from "../writing/functionWords";
import { chainLength, RhymeKind, rhymeKind, soundOf, type Sound } from "./rhymeKind";
import { isSameWord } from "./sameWord";
import type { Lexicon, RhymePoint } from "./sound";

export type Rhyme = { word: string; syllables: number; kind: RhymeKind };

/** Finds rhymes for one word or a phrase, the best ones first. */
export type RhymeSearch = (words: readonly string[], withCrude: boolean) => Rhyme[];

/** How many rhymes of each kind there is room for, so that none crowds out the others. */
const PLACES: Record<RhymeKind, number> = {
  [RhymeKind.PureChain]: 15,
  [RhymeKind.Pure]: 35,
  [RhymeKind.Chain]: 15,
  [RhymeKind.Rough]: 15,
  [RhymeKind.Vowels]: 15,
  [RhymeKind.Identical]: 5,
};

/** Prices in steps of the ranking; one step weighs as much as being half as frequent. */
const SYLLABLE_PRICE = 1.5;
const SIDE_STRESS_PRICE = 3;
const REPEATED_SOUND_PRICE = 3;
/** For every sound that one ending has more than the other. */
const SHAPE_PRICE = 1.5;
/** What every further vowel that agrees takes off. */
const CHAIN_DISCOUNT = 3;
/** Among the first few hundred words, being a little more frequent means nothing. */
const COMMON_RANK = 1000;

type Place = { sound: Sound; isSide: boolean };
type Entry = Place & { word: string; rank: number; syllables: number; isCrude: boolean };
type Match = Entry & { kind: RhymeKind; price: number };

/** Prepares the search in one language, for all words, crude ones too. */
export function createRhymeSearch(lexicon: Lexicon): RhymeSearch {
  const entries = entriesByVowels(lexicon);
  return (words, withCrude) => {
    const word = words.at(-1) ?? "";
    const phraseLength = words.reduce((sum, each) => sum + lexicon.syllables(each), 0);
    const syllableGap = ({ syllables }: Entry): number =>
      Math.min(Math.abs(syllables - phraseLength), Math.abs(syllables - lexicon.syllables(word)));
    const matches = placesOf(words, lexicon).flatMap((place) =>
      (entries.get(roughVowels(place.sound, lexicon)) ?? [])
        .filter((entry) => (withCrude || !entry.isCrude) && !isSameWord({ word, sound: place.sound }, entry))
        .flatMap((entry) => match(entry, place, syllableGap(entry))),
    );
    return bestOfEachKind(withoutRepeats(spreadOut(matches))).map((found) => ({
      word: found.word,
      syllables: found.syllables,
      kind: found.kind,
    }));
  };
}

function entriesByVowels(lexicon: Lexicon): Map<string, Entry[]> {
  const entries = new Map<string, Entry[]>();
  lexicon.words.forEach((word, rank) => {
    const facts = { word, rank, syllables: lexicon.syllables(word), isCrude: lexicon.isCrude(word) };
    for (const place of placesOf([word], lexicon)) {
      const key = roughVowels(place.sound, lexicon);
      const group = entries.get(key) ?? [];
      group.push({ ...facts, ...place });
      entries.set(key, group);
    }
  });
  return entries;
}

/** Where the last word can rhyme; the vowels of the words in front lead up to it. */
function placesOf(words: readonly string[], lexicon: Lexicon): Place[] {
  const lead = words.slice(0, -1).reduce((vowels, word) => vowels + allVowels(word, lexicon), "");
  return lexicon.pronounce(words.at(-1) ?? "").flatMap((points) =>
    points.map((point, index) => ({
      sound: soundOf({ ...point, before: lead + point.before }, lexicon),
      isSide: index > 0,
    })),
  );
}

function allVowels(word: string, lexicon: Lexicon): string {
  const point: RhymePoint | undefined = lexicon.pronounce(word)[0]?.[0];
  return point ? point.before + soundOf(point, lexicon).vowels : "";
}

function roughVowels({ rough }: Sound, lexicon: Lexicon): string {
  return lexicon.shape(rough).replace(/-/g, "");
}

/** Vowel rhymes only count for words with a meaning, of the same length, on the main stress. */
function match(entry: Entry, { sound, isSide }: Place, gap: number): Match[] {
  const kind = rhymeKind(entry.sound, sound);
  const isFarFetched =
    kind === RhymeKind.Vowels && (gap > 0 || isSide || entry.isSide || isFunctionWord(entry.word));
  if (kind === undefined || isFarFetched) {
    return [];
  }
  const price =
    Math.log2(COMMON_RANK + entry.rank) +
    SYLLABLE_PRICE * gap +
    SIDE_STRESS_PRICE * (Number(isSide) + Number(entry.isSide)) +
    SHAPE_PRICE * Math.abs(entry.sound.tail.length - sound.tail.length) -
    CHAIN_DISCOUNT * chainLength(entry.sound, sound);
  return [{ ...entry, kind, price }];
}

/** Sorts by kind and price; "angefangen" makes room once "gefangen" is there. */
function spreadOut(matches: readonly Match[]): Match[] {
  const seen = new Map<string, number>();
  return [...matches]
    .sort(byKind)
    .map((found) => {
      const sound = repeatedSound(found);
      const repeats = seen.get(sound) ?? 0;
      seen.set(sound, repeats + 1);
      return { ...found, price: found.price + REPEATED_SOUND_PRICE * repeats };
    })
    .sort(byKind);
}

/** Vowel rhymes shall differ in their consonants, all others in their syllable. */
function repeatedSound({ kind, sound }: Match): string {
  return kind === RhymeKind.Vowels ? `${kind} ${sound.tail}` : `${kind} ${sound.onset} ${sound.tail}`;
}

function byKind(a: Match, b: Match): number {
  return a.kind - b.kind || a.price - b.price;
}

/** Lists "Liebe" and "liebe", or a word with two pronunciations, once. */
function withoutRepeats(matches: readonly Match[]): Match[] {
  const seen = new Set<string>();
  return matches.filter(({ word }) => {
    const key = word.toLowerCase();
    return !seen.has(key) && seen.add(key);
  });
}

function bestOfEachKind(matches: readonly Match[]): Match[] {
  const taken = new Map<RhymeKind, number>();
  return matches.filter(({ kind }) => {
    const count = taken.get(kind) ?? 0;
    taken.set(kind, count + 1);
    return count < PLACES[kind];
  });
}
