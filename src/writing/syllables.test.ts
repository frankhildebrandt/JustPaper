import { expect, it } from "vitest";
import { countSyllables } from "./syllables";

it.each([
  ["Über den Wolken", 5],
  ["Freiheit wohl grenzenlos sein", 7],
  ["Die Häuser, die Bäume", 6],
  ["Quelle 99", 2],
  ["", 0],
])("counts German syllables in %j", (line, count) => {
  expect(countSyllables(line, "de")).toBe(count);
});

it.each([
  ["All you need is love", 5],
  ["The table wanted time", 6],
  ["She loved the blue sky", 5],
])("counts English syllables in %j", (line, count) => {
  expect(countSyllables(line, "en")).toBe(count);
});
