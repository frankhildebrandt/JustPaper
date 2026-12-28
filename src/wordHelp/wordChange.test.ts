import { expect, it } from "vitest";
import { wordChange } from "./wordChange";

/** Puts "Macht" at the "|", or in place of what stands between two of them; the new caret is a "|" again. */
function after(marked: string): string {
  const [front, middle, end] = marked.split("|");
  const [replaced, back] = end === undefined ? ["", middle] : [middle, end];
  const range = { from: front.length, to: front.length + replaced.length };
  const text = front + replaced + back;
  const { change, caret } = wordChange(text, range, "Macht");
  const changed = text.slice(0, change.from) + change.insert + text.slice(change.to);
  return `${changed.slice(0, caret)}|${changed.slice(caret)}`;
}

it.each([
  ["Die ganze |", "Die ganze Macht|"],
  ["Die ganze,|", "Die ganze, Macht|"],
  ["In tiefer Nacht\n|", "In tiefer Nacht\nMacht|"],
  ["„|“", "„Macht|“"],
  ["In tiefer |Nacht|.", "In tiefer Macht|."],
  ["„Tag“|", "„Tag“ Macht|"],
  ["**Tag**|", "**Tag** Macht|"],
  ["#strong[Tag]|", "#strong[Tag] Macht|"],
  ["(|)", "(Macht|)"],
  ["**|**", "**Macht|**"],
  ["die |42 Tage", "die Macht| 42 Tage"],
  ["die |„42“", "die Macht| „42“"],
  ["die |, sagt er", "die Macht|, sagt er"],
])("puts a space only where it is needed in %j", (marked, expected) => {
  expect(after(marked)).toBe(expected);
});
