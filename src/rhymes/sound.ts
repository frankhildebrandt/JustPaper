/**
 * A place where a word can rhyme: the sounds from a stressed vowel to the end,
 * the consonants in front of that vowel, and all vowels before them. The
 * letters stand for sounds, not for spelling, one letter each; "@" is a vowel
 * too weak to be heard as a rhyme.
 */
export type RhymePoint = { before: string; onset: string; tail: string };

/** One way to say a word; the main stress comes first, a side stress may follow. */
export type Pronunciation = readonly RhymePoint[];

/** A language as the rhyme search sees it. */
export type Lexicon = {
  /** Every word, the most frequent first. */
  words: readonly string[];
  /** Whether a listed `word` is vulgar or an insult. */
  isCrude: (word: string) => boolean;
  /** Whether `word` is listed, in upper or lower case. */
  has: (word: string) => boolean;
  /** All ways to say `word`; none if the language cannot tell. */
  pronounce: (word: string) => readonly Pronunciation[];
  /** Maps tails that rhyme only roughly to the same text, letter by letter. */
  roughTail: (tail: string) => string;
  /** The vowels of a tail, written as in `before`, with "-" for each consonant. */
  shape: (tail: string) => string;
  syllables: (word: string) => number;
};
