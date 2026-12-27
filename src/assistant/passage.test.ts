import { expect, it } from "vitest";
import { findPassage, passageAt } from "./passage";

const source = "Eins.\n\nZwei hier.\n\nDrei.";

it("takes the selection, or else the paragraph at the caret, without outer blanks", () => {
  expect(passageAt(source, { from: 5, to: 12 })).toEqual({ from: 7, to: 11, text: "Zwei" });
  expect(passageAt(source, { from: 9, to: 9 })).toEqual({ from: 7, to: 17, text: "Zwei hier." });
  expect(passageAt("\n\n", { from: 0, to: 0 }).text).toBe("");
});

it("finds a passage that moved, at the occurrence closest to its old place", () => {
  const passage = { from: 10, to: 12, text: "ja" };
  expect(findPassage("ja .......... ja ....", passage)).toEqual({ from: 14, to: 16 });
  expect(findPassage("..... ja .................. ja", passage)).toEqual({ from: 6, to: 8 });
  expect(findPassage("nein", passage)).toBeUndefined();
});
