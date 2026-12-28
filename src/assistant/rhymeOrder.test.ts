import { expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../settings";
import { parseScheme, rhymeOrder, type RhymeOptions } from "./rhymeOrder";

const order = (options: Partial<RhymeOptions>): string => rhymeOrder({ ...DEFAULT_SETTINGS, ...options });

it.each([
  ["aabba", "AABBA"],
  [" AbCb ", "ABCB"],
  ["Z", "Z"],
  ["ABCDEFGHIJKLMNOP", "ABCDEFGHIJKLMNOP"],
])("takes %j for a scheme", (text, scheme) => {
  expect(parseScheme(text)).toBe(scheme);
});

it.each(["", "  ", "AB AB", "AABB1", "ÄÄBB", "ß", "A-B", "ABCDEFGHIJKLMNOPQ", "A\nB"])("refuses %j", (text) => {
  expect(parseScheme(text)).toBeUndefined();
});

it.each<[Partial<RhymeOptions>, string]>([
  [{ rhymeScheme: "" }, "- Rhyme scheme: keep the one the passage already has. If it has none, pick the one that fits it best"],
  [{ rhymeScheme: "ABBA" }, "- Rhyme scheme: ABBA, one letter for each line."],
  [{ innerRhymes: true }, "- Inner rhymes: yes."],
  [{ innerRhymes: false }, "- Inner rhymes: no. Only the line endings rhyme."],
  [{ rhymeSyllables: 1 }, "- Rhyming syllables: exactly 1 in every end rhyme. Count from the stressed vowel"],
  [{ rhymeSyllables: 2 }, "- Rhyming syllables: exactly 2 in every end rhyme. Count from the stressed vowel"],
  [{ rhymeSyllables: 3 }, "- Rhyming syllables: exactly 3 in every end rhyme. Count from the stressed vowel"],
  [{ rhymeSyllables: 4 }, "- Rhyming syllables: 4 or more in every end rhyme. Count from the stressed vowel"],
  [{ rhymePurity: "pure" }, "- Purity: pure rhymes only."],
  [{ rhymePurity: "rough" }, "- Purity: pure and rough rhymes."],
  [{ rhymePurity: "vowels" }, "- Purity: pure rhymes, rough ones, and those that share only their vowels"],
])("orders %j", (options, sentence) => {
  expect(order(options)).toContain(sentence);
});

it.each(["A", "AB", "ABC"])("goes on with the same rhymes when no letter of %s comes twice", (rhymeScheme) => {
  const sentences = order({ rhymeScheme });
  expect(sentences).toContain(`- Rhyme scheme: ${rhymeScheme}, one letter for each line. Go through it at least twice, always with the same rhymes`);
  expect(sentences).not.toContain("without a rhyme");
  expect(sentences).not.toContain("new rhymes");
});

it.each(["AABB", "ABCB", "AA"])("starts %s over with new rhymes and leaves single letters without one", (rhymeScheme) => {
  const sentences = order({ rhymeScheme });
  expect(sentences).toContain("a letter that appears only once stands for a line without a rhyme");
  expect(sentences).toContain("start the scheme over with new rhymes");
});
