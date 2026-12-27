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
  const { word, from, to } = rhymeTarget(text, selection, headings);
  return { word, range: text.slice(from, to), from };
}

function after(marked: string, rhyme: string): string {
  const { text, selection, headings } = read(marked);
  const { from, to, insert } = rhymeChange(text, rhymeTarget(text, selection, headings), rhyme);
  return text.slice(0, from) + insert + text.slice(to);
}

it.each([
  ["In |tiefer| Nacht", "tiefer"],
  ["In| tiefer |Nacht", "tiefer"],
  ["In tiefer Na|cht", "Nacht"],
  ["In tiefer Nacht|", "Nacht"],
  ["In tiefer |Nacht.", "Nacht"],
  ["|In tiefer Nacht|", "Nacht"],
])("replaces the word in %j", (marked, word) => {
  expect(target(marked)).toMatchObject({ word, range: word });
});

it.each([
  ["In tiefer Nacht,\n|", "Nacht"],
  ["In tiefer Nacht\nund dann |", "Nacht"],
  ["In tiefer **Nacht**\n\n---\n\n## Refrain\n\n|", "Nacht"],
  ["In tiefer Nacht\n|\nNoch ein Vers", "Nacht"],
  ["|", ""],
  ["## Refrain\n|", ""],
])("inserts at the caret in %j", (marked, word) => {
  expect(target(marked)).toEqual({ word, range: "", from: marked.indexOf("|") });
});

it.each([
  ["In tiefer Nacht\nDie ganze |", "In tiefer Nacht\nDie ganze Macht"],
  ["In tiefer Nacht\nDie ganze,|", "In tiefer Nacht\nDie ganze, Macht"],
  ["In tiefer Nacht\n|", "In tiefer Nacht\nMacht"],
  ["In tiefer Nacht\n„|“", "In tiefer Nacht\n„Macht“"],
  ["In tiefer Na|cht.", "In tiefer Macht."],
])("puts a space only where it is needed in %j", (marked, expected) => {
  expect(after(marked, "Macht")).toBe(expected);
});
