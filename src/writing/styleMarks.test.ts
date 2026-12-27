import { expect, it } from "vitest";
import { guessLanguage } from "./language";
import { styleMarks, type StyleChecks } from "./styleMarks";

const OFF: StyleChecks = { fillerWords: false, repeatedWords: false, longSentences: false };

function marked(source: string, check: keyof StyleChecks): string[] {
  const lines = [...source.matchAll(/.+/g)].map(({ index, 0: text }) => ({
    from: index,
    to: index + text.length,
  }));
  return styleMarks(source, lines, { ...OFF, [check]: true }, guessLanguage(source)).map(
    ({ from, to }) => source.slice(from, to),
  );
}

it("marks filler words and phrases but no nouns or parts of words", () => {
  expect(marked("Eigentlich ist das im Grunde halt gut. Der Halt ist ganzheitlich.", "fillerWords")).toEqual([
    "Eigentlich",
    "im Grunde",
    "halt",
  ]);
  expect(marked("It is actually kind of nice, and I also like it.", "fillerWords")).toEqual([
    "actually",
    "kind of",
  ]);
});

it("marks nearby repetitions across lines and ignores function words and distant ones", () => {
  expect(marked("Der Regen fällt.\nAuch der Regen, aber aber.", "repeatedWords").sort()).toEqual([
    "Regen",
    "Regen",
  ]);
  const gap = Array.from({ length: 40 }, (_, i) => `n${i}`).join(" ");
  expect(marked(`Regen ${gap} Regen`, "repeatedWords")).toEqual([]);
});

it("marks only the sentence that is too long", () => {
  const long = `${Array.from({ length: 26 }, () => "wort").join(" ")}.`;
  expect(marked(`Kurz. ${long} Ende.`, "longSentences")).toEqual([long]);
});
