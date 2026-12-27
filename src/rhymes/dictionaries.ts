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
 * Finds rhymes for `word` in the language of the text. A word that only the
 * other language knows is looked up there, and so is one without any rhyme.
 */
export async function findRhymes(word: string, language: Language, withCrude: boolean): Promise<Rhyme[]> {
  const own = await dictionary(language);
  const ownRhymes = own.rhymes(word, withCrude);
  if (own.has(word) && ownRhymes.length > 0) {
    return ownRhymes;
  }
  const other = await dictionary(language === "de" ? "en" : "de");
  const otherRhymes = other.has(word) || ownRhymes.length === 0 ? other.rhymes(word, withCrude) : [];
  return otherRhymes.length > 0 ? otherRhymes : ownRhymes;
}
