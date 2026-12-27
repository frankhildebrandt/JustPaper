import { expect, it } from "vitest";
import { englishLexicon } from "./english";
import { germanLexicon } from "./german";
import { createRhymeSearch } from "./rhymeSearch";

const german = (...words: string[]) => createRhymeSearch(germanLexicon(words.join("\n")));
const wordsOf = (rhymes: ReturnType<ReturnType<typeof german>>) => rhymes.map(({ word }) => word);

it("ranks pure before rough and leaves words that sound the same to the end", () => {
  const search = german("leere", "Chöre", "Ehre", "Beere", "Lehre", "Irrlehre");
  expect(wordsOf(search("Lehre", false))).toEqual(["Ehre", "Beere", "Chöre", "leere"]);
});

it("prefers frequent words and the same number of syllables", () => {
  const rare = Array.from({ length: 5000 }, (_, index) => `wort${index}`);
  expect(wordsOf(german("Raum", ...rare, "Schaum")("Traum", false))).toEqual(["Raum", "Schaum"]);
  expect(wordsOf(german("versäumen", "räumen")("träumen", false))).toEqual(["räumen", "versäumen"]);
});

it("spreads out words with the same rhyming syllable", () => {
  const search = german("fangen", "anfangen", "auffangen", "klangen", "an", "auf");
  expect(wordsOf(search("bangen", false))).toEqual(["fangen", "klangen", "anfangen", "auffangen"]);
});

it("lists a word once, however it is spelled or said", () => {
  expect(wordsOf(german("liebe", "Liebe", "modern")("Triebe", false))).toEqual(["liebe"]);
  const search = createRhymeSearch(englishLexicon("fire f'IR f'Ir\nwire w'Ir w'IR\n"));
  expect(search("fire", false)).toEqual([{ word: "wire", syllables: 1, isPure: true }]);
});

it("rhymes English on the side stress too, but not on the o of tomorrow", () => {
  const search = createRhymeSearch(englishLexicon("light l'It\nkite k'It\nsatellite s'EtUl,It\nso s'X\ntomorrow tUm'Ar,X\n"));
  expect(wordsOf(search("kite", false))).toEqual(["light", "satellite"]);
  expect(wordsOf(search("so", false))).toEqual([]);
});
