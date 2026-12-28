// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RhymeMark } from "../rhymes/stanzaRhymes";
import { mountEditor } from "./editor.testkit";
import type { RhymeFinder } from "./rhymeColors";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const settle = () => vi.advanceTimersByTimeAsync(500);

/** Finds "Haus" and "Maus" and takes them for a rhyme. */
const findMice = async (stanzas: readonly string[]): Promise<RhymeMark[][]> =>
  stanzas.map((stanza) =>
    Array.from(stanza.matchAll(/Haus|Maus/g), ({ index }) => ({ from: index, to: index + 4, group: 9, isRough: false })),
  );

function mount(text: string, find: RhymeFinder = findMice) {
  const { editor, view, parent } = mountEditor();
  const finder = vi.fn(find);
  editor.setDocument(text, 1, true);
  editor.setRhymeFinder(finder);
  const colored = () => Array.from(parent.querySelectorAll(".rhyme"), (word) => word.textContent);
  const asked = () => finder.mock.calls.flatMap(([stanzas]) => stanzas);
  return { editor, view, parent, colored, asked };
}

it("asks about stanzas only, without headings, names of parts, code, and markup", async () => {
  const { asked } = mount(
    "# Haus\nIm Haus\nDie Maus\n\nEin langer Absatz.\n\n**[Hook]**\n`x` Eins\nZwei\n[Teil 2]\nDrei\n\n```\nHaus\nMaus\n```\n\n| a | b |\n| - | - |\n| c | d |",
  );
  await settle();
  expect(asked()).toEqual(["Im Haus\nDie Maus", "    Eins\nZwei"]);
});

it("ends a stanza at a line of spaces or tabs", async () => {
  const { asked } = mount("Im Haus\nDie Maus\n \t\nEins\nZwei");
  await settle();
  expect(asked()).toEqual(["Im Haus\nDie Maus", "Eins\nZwei"]);
});

it("colors the rhymes and starts over after the last color", async () => {
  const { colored, parent } = mount("Im Haus\nDie Maus");
  await settle();
  expect(colored()).toEqual(["Haus", "Maus"]);
  expect(parent.querySelector(".rhyme")?.className).toBe("rhyme rhyme-1");
});

it("moves the colors along with the text and asks again only for what changed", async () => {
  const { editor, colored, asked } = mount("Im Haus\nDie Maus\n\nEins\nZwei");
  await settle();
  editor.replaceRange(0, 2, "Dort im");
  expect(colored()).toEqual(["Haus", "Maus"]);
  await settle();
  expect(colored()).toEqual(["Haus", "Maus"]);
  expect(asked()).toEqual(["Im Haus\nDie Maus", "Eins\nZwei", "Dort im Haus\nDie Maus"]);
});

it("waits for a pause while the writer types", async () => {
  const { editor, asked } = mount("Im Haus\nDie Maus");
  await settle();
  for (const letter of "abc") {
    editor.replaceRange(0, 0, letter);
    await vi.advanceTimersByTimeAsync(200);
  }
  expect(asked()).toHaveLength(1);
  await settle();
  expect(asked()).toHaveLength(2);
});

it("drops an answer that comes after an edit", async () => {
  const answers: (() => void)[] = [];
  const { editor, colored } = mount("Im Haus\nDie Maus", (stanzas) =>
    new Promise((resolve) => answers.push(() => resolve(findMice(stanzas)))),
  );
  await settle();
  editor.replaceRange(0, 0, "Neu: ");
  answers[0]();
  await vi.advanceTimersByTimeAsync(0);
  expect(colored()).toEqual([]);
  await settle();
  answers[1]();
  await settle();
  expect(colored()).toEqual(["Haus", "Maus"]);
});

it("leaves source code alone, and all text once it is turned off", async () => {
  const { editor, colored } = mount("Im Haus\nDie Maus");
  await settle();
  editor.setPath("main.lua");
  await settle();
  expect(colored()).toEqual([]);
  editor.setPath("lied.md");
  await settle();
  expect(colored()).toEqual(["Haus", "Maus"]);
  editor.setRhymeFinder(undefined);
  expect(colored()).toEqual([]);
});

it("keeps the caret and the text when it is turned on", async () => {
  const { editor, view, parent } = mountEditor();
  editor.setDocument("Im Haus\nDie Maus", 1, true);
  editor.setCaretOffset(5);
  editor.setRhymeFinder(findMice);
  await settle();
  expect(parent.querySelectorAll(".rhyme")).toHaveLength(2);
  expect(editor.getCaretOffset()).toBe(5);
  expect(view.state.doc.toString()).toBe("Im Haus\nDie Maus");
});
