import type { Language } from "./language";
import { wordsOf } from "./words";

const GERMAN_NUCLEUS = /aa|ai|au|äu|ay|ee|ei|eu|ey|ie|oo|[aeiouäöüy]/g;
const ENGLISH_NUCLEUS = /[aeiouy]+/g;

/**
 * Estimates the syllables of `line` from its vowel groups. That is close
 * enough to compare the lines of a verse; digits do not count.
 */
export function countSyllables(line: string, language: Language): number {
  return wordsOf(line)
    .flatMap(({ text }) => text.toLowerCase().split(/[^\p{L}]+/u))
    .filter((word) => word !== "")
    .reduce((sum, word) => sum + syllablesOf(word, language), 0);
}

function syllablesOf(word: string, language: Language): number {
  const nuclei =
    language === "de"
      ? word.replace(/qu/g, "q").replace(/^y(?=[aeiou])/, "").match(GERMAN_NUCLEUS)
      : withoutSilentE(word).match(ENGLISH_NUCLEUS);
  return Math.max(1, nuclei?.length ?? 0);
}

/** "time" and "loved" lose their last e; "table" and "wanted" keep it. */
function withoutSilentE(word: string): string {
  return word.replace(/(?<=[aeiouy][^aeiouy]+)(?<![^aeiouy]l)e$/, "").replace(/(?<=[^aeioutd])ed$/, "d");
}
