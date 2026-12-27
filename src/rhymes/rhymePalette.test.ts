// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { expect, it, vi } from "vitest";
import { mountEditor } from "../markdown/editor.testkit";
import { PICKED_SUGGESTION } from "../markdown/draftMode";
import type { PaletteOpenOptions } from "../palette";
import { openRhymes } from "./rhymePalette";

function mountRhymes(text: string, caret = text.length) {
  const { editor, view } = mountEditor();
  editor.setPath("song.md");
  editor.setDocument(text, 1, true);
  editor.setCaretOffset(caret);
  const typed = vi.fn();
  editor.onWordsTyped(typed);
  const open = vi.fn<(options: PaletteOpenOptions) => void>();
  const start = (): PaletteOpenOptions => {
    openRhymes({ open, close: () => {}, disconnect: () => {} }, editor, false);
    return open.mock.lastCall![0];
  };
  const pick = (id: string) => start().onPick({ id, title: id }, { newWindow: false });
  return { editor, view, typed, open, start, pick };
}

type Mounted = ReturnType<typeof mountRhymes>["editor"];

it("rhymes a new line with the last one and takes the rhyme back in one step", () => {
  const { editor, view, typed, start, pick } = mountRhymes("In tiefer Nacht\nmit aller ");
  expect(start().queries).toEqual(["Nacht"]);
  pick("Macht");
  expect(editor.getDocument()).toBe("In tiefer Nacht\nmit aller Macht");
  expect(editor.getCaretOffset()).toBe(editor.getDocument().length);
  expect(typed).not.toHaveBeenCalled();
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht\nmit aller ");
});

it("keeps the rhyme when only the words typed right behind it are undone", () => {
  const { editor, view, pick } = mountRhymes("In tiefer Nacht\nmit aller ");
  pick("Macht");
  const caret = editor.getCaretOffset();
  view.dispatch({ changes: { from: caret, insert: "!" }, userEvent: "input.type" });
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht\nmit aller Macht");
});

it.each([false, true])("replaces the word at the caret, drafting: %s", (drafting) => {
  const { editor, view, typed, pick } = mountRhymes("In tiefer Nacht!", 12);
  editor.setDrafting(drafting);
  pick("Schlacht");
  expect(editor.getDocument()).toBe("In tiefer Schlacht!");
  expect(editor.getCaretOffset()).toBe(18);
  expect(typed).not.toHaveBeenCalled();
  editor.setDrafting(false);
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht!");
});

it.each([
  [3, 9, "In Rhabarber Nacht"],
  [3, 15, "In Rhabarber"],
])("replaces the selected words from %i to %i", (from, to, expected) => {
  const { editor, view, pick } = mountRhymes("In tiefer Nacht");
  editor.select(from, to);
  pick("Rhabarber");
  expect(editor.getDocument()).toBe(expected);
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht");
});

it("shows syllables, the kind of rhyme, and what picking will do", async () => {
  const replacing = await mountRhymes("auf der Straße").start().load("Straße");
  expect(replacing[0]).toMatchObject({ title: "Maße", detail: "2 Silben · ersetzt „Straße“" });
  expect(replacing.find(({ title }) => title === "Klasse")?.detail).toBe("2 Silben · unrein · ersetzt „Straße“");
  expect(replacing.find(({ title }) => title === "Frage")?.detail).toBe("2 Silben · Vokalreim · ersetzt „Straße“");
  const phrase = await mountRhymes("die kalte Nacht\n").start().load("kalte Nacht");
  expect(phrase[0].detail).toMatch(/^3 Silben · mehrsilbig rein · am Cursor einfügen$/);
  const inserting = await mountRhymes("mein Herz\n").start().load("Herz");
  expect(inserting[0]).toMatchObject({ title: "Schmerz", detail: "1 Silbe · am Cursor einfügen" });
});

it("follows the word typed into the palette and stays empty without one", async () => {
  const { load } = mountRhymes("mein Herz\n").start();
  expect((await load("in der Nacht ")).map(({ title }) => title)).toContain("macht");
  expect(await load(" ")).toEqual([]);
});

it("lists the kinds as they are labelled, one after the other", async () => {
  const labels = async (words: string) => {
    const items = await mountRhymes("").start().load(words);
    return [...new Set(items.map(({ detail }) => detail!.split(" · ").slice(1, -1).join()))];
  };
  expect(await labels("kalte Nacht")).toEqual(["mehrsilbig rein", "", "mehrsilbig", "unrein", "Vokalreim"]);
  expect(await labels("gewinnt")).toEqual(["", "unrein", "Vokalreim", "klingt gleich"]);
});

it("hears a word with separate accents, and both parts of one with a hyphen", async () => {
  const { load } = mountRhymes("").start();
  const titles = async (query: string) => (await load(query)).map(({ title }) => title);
  expect(await titles("Mädchen".normalize("NFD"))).toEqual(await titles("Mädchen"));
  expect(await titles("night-time")).toEqual(await titles("night time"));
  expect(await titles("night-time")).toContain("crime");
});

it("marks the picked rhyme as a suggestion", () => {
  const { view, pick } = mountRhymes("In tiefer Nacht\n");
  const dispatch = vi.spyOn(view, "dispatch");
  pick("Macht");
  expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ userEvent: PICKED_SUGGESTION }));
});

it.each([
  ["the text has changed", (editor: Mounted) => editor.setDocument("Ganz neuer Text", 1, true)],
  ["reading has begun", (editor: Mounted) => editor.setReading(true)],
])("does nothing once %s", (_when, change) => {
  const { editor, start } = mountRhymes("In tiefer Nacht", 12);
  const { onPick } = start();
  change(editor);
  const before = [editor.getDocument(), editor.getCaretOffset()];
  onPick({ id: "Macht", title: "Macht" }, { newWindow: false });
  expect([editor.getDocument(), editor.getCaretOffset()]).toEqual(before);
});

it.each([
  ["song.md", "In [der Nacht](https://beispiel.de)\n", ["Nacht"]],
  ["song.typ", "#strong[Nacht] <vers>\n", ["Nacht"]],
  ["song.md", "In der Nacht\n\n```\nlet code\n```\n\n", ["Nacht"]],
  ["song.md", "In der Nacht\n[mein Herz](https://beispiel.de) und ", ["Nacht", "Herz"]],
])("looks for words outside of the markup in %s: %j", (path, text, queries) => {
  const { editor, start } = mountRhymes(text);
  editor.setPath(path);
  expect(start().queries).toEqual(queries);
});

it("stays closed while reading", () => {
  const { editor, open } = mountRhymes("In tiefer Nacht");
  editor.setReading(true);
  openRhymes({ open, close: () => {}, disconnect: () => {} }, editor, false);
  expect(open).not.toHaveBeenCalled();
});
