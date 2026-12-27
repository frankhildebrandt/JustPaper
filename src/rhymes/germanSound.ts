import { BARE_PREFIX, lastPart, PREFIX, type IsWord } from "./germanCompounds";
import { spokenStem, spokenWord } from "./germanExceptions";
import { soundsOf } from "./germanLetters";
import type { Pronunciation, RhymePoint } from "./sound";

const VOWEL = "[aeiouäöüAEIOUÖÜ123]";
const VOWELS = new RegExp(VOWEL);
const CONSONANT = /[^aeiouäöüAEIOUÄÖÜ123@]/g;
const LAST_VOWEL = new RegExp(`${VOWEL}(?!.*${VOWEL})`);
const ACCENTS: Record<string, string> = { á: "a", é: "e", í: "i", ó: "o", ú: "u" };

const WEAK_ENDING = /e(?:(?:[lr]?n|[lmrs])?(?:s?t|s|d)?s?)(?<!ent)$/;
const HEAVY_SUFFIX = /(?:[hk]1t|S'aft|bar|[sz]am|haft|tum|l'?os|mals?|werts)$/;
const LIGHT_SUFFIX = /(?:(?:ent)?lix'(?:s?t)?|uN'|liN'|ig(?:s?t)?|iS'|nis'?|in'?|[aiou]|i?um|us|or|is|as|os|ik)$/;
/** A light suffix with at least one syllable between it and the stress. */
const FAR_SUFFIX = new RegExp(`${VOWEL}.*(?:lix'|uN'|liN'|nis|in)$`);
const LONG_BEFORE = new RegExp(
  `^(?:ß|[^'](?:$|${VOWEL}|lix|bar|los|[sz]am|h1t|k1t|tum)|$|[bdg](?:s?t|s|d)(?:$|e)|[bdg][lrn]${VOWEL})`,
);

/** The consonants that can start a syllable together. */
const ONSET = /(?:S[pt][lr]?|S[lrmnw]|pf[lr]?|[bfgkp][lr]|[dt]r|[gk]n|[ck]w|[^aeiouäöüAEIOUÖÜ123])?$/;

/**
 * Finds where a German word can rhyme, from its spelling alone, for every way
 * to say it. `known` tells which lower-case forms exist, to take compounds
 * apart; `isWord` also minds upper and lower case.
 */
export function germanSounds(word: string, isWord: IsWord, known: IsWord): Pronunciation[] {
  const lower = word.toLowerCase();
  const isNoun = word !== lower;
  const head = lastPart(lower, known);
  const spoken = spokenWord(isNoun ? capitalized(head) : head);
  if (spoken) {
    return spoken.map((spelling) => behind(frontOf(lower, head), pointsOf(spelling, false)));
  }
  const stem = head.replace(PREFIX, "");
  const spelling = spokenStem(stem);
  return [behind(frontOf(lower, stem), pointsOf(spelling, !isNoun && isInflected(spelling, isWord)))];
}

/** Puts the vowels of the parts in front of the stressed one to each point. */
function behind(front: string, points: readonly RhymePoint[]): Pronunciation {
  const vowels = vowelsOf(soundsOf(front));
  const isWeak = BARE_PREFIX.test(front) || PREFIX.test(front);
  const before = isWeak ? `@${vowels.slice(1)}` : vowels;
  return points.map((point) => ({ ...point, before: before + point.before }));
}

function frontOf(word: string, end: string): string {
  return word.slice(0, word.length - end.length);
}

/**
 * The vowels of `sounds` without their length, and "-" for each consonant. An e
 * behind another vowel counts as weak, which only a few foreign words break.
 */
export function shapeOf(sounds: string): string {
  return sounds
    .replace(CONSONANT, "-")
    .toLowerCase()
    .replace(/(?<=[^-]-*)e/g, "@")
    .replace(/ä/g, "e");
}

function vowelsOf(sounds: string): string {
  return shapeOf(sounds.replace(/'/g, "")).replace(/-/g, "");
}

export function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** "holt" belongs to "holen", so its vowel stays long; "bunt" belongs to nothing. */
function isInflected(stem: string, isWord: IsWord): boolean {
  const root = stem.match(/^((?:qu|[^aeiouäöü])*[aeiouäöü](?:[lmnrfpk](?=s?t)|s(?=t$)))(?:s?t|te[nt]?|test)$/)?.[1];
  return root !== undefined && ["", "be", "ver", "ge"].some((prefix) => isWord(`${prefix}${root}en`));
}

function pointsOf(spelling: string, isLong: boolean): RhymePoint[] {
  const accent = spelling.search(/[áéíóú]/);
  if (accent >= 0) {
    const before = soundsOf(spelling.slice(0, accent));
    const after = soundsOf(ACCENTS[spelling[accent]] + spelling.slice(accent + 1));
    return [pointAt(before + after, before.length, false)];
  }
  const sounds = soundsOf(spelling);
  const stress = mainStress(sounds);
  const main = pointAt(sounds, stress, isLong);
  const side = sideStress(sounds, stress);
  return side ? [main, side] : [main];
}

/** The stress falls on the last vowel in front of all weak endings and suffixes. */
function mainStress(sounds: string): number {
  const ending = WEAK_ENDING.exec(sounds) ?? HEAVY_SUFFIX.exec(sounds) ?? LIGHT_SUFFIX.exec(sounds);
  const core = sounds.slice(0, ending?.index);
  return ending && LAST_VOWEL.test(core) ? mainStress(core) : Math.max(0, sounds.search(LAST_VOWEL));
}

/**
 * A heavy suffix such as -heit has a stress of its own, a light one only far
 * behind the main stress, as in "Schmetterling".
 */
function sideStress(sounds: string, main: number): RhymePoint | undefined {
  const heavy = HEAVY_SUFFIX.exec(sounds.replace(WEAK_ENDING, ""));
  if (heavy && heavy.index > main) {
    return pointAt(sounds, heavy.index + heavy[0].search(VOWELS), false);
  }
  return FAR_SUFFIX.test(sounds.slice(main + 1)) ? pointAt(`${sounds}'`, sounds.search(LAST_VOWEL), false) : undefined;
}

function pointAt(sounds: string, at: number, isLong: boolean): RhymePoint {
  const vowel = sounds.charAt(at);
  const rest = sounds.slice(at + 1);
  const isStretched = isLong || LONG_BEFORE.test(rest);
  return {
    before: vowelsOf(sounds.slice(0, at)),
    onset: ONSET.exec(sounds.slice(0, at).replace(/'/g, ""))![0],
    tail: (isStretched ? vowel.toUpperCase() : vowel).replace("Ä", "E").replace("ä", "e") + unstressed(rest),
  };
}

const HARDENED: Record<string, string> = { b: "p", d: "t", g: "k" };

/** Hardens final consonants and takes the length from the vowels behind the stress. */
function unstressed(rest: string): string {
  return rest
    .replace(/'/g, "")
    .replace(/ig(?=$|[^aeiouäöü123l])/g, "ix")
    .replace(/[bdg](?=$|[^aeiouäöüAEIOUÖÜ123lmnrwj]|lix|liN|nis|bar|los|zam)/g, (consonant) => HARDENED[consonant])
    .replace(/ß/g, "s")
    .replace(/ts/g, "c")
    .replace(/e/g, "@")
    .replace(/ä/g, "e")
    .replace(/[AEIOUÖÜ]/g, (vowel) => vowel.toLowerCase());
}
