import { groupBy } from "../groupBy";
import { oncePerLanguage, otherLanguage, type Language } from "../writing/language";
import type { Base } from "./base";
import { foldWord, isSameSpelling, readMeanings, type Entry, type Meaning, type MeaningList } from "./meanings";

type Thesaurus = MeaningList & { basesOf: (word: string) => Base[] };

const thesaurus = oncePerLanguage<Thesaurus>({
  de: async () => {
    const [{ germanBases }, { default: list }] = await Promise.all([import("./germanBases"), import("./data/de.txt?raw")]);
    return { ...readMeanings(list), basesOf: germanBases };
  },
  en: async () => {
    const [{ englishBases }, { default: forms }, { default: list }] = await Promise.all([
      import("./englishBases"),
      import("./data/en-forms.txt?raw"),
      import("./data/en.txt?raw"),
    ]);
    return { ...readMeanings(list), basesOf: englishBases(forms) };
  },
});

/**
 * Finds the synonyms of a word in the language of the text, or in the other
 * one if only that knows the word. There is an entry for each word it can be,
 * in its base form: "Weine" leads to "Wein" and "weinen".
 */
export async function findSynonyms(query: string, language: Language, withCrude: boolean): Promise<Entry[]> {
  const own = entriesOf(await thesaurus(language), query, withCrude);
  return own.length > 0 ? own : entriesOf(await thesaurus(otherLanguage(language)), query, withCrude);
}

/**
 * The word as it is written comes first, then what it is a form of, then words
 * that only differ in case. Without any of the first two, a missing "e" may
 * hide the form, as in "ich geh".
 */
function entriesOf(thesaurus: Thesaurus, query: string, withCrude: boolean): Entry[] {
  const word = query.normalize().trim().replace(/\s+/g, " ");
  const sameLetters = thesaurus.entries(word);
  const asWritten = sameLetters.filter((entry) => isSameSpelling(entry.word, word));
  const bases = baseEntries(thesaurus, word, asWritten.length > 0);
  const found = asWritten.length + bases.length > 0 ? bases : baseEntries(thesaurus, `${word}e`, false);
  return merged([...asWritten, ...found, ...sameLetters])
    .map((entry) => ({ word: entry.word, meanings: choices(entry, query, withCrude) }))
    .filter(({ meanings }) => meanings.length > 0);
}

/** What the dictionary knows of the bases. A known word in lower case is no form of a noun. */
function baseEntries({ entries, basesOf }: Thesaurus, word: string, isKnown: boolean): Entry[] {
  const isNoNoun = isKnown && word === word.toLowerCase();
  return basesOf(word)
    .filter((base) => !isNoNoun || base.word === base.word.toLowerCase())
    .flatMap((base) => entries(base.word, base.kind).filter((entry) => isSameSpelling(entry.word, base.word)));
}

/** Joins the meanings of a word that several rules led to, as with the noun and the verb "walk". */
function merged(entries: readonly Entry[]): Entry[] {
  return [...groupBy(entries, ({ word }) => word)].map(([word, same]) => ({
    word,
    meanings: [...new Map(same.flatMap(({ meanings }) => meanings).map((meaning) => [textOf(meaning), meaning])).values()],
  }));
}

function textOf({ terms }: Meaning): string {
  return terms.map(({ text }) => text).join(";");
}

/** Leaves out the word itself, crude words, and meanings that then offer nothing new. */
function choices({ word, meanings }: Entry, query: string, withCrude: boolean): Meaning[] {
  const known = [foldWord(word), foldWord(query)];
  const seen: Set<string>[] = [];
  return meanings
    .map(({ terms }) => ({
      terms: terms.filter(({ text, isCrude }) => (withCrude || !isCrude) && !known.includes(foldWord(text))),
    }))
    .filter(({ terms }) => {
      const isNew = !seen.some((earlier) => terms.every(({ text }) => earlier.has(text)));
      seen.push(new Set(terms.map(({ text }) => text)));
      return terms.length > 0 && isNew;
    });
}
