import { expect, it } from "vitest";
import { partSaying, passageAt } from "./passage";

const source = "Eins.\n\nZwei hier.\n\nDrei.";

it("takes the selection, or else the paragraph at the caret, without outer blanks", () => {
  expect(passageAt(source, { from: 5, to: 12 })).toEqual({ from: 7, to: 11, text: "Zwei" });
  expect(passageAt(source, { from: 9, to: 9 })).toEqual({ from: 7, to: 17, text: "Zwei hier." });
  expect(passageAt("\n\n", { from: 0, to: 0 }).text).toBe("");
});

it("finds the sentence that says a claim, or keeps the passage if it is worded differently", () => {
  const passage = { from: 10, to: 36, text: "Er stand 1889. Sie „1900“." };
  expect(partSaying(passage, "Er stand 1889")).toEqual({ from: 10, to: 24, text: "Er stand 1889." });
  expect(partSaying(passage, "Sie „1900")).toEqual({ from: 25, to: 36, text: "Sie „1900“." });
  expect(partSaying(passage, "Er wurde 1889 gebaut")).toBe(passage);
  expect(partSaying(passage, "")).toBe(passage);
});
