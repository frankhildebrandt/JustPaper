import { isFunctionWord } from "../writing/functionWords";
import { RhymeKind, rhymeKind } from "./rhymeKind";
import type { Place } from "./rhymeSearch";
import { isSameWord } from "./sameWord";

/** How many lines apart two line endings, or any other words, still sound together. */
const END_REACH = 4;
const INNER_REACH = 1;

/** Comes after every rhyme: a repeated word only follows into a group. */
const REPEAT = RhymeKind.Vowels + 1;

/** A word of a stanza that may rhyme. */
export type VerseWord = {
  text: string;
  line: number;
  endsLine: boolean;
  /** Where it can rhyme, for each language that is asked about it. */
  places: readonly (readonly Place[])[];
};

type Pair<Word> = { words: readonly [Word, Word]; rank: number };
/** The founders decide what fits in; `words` holds all members in reading order. */
type Group<Word> = { founders: readonly Word[]; words: Word[] };

export type RhymingWord<Word> = { word: Word; isRough: boolean };

/**
 * Sorts the words of a stanza, given in reading order, into groups that rhyme.
 * The best rhymes found the groups; any other word has to rhyme with both
 * founders, so a group never drifts from sound to sound. The groups come in
 * the order in which they start to rhyme, which a new last line leaves alone.
 */
export function rhymeGroups<Word extends VerseWord>(words: readonly Word[]): RhymingWord<Word>[][] {
  const groups: Group<Word>[] = [];
  const groupOf = new Map<Word, Group<Word>>();
  const fits = (word: Word, group: Group<Word>, rank: number): boolean =>
    groupOf.has(word) ? groupOf.get(word) === group : rankIn(group, word) <= rank;

  for (const { words: pair, rank } of pairsIn(words)) {
    let group = groups.find((known) => pair.every((word) => fits(word, known, rank)));
    if (!group && rank < REPEAT && !pair.some((word) => groupOf.has(word))) {
      group = { founders: pair, words: [] };
      groups.push(group);
    }
    if (group) {
      groupOf.set(pair[0], group).set(pair[1], group);
    }
  }

  const started: Group<Word>[] = [];
  for (const word of words) {
    const group = groupOf.get(word);
    if (group?.words.push(word) === 2) {
      started.push(group);
    }
  }
  return started.map((group) =>
    group.words.map((word) => ({ word, isRough: rankIn(group, word) > RhymeKind.Chain })),
  );
}

/** All pairs near enough to be heard together, the best rhymes first and the closest of them. */
function pairsIn<Word extends VerseWord>(words: readonly Word[]): Pair<Word>[] {
  const pairs: Pair<Word>[] = [];
  words.forEach((a, index) => {
    for (const b of words.slice(index + 1)) {
      if (b.line - a.line > END_REACH) {
        break;
      }
      const rank = isNear(a, b) ? pairRank(a, b) : undefined;
      if (rank !== undefined) {
        pairs.push({ words: [a, b], rank });
      }
    }
  });
  const distance = ({ words: [a, b] }: Pair<Word>): number => b.line - a.line;
  return pairs.sort((a, b) => a.rank - b.rank || distance(a) - distance(b));
}

function isNear(a: VerseWord, b: VerseWord): boolean {
  return b.line - a.line <= (a.endsLine && b.endsLine ? END_REACH : INNER_REACH);
}

/** Within a line, sharing the vowels alone is too little. */
function pairRank(a: VerseWord, b: VerseWord): number | undefined {
  const kind = isSameWord(a.text, b.text) ? undefined : kindOf(a, b);
  if (kind === undefined) {
    return soundsAlike(a, b) ? REPEAT : undefined;
  }
  return kind === RhymeKind.Vowels && !(a.endsLine && b.endsLine) ? undefined : withoutChain(kind);
}

/** How well `word` rhymes with the founder it fits worse. */
function rankIn({ founders }: Group<VerseWord>, word: VerseWord): number {
  return Math.max(
    ...founders.map((founder) =>
      soundsAlike(word, founder) ? RhymeKind.Pure : withoutChain(kindOf(word, founder) ?? Infinity),
    ),
  );
}

/** A pure rhyme over several syllables belongs together with every other pure one. */
function withoutChain(kind: number): number {
  return Math.max(kind, RhymeKind.Pure);
}

/** The best rhyme of two words; vowel rhymes need a meaning and the main stress. */
function kindOf(a: VerseWord, b: VerseWord): RhymeKind | undefined {
  const isWeak = isFunctionWord(a.text) || isFunctionWord(b.text);
  const kinds = placePairs(a, b)
    .map(([one, other]) => ({ kind: rhymeKind(one.sound, other.sound), isSide: one.isSide || other.isSide }))
    .filter(({ kind, isSide }) => kind !== undefined && !(kind === RhymeKind.Vowels && (isSide || isWeak)))
    .map(({ kind }) => kind!);
  return kinds.length > 0 ? Math.min(...kinds) : undefined;
}

/** Whether two words end the same from the stressed vowel on, as one repeated does. */
function soundsAlike(a: VerseWord, b: VerseWord): boolean {
  return placePairs(a, b).some(([one, other]) => one.sound.tail === other.sound.tail);
}

function placePairs(a: VerseWord, b: VerseWord): [Place, Place][] {
  return a.places.flatMap((places, language) =>
    places.flatMap((one) => b.places[language].map((other): [Place, Place] => [one, other])),
  );
}
