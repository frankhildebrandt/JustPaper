import type { Language } from "../writing/language";
import { createRhymeSearch, type Rhyme, type RhymeSearch } from "./rhymeSearch";
import type { Lexicon } from "./sound";

type Dictionary = { has: (word: string) => boolean; rhymes: RhymeSearch };

const LOADERS: Record<Language, () => Promise<Lexicon>> = {
  de: async () => {
    const [{ germanLexicon }, { default: list }] = await Promise.all([import("./german"), import("./data/de.txt?raw")]);
    return germanLexicon(list);
  },
  en: async () => {
    const [{ englishLexicon }, { default: list }] = await Promise.all([import("./english"), import("./data/en.txt?raw")]);
    return englishLexicon(list);
  },
};

const loaded = new Map<Language, Promise<Dictionary>>();

/** Reads the word list of a language once, when it is first needed. */
function dictionary(language: Language): Promise<Dictionary> {
  const known = loaded.get(language) ?? LOADERS[language]().then(toDictionary);
  loaded.set(language, known);
  return known;
}

function toDictionary(lexicon: Lexicon): Dictionary {
  return { has: lexicon.has, rhymes: createRhymeSearch(lexicon) };
}

/**
 * Finds rhymes for a word or phrase in the language of the text. Words that
 * only the other language knows are looked up there, and so are those without
 * any rhyme.
 */
export async function findRhymes(words: readonly string[], language: Language, withCrude: boolean): Promise<Rhyme[]> {
  const own = await dictionary(language);
  const ownRhymes = own.rhymes(words, withCrude);
  if (words.every(own.has) && ownRhymes.length > 0) {
    return ownRhymes;
  }
  const other = await dictionary(language === "de" ? "en" : "de");
  const otherRhymes = words.every(other.has) || ownRhymes.length === 0 ? other.rhymes(words, withCrude) : [];
  return otherRhymes.length > 0 ? otherRhymes : ownRhymes;
}
