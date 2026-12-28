import { oncePerLanguage, otherLanguage, type Language } from "../writing/language";
import { createRhymeSearch, type Rhyme, type RhymeSearch } from "./rhymeSearch";
import type { Lexicon } from "./sound";

/** Reads the word list of a language once, when it is first needed. */
export const lexiconOf = oncePerLanguage<Lexicon>({
  de: async () => {
    const [{ germanLexicon }, { default: list }] = await Promise.all([import("./german"), import("./data/de.txt?raw")]);
    return germanLexicon(list);
  },
  en: async () => {
    const [{ englishLexicon }, { default: list }] = await Promise.all([import("./english"), import("./data/en.txt?raw")]);
    return englishLexicon(list);
  },
});

type Dictionary = { has: (word: string) => boolean; rhymes: RhymeSearch };

const dictionary = oncePerLanguage<Dictionary>({
  de: async () => toDictionary(await lexiconOf("de")),
  en: async () => toDictionary(await lexiconOf("en")),
});

function toDictionary(lexicon: Lexicon): Dictionary {
  return { has: lexicon.has, rhymes: createRhymeSearch(lexicon) };
}

/** The rhymes, and the language they were found in. */
export type FoundRhymes = { language: Language; rhymes: readonly Rhyme[] };

/**
 * Finds rhymes for a word or phrase in the language of the text. Words that
 * only the other language knows are looked up there, and so are those without
 * any rhyme.
 */
export async function findRhymes(words: readonly string[], language: Language, withCrude: boolean): Promise<FoundRhymes> {
  const own = await dictionary(language);
  const found = { language, rhymes: own.rhymes(words, withCrude) };
  if (words.every(own.has) && found.rhymes.length > 0) {
    return found;
  }
  const elsewhere = otherLanguage(language);
  const other = await dictionary(elsewhere);
  const rhymes = words.every(other.has) || found.rhymes.length === 0 ? other.rhymes(words, withCrude) : [];
  return rhymes.length > 0 ? { language: elsewhere, rhymes } : found;
}
