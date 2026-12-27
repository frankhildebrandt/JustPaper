import { expect, it } from "vitest";
import { rhymeChange, rhymeTarget } from "./rhymeTarget";

/** Reads "|" as the caret, or two of them as the selection. */
function read(marked: string) {
  const text = marked.replaceAll("|", "");
  const from = marked.indexOf("|");
  const to = marked.lastIndexOf("|") - (marked.indexOf("|") === marked.lastIndexOf("|") ? 0 : 1);
  return { text, selection: { from, to }, headings: Array.from(text.matchAll(/^#/gm), ({ index }) => index) };
}

function target(marked: string) {
  const { text, selection, headings } = read(marked);
  const { queries, from, to } = rhymeTarget(text, text, selection, headings);
  return { queries, range: text.slice(from, to), from };
}

function after(marked: string, rhyme: string): string {
  const { text, selection, headings } = read(marked);
  const { change, caret } = rhymeChange(text, rhymeTarget(text, text, selection, headings), rhyme);
  const changed = text.slice(0, change.from) + change.insert + text.slice(change.to);
  return `${changed.slice(0, caret)}|${changed.slice(caret)}`;
}

it.each([
  ["In |tiefer| Nacht", "tiefer"],
  ["In| tiefer |Nacht", "tiefer"],
  ["In tiefer Na|cht", "Nacht"],
  ["In tiefer Nacht|", "Nacht"],
  ["In tiefer |Nacht.", "Nacht"],
  ["|In tiefer Nacht|", "In tiefer Nacht"],
  ["In |tiefer Nacht,|", "tiefer Nacht"],
  ["|Es ist so tiefe Nacht|", "Nacht"],
  ["In |tiefer\nNacht|", "Nacht"],
  ["In |tiefer **Nacht|**", "Nacht"],
])("replaces the words in %j", (marked, words) => {
  const { queries, range } = target(marked);
  expect([queries[0], range]).toEqual([words, words]);
});

it.each([
  ["In tiefer Nacht,\n|", "Nacht"],
  ["In tiefer Nacht\nund dann |", "Nacht"],
  ["In tiefer **Nacht**\n\n---\n\n## Refrain\n\n|", "Nacht"],
  ["In tiefer Nacht\n|\nNoch ein Vers", "Nacht"],
  ["|", undefined],
  ["## Refrain\n|", undefined],
])("inserts at the caret in %j", (marked, word) => {
  const { queries, range, from } = target(marked);
  expect([queries[0], range, from]).toEqual([word, "", marked.indexOf("|")]);
});

it.each([
  ["In tiefer Nacht\ndas Herz und der Regen fällt |", ["Nacht", "fällt", "Regen", "Herz"]],
  ["In tiefer Nacht\ndas Herz im Reg|en fällt", ["Regen", "Herz", "Nacht"]],
  ["So long a night\nand the heart is on |", ["night", "heart"]],
  ["In tiefer Nacht\nund Nacht um Nacht |", ["Nacht"]],
  ["mein Herz |", ["Herz"]],
  ["ein Ma\u0308dchen |", ["Mädchen"]],
])("goes on to the words of the same line in %j", (marked, queries) => {
  expect(target(marked).queries).toEqual(queries);
});

it.each([
  ["In tiefer Nacht\nDie ganze |", "In tiefer Nacht\nDie ganze Macht|"],
  ["In tiefer Nacht\nDie ganze,|", "In tiefer Nacht\nDie ganze, Macht|"],
  ["In tiefer Nacht\n|", "In tiefer Nacht\nMacht|"],
  ["In tiefer Nacht\n„|“", "In tiefer Nacht\n„Macht|“"],
  ["In tiefer Na|cht.", "In tiefer Macht|."],
  ["„Tag“|", "„Tag“ Macht|"],
  ["**Tag**|", "**Tag** Macht|"],
  ["#strong[Tag]|", "#strong[Tag] Macht|"],
  ["(|)", "(Macht|)"],
  ["**|**", "**Macht|**"],
  ["die |42 Tage", "die Macht| 42 Tage"],
  ["die |„42“", "die Macht| „42“"],
  ["die |, sagt er", "die Macht|, sagt er"],
])("puts a space only where it is needed in %j", (marked, expected) => {
  expect(after(marked, "Macht")).toBe(expected);
});
