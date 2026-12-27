import { expect, it } from "vitest";
import { isCrude, isSlur } from "../../scripts/rude-words.mjs";
import german from "./data/de.txt?raw";
import english from "./data/en.txt?raw";
import { readWordList } from "./wordList";

const LISTS = { de: readWordList(german), en: readWordList(english) };

it.each(["de", "en"] as const)("ships no slurs in the list %s and marks every crude word", (language) => {
  const { entries, isCrude: isMarked } = LISTS[language];
  const words = entries.map((entry) => entry.split(" ", 1)[0]);
  expect(words.filter((word) => isSlur(word, language))).toEqual([]);
  expect(words.filter((word) => isMarked(word) !== isCrude(word, language))).toEqual([]);
});

it.each([
  ["de", ["Kaffer", "Rothaut", "Mulattin", "Pfaffe", "Spacko", "Tucke"]],
  ["en", ["whitey", "mick", "shylock", "spaz", "trannies"]],
] as const)("counts words against groups of people as slurs in %s", (language, words) => {
  expect(words.filter((word) => !isSlur(word, language))).toEqual([]);
});

it.each([
  ["de", ["Kaffee", "Mond", "japsen", "Sauerkraut", "schwul", "jüdisch"]],
  ["en", ["white", "space", "pontiff", "mickey", "gay", "jewish"]],
] as const)("leaves neutral words alone in %s", (language, words) => {
  expect(words.filter((word) => isSlur(word, language))).toEqual([]);
});

it.each([
  ["de", ["poppen", "notgeil", "Pussys"]],
  ["en", ["crap", "crappy", "blowjob"]],
] as const)("marks words that count as crude among the synonyms too in %s", (language, words) => {
  expect(words.filter((word) => !LISTS[language].isCrude(word))).toEqual([]);
});
