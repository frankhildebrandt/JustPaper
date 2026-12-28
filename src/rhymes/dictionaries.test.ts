import { expect, it } from "vitest";
import { countSyllables } from "../writing/syllables";
import { findRhymes } from "./dictionaries";
import { RhymeKind } from "./rhymeKind";

const rhymesFor = async (phrase: string, language: "de" | "en" = "de", withCrude = false) =>
  (await findRhymes(phrase.split(" "), language, withCrude)).rhymes;
const wordsFor = async (...asked: Parameters<typeof rhymesFor>) => (await rhymesFor(...asked)).map(({ word }) => word);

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
  ["Nacht", /^nachts$/i],
  ["Weg", /^weg$/i],
  ["Spaß", /^spa(?:ß|ss)$/i],
  ["Fuß", /fuß$/i],
  ["modern", /^modern$/i],
])("never offers %s itself or its compounds", async (word, same) => {
  expect((await wordsFor(word)).filter((rhyme) => same.test(rhyme))).toEqual([]);
});

it.each([
  ["Straße", "de"],
  ["Millionär", "de"],
  ["kalte Nacht", "de"],
  ["education", "en"],
] as const)("lists the kinds of rhymes for %s in order, with room for each", async (phrase, language) => {
  const kinds = (await rhymesFor(phrase, language)).map(({ kind }) => kind);
  expect(kinds).toEqual([...kinds].sort((a, b) => a - b));
  expect(kinds.length).toBeLessThanOrEqual(100);
  expect(new Set(kinds).size).toBeGreaterThan(2);
});

it.each([
  ["Straße", "de", RhymeKind.Vowels, ["Frage", "Name"]],
  ["Liebe", "de", RhymeKind.Vowels, ["spiele", "Kriege"]],
  ["night", "en", RhymeKind.Vowels, ["time", "life"]],
  ["Straßenlage", "de", RhymeKind.Chain, ["Marmelade", "Klapperschlange"]],
  ["Lebenslauf", "de", RhymeKind.Chain, ["Treppenhaus", "Lebensraum"]],
  ["kalte Nacht", "de", RhymeKind.PureChain, ["nachgedacht", "abgemacht"]],
  ["education", "en", RhymeKind.PureChain, ["reputation", "generation"]],
] as const)("finds for %s (%s) rhymes of the kind %i", async (phrase, language, kind, expected) => {
  const found = (await rhymesFor(phrase, language)).filter((rhyme) => rhyme.kind === kind);
  expect(found.map(({ word }) => word)).toEqual(expect.arrayContaining([...expected]));
});

it("offers as vowel rhymes only words with a meaning and as many syllables", async () => {
  const rhymes = (await rhymesFor("Liebe")).filter(({ kind }) => kind === RhymeKind.Vowels);
  expect(rhymes.every(({ syllables }) => syllables === 2)).toBe(true);
  expect(rhymes.map(({ word }) => word)).not.toContain("diese");
});

it("prefers the same number of syllables", async () => {
  const [first] = await rhymesFor("Sonnenschein");
  expect(first.syllables).toBe(countSyllables("Sonnenschein", "de"));
});

it.each([
  ["what", "what"], ["which", "which"], ["while", "while"], ["where", "where"], ["white", "white"],
  ["theater", "theatre"], ["theatre", "theater"], ["colour", "color"], ["color", "colour"],
  ["room", "bedroom"], ["bedroom", "room"], ["what’s", "what's"], ["where’d", "where'd"],
])("does not rhyme %s with %s", async (word, same) => {
  expect(await wordsFor(word, "en")).not.toContain(same);
});

it.each(["it's", "he's", "that's"])("knows the short form %s, also among German text", async (word) => {
  expect(await wordsFor(word, "de")).toEqual(await wordsFor(word, "en"));
});

it("does not rhyme Paradies with the unstressed end of Zombies", async () => {
  expect(await wordsFor("Paradies")).not.toContain("Zombies");
});

it("finds the light in a compound", async () => {
  expect(await wordsFor("Straßenlicht")).toEqual(expect.arrayContaining(["nicht", "Pflicht"]));
});

it("tells the language the rhymes were found in", async () => {
  expect((await findRhymes(["sunshine"], "de", false)).language).toBe("en");
  expect((await findRhymes(["Nacht"], "de", false)).language).toBe("de");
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
