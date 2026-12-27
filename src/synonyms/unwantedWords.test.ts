import { expect, it } from "vitest";
import { isCoarse, withoutUnwanted } from "../../scripts/synonyms-unwanted.mjs";
import german from "./data/de.txt?raw";
import english from "./data/en.txt?raw";

const LISTS = { de: german, en: english };
const LANGUAGES = ["de", "en"] as const;

/** Every meaning of a shipped list, read without the code of the app. */
function meaningsOf(language: "de" | "en") {
  return LISTS[language].trimEnd().split("\n").map((line) =>
    line.replace(/^[a-z]:/, "").split(";").map((term) => {
      const [word, note = ""] = term.split("|");
      return {
        text: word.replace(/^!?~?/, "").replace(/\^\d+$/, ""),
        note,
        isMarked: word.startsWith("!"),
        isSimilar: /^!?~/.test(word),
      };
    }),
  );
}

it.each(LANGUAGES)("ships no word that puts groups of people down in %s", (language) => {
  const unwanted = meaningsOf(language).flatMap((terms) => {
    const wanted = withoutUnwanted(terms, language);
    return terms.filter((term) => !wanted.includes(term));
  });
  expect(unwanted).toEqual([]);
});

it.each(LANGUAGES)("marks every crude word in %s", (language) => {
  const unmarked = meaningsOf(language).flat().filter(
    ({ text, note, isMarked }) => !isMarked && (isCoarse(text, language) || /(^|, )(derb|vulg.*)(,|$)/.test(note)),
  );
  expect(unmarked).toEqual([]);
});

it.each(LANGUAGES)("ships no brackets, gaps or line breaks as part of a word in %s", (language) => {
  const odd = meaningsOf(language).flat().filter(({ text }) => text === "" || /[()[\]{}<>…\r]|\.\./.test(text));
  expect(odd).toEqual([]);
});

it.each([
  ["de", ["Zigeuner", "Kanake", "Neger"]],
  ["en", ["nigger", "gypsy", "faggot"]],
] as const)("takes slurs out in %s", (language, words) => {
  expect(withoutUnwanted(words.map((text) => ({ text })), language).map(({ text }) => text)).toEqual([]);
});

it.each([
  ["de", ["Jude", "homosexuell", "Behinderung", "Muslim"]],
  ["en", ["Jew", "gay", "disabled", "Muslim"]],
] as const)("leaves neutral words in %s", (language, words) => {
  const terms = words.map((text) => ({ text }));
  expect(terms.flatMap((term) => withoutUnwanted([term], language))).toEqual(terms);
});
