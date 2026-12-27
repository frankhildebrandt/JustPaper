import { expect, it } from "vitest";
import { countSyllables } from "../writing/syllables";
import { findRhymes } from "./dictionaries";

const wordsFor = async (word: string, language: "de" | "en" = "de", withCrude = false) =>
  (await findRhymes(word, language, withCrude)).map((rhyme) => rhyme.word);

it.each([
  ["Herz", ["Schmerz", "Scherz", "März"]],
  ["Nacht", ["macht", "lacht", "gedacht"]],
  ["Liebe", ["Diebe", "Triebe", "bliebe"]],
  ["Leben", ["geben", "schweben", "neben"]],
  ["Regen", ["gegen", "Segen", "bewegen"]],
  ["Freiheit", ["Zeit", "bereit", "Streit"]],
  ["Sternenregen", ["dagegen", "gegen"]],
  ["Schmetterling", ["ging", "Ding"]],
])("offers good rhymes for %s early", async (word, expected) => {
  expect((await wordsFor(word)).slice(0, 40)).toEqual(expect.arrayContaining(expected));
});

it.each([
  ["fire", ["desire", "higher", "wire"]],
  ["night", ["light", "right", "fight"]],
  ["love", ["above", "dove", "enough"]],
  ["heart", ["start", "apart", "dark"]],
  ["tomorrow", ["sorrow", "borrow", "follow"]],
  ["don’t", ["won't"]],
])("offers good rhymes for %s early", async (word, expected) => {
  expect((await wordsFor(word, "en")).slice(0, 40)).toEqual(expect.arrayContaining(expected));
});

it.each([
  ["Haus", /(?<!durc)haus$/i],
  ["Rathaus", /(?<!durc)haus$/i],
  ["Leben", /(?<!k)leben$/i],
  ["Liebe", /^(?:vor)?liebe$/i],
  ["Straße", /straße$/i],
  ["modern", /^modern$/i],
])("never offers %s itself or its compounds", async (word, same) => {
  expect((await wordsFor(word)).filter((rhyme) => same.test(rhyme))).toEqual([]);
});

it("lists pure rhymes first, then rough ones, and no more than a hundred", async () => {
  const rhymes = await findRhymes("Straße", "de", false);
  const firstRough = rhymes.findIndex(({ isPure }) => !isPure);
  expect(firstRough).toBeGreaterThan(0);
  expect(rhymes.slice(firstRough).every(({ isPure }) => !isPure)).toBe(true);
  expect(await wordsFor("sein")).toHaveLength(100);
});

it("prefers the same number of syllables", async () => {
  const [first] = await findRhymes("Sonnenschein", "de", false);
  expect(first.syllables).toBe(countSyllables("Sonnenschein", "de"));
});

it("looks in the other language for words the text's own does not know", async () => {
  expect(await wordsFor("night", "de")).toContain("light");
  expect(await wordsFor("Nacht", "en")).toContain("macht");
});

it("finds rhymes for typed words in any case and for words nobody listed", async () => {
  expect(await wordsFor("straße")).toEqual(await wordsFor("Straße"));
  expect(await wordsFor("Mondscheinregen")).toContain("gegen");
});

it.each([
  ["Barsch", "de", "Arsch"],
  ["Schmotze", "de", "Kotze"],
  ["hit", "en", "shit"],
  ["glitch", "en", "bitch"],
] as const)("offers crude rhymes for %s only when asked to", async (word, language, crude) => {
  expect(await wordsFor(word, language)).not.toContain(crude);
  expect(await wordsFor(word, language, true)).toContain(crude);
});

it.each([
  ["Scheiße", "de", "Reise"],
  ["shit", "en", "bit"],
] as const)("finds decent rhymes for %s without offering crude ones", async (word, language, decent) => {
  expect(await wordsFor(word, language)).toContain(decent);
});
