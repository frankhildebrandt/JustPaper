import { expect, it } from "vitest";
import { countWords, wordsOf } from "./words";

it("keeps a word with separate accents whole, at its place in the text", () => {
  const text = "ein Ma\u0308dchen lacht";
  expect(wordsOf(text)[1]).toEqual({ text: "Ma\u0308dchen", from: 4, to: 12 });
  expect(countWords(text)).toBe(3);
});
