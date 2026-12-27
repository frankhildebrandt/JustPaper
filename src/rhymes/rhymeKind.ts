import type { Lexicon, RhymePoint } from "./sound";

/** How two words rhyme, the best kind first. */
export enum RhymeKind {
  /** Pure, and the vowels in front of the stress agree as well. */
  PureChain,
  Pure,
  /** Two or more full vowels agree, whatever the consonants: "Millionär", "Billionen". */
  Chain,
  /** At most one sound differs a little: "Freude", "Weide". */
  Rough,
  /** The vowels agree: "Straße", "Tage". */
  Vowels,
  /** The same from the consonant on: "Rat", "Rad". */
  Identical,
}

/** A point with everything that comparing it needs, worked out once. */
export type Sound = RhymePoint & { rough: string; shape: string; vowels: string };

export function soundOf(point: RhymePoint, { roughTail, shape }: Lexicon): Sound {
  const tailShape = shape(point.tail);
  return { ...point, rough: roughTail(point.tail), shape: tailShape, vowels: tailShape.replace(/-/g, "") };
}

export function rhymeKind(a: Sound, b: Sound): RhymeKind | undefined {
  const isChain = chainLength(a, b) > 0;
  if (a.tail === b.tail) {
    return a.onset === b.onset ? RhymeKind.Identical : isChain ? RhymeKind.PureChain : RhymeKind.Pure;
  }
  if (isChain) {
    return RhymeKind.Chain;
  }
  if (a.rough === b.rough && differentSounds(a.tail, b.tail) === 1) {
    return RhymeKind.Rough;
  }
  return isVowelRhyme(a, b) ? RhymeKind.Vowels : undefined;
}

/** How many vowels in front of the rhyme agree; weak ones alone do not count. */
export function chainLength(a: Sound, b: Sound): number {
  if (a.vowels !== b.vowels) {
    return 0;
  }
  let length = 0;
  let full = 0;
  while (length < a.before.length && a.before.at(-1 - length) === b.before.at(-1 - length)) {
    length++;
    full = a.before.at(-length) === "@" ? full : length;
  }
  return full;
}

/** Without the same shape and length of the vowel, a vowel rhyme is hard to hear. */
function isVowelRhyme(a: Sound, b: Sound): boolean {
  return a.shape === b.shape && a.tail[0] === b.tail[0];
}

/** How many letters differ between two tails of the same length. */
function differentSounds(a: string, b: string): number {
  return Array.from(a).filter((sound, index) => sound !== b[index]).length;
}
