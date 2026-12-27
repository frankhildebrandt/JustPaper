import { expect, it } from "vitest";
import { germanLexicon } from "./german";

/** The rules look up parts of compounds and the verbs of inflected forms. */
const { pronounce, roughTail } = germanLexicon(
  "Regen Sterne Rat Haus Blume Topf hören stören Weg weg Sucht sucht Sonne Schein Heim sehnen".replaceAll(" ", "\n"),
);
const tails = (word: string): string[] => pronounce(word).flat().map(({ tail }) => tail);
const rhymes = (a: string, b: string): boolean => tails(a).some((tail) => tails(b).includes(tail));

it.each([
  ["Herz", "Schmerz"], ["Herz", "März"], ["Nacht", "Macht"], ["Liebe", "Triebe"], ["Rad", "Rat"], ["Tag", "lag"],
  ["Lied", "zieht"], ["mir", "ihr"], ["Meer", "sehr"], ["Meer", "Bär"], ["Leute", "Häute"], ["Mai", "frei"],
  ["Hände", "Ende"], ["Blick", "Tick"], ["Stadt", "satt"], ["Straße", "Maße"], ["Hass", "Fass"],
  ["hört", "stört"], ["gesungen", "Lungen"], ["verloren", "geboren"], ["erzählen", "quälen"], ["Musik", "Krieg"],
  ["Sternenregen", "legen"], ["Sonnenschein", "allein"], ["Freiheit", "Zeit"], ["Einsamkeit", "weit"],
  ["Melodie", "nie"], ["Natur", "Uhr"], ["Heimweg", "Steg"], ["hinweg", "Dreck"], ["Sehnsucht", "Flucht"], ["Sucht", "Flucht"],
])("rhymes %s with %s", (a, b) => {
  expect(rhymes(a, b)).toBe(true);
});

it.each([
  ["Weg", "weg"], ["Straße", "Gasse"], ["Nacht", "nackt"], ["Buch", "Bruch"], ["Sucht", "sucht"], ["Rose", "Bosse"],
  ["Leben", "Lebens"], ["Regen", "Regal"], ["Abend", "Verband"], ["Wein", "Bim"], ["wohnen", "Wonnen"],
  ["Geschichte", "ermöglichte"], ["nicht", "verwirklicht"], ["Herz", "vorwärts"], ["fliegen", "gestrigen"],
])("keeps %s and %s apart", (a, b) => {
  expect(rhymes(a, b)).toBe(false);
});

it("knows both ways to say modern", () => {
  expect(rhymes("modern", "Stern")).toBe(true);
  expect(rhymes("modern", "lodern")).toBe(true);
  expect(rhymes("lodern", "Stern")).toBe(false);
});

it.each([
  ["Freude", "Weide"], ["Glück", "Blick"], ["schön", "gehn"], ["Straße", "Klasse"], ["Leiden", "leiten"],
])("counts %s and %s as a rough rhyme only", (a, b) => {
  expect(rhymes(a, b)).toBe(false);
  expect(roughTail(tails(a)[0])).toBe(roughTail(tails(b)[0]));
});

it("tells the vowels in front of the rhyme", () => {
  const before = (word: string) => pronounce(word)[0][0].before;
  expect(["Regen", "Regentopf", "gesungen", "Millionär", "allein", "Musik"].map(before)).toEqual(
    ["", "e@", "@", "iio", "a", "u"],
  );
});

it("tells the consonants in front of the rhyme", () => {
  const onset = (word: string) => pronounce(word)[0][0].onset;
  expect(["Rathaus", "Blumentopf", "erinnern", "Straße", "allein"].map(onset)).toEqual(["h", "t", "", "Str", "l"]);
});

it.each(["", "-", "MP3", "geht's", "42", "Ö", "hmm", "Ångström", "constructor"])("takes %j without failing", (word) => {
  expect(() => pronounce(word)).not.toThrow();
});
