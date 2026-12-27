import { expect, it } from "vitest";
import { speakingTimeLabel, wordCountLabel } from "./textSize";
import { countWords } from "./words";

it("counts words without punctuation and labels them in German", () => {
  expect(wordCountLabel(countWords(""))).toBe("0 Wörter");
  expect(wordCountLabel(countWords("# Größe"))).toBe("1 Wort");
  expect(wordCountLabel(countWords("Frank’s E-Mail – 2 Zeilen!"))).toBe("4 Wörter");
  expect(wordCountLabel(1200, 12)).toBe("12 von 1.200 Wörtern");
});

it("shows the speaking time from about a minute on", () => {
  expect(speakingTimeLabel(40)).toBe("");
  expect(speakingTimeLabel(650)).toBe("≈ 5 Min. Rede");
  expect(speakingTimeLabel(66_000)).toBe("≈ 8 Std. Rede");
});
