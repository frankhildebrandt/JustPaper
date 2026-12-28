// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { mountEditor } from "../markdown/editor.testkit";
import type { RhymeFinder } from "../markdown/rhymeColors";
import { verseText } from "./verseText";

const SONG = "# Lied\n\n**[Hook]**\nIm *alten* Haus\ndie Maus\n\nDrei\nVier";

/** Finds "Haus" and "Maus" and takes them for a rough rhyme. */
const findMice: RhymeFinder = async (stanzas) =>
  stanzas.map((stanza) =>
    Array.from(stanza.matchAll(/Haus|Maus/g), ({ index }) => ({ from: index, to: index + 4, group: 9, isRough: true })),
  );

const counts = (root: HTMLElement): (string | null)[] =>
  Array.from(root.querySelectorAll(".syllable-line"), (line) => `${line.textContent} ${line.getAttribute("data-syllables")}`);

it("shows the text at once and colors its rhymes when they are known", async () => {
  const find = vi.fn(findMice);
  const quote = verseText(SONG, "markdown", find);
  expect(quote.textContent).toBe(SONG);
  expect(quote.querySelector(".rhyme")).toBeNull();
  await vi.waitFor(() => expect(quote.querySelectorAll(".rhyme")).toHaveLength(2));
  expect(find.mock.calls).toEqual([[["Im *alten* Haus\ndie Maus", "Drei\nVier"]]]);
  expect(Array.from(quote.querySelectorAll(".rhyme"), (word) => `${word.textContent} ${word.className}`)).toEqual([
    "Haus rhyme rhyme-1 is-rough",
    "Maus rhyme rhyme-1 is-rough",
  ]);
  expect(quote.textContent).toBe(SONG);
});

it("counts the syllables of the same lines as the editor", () => {
  const { editor, parent } = mountEditor();
  editor.setFormatted(false);
  editor.setDocument(SONG, 1, true);
  editor.setWritingAid("syllables", true);
  const shown = counts(verseText(SONG, "markdown", findMice));
  expect(shown).toEqual(counts(parent));
  expect(shown).toContain("die Maus 2");
  expect(shown.join()).not.toContain("# Lied");
});

it("stays plain when the search fails", async () => {
  const quote = verseText(SONG, "markdown", () => Promise.reject(new Error("no list")));
  await Promise.resolve();
  expect(quote.textContent).toBe(SONG);
  expect(quote.querySelector(".rhyme")).toBeNull();
});

it("takes the language from the text, not from an address in it", () => {
  const { editor, parent } = mountEditor();
  const verse = "[Meine Hände](https://the.of/and/to/you/with/my)\nleise Worte";
  editor.setFormatted(false);
  editor.setDocument(verse, 1, true);
  editor.setWritingAid("syllables", true);
  expect(counts(verseText(verse, "markdown", findMice))).toEqual(counts(parent));
});
