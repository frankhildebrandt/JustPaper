export type Language = "de" | "en";

/** Frequent words that exist in only one of the two languages. */
const COMMON = {
  de: /(?<!\p{L})(?:der|die|das|und|ist|nicht|ich|ein|eine|zu|mit|auf|du|wir|es)(?!\p{L})/giu,
  en: /(?<!\p{L})(?:the|and|is|not|of|to|you|a|with|we|it|my|for|that)(?!\p{L})/giu,
};

/** Guesses whether `text` is German or English; German wins a tie. */
export function guessLanguage(text: string): Language {
  const hits = (language: Language): number => text.match(COMMON[language])?.length ?? 0;
  return hits("en") > hits("de") ? "en" : "de";
}

export function otherLanguage(language: Language): Language {
  return language === "de" ? "en" : "de";
}

/** Loads what a language needs once, when it is first asked for. */
export function oncePerLanguage<T>(loaders: Record<Language, () => Promise<T>>): (language: Language) => Promise<T> {
  const loaded = new Map<Language, Promise<T>>();
  return (language) => {
    const known = loaded.get(language) ?? loaders[language]();
    loaded.set(language, known);
    return known;
  };
}
