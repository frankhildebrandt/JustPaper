// @vitest-environment happy-dom
import { redo, undo } from "@codemirror/commands";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mountEditor } from "./editor.testkit";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 27, 12) });
});

afterEach(() => {
  vi.useRealTimers();
});

/** Mounts an editor and sums up the words it reports as written by hand. */
function mountCounter(text = "", path = "note.md") {
  const { editor, view } = mountEditor();
  let words = 0;
  editor.onWordsTyped((delta) => {
    words += delta;
  });
  editor.setPath(path);
  editor.setDocument(text, 1, true);
  editor.setCaretOffset(text.length);
  return { editor, view, words: () => words };
}

function type(view: EditorView, text: string): void {
  for (const letter of text) {
    view.dispatch(view.state.replaceSelection(letter), { userEvent: "input.type" });
  }
}

function insert(view: EditorView, text: string, userEvent: string): void {
  view.dispatch(view.state.replaceSelection(text), { userEvent });
}

function press(view: EditorView, key: string): void {
  runScopeHandlers(view, new KeyboardEvent("keydown", { key }), "editor");
}

it("counts typed words and takes deleted ones off again", () => {
  const { editor, view, words } = mountCounter("Before.\n");
  type(view, "one two three");
  expect(words()).toBe(3);
  press(view, "Enter");
  type(view, "four");
  expect(words()).toBe(4);
  editor.select(8, 15);
  press(view, "Backspace");
  expect(words()).toBe(2);
});

it("follows a typed word that is split and joined", () => {
  const { editor, view, words } = mountCounter();
  type(view, "sunflower");
  editor.setCaretOffset(3);
  press(view, "Enter");
  expect(words()).toBe(2);
  press(view, "Backspace");
  expect(words()).toBe(1);
});

it("counts typing over a typed selection as the difference", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two three");
  editor.select(0, 7);
  type(view, "x");
  expect(editor.getDocument()).toBe("x three");
  expect(words()).toBe(2);
});

it("ignores corrections inside older words", () => {
  const { editor, view, words } = mountCounter("falsh wrd");
  editor.setCaretOffset(4);
  type(view, "c");
  editor.setCaretOffset(8);
  type(view, "o");
  type(view, " ");
  expect(words()).toBe(0);
});

it.each(["input.paste", "input.drop"])("neither counts text from %s nor its deletion", (userEvent) => {
  const { editor, view, words } = mountCounter();
  type(view, "my own ");
  insert(view, "a long pasted passage", userEvent);
  expect(words()).toBe(2);
  editor.select(7, 28);
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("my own ");
  expect(words()).toBe(2);
});

it("keeps pasted letters inside a typed word from counting as typed", () => {
  const { editor, view, words } = mountCounter();
  type(view, "ab cd");
  editor.setCaretOffset(1);
  insert(view, "X Y", "input.paste");
  editor.select(0, editor.getDocument().length);
  press(view, "Backspace");
  expect(words()).toBe(1);
});

it("does not charge for deleting older text or for cutting and moving", () => {
  const { editor, view, words } = mountCounter("older text here ");
  type(view, "mine too");
  editor.select(0, 11);
  press(view, "Backspace");
  editor.select(5, 9);
  insert(view, "", "delete.cut");
  view.dispatch({ changes: { from: 0, to: 2 }, userEvent: "move.drop" });
  expect(words()).toBe(2);
});

it("ignores suggestions, footnotes, loading and reloading", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two");
  editor.change([{ from: 0, to: 7, insert: "a much better sentence" }]);
  editor.change([{ from: 22, insert: "[^1]" }]);
  undo(view);
  undo(view);
  expect(editor.getDocument()).toBe("one two");
  expect(words()).toBe(2);
  editor.setDocument("changed on disk");
  editor.setDocument("another file", 1, true);
  editor.select(0, 12);
  press(view, "Backspace");
  expect(words()).toBe(2);
});

it("follows undo and redo of typing and deleting", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two");
  undo(view);
  expect(words()).toBe(0);
  redo(view);
  expect(words()).toBe(2);
  editor.select(0, 7);
  press(view, "Backspace");
  expect(words()).toBe(0);
  undo(view);
  expect(editor.getDocument()).toBe("one two");
  expect(words()).toBe(2);
  editor.select(0, 7);
  press(view, "Backspace");
  expect(words()).toBe(0);
});

it("counts a word once while an input method rewrites it", () => {
  const { view, words } = mountCounter();
  view.dispatch({ changes: { from: 0, insert: "ni" }, userEvent: "input.type.compose.start" });
  view.dispatch({ changes: { from: 0, to: 2, insert: "你" }, userEvent: "input.type.compose" });
  expect(words()).toBe(1);
});

it("counts what a draft writes behind a selection", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two ");
  editor.setDrafting(true);
  editor.select(0, 8);
  type(view, "three");
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("one two three");
  expect(words()).toBe(3);
});

it("does not count source files", () => {
  const { view, words } = mountCounter("", "config.lua");
  type(view, "local gap = 8");
  expect(words()).toBe(0);
});

it("does not charge today for deleting what was typed yesterday", () => {
  const { editor, view, words } = mountCounter();
  type(view, "late night ");
  vi.setSystemTime(new Date(2026, 11, 28, 0, 1));
  type(view, "early");
  expect(words()).toBe(3);
  editor.select(0, 11);
  press(view, "Backspace");
  expect(words()).toBe(3);
  undo(view);
  expect(words()).toBe(3);
});
