import type { SourceRange } from "../highlightRange";
import type { Language } from "./language";

/** Words that can usually go without changing the meaning. */
const FILLERS: Record<Language, readonly string[]> = {
  de: [
    "absolut", "also", "anscheinend", "bekanntlich", "bloß", "durchaus", "eben", "echt",
    "eigentlich", "einfach", "eventuell", "ganz", "gar", "gewissermaßen", "grundsätzlich",
    "halt", "im grunde", "im prinzip", "irgendwie", "irgendwann", "irgendwo", "jedenfalls",
    "letzten endes", "letztendlich", "letztlich", "mal", "mehr oder weniger", "natürlich",
    "nämlich", "nun", "offenbar", "offensichtlich", "ohnehin", "praktisch", "prinzipiell",
    "quasi", "regelrecht", "relativ", "schlichtweg", "schon", "sehr", "selbstverständlich",
    "sicherlich", "sowieso", "sozusagen", "tatsächlich", "total", "überhaupt", "völlig",
    "vielleicht", "wirklich", "wohl", "ziemlich", "zweifellos",
  ],
  en: [
    "absolutely", "actually", "basically", "certainly", "clearly", "completely", "definitely",
    "essentially", "honestly", "in fact", "just", "kind of", "literally", "maybe", "obviously",
    "of course", "perhaps", "pretty much", "probably", "quite", "rather", "really", "seriously",
    "simply", "somehow", "somewhat", "sort of", "totally", "truly", "very", "you know",
  ],
};

const PATTERNS: Record<Language, RegExp> = {
  de: fillerPattern(FILLERS.de),
  en: fillerPattern(FILLERS.en),
};

function fillerPattern(fillers: readonly string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}-])(?:${fillers.join("|")})(?![\\p{L}\\p{N}-])`, "giu");
}

/**
 * Finds filler words in one sentence. A capital letter inside the sentence
 * marks a noun or a name, such as "der Halt", which is no filler.
 */
export function fillerRanges(sentence: string, offset: number, language: Language): SourceRange[] {
  const start = sentence.search(/\p{L}/u);
  return Array.from(sentence.matchAll(PATTERNS[language]))
    .filter((match) => match.index === start || !/^\p{Lu}/u.test(match[0]))
    .map((match) => ({ from: offset + match.index, to: offset + match.index + match[0].length }));
}
