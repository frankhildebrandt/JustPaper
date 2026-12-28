import { expect, it } from "vitest";
import type { Language } from "../writing/language";
import { findSynonyms } from "./thesaurus";

const find = (word: string, language: Language = "de", withCrude = false) => findSynonyms(word, language, withCrude);

/** The base forms a word is looked up under. */
async function bases(word: string, language: Language = "de"): Promise<string[]> {
  return (await find(word, language)).map((entry) => entry.word);
}

async function terms(word: string, language: Language = "de", withCrude = false) {
  return (await find(word, language, withCrude)).flatMap(({ meanings }) => meanings.flatMap((meaning) => meaning.terms));
}

it("groups the synonyms by meaning, the likeliest first", async () => {
  const [{ word, meanings }, ...others] = await find("Haus");
  expect([word, others]).toEqual(["Haus", []]);
  expect(meanings[0].terms.map(({ text }) => text)).toContain("Heim");
  expect(meanings[1].terms.map(({ text }) => text)).toContain("Familie");
});

it.each(["Haus", "schön", "gehen", "Weine", "Freude"])("repeats neither the word nor any other in a meaning of %s", async (query) => {
  for (const { word, meanings } of await find(query)) {
    for (const { terms } of meanings) {
      const texts = terms.map(({ text }) => text);
      expect(texts).not.toHaveLength(0);
      expect(texts).not.toContain(word);
      expect(new Set(texts).size).toBe(texts.length);
    }
  }
});

it.each([
  ["Häuser", ["Haus"]],
  ["ging", ["gehen"]],
  ["geh", ["gehen"]],
  ["verging", ["vergehen"]],
  ["aufgemacht", ["aufgemacht", "aufmachen"]],
  ["aufzumachen", ["aufmachen"]],
  ["schönsten", ["schön"]],
  ["dunklen", ["dunkel"]],
  ["Mütter", ["Mutter"]],
  ["Weine", ["Wein", "weinen"]],
  ["lauf", ["laufen", "Lauf"]],
  ["Strasse", ["Straße"]],
  ["Strassen", ["Straße"]],
  ["süsser", ["süß"]],
  ["schliesst", ["schließen"]],
])("finds the German form %s under %j", async (form, expected) => {
  expect((await bases(form)).slice(0, expected.length)).toEqual(expected);
});

it.each([
  ["schönsten", "schon"],
  ["Straße", "stressen"],
  ["Haus", "hausen"],
])("does not take %s for a form of %s", async (form, base) => {
  expect(await bases(form)).not.toContain(base);
});

it.each([
  ["went", "go"],
  ["children", "child"],
  ["happier", "happy"],
  ["running", "run"],
  ["stories", "story"],
  ["children’s", "child"],
  ["women's", "woman"],
  ["friends'", "friend"],
])("finds the English form %s under %s", async (form, base) => {
  expect(await bases(form, "en")).toContain(base);
});

it("changes the language only if the other one alone knows the word", async () => {
  expect(await bases("children", "de")).toContain("child");
  expect(await bases("Häuser", "en")).toEqual(["Haus"]);
  expect(await find("Xyzzyq")).toEqual([]);
});

it.each(["constructor", "__proto__", "toString", "hasOwnProperty"])("takes %s for a word like any other", async (word) => {
  expect(await find(word, "de")).toEqual(await find(word, "en"));
});

it("finds an English word that is also a name in JavaScript", async () => {
  expect((await terms("constructor")).map(({ text }) => text)).toContain("builder");
});

it("keeps notes and what stands in brackets apart from the word", async () => {
  expect(await terms("Haus")).toContainEqual(expect.objectContaining({ text: "Hütte", note: "ugs." }));
  expect(await terms("gehen")).toContainEqual(expect.objectContaining({ text: "hinbegeben", note: "sich …" }));
});

it("finds crude words only if they are wanted", async () => {
  expect((await terms("Hintern")).some(({ isCrude }) => isCrude)).toBe(false);
  expect((await terms("Hintern", "de", true)).map(({ text }) => text)).toContain("Arsch");
});
