// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { expect, it, vi } from "vitest";
import { mountEditor } from "../markdown/editor.testkit";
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

it("rhymes a new line with the last one and takes the rhyme back in one step", () => {
  const { editor, view, typed, start, pick } = mountRhymes("In tiefer Nacht\nmit aller ");
  expect(start().query).toBe("Nacht");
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

it("replaces a selected word", () => {
  const { editor, pick } = mountRhymes("In tiefer Nacht");
  editor.select(3, 9);
  pick("schiefer");
  expect(editor.getDocument()).toBe("In schiefer Nacht");
});

it("shows syllables, rough rhymes, and what picking will do", async () => {
  const replacing = await mountRhymes("auf der Straße").start().load("Straße");
  expect(replacing[0]).toMatchObject({ title: "Maße", detail: "2 Silben · ersetzt „Straße“" });
  expect(replacing.find(({ title }) => title === "Klasse")?.detail).toBe("2 Silben · unrein · ersetzt „Straße“");
  const inserting = await mountRhymes("mein Herz\n").start().load("Herz");
  expect(inserting[0]).toMatchObject({ title: "Schmerz", detail: "1 Silbe · am Cursor einfügen" });
});

it("follows the word typed into the palette and stays empty without one", async () => {
  const { load } = mountRhymes("mein Herz\n").start();
  expect((await load("in der Nacht ")).map(({ title }) => title)).toContain("macht");
  expect(await load(" ")).toEqual([]);
});

it("stays closed while reading", () => {
  const { editor, open } = mountRhymes("In tiefer Nacht");
  editor.setReading(true);
  openRhymes({ open, close: () => {}, disconnect: () => {} }, editor, false);
  expect(open).not.toHaveBeenCalled();
});
